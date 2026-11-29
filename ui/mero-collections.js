/*! @rubenlangeweg/mero-ui 1.0.0 | MIT */
/* Optional Studio collection interactions. HTMX owns requests and swaps. */
(() => {
  const gridSelector = '[data-mero-grid]';
  const rowSelector = 'input[type="checkbox"][name="row"]:not(:disabled)';
  function updateSelection(grid) {
    const boxes = [...grid.querySelectorAll(rowSelector)];
    const selected = boxes.filter(box => box.checked);
    const all = grid.querySelector('[data-grid-all]');
    if (!all) return;
    all.checked = boxes.length > 0 && boxes.length === selected.length;
    all.indeterminate = selected.length > 0 && selected.length < boxes.length;
    grid.querySelector('[data-grid-bar]').hidden = selected.length === 0;
    grid.querySelector('[data-grid-count]').textContent = `${selected.length} selected`;
  }
  function parseRevision(value) {
    if (typeof value !== 'string' || !value.trim()) return null;
    const number = Number(value);
    return Number.isFinite(number) ? number : null;
  }
  function readRevisionHeader(headers, grid) {
    const headerName = grid.dataset.meroGridRevisionHeader?.trim() || 'Inventory-Revision';
    try {
      return parseRevision(headers?.get(headerName) ?? null);
    } catch {
      return null;
    }
  }
  function currentGridRevision(grid) {
    return parseRevision(grid.dataset.meroGridRevision) ?? parseRevision(grid.dataset.inventoryRevision);
  }
  function tryFocus(candidates) {
    for (const candidate of candidates) {
      if (!candidate || candidate.matches?.(':disabled')) continue;
      candidate.focus();
      if (document.activeElement === candidate) return true;
    }
    return false;
  }
  function focusGrid(grid) {
    const key = grid.dataset.meroGridFocus;
    if (!key) return;
    delete grid.dataset.meroGridFocus;
    const fallbacks = [...grid.querySelectorAll('[data-mero-focus-fallback]'), ...grid.querySelectorAll('[data-grid-add]')];
    const explicit = [...grid.querySelectorAll('[data-mero-grid-focus-key]')].filter(control => control.dataset.meroGridFocusKey === key);
    if (explicit.length) {
      tryFocus([...explicit, ...fallbacks]);
      return;
    }
    const selectors = { field: '.mero-collection-editor input:not([type=hidden]):not(:disabled)', cancel: '[data-grid-cancel]:not(:disabled)', invalid:'[aria-invalid="true"]:not(:disabled)', add:'[data-grid-add]:not(:disabled)', search:'input[name=q]:not(:disabled)', filter:'[data-grid-filter]:not(:disabled)', 'sort-name':'[data-grid-sort=name]:not(:disabled)', 'sort-status':'[data-grid-sort=status]:not(:disabled)' };
    // edit-ID and delete-ID return to the row's Actions menu button.
    const row = /^(?:edit|delete)-(.+)$/s.exec(key);
    const selector = Object.hasOwn(selectors, key) ? selectors[key] : '';
    const controls = selector ? [...grid.querySelectorAll(selector)] : (row ? [...grid.querySelectorAll('[data-grid-actions]')].filter(item => item.dataset.gridActions === row[1]) : []);
    tryFocus([...controls, ...fallbacks]);
  }
  function syncGrids(root, focus = false) {
    const grids = root.matches?.(gridSelector) ? [root] : root.querySelectorAll?.(gridSelector) || [];
    for (const grid of grids) {
      updateSelection(grid);
      if (focus) focusGrid(grid);
    }
  }
  syncGrids(document);
  const mountSelector = '.mero-grid-mount,.mero-agenda-mount';
  document.addEventListener('htmx:before:request', event => {
    const source = event.target;
    const mount = source.closest?.(mountSelector);
    if (mount === source) delete mount.dataset.meroLoadSuperseded;
    else if (mount) mount.dataset.meroLoadSuperseded = '';
  });
  document.addEventListener('htmx:after:settle', event => {
    const root = event.target;
    syncGrids(root, true);
    if (!root.matches?.('[data-mero-agenda][data-agenda-focus]')) return;
    const action = root.dataset.agendaFocus;
    delete root.dataset.agendaFocus;
    const control = action === 'invalid' ? root.querySelector('[aria-invalid=true]') : [...root.querySelectorAll('[data-agenda-action]:not(:disabled)')].find(item => item.dataset.agendaAction === action);
    (control || root.querySelector('[data-agenda-action]:not(:disabled)'))?.focus();
  });
  const taskRevisions = new WeakMap();
  const activeGridSwaps = new WeakMap();
  const queuedGridSwaps = new WeakMap();
  const replayingGridSwaps = new WeakSet();
  const ctxGridSwaps = new WeakMap();
  const incrementalGridSwaps = new Set(['afterbegin', 'beforeend']);
  const inPlaceGridSwaps = new Set(['innerHTML', 'innerMorph', 'outerMorph', 'outerSync', 'textContent', ...incrementalGridSwaps]);
  const serializedGridSwaps = new Set([...inPlaceGridSwaps, 'outerHTML']);
  function swapStyleOf(swapSpec) {
    if (!swapSpec) return '';
    if (typeof swapSpec === 'string') return swapSpec.trim().split(/\s+/)[0];
    return typeof swapSpec.style === 'string' ? swapSpec.style : '';
  }
  function tracksGridRevision(grid) {
    return grid.hasAttribute('data-mero-grid-revision') || grid.hasAttribute('data-mero-grid-revision-header') || grid.hasAttribute('data-inventory-revision');
  }
  function effectiveGridRevision(grid, includeQueued = true) {
    let best = currentGridRevision(grid);
    const activeRev = activeGridSwaps.get(grid)?.revision;
    if (activeRev != null && (best === null || activeRev > best)) best = activeRev;
    if (includeQueued) {
      const queue = queuedGridSwaps.get(grid);
      if (queue) {
        for (const item of queue) {
          if (item.revision != null && (best === null || item.revision > best)) best = item.revision;
        }
      }
    }
    return best;
  }
  function writeGridRevision(grid, revision) {
    const currentRevision = currentGridRevision(grid);
    if (currentRevision !== null && revision <= currentRevision) return;
    if (grid.hasAttribute('data-mero-grid-revision') || grid.hasAttribute('data-mero-grid-revision-header')) {
      grid.dataset.meroGridRevision = String(revision);
    } else if (grid.hasAttribute('data-inventory-revision')) {
      grid.dataset.inventoryRevision = String(revision);
    }
  }
  function resolveTarget(target) {
    if (typeof target !== 'string') return target;
    try { return document.querySelector(target); } catch { return null; }
  }
  function enqueueGridSwap(grid, item) {
    const minRevision = effectiveGridRevision(grid);
    if (item.revision !== null && minRevision !== null && item.revision < minRevision) {
      item.resolve();
      return;
    }
    const queue = queuedGridSwaps.get(grid) || [];
    if (!item.incremental) {
      for (const waiting of queue.splice(0)) waiting.resolve();
    }
    queue.push(item);
    queuedGridSwaps.set(grid, queue);
  }
  function transferGridQueue(fromGrid, toGrid) {
    const queue = queuedGridSwaps.get(fromGrid);
    if (!queue?.length) {
      queuedGridSwaps.delete(fromGrid);
      return;
    }
    queuedGridSwaps.delete(fromGrid);
    for (const item of queue) enqueueGridSwap(toGrid, item);
  }
  function flushQueuedGridSwap(grid, taskTarget) {
    const replacement = resolveTarget(taskTarget);
    const liveGrid = grid.isConnected ? grid : (replacement?.isConnected && replacement.matches?.(gridSelector) ? replacement : null);
    if (liveGrid && liveGrid !== grid) transferGridQueue(grid, liveGrid);
    const activeQueueKey = liveGrid || grid;
    const activeQueue = queuedGridSwaps.get(activeQueueKey);
    if (!activeQueue?.length) {
      queuedGridSwaps.delete(activeQueueKey);
      return;
    }
    while (activeQueue.length) {
      const queued = activeQueue.shift();
      const fallbackTarget = resolveTarget(queued.ctx.target);
      const replayTarget = liveGrid || (fallbackTarget?.isConnected ? fallbackTarget : null);
      if (!replayTarget?.isConnected || typeof window.htmx?.swap !== 'function') {
        queued.resolve();
        continue;
      }
      if (activeGridSwaps.has(replayTarget)) {
        if (replayTarget === activeQueueKey) {
          activeQueue.unshift(queued);
          return;
        }
        enqueueGridSwap(replayTarget, queued);
        continue;
      }
      const currentRevision = currentGridRevision(replayTarget);
      if (queued.revision !== null && currentRevision !== null && queued.revision < currentRevision) {
        queued.resolve();
        continue;
      }
      if (!activeQueue.length) queuedGridSwaps.delete(activeQueueKey);
      if (liveGrid && (queued.ctx.target === grid || !fallbackTarget?.isConnected)) {
        queued.ctx.target = liveGrid;
      }
      if (!queued.ctx.sourceElement?.isConnected) queued.ctx.sourceElement = replayTarget;
      const reservation = { grid: replayTarget, ctx: queued.ctx, task: null, revision: queued.revision };
      activeGridSwaps.set(replayTarget, reservation);
      replayingGridSwaps.add(queued.ctx);
      Promise.resolve()
        .then(() => window.htmx.swap(queued.ctx))
        .catch(error => {
          queued.ctx.status = `error: ${error}`;
          const source = queued.ctx.sourceElement?.isConnected ? queued.ctx.sourceElement : replayTarget;
          source?.dispatchEvent(new CustomEvent('htmx:error', { bubbles: true, detail: { ctx: queued.ctx, error } }));
        })
        .finally(() => {
          replayingGridSwaps.delete(queued.ctx);
          if (activeGridSwaps.get(replayTarget) === reservation) {
            activeGridSwaps.delete(replayTarget);
            flushQueuedGridSwap(replayTarget, replayTarget);
          }
          queued.resolve();
        });
      return;
    }
    queuedGridSwaps.delete(activeQueueKey);
  }
  document.addEventListener('htmx:before:swap', event => {
    const { ctx, tasks } = event.detail;
    const replaying = replayingGridSwaps.delete(ctx);
    const rawTarget = resolveTarget(ctx.target);
    const mainTask = Array.isArray(tasks) ? tasks.find(task => task?.type === 'main') : null;
    const mainTarget = mainTask ? resolveTarget(mainTask.target) : null;
    const target = mainTarget || rawTarget;
    const status = ctx.response?.status;
    if (!target) return;
    if (target.matches?.(mountSelector) && (target.contains(document.activeElement) || target.hasAttribute('data-mero-load-superseded') || status >= 400)) {
      // Keep an edit or navigation made while the initial refresh was in flight.
      // A failed refresh keeps the server-rendered fallback, which htmx 4 would replace.
      event.preventDefault();
      return;
    }
    // htmx 4 swaps every error response. Only these carry a replacement.
    if (target.matches?.('[data-mero-agenda]')) {
      if (status >= 400 && status !== 422) event.preventDefault();
      return;
    }
    if (!target.matches?.(gridSelector)) return;
    if (status >= 400 && status !== 409 && status !== 422) {
      event.preventDefault();
      return;
    }
    const revision = readRevisionHeader(ctx.response?.headers, target);
    const currentRevision = effectiveGridRevision(target, !replaying);
    if (revision !== null && currentRevision !== null && revision < currentRevision) {
      event.preventDefault();
      return;
    }
    const style = mainTask ? swapStyleOf(mainTask.swapSpec) : '';
    if (event.defaultPrevented || !mainTask || !serializedGridSwaps.has(style)) return;
    if (!tracksGridRevision(target)) return;
    const active = activeGridSwaps.get(target);
    if (active && active.ctx !== ctx && typeof window.htmx?.swap === 'function') {
      // Serialize overlapping grid swaps; preserve incremental appends/prepends in order, while full replacements supersede waiting swaps.
      event.preventDefault();
      let resolve;
      const deferred = new Promise(done => { resolve = done; });
      const existing = ctx.extensionPromise;
      ctx.extensionPromise = existing ? existing.then(() => deferred, () => deferred) : deferred;
      enqueueGridSwap(target, { ctx, revision, incremental: incrementalGridSwaps.has(style), resolve });
      return;
    }
    const entry = { grid: target, ctx, task: mainTask, revision };
    activeGridSwaps.set(target, entry);
    ctxGridSwaps.set(ctx, entry);
    taskRevisions.set(mainTask, { entry, recordRevision: revision !== null && inPlaceGridSwaps.has(style) });
  });
  document.addEventListener('htmx:before:settle', event => {
    const record = taskRevisions.get(event.detail?.task);
    if (!record) return;
    taskRevisions.delete(event.detail.task);
    const { entry, recordRevision } = record;
    const previousGrid = entry.grid;
    const nextTarget = resolveTarget(event.detail.task.target);
    const liveGrid = previousGrid.isConnected ? previousGrid : (nextTarget?.isConnected && nextTarget.matches?.(gridSelector) ? nextTarget : null);
    if (liveGrid && liveGrid !== previousGrid) {
      if (activeGridSwaps.get(previousGrid) === entry) activeGridSwaps.delete(previousGrid);
      entry.grid = liveGrid;
      if (!activeGridSwaps.has(liveGrid)) activeGridSwaps.set(liveGrid, entry);
      transferGridQueue(previousGrid, liveGrid);
    }
    if (!recordRevision || !liveGrid?.isConnected || !liveGrid.matches?.(gridSelector)) return;
    writeGridRevision(liveGrid, entry.revision);
  });
  document.addEventListener('htmx:finally:swap', event => {
    const entry = ctxGridSwaps.get(event.detail.ctx);
    if (!entry) return;
    ctxGridSwaps.delete(event.detail.ctx);
    taskRevisions.delete(entry.task);
    const { grid } = entry;
    if (activeGridSwaps.get(grid) === entry) {
      activeGridSwaps.delete(grid);
      flushQueuedGridSwap(grid, entry.task.target);
    }
  });
  document.addEventListener('htmx:finally:request', event => {
    const { ctx } = event.detail;
    const status = ctx.response?.status;
    const grid = event.target.closest?.('[data-mero-grid],[data-mero-agenda]');
    // Cancelled requests have no response and are still "issuing"; 422, and 409 in a grid, carry a replacement.
    if (ctx.response ? status < 400 || status === 422 || (status === 409 && grid?.matches(gridSelector)) : !String(ctx.status).startsWith('error')) return;
    const error = grid?.querySelector('[data-grid-error],[data-agenda-error]');
    if (error) {
      error.hidden = false;
      error.textContent = 'The request failed. Check the current state before trying again.';
    }
  });
  function moveCard(card, lane) {
    if (!card || !lane) return;
    const board = card.closest('[data-mero-kanban]');
    if (lane.closest('[data-mero-kanban]') !== board) return;
    const select = card.querySelector('[data-kanban-move]');
    const previousLane = card.closest('[data-lane]');
    if (previousLane === lane) return;
    const returnFocus = card.contains(document.activeElement);
    lane.querySelector('[data-lane-cards]').append(card);
    select.value = lane.dataset.lane;
    for (const column of [previousLane,lane]) {
      column.querySelector('[data-lane-count]').textContent = column.querySelector('[data-lane-cards]').children.length;
    }
    board.querySelector('output').textContent = `${card.querySelector('strong').textContent} moved to ${lane.dataset.lane}.`;
    if (returnFocus) select.focus({preventScroll:true});
    card.dispatchEvent(new CustomEvent('mero:kanban-move',{bubbles:true,detail:{card,from:previousLane.dataset.lane,to:lane.dataset.lane}}));
  }
  document.addEventListener('change', event => {
    const input = event.target;
    const grid = input.closest(gridSelector);
    if (grid && input.matches(`${rowSelector},[data-grid-all]`)) {
      if (input.matches('[data-grid-all]')) grid.querySelectorAll(rowSelector).forEach(row => {row.checked = input.checked;});
      updateSelection(grid);
    }
    const widget = input.closest('[data-mero-widget]');
    if (widget && input.matches('input[type=checkbox]')) {
      const total = widget.querySelectorAll('input[type=checkbox]');
      const count = [...total].filter(box => box.checked).length;
      widget.querySelector('progress').value = count;
      widget.querySelector('output').value = `${count} of ${total.length}`;
    }
    if (input.matches('[data-kanban-move]')) {
      const lanes = input.closest('[data-mero-kanban]').querySelectorAll('[data-lane]');
      moveCard(input.closest('.mero-kanban-card'), [...lanes].find(lane => lane.dataset.lane === input.value));
    }
  });
  let draggedCard;
  document.addEventListener('dragstart', event => {
    const card = event.target.closest('.mero-kanban-card[draggable=true]');
    if (!card) return;
    draggedCard = card;
    event.dataTransfer.setData('text/plain', card.querySelector('strong').textContent);
    event.dataTransfer.effectAllowed = 'move';
    card.classList.add('is-dragging');
  });
  document.addEventListener('dragover', event => {
    const lane = event.target.closest('[data-lane]');
    if (lane && draggedCard && lane.closest('[data-mero-kanban]') === draggedCard.closest('[data-mero-kanban]')) event.preventDefault();
  });
  document.addEventListener('drop', event => {
    const lane = event.target.closest('[data-lane]');
    if (!lane || !draggedCard || lane.closest('[data-mero-kanban]') !== draggedCard.closest('[data-mero-kanban]')) return;
    event.preventDefault();
    moveCard(draggedCard,lane);
  });
  function releaseDrag() {
    draggedCard?.classList.remove('is-dragging');
    draggedCard = null;
  }
  document.addEventListener('dragend', releaseDrag);
  document.addEventListener('htmx:before:cleanup', event => {
    if (draggedCard && event.target.contains(draggedCard)) releaseDrag();
  });
  function positionCard(card, panel) {
    const bounds = card.querySelector('.mero-hover-trigger').getBoundingClientRect();
    const width = panel.offsetWidth;
    const height = panel.offsetHeight;
    const viewportWidth = document.documentElement.clientWidth;
    const viewportHeight = document.documentElement.clientHeight;
    const left = Math.max(8, Math.min(bounds.left+(bounds.width-width)/2, viewportWidth-width-8));
    const above = bounds.bottom+height > viewportHeight-8 && bounds.top >= height+8;
    const top = Math.max(8, Math.min(above ? bounds.top-height : bounds.bottom, viewportHeight-height-8));
    const fixed = typeof panel.showPopover === 'function';
    const origin = fixed ? {left:0, top:0} : card.getBoundingClientRect();
    panel.style.left = `${left-origin.left}px`;
    panel.style.top = `${top-origin.top}px`;
  }
  function positionOpenCards() {
    document.querySelectorAll('.mero-hover-content:not([hidden])').forEach(panel => {
      const card = panel.closest('[data-mero-hover-card]');
      const bounds = card.getBoundingClientRect();
      if (!panel.contains(document.activeElement) && (bounds.bottom <= 0 || bounds.top >= document.documentElement.clientHeight)) {
        setCardOpen(card,false);
      } else {
        positionCard(card,panel);
      }
    });
  }
  window.addEventListener('resize', positionOpenCards);
  document.addEventListener('scroll', positionOpenCards, {capture:true, passive:true});
  function setCardOpen(card, open) {
    const trigger = card.querySelector('.mero-hover-trigger');
    const panel = card.querySelector('.mero-hover-content');
    trigger.setAttribute('aria-expanded', String(open));
    if (open) {
      panel.hidden = false;
      if (panel.showPopover && !panel.matches(':popover-open')) panel.showPopover({source:trigger});
      positionCard(card,panel);
    } else {
      panel.hidePopover?.();
      panel.hidden = true;
      delete card.dataset.pinned;
    }
  }
  document.addEventListener('pointerover', event => {
    if (event.pointerType !== 'mouse') return;
    const card = event.target.closest('[data-mero-hover-card]');
    if (card && !card.contains(event.relatedTarget)) setCardOpen(card,true);
  });
  document.addEventListener('pointerout', event => {
    if (event.pointerType !== 'mouse') return;
    const card = event.target.closest('[data-mero-hover-card]');
    if (card && !card.dataset.pinned && !card.contains(event.relatedTarget) && !card.contains(document.activeElement)) setCardOpen(card,false);
  });
  document.addEventListener('focusin', event => {
    const card = event.target.closest('[data-mero-hover-card]');
    if (card) setCardOpen(card,true);
  });
  document.addEventListener('focusout', event => {
    const card = event.target.closest('[data-mero-hover-card]');
    if (card && !card.contains(event.relatedTarget)) setCardOpen(card,false);
  });
  document.addEventListener('keydown', event => {
    if (event.key !== 'Escape') return;
    const card = event.target.closest('[data-mero-hover-card]') || [...document.querySelectorAll('[data-mero-hover-card]:hover')].pop();
    if (card && !card.querySelector('.mero-hover-content').hidden) {
      if (card.contains(document.activeElement)) card.querySelector('.mero-hover-trigger').focus();
      setCardOpen(card,false);
      event.preventDefault();
    }
  });
  function markTocLink(toc,index) {
    toc.querySelectorAll('[data-toc-link]').forEach(link => {
      if (link.dataset.tocLink === index) link.setAttribute('aria-current','location');
      else link.removeAttribute('aria-current');
    });
  }
  document.addEventListener('scroll', event => {
    const scroller = event.target;
    if (!scroller.matches?.('.mero-toc-scroll')) return;
    const top = scroller.getBoundingClientRect().top + 4;
    const sections = [...scroller.querySelectorAll('[data-toc-section]')];
    const current = sections.filter(section => section.getBoundingClientRect().top <= top).at(-1) || sections[0];
    if (current) markTocLink(scroller.closest('[data-mero-toc]'),current.dataset.tocSection);
  },true);
  document.addEventListener('click', event => {
    const el = event.target;
    if (el.closest('[data-grid-clear]')) {
      const grid = el.closest(gridSelector);
      grid.querySelectorAll(rowSelector).forEach(box => {box.checked=false;});
      updateSelection(grid);
      grid.querySelector('[data-grid-all]').focus();
    }
    const trigger = el.closest('.mero-hover-trigger');
    if (trigger) {
      const card = trigger.closest('[data-mero-hover-card]');
      const open = !card.dataset.pinned;
      if (open) card.dataset.pinned='true';
      setCardOpen(card,open);
    }
    const file = el.closest('[data-file-preview]');
    if (file) {
      const tree = file.closest('.mero-file-tree');
      tree.querySelectorAll('[aria-current]').forEach(item => item.removeAttribute('aria-current'));
      file.setAttribute('aria-current','true');
      tree.querySelector('output').value = file.dataset.filePreview;
    }
    const pin = el.closest('[data-place]');
    if (pin) {
      const map = pin.closest('[data-mero-place-map]');
      map.querySelectorAll('[data-place]').forEach(item => item.setAttribute('aria-pressed', String(item===pin)));
      map.querySelectorAll('[data-place-detail]').forEach(detail => {
        detail.hidden = detail.dataset.placeDetail !== pin.dataset.place;
        if (!detail.hidden) map.querySelector('output').value = [...detail.children].map(part=>part.textContent).join(', ');
      });
    }
    const link = el.closest('[data-toc-link]');
    if (link) {
      const toc = link.closest('[data-mero-toc]');
      const scroll = toc.querySelector('.mero-toc-scroll');
      const section = [...scroll.children].find(item => item.dataset.tocSection===link.dataset.tocLink);
      if (!section) return;
      scroll.scrollTop += section.getBoundingClientRect().top - scroll.getBoundingClientRect().top;
      markTocLink(toc,link.dataset.tocLink);
      section.querySelector('h2').focus({preventScroll:true});
    }
  });
})();
