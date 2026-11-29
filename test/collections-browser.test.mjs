import { browserConfig } from "../scripts/browser-config.mjs";
import test from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../server.mjs';

const playwright = await import(browserConfig.playwrightModule || 'playwright').catch(error => {
  if (error.code === 'ERR_MODULE_NOT_FOUND' && !browserConfig.playwrightModule) return null;
  throw error;
});

test('grid selection excludes disabled controls and row focus accepts opaque IDs',
  {skip: !playwright && 'Install Playwright to run the browser regression'}, async t => {
    const engine = browserConfig.engine || 'chromium';
    const browser = await playwright[engine].launch({executablePath:engine === 'chromium' ? browserConfig.chromeExecutable : undefined});
    t.after(() => browser.close());
    const page = await browser.newPage();
    await page.setContent(`<form data-mero-grid>
      <input type="checkbox" data-grid-all aria-label="Select all">
      <input type="checkbox" name="row" value="enabled" aria-label="Enabled">
      <input type="checkbox" name="row" value="other" aria-label="Other">
      <input type="checkbox" name="row" value="disabled" disabled aria-label="Disabled">
      <fieldset disabled><input type="checkbox" name="row" value="fieldset" checked aria-label="Disabled fieldset"></fieldset>
      <div data-grid-bar hidden><span data-grid-count></span><button type="button" data-grid-clear>Clear</button></div>
      <button type="button" data-grid-add>Add</button>
      <button type="button" data-grid-actions>Actions</button>
    </form>`);
    await page.addScriptTag({path: 'ui/mero-collections.js'});
    const all = page.getByRole('checkbox', {name:'Select all', exact:true});
    const count = page.locator('[data-grid-count]');
    assert.equal(await count.textContent(), '0 selected');
    await page.getByRole('checkbox', {name:'Enabled', exact:true}).check();
    assert.equal(await all.evaluate(el => el.indeterminate), true);
    await all.check();
    assert.equal(await count.textContent(), '2 selected');
    assert.deepEqual(await page.locator('form').evaluate(el => new FormData(el).getAll('row')), ['enabled', 'other']);
    assert.equal(await page.getByRole('checkbox', {name:'Disabled', exact:true}).isChecked(), false);
    assert.equal(await all.evaluate(el => el.indeterminate), false);
    await page.getByRole('button', {name:'Clear', exact:true}).click();
    assert.equal(await count.textContent(), '0 selected');
    assert.equal(await page.locator('[data-grid-bar]').isHidden(), true);
    assert.equal(await page.getByRole('checkbox', {name:'Disabled fieldset', exact:true}).isChecked(), true);
    await page.locator('input[name=row]').evaluateAll(boxes => boxes.forEach(box => { box.disabled = true; }));
    await all.click();
    assert.equal(await all.isChecked(), false);
    assert.equal(await count.textContent(), '0 selected');
    for (const id of ['42', 'a10f246e-763f-4c08-9315-fc1282dc0528', 'asset"[west]\\rack', 'asset\nwest', 'asset\rwest', 'asset\u2028west']) {
      for (const action of ['edit', 'delete']) {
        await page.getByRole('button', {name:'Add', exact:true}).focus();
        await page.locator('form').evaluate((grid, {id, action}) => {
          grid.querySelector('[data-grid-actions]').dataset.gridActions = id;
          grid.dataset.meroGridFocus = `${action}-${id}`;
          grid.dispatchEvent(new CustomEvent('htmx:after:settle', {bubbles:true}));
        }, {id, action});
        assert.equal(await page.locator('[data-grid-actions]').evaluate(el => el === document.activeElement), true);
        assert.equal(await page.locator('form').evaluate(grid => grid.hasAttribute('data-mero-grid-focus')), false);
      }
    }
    await page.locator('form').evaluate(grid => {
      const actions = grid.querySelector('[data-grid-actions]');
      actions.dataset.gridActions = '42';
      actions.disabled = true;
      grid.dataset.meroGridFocus = 'edit-42';
      grid.dispatchEvent(new CustomEvent('htmx:after:settle', {bubbles:true}));
    });
    assert.equal(await page.getByRole('button', {name:'Add', exact:true}).evaluate(el => el === document.activeElement), true);
    assert.equal(await page.locator('form').evaluate(grid => grid.hasAttribute('data-mero-grid-focus')), false);
  });

test('grid focus and stale-response protection support application-defined contracts',
  {skip: !playwright && 'Install Playwright to run the browser regression'}, async t => {
    const engine = browserConfig.engine || 'chromium';
    const browser = await playwright[engine].launch({executablePath:engine === 'chromium' ? browserConfig.chromeExecutable : undefined});
    t.after(() => browser.close());
    const page = await browser.newPage();
    await page.setContent(`<section data-mero-grid data-mero-grid-revision="7" data-mero-grid-revision-header=" Assets-Revision " data-inventory-revision="100">
      <input name="q"><input name="asset-search" data-mero-grid-focus-key="search">
      <button type="button" data-mero-grid-focus-key="sort-price">Price</button>
      <fieldset disabled><button type="button" data-mero-grid-focus-key="disabled-key">Locked</button></fieldset>
      <button type="button" data-mero-focus-fallback>Fallback</button>
      <button type="button" data-grid-add>Add</button>
    </section>
    <section data-mero-grid data-mero-grid-revision="" data-inventory-revision="7">
      <button type="button" data-mero-grid-focus-key="sort-price">Other price</button>
      <button type="button" data-grid-add>Other add</button>
    </section>
    <section data-mero-grid data-mero-grid-revision="0" data-inventory-revision="100"></section>
    <section data-mero-grid data-mero-grid-revision="7" data-mero-grid-revision-header="Bad Header"></section>`);
    await page.addScriptTag({path:'ui/mero-collections.js'});
    const first = page.locator('section').nth(0);
    const legacy = page.locator('section').nth(1);
    const zero = page.locator('section').nth(2);
    const invalidHeader = page.locator('section').nth(3);

    for (const key of ['search', 'sort-price']) {
      await first.evaluate((grid, key) => {
        grid.dataset.meroGridFocus = key;
        grid.dispatchEvent(new CustomEvent('htmx:after:settle', {bubbles:true}));
      }, key);
      assert.equal(await first.locator(`[data-mero-grid-focus-key="${key}"]`).evaluate(el => el === document.activeElement), true);
      assert.equal(await first.evaluate(grid => grid.hasAttribute('data-mero-grid-focus')), false);
    }
    // Disabled explicit key skips legacy selector and falls back to data-mero-focus-fallback.
    await first.evaluate(grid => {
      grid.querySelector('[data-mero-grid-focus-key="search"]').disabled = true;
      grid.dataset.meroGridFocus = 'search';
      grid.dispatchEvent(new CustomEvent('htmx:after:settle', {bubbles:true}));
    });
    assert.equal(await first.locator('[data-mero-focus-fallback]').evaluate(el => el === document.activeElement), true);
    assert.equal(await first.evaluate(grid => grid.hasAttribute('data-mero-grid-focus')), false);
    // Disabled control inside disabled fieldset and missing application keys clear attribute and use fallback chain.
    for (const key of ['disabled-key', 'deleted-row-42']) {
      await first.locator('[data-mero-grid-focus-key="sort-price"]').focus();
      await first.evaluate((grid, key) => {
        grid.dataset.meroGridFocus = key;
        grid.dispatchEvent(new CustomEvent('htmx:after:settle', {bubbles:true}));
      }, key);
      assert.equal(await first.locator('[data-mero-focus-fallback]').evaluate(el => el === document.activeElement), true);
      assert.equal(await first.evaluate(grid => grid.hasAttribute('data-mero-grid-focus')), false);
    }
    // Without data-mero-focus-fallback, missing application key falls back to data-grid-add.
    await legacy.evaluate(grid => {
      grid.dataset.meroGridFocus = 'deleted-row-99';
      grid.dispatchEvent(new CustomEvent('htmx:after:settle', {bubbles:true}));
    });
    assert.equal(await legacy.locator('[data-grid-add]').evaluate(el => el === document.activeElement), true);
    assert.equal(await legacy.evaluate(grid => grid.hasAttribute('data-mero-grid-focus')), false);

    const dispatchSwap = (locator, headers, status) => locator.evaluate((grid, {headers, status}) => {
      return grid.dispatchEvent(new CustomEvent('htmx:before:swap', {
        bubbles:true, cancelable:true,
        detail:{ctx:{target:grid, response:{status, headers:new Headers(headers)}}},
      }));
    }, {headers, status});

    for (const [headers, status, allowed] of [
      [{'Assets-Revision':'6'}, 200, false],
      [{'Assets-Revision':'7'}, 200, true],
      [{'Assets-Revision':'8'}, 200, true],
      [{'Assets-Revision':''}, 200, true],
      [{'Assets-Revision':'   '}, 200, true],
      [{'Assets-Revision':'unknown'}, 200, true],
      [{'Inventory-Revision':'1'}, 200, true],
      [{}, 200, true], [{}, 409, true], [{}, 422, true], [{}, 500, false],
    ]) {
      assert.equal(await dispatchSwap(first, headers, status), allowed, JSON.stringify({headers, status}));
    }
    // Blank data-mero-grid-revision falls back to legacy data-inventory-revision and Inventory-Revision.
    assert.equal(await dispatchSwap(legacy, {'Inventory-Revision':'6'}, 200), false);
    assert.equal(await dispatchSwap(legacy, {'Inventory-Revision':'7'}, 200), true);
    // Numeric zero takes precedence over legacy data-inventory-revision.
    assert.equal(await dispatchSwap(zero, {'Inventory-Revision':'1'}, 200), true);
    assert.equal(await dispatchSwap(zero, {'Inventory-Revision':'-1'}, 200), false);
    // Malformed revision header name does not throw or bypass error-swap blocking.
    assert.equal(await dispatchSwap(invalidHeader, {}, 200), true);
    assert.equal(await dispatchSwap(invalidHeader, {}, 500), false);
  });

test('in-place htmx grid swaps advance revision only when the grid itself swaps',
  {skip: !playwright && 'Install Playwright to run the browser regression'}, async t => {
    const {readFile} = await import('node:fs/promises');
    const engine = browserConfig.engine || 'chromium';
    const browser = await playwright[engine].launch({executablePath:engine === 'chromium' ? browserConfig.chromeExecutable : undefined});
    t.after(() => browser.close());
    const page = await browser.newPage();
    page.setDefaultTimeout(5000);
    const origin = 'http://grid-revision.test';
    const htmxJs = await readFile(new URL('../public/vendor/htmx.min.js', import.meta.url));
    const collectionsJs = await readFile(new URL('../ui/mero-collections.js', import.meta.url));
    await page.route(origin + '/**', async route => {
      const path = new URL(route.request().url()).pathname;
      if (path === '/') {
        return route.fulfill({
          contentType: 'text/html',
          body: `<!doctype html><html><head><script src="/htmx.min.js"></script><script defer src="/mero-collections.js"></script></head><body>
            <output id="side-status">Idle</output>
            <section id="assets-grid" data-mero-grid data-mero-grid-revision="7" data-mero-grid-revision-header="Assets-Revision">
              <p id="assets-row" class="v7" data-body>Revision 7</p>
              <button type="button" id="noop" hx-get="/noop" hx-target="closest [data-mero-grid]" hx-swap="none settle:0">No-op</button>
              <button type="button" id="oob" hx-get="/oob" hx-target="closest [data-mero-grid]" hx-swap="innerHTML">OOB only</button>
              <button type="button" id="rev8" hx-get="/rev8" hx-target="closest [data-mero-grid]" hx-swap="innerHTML">Load 8</button>
            </section>
            <section id="secondary-grid" data-mero-grid data-mero-grid-revision="3" data-mero-grid-revision-header="Assets-Revision">
              <p data-body>Secondary 3</p>
            </section>
            <button type="button" id="settle10" hx-get="/settle10" hx-target="#assets-grid" hx-swap="innerHTML settle:250ms">Settle 10</button>
            <button type="button" id="stale9" hx-get="/stale9" hx-target="#assets-grid" hx-swap="innerHTML settle:0">Stale 9</button>
            <button type="button" id="swap12" hx-get="/swap12" hx-target="#assets-grid" hx-swap="innerHTML swap:250ms">Swap 12</button>
            <button type="button" id="stale11" hx-get="/stale11" hx-target="#assets-grid" hx-swap="innerHTML settle:0">Stale 11</button>
            <button type="button" id="swap14" hx-get="/swap14" hx-target="#assets-grid" hx-swap="innerHTML swap:250ms">Swap 14</button>
            <button type="button" id="stale15" hx-get="/stale15" hx-target="#assets-grid" hx-swap="innerHTML settle:0">Stale 15</button>
            <button type="button" id="outer18" hx-get="/outer18" hx-target="#assets-grid" hx-swap="outerHTML swap:250ms">Outer 18</button>
            <button type="button" id="swap21" hx-get="/swap21" hx-target="#assets-grid" hx-swap="innerHTML swap:250ms">Swap 21</button>
            <button type="button" id="append22" hx-get="/append22" hx-target="#assets-grid" hx-swap="beforeend settle:0">Append 22</button>
            <button type="button" id="append23" hx-get="/append23" hx-target="#assets-grid" hx-swap="beforeend settle:0">Append 23</button>
            <button type="button" id="swap24" hx-get="/swap24" hx-target="#assets-grid" hx-swap="innerHTML swap:250ms">Swap 24</button>
            <button type="button" id="bad25" hx-get="/bad25" hx-target="#assets-grid" hx-swap="outerSync settle:0">Bad 25</button>
            <button type="button" id="outer26" hx-get="/outer26" hx-target="#assets-grid" hx-swap="outerHTML swap:120ms settle:250ms">Outer 26</button>
            <button type="button" id="rev27" hx-get="/rev27" hx-target="#assets-grid" hx-swap="innerHTML settle:0">Rev 27</button>
            <button type="button" id="rev28" hx-get="/rev28" hx-target="#assets-grid" hx-swap="innerHTML settle:0">Rev 28</button>
            <section id="legacy-grid" data-mero-grid data-inventory-revision="7">
              <p data-body>Legacy 7</p>
              <button type="button" id="legacy8" hx-get="/legacy8" hx-target="closest [data-mero-grid]" hx-swap="innerHTML">Legacy 8</button>
            </section>
          </body></html>`,
        });
      }
      if (path === '/htmx.min.js') return route.fulfill({contentType:'application/javascript', body:htmxJs});
      if (path === '/mero-collections.js') return route.fulfill({contentType:'application/javascript', body:collectionsJs});
      if (path === '/noop') {
        return route.fulfill({
          contentType:'text/html', headers:{'Assets-Revision':'9'},
          body:'<p data-body>Should not render</p>',
        });
      }
      if (path === '/oob') {
        return route.fulfill({
          contentType:'text/html', headers:{'Assets-Revision':'9'},
          body:'<output id="side-status" hx-swap-oob="innerHTML">OOB saved</output><section id="secondary-grid" hx-swap-oob="innerHTML"><p data-body>Secondary OOB</p></section>',
        });
      }
      if (path === '/rev8') {
        return route.fulfill({
          contentType:'text/html', headers:{'Assets-Revision':'8'},
          body:'<p id="assets-row" class="v8" data-body>Revision 8</p><button type="button" id="stale7" hx-get="/stale7" hx-target="closest [data-mero-grid]" hx-swap="innerHTML">Stale 7</button>',
        });
      }
      if (path === '/stale7') {
        return route.fulfill({
          contentType:'text/html', headers:{'Assets-Revision':'7'},
          body:'<p data-body>Stale 7</p>',
        });
      }
      if (path === '/settle10') {
        return route.fulfill({
          contentType:'text/html', headers:{'Assets-Revision':'10'},
          body:'<p id="assets-row" class="v10" data-body>Revision 10</p>',
        });
      }
      if (path === '/stale9') {
        return route.fulfill({
          contentType:'text/html', headers:{'Assets-Revision':'9'},
          body:'<p id="assets-row" class="v9" data-body>Stale 9</p>',
        });
      }
      if (path === '/swap12') {
        return route.fulfill({
          contentType:'text/html', headers:{'Assets-Revision':'12'},
          body:'<p id="assets-row" class="v12" data-body>Revision 12</p><button type="button" id="rev16-inner" hx-get="/rev16" hx-target="closest [data-mero-grid]" hx-swap="innerHTML settle:0">Rev 16 inner</button>',
        });
      }
      if (path === '/stale11') {
        return route.fulfill({
          contentType:'text/html', headers:{'Assets-Revision':'11'},
          body:'<p id="assets-row" class="v11" data-body>Stale 11</p>',
        });
      }
      if (path === '/swap14') {
        return route.fulfill({
          contentType:'text/html', headers:{'Assets-Revision':'14'},
          body:'<p id="assets-row" class="v14" data-body>Revision 14</p>',
        });
      }
      if (path === '/rev16') {
        return route.fulfill({
          contentType:'text/html', headers:{'Assets-Revision':'16'},
          body:'<p id="assets-row" class="v16" data-body>Revision 16</p><button type="button" id="rev20-inner" hx-get="/rev20" hx-target="closest [data-mero-grid]" hx-swap="innerHTML settle:0">Rev 20</button>',
        });
      }
      if (path === '/stale15') {
        return route.fulfill({
          contentType:'text/html', headers:{'Assets-Revision':'15'},
          body:'<p id="assets-row" class="v15" data-body>Stale 15</p>',
        });
      }
      if (path === '/outer18') {
        return route.fulfill({
          contentType:'text/html', headers:{'Assets-Revision':'18'},
          body:'<section id="assets-grid" data-mero-grid data-mero-grid-revision="18" data-mero-grid-revision-header="Assets-Revision"><p data-body>Outer 18</p></section>',
        });
      }
      if (path === '/rev20') {
        return route.fulfill({
          contentType:'text/html', headers:{'Assets-Revision':'20'},
          body:'<p data-body>Revision 20</p>',
        });
      }
      if (path === '/swap21') {
        return route.fulfill({
          contentType:'text/html', headers:{'Assets-Revision':'21'},
          body:'<p data-body>Base 21</p>',
        });
      }
      if (path === '/append22') {
        return route.fulfill({
          contentType:'text/html', headers:{'Assets-Revision':'22'},
          body:'<p data-row="22">Row 22</p>',
        });
      }
      if (path === '/append23') {
        return route.fulfill({
          contentType:'text/html', headers:{'Assets-Revision':'23'},
          body:'<p data-row="23">Row 23</p>',
        });
      }
      if (path === '/swap24') {
        return route.fulfill({
          contentType:'text/html', headers:{'Assets-Revision':'24'},
          body:'<p id="assets-row" class="v24" data-body>Base 24</p>',
        });
      }
      if (path === '/bad25') {
        return route.fulfill({
          contentType:'text/html', headers:{'Assets-Revision':'25'},
          body:'plain text without wrapper element',
        });
      }
      if (path === '/outer26') {
        return route.fulfill({
          contentType:'text/html', headers:{'Assets-Revision':'26'},
          body:'<section id="assets-grid" class="v26" data-mero-grid data-mero-grid-revision="26" data-mero-grid-revision-header="Assets-Revision"><p id="assets-row" class="v26" data-body>Outer 26</p></section>',
        });
      }
      if (path === '/rev27') {
        return route.fulfill({
          contentType:'text/html', headers:{'Assets-Revision':'27'},
          body:'<p data-body>Revision 27</p>',
        });
      }
      if (path === '/rev28') {
        return route.fulfill({
          contentType:'text/html', headers:{'Assets-Revision':'28'},
          body:'<p data-body>Revision 28</p>',
        });
      }
      if (path === '/legacy8') {
        return route.fulfill({
          contentType:'text/html', headers:{'Inventory-Revision':'8'},
          body:'<p data-body>Legacy 8</p><button type="button" id="legacy7" hx-get="/legacy7" hx-target="closest [data-mero-grid]" hx-swap="innerHTML">Legacy 7</button>',
        });
      }
      if (path === '/legacy7') {
        return route.fulfill({
          contentType:'text/html', headers:{'Inventory-Revision':'7'},
          body:'<p data-body>Stale legacy 7</p>',
        });
      }
      return route.abort();
    });

    await page.goto(origin + '/');
    const grid = page.locator('#assets-grid');
    const secondary = page.locator('#secondary-grid');
    const legacy = page.locator('#legacy-grid');
    const clickAndFinish = async selector => {
      const done = page.evaluate(() => new Promise(resolve => document.addEventListener('htmx:finally:request', () => resolve(), {once: true})));
      await page.locator(selector).click();
      await done;
    };

    // Modifier-bearing none swap leaves grid content and revision untouched.
    await clickAndFinish('#noop');
    assert.equal(await grid.getAttribute('data-mero-grid-revision'), '7');
    assert.equal(await grid.locator('[data-body]').textContent(), 'Revision 7');

    // Modifier-only swap spec inherits htmx.config.defaultSwap ('none') and leaves revision untouched.
    await page.evaluate(() => {
      window.htmx.config.defaultSwap = 'none';
      document.getElementById('noop').setAttribute('hx-swap', 'show:none');
    });
    await clickAndFinish('#noop');
    assert.equal(await grid.getAttribute('data-mero-grid-revision'), '7');
    assert.equal(await grid.locator('[data-body]').textContent(), 'Revision 7');
    await page.evaluate(() => { window.htmx.config.defaultSwap = 'innerHTML'; });

    // OOB-only response updates OOB targets without bumping primary or secondary grid revisions.
    await clickAndFinish('#oob');
    assert.equal(await page.locator('#side-status').textContent(), 'OOB saved');
    assert.equal(await secondary.locator('[data-body]').textContent(), 'Secondary OOB');
    assert.equal(await secondary.getAttribute('data-mero-grid-revision'), '3');
    assert.equal(await grid.getAttribute('data-mero-grid-revision'), '7');
    assert.equal(await grid.locator('[data-body]').textContent(), 'Revision 7');

    // A real revision 8 innerHTML swap is therefore still accepted and advances the revision to 8.
    await clickAndFinish('#rev8');
    assert.equal(await grid.locator('[data-body]').textContent(), 'Revision 8');
    assert.equal(await grid.getAttribute('data-mero-grid-revision'), '8');

    // A subsequent stale revision 7 response is rejected and leaves revision 8 rendered.
    await clickAndFinish('#stale7');
    assert.equal(await grid.getAttribute('data-mero-grid-revision'), '8');
    assert.equal(await grid.locator('[data-body]').textContent(), 'Revision 8');

    // Overlapping lower-revision swap arriving during rev 10's settle window is rejected.
    const settleFinished = page.evaluate(() => new Promise(resolve => {
      document.addEventListener('htmx:finally:request', event => {
        if (event.target.id === 'settle10') resolve();
      });
    }));
    await page.locator('#settle10').click();
    await page.waitForFunction(() => document.getElementById('assets-grid').classList.contains('htmx-settling'));
    assert.equal(await grid.getAttribute('data-mero-grid-revision'), '10');
    const stale9Done = page.evaluate(() => new Promise(resolve => {
      document.addEventListener('htmx:finally:request', event => {
        if (event.target.id === 'stale9') resolve();
      });
    }));
    await page.locator('#stale9').click();
    await stale9Done;
    await settleFinished;
    assert.equal(await grid.getAttribute('data-mero-grid-revision'), '10');
    assert.equal(await grid.locator('[data-body]').textContent(), 'Revision 10');

    // Overlapping lower-revision swap arriving during rev 12's swap delay is rejected.
    const swap12Finished = page.evaluate(() => new Promise(resolve => {
      document.addEventListener('htmx:finally:request', event => {
        if (event.target.id === 'swap12') resolve();
      });
    }));
    await page.locator('#swap12').click();
    await page.waitForFunction(() => document.getElementById('assets-grid').classList.contains('htmx-swapping'));
    const stale11Done = page.evaluate(() => new Promise(resolve => {
      document.addEventListener('htmx:finally:request', event => {
        if (event.target.id === 'stale11') resolve();
      });
    }));
    await page.locator('#stale11').click();
    await stale11Done;
    await swap12Finished;
    assert.equal(await grid.getAttribute('data-mero-grid-revision'), '12');
    assert.equal(await grid.locator('[data-body]').textContent(), 'Revision 12');

    // Delayed older swap (rev 14, swap:250ms) cannot overwrite a newer swap (rev 16 triggered inside the grid, no delay); stale rev 15 is rejected while rev 16 waits.
    const swap14Finished = page.evaluate(() => new Promise(resolve => {
      document.addEventListener('htmx:finally:request', event => {
        if (event.target.id === 'swap14') resolve();
      });
    }));
    const rev16Finished = page.evaluate(() => new Promise(resolve => {
      document.addEventListener('htmx:after:swap', event => {
        if (event.detail.ctx.response?.headers.get('Assets-Revision') === '16') resolve();
      });
    }));
    await page.locator('#swap14').click();
    await page.waitForFunction(() => document.getElementById('assets-grid').classList.contains('htmx-swapping'));
    const rev16Received = page.waitForResponse(origin + '/rev16');
    await page.locator('#rev16-inner').click();
    await rev16Received;
    const stale15Done = page.evaluate(() => new Promise(resolve => {
      document.addEventListener('htmx:finally:request', event => {
        if (event.target.id === 'stale15') resolve();
      });
    }));
    await page.locator('#stale15').click();
    await stale15Done;
    await swap14Finished;
    await rev16Finished;
    assert.equal(await grid.getAttribute('data-mero-grid-revision'), '16');
    assert.equal(await grid.locator('[data-body]').textContent(), 'Revision 16');

    // Queued innerHTML swap replays against the live replacement grid after a delayed outerHTML swap.
    const outer18Finished = page.evaluate(() => new Promise(resolve => {
      document.addEventListener('htmx:finally:request', event => {
        if (event.target.id === 'outer18') resolve();
      });
    }));
    const rev20Swapped = page.evaluate(() => new Promise(resolve => {
      document.addEventListener('htmx:after:swap', event => {
        if (event.detail.ctx.response?.headers.get('Assets-Revision') === '20') resolve();
      });
    }));
    await page.locator('#outer18').click();
    await page.waitForFunction(() => document.getElementById('assets-grid').classList.contains('htmx-swapping'));
    const rev20Received = page.waitForResponse(origin + '/rev20');
    await page.locator('#rev20-inner').click();
    await rev20Received;
    await outer18Finished;
    await rev20Swapped;
    assert.equal(await grid.getAttribute('data-mero-grid-revision'), '20');
    assert.equal(await grid.locator('[data-body]').textContent(), 'Revision 20');

    // Queued incremental beforeend swaps run in revision order without discarding earlier rows.
    const swap21Finished = page.evaluate(() => new Promise(resolve => {
      document.addEventListener('htmx:finally:request', event => {
        if (event.target.id === 'swap21') resolve();
      });
    }));
    const append22Finished = page.evaluate(() => new Promise(resolve => {
      document.addEventListener('htmx:finally:request', event => {
        if (event.target.id === 'append22') resolve();
      });
    }));
    const append23Finished = page.evaluate(() => new Promise(resolve => {
      document.addEventListener('htmx:finally:request', event => {
        if (event.target.id === 'append23') resolve();
      });
    }));
    await page.locator('#swap21').click();
    await page.waitForFunction(() => document.getElementById('assets-grid').classList.contains('htmx-swapping'));
    const append22Received = page.waitForResponse(origin + '/append22');
    await page.locator('#append22').click();
    await append22Received;
    const append23Received = page.waitForResponse(origin + '/append23');
    await page.locator('#append23').click();
    await append23Received;
    await Promise.all([swap21Finished, append22Finished, append23Finished]);
    assert.equal(await grid.getAttribute('data-mero-grid-revision'), '23');
    assert.equal(await grid.locator('[data-body]').textContent(), 'Base 21');
    assert.equal(await grid.locator('[data-row="22"]').textContent(), 'Row 22');
    assert.equal(await grid.locator('[data-row="23"]').textContent(), 'Row 23');

    // Failed queued replay emits htmx:error before finally:request without unhandled rejections.
    const pageErrors = [];
    page.on('pageerror', error => pageErrors.push(error));
    const bad25Events = page.evaluate(() => new Promise(resolve => {
      const seen = [];
      document.addEventListener('htmx:error', event => {
        if (event.detail.ctx.response?.headers.get('Assets-Revision') === '25') seen.push(['error', event.detail.ctx.status]);
      });
      document.addEventListener('htmx:finally:request', event => {
        if (event.target.id === 'bad25') {
          seen.push(['finally', event.detail.ctx.status]);
          resolve(seen);
        }
      });
    }));
    await page.locator('#swap24').click();
    await page.waitForFunction(() => document.getElementById('assets-grid').classList.contains('htmx-swapping'));
    const bad25Received = page.waitForResponse(origin + '/bad25');
    await page.locator('#bad25').click();
    await bad25Received;
    const events = await bad25Events;
    assert.equal(events.length, 2);
    assert.equal(events[0][0], 'error');
    assert.match(String(events[0][1]), /^error:/);
    assert.equal(events[1][0], 'finally');
    assert.match(String(events[1][1]), /^error:/);
    assert.deepEqual(pageErrors, []);
    assert.equal(await grid.getAttribute('data-mero-grid-revision'), '24');

    // During an outerHTML swap's settle window, a newer swap on the replacement grid supersedes older queued swaps instead of being overwritten.
    const outer26Finished = page.evaluate(() => new Promise(resolve => {
      document.addEventListener('htmx:finally:request', event => {
        if (event.target.id === 'outer26') resolve();
      });
    }));
    const rev27Finished = page.evaluate(() => new Promise(resolve => {
      document.addEventListener('htmx:finally:request', event => {
        if (event.target.id === 'rev27') resolve();
      });
    }));
    const rev28Finished = page.evaluate(() => new Promise(resolve => {
      document.addEventListener('htmx:finally:request', event => {
        if (event.target.id === 'rev28') resolve();
      });
    }));
    await page.locator('#outer26').click();
    await page.waitForFunction(() => document.getElementById('assets-grid').classList.contains('htmx-swapping'));
    const rev27Received = page.waitForResponse(origin + '/rev27');
    await page.locator('#rev27').click();
    await rev27Received;
    await page.waitForFunction(() => document.getElementById('assets-grid').classList.contains('htmx-settling'));
    const rev28Received = page.waitForResponse(origin + '/rev28');
    await page.locator('#rev28').click();
    await rev28Received;
    await Promise.all([outer26Finished, rev27Finished, rev28Finished]);
    assert.equal(await grid.getAttribute('data-mero-grid-revision'), '28');
    assert.equal(await grid.locator('[data-body]').textContent(), 'Revision 28');

    // Legacy data-inventory-revision grid advances on real innerHTML swap and rejects stale responses.
    await clickAndFinish('#legacy8');
    assert.equal(await legacy.locator('[data-body]').textContent(), 'Legacy 8');
    assert.equal(await legacy.getAttribute('data-inventory-revision'), '8');
    await clickAndFinish('#legacy7');
    assert.equal(await legacy.getAttribute('data-inventory-revision'), '8');
    assert.equal(await legacy.locator('[data-body]').textContent(), 'Legacy 8');
  });

test('collection interactions preserve drafts, keyboard focus and access to popover actions',
  {skip: !playwright && 'Install Playwright to run the browser regression'}, async t => {
    const server = createApp();
    await new Promise(resolve => server.listen(0,'127.0.0.1',resolve));
    t.after(() => new Promise(resolve => server.close(resolve)));
    const base = 'http://127.0.0.1:'+server.address().port;
    const engine = browserConfig.engine || 'chromium';
    const browser = await playwright[engine].launch({executablePath:engine === 'chromium' ? browserConfig.chromeExecutable : undefined});
    t.after(() => browser.close());
    const page = await browser.newPage({viewport:{width:320,height:790}});
    page.setDefaultTimeout(5000);

    async function open(slug, endpoint) {
      const loaded = page.waitForResponse(response => new URL(response.url()).pathname === endpoint);
      await page.goto(base+'/preview/'+slug);
      await loaded;
      await page.locator('[hx-trigger="load"] .htmx-settling').waitFor({state:'detached'});
    }
    const focused = selector => page.waitForFunction(selector => document.activeElement?.matches(selector),selector);

    await open('data-grid','/demo/collections/grid');
    const header = name => page.getByRole('columnheader',{name,exact:true});
    assert.equal(await header('Product').getAttribute('aria-sort'),'ascending');
    await page.getByRole('checkbox',{name:'Select Halo Pendant',exact:true}).check();
    const sorted = page.waitForRequest(req => new URL(req.url()).pathname === '/demo/collections/grid');
    await page.getByRole('link',{name:'Product'}).focus();
    await page.keyboard.press('Enter');
    const sortSearch = new URL((await sorted).url()).searchParams;
    assert.equal(sortSearch.get('sort'),'name-desc');
    assert.ok(!sortSearch.has('row'),'sort links leave row selection out');
    await page.locator('th[aria-sort=descending]').waitFor();
    await focused('[data-grid-sort=name]');

    await page.getByRole('button',{name:'Add filter'}).focus();
    await page.keyboard.press('Enter');
    await focused('[role=menuitem]');
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('ArrowUp');
    await page.keyboard.press('Enter');
    await page.getByRole('list',{name:'Applied filters'}).getByText('Status is Active').waitFor();
    await focused('[data-grid-filter]');
    assert.equal(await header('Product').getAttribute('aria-sort'),'descending','the filter keeps the sort');
    assert.equal(await page.getByRole('row',{name:/Halo Pendant/}).count(),0);
    await page.getByRole('link',{name:'Remove filter: Status is Active'}).focus();
    await page.keyboard.press('Enter');
    await page.getByRole('row',{name:/Halo Pendant/}).waitFor();
    await focused('[data-grid-filter]');

    await page.getByRole('button',{name:'Actions for Arc Task Lamp'}).click();
    await page.getByRole('menuitem',{name:'Edit'}).click();
    await focused('input[name=name]');
    await page.getByLabel('Product name').fill('Unsubmitted private draft');
    const cancel = page.waitForRequest(req => new URL(req.url()).pathname === '/demo/collections/grid');
    await page.getByRole('button',{name:'Cancel'}).click();
    const search = new URL((await cancel).url()).searchParams;
    assert.equal(search.get('returnFocus'),'edit-6');
    assert.equal(search.get('sort'),'name-desc');
    for (const key of ['id','name','sku','category','status','revision','next']) assert.ok(!search.has(key),key);
    await focused('[data-grid-actions="6"]');
    await page.keyboard.press('Enter');
    await focused('[role=menuitem]');
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Enter');
    await focused('[data-grid-cancel]');
    await page.keyboard.press('Enter');
    await focused('[data-grid-actions="6"]');
    assert.ok(await page.locator('.mero-collection-scroll').evaluate(el => el.scrollWidth <= el.clientWidth+1));

    await page.locator('[data-mero-grid]').evaluate(first => {
      const copy = first.cloneNode(true);
      first.after(copy);
      window.MeroUI.init(copy);
      window.htmx.process(copy);
    });
    const grids = page.locator('[data-mero-grid]');
    await grids.nth(1).getByRole('checkbox',{name:'Select Arc Task Lamp',exact:true}).check();
    await grids.nth(1).getByRole('button',{name:'Actions for Arc Task Lamp'}).click();
    await grids.nth(1).getByRole('menuitem',{name:'Edit'}).click();
    await focused('input[name=name]');
    assert.equal(await grids.nth(1).locator('[data-grid-count]').textContent(),'1 selected');
    assert.equal(await grids.first().locator('.mero-collection-editor').count(),0);
    assert.ok(await grids.first().locator('[data-grid-bar]').isHidden());

    const plain = await browser.newPage({javaScriptEnabled:false});
    t.after(() => plain.close());
    await plain.goto(base+'/preview/data-grid?filter=Draft');
    await plain.getByRole('link',{name:'Product'}).click();
    await plain.waitForURL(url => url.searchParams.get('sort') === 'name-desc' && url.searchParams.get('filter') === 'Draft');
    assert.equal(await plain.getByRole('columnheader',{name:'Product',exact:true}).getAttribute('aria-sort'),'descending');
    assert.equal(await plain.getByRole('row',{name:/Arc Task Lamp/}).count(),0);

    let finishInitialRefresh;
    const held = new Promise(resolve => { finishInitialRefresh = resolve; });
    await page.route(base+'/demo/collections/agenda',async route => {
      const response = await route.fetch();
      await held;
      await route.fulfill({response});
    },{times:1});
    await page.goto(base+'/preview/agenda');
    await page.getByRole('button',{name:'Next day'}).focus();
    await page.keyboard.press('Enter');
    await page.getByText('Saturday, Nov 21').waitFor();
    const refreshed = page.waitForResponse(base+'/demo/collections/agenda');
    finishInitialRefresh();
    await refreshed;
    await focused('[data-agenda-action=next]');
    await page.locator('summary').click();
    await page.getByLabel('Booking title').fill('   ');
    await page.getByLabel('Location').fill('North studio');
    await page.getByRole('button',{name:'Add booking'}).click();
    await focused('input[aria-invalid=true]');
    assert.equal(await page.getByLabel('Location').inputValue(),'North studio');
    await page.getByLabel(/Booking title/).fill('Finish review');
    await page.getByRole('button',{name:'Add booking'}).click();
    await page.getByText('Finish review',{exact:true}).waitFor();
    await focused('summary');

    await page.goto(base+'/components/hover-card');
    const trigger = page.getByRole('button',{name:'Mara Lind'});
    await trigger.scrollIntoViewIfNeeded();
    await trigger.focus();
    // WebKit's default macOS keyboard settings reach links with Option+Tab.
    await page.keyboard.press(engine === 'webkit' && process.platform === 'darwin' ? 'Alt+Tab' : 'Tab');
    const link = page.getByRole('link',{name:'View studio agenda'});
    assert.ok(await link.evaluate(el => {
      const bounds = el.getBoundingClientRect();
      return el === document.activeElement && el.contains(document.elementFromPoint(bounds.left+bounds.width/2,bounds.top+bounds.height/2));
    }));
    await page.keyboard.press('Escape');
    await focused('.mero-hover-trigger');
    assert.equal(await trigger.getAttribute('aria-expanded'),'false');
  });

test('copied compositions fit a narrow host using only their distributed styles',
  {skip: !playwright && 'Install Playwright to run the browser regression'}, async t => {
    const {groups} = await import('../site/composition-components.mjs');
    const {readFile} = await import('node:fs/promises');
    const engine = browserConfig.engine || 'chromium';
    const browser = await playwright[engine].launch({executablePath:engine === 'chromium' ? browserConfig.chromeExecutable : undefined});
    t.after(() => browser.close());
    const page = await browser.newPage({viewport:{width:320,height:790}});
    const examples = groups.flatMap(group => group.items);
    const markup = examples.map(item => `<section data-example="${item.id}">${item.code}</section>`).join('');
    const origin = 'http://copy.test';
    await page.route(origin+'/**',async route => {
      const path = new URL(route.request().url()).pathname;
      if (path === '/') return route.fulfill({contentType:'text/html',body:`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/mero.css"><link rel="stylesheet" href="/mero-composition.css"><main>${markup}</main></html>`});
      const asset = path.slice(1);
      if (!['mero.css','mero-composition.css','studio-lamp.webp'].includes(asset)) return route.abort();
      const folder = asset === 'studio-lamp.webp' ? '../public/' : '../ui/';
      return route.fulfill({contentType:asset.endsWith('.css') ? 'text/css' : 'image/webp',body:await readFile(new URL(folder+asset,import.meta.url))});
    });
    await page.goto(origin+'/');
    const spill = await page.locator('[data-example]').evaluateAll(elements => elements.filter(el => el.scrollWidth > el.clientWidth+1).map(el => el.dataset.example));
    assert.deepEqual(spill,[]);
  });
