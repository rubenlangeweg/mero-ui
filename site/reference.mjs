import { codePanel } from "./examples.mjs";

// test/reference.test.mjs fails when ui/*.js gains a mero:* event or MeroUI method missing here.
const emitted = [
  ["mero:selection", "/components/list-box", "List Box",
    "Fires on a <code>data-mero-listbox</code> when a person chooses an option, or on a <code>data-mero-multiselect</code> when a chip is added or removed.",
    "{ value, option } or { values, added, removed, option }", "On a listbox, <code>value</code> is the option’s <code>data-value</code> or trimmed text. On a multi-select, <code>values</code> is the array of selected values and <code>added</code> / <code>removed</code> name the change."],
  ["mero:tab", "/components/tabs", "Tabs",
    "Fires on the newly selected tab when a person changes the tab with a click, an arrow key, Home or End, or a script calls <code>MeroUI.selectTab</code> without <code>silent</code>, after the tabs and panels are updated. It does not fire for the tab selected at load, or when the selected tab is chosen again.",
    "{ tab, panel }", "<code>tab</code> is the selected tab. <code>panel</code> is the element its <code>aria-controls</code> names, or <code>null</code> when there is none."],
  ["mero:toggle", "/components/toggle-button", "Toggle Button",
    "Fires on a <code>data-mero-toggle</code> button after a click flips its <code>aria-pressed</code>.",
    "{ pressed }", "<code>pressed</code> is the new state, a boolean."],
  ["mero:select", "/components/autocomplete", "Autocomplete",
    "Fires on a combobox input after a person selects an option and Mero writes the value and fires <code>change</code>.",
    "{ value, label, option }", "<code>value</code> is the option’s <code>data-value</code> or trimmed text, <code>label</code> is its trimmed text and <code>option</code> is the chosen element."],
  ["mero:dialog", "/components/modal", "Modal",
    "Fires on a <code>&lt;dialog&gt;</code> when Mero opens it and when any <code>&lt;dialog&gt;</code> closes.",
    "{ open, dialog, returnValue }", "<code>open</code> is a boolean, <code>dialog</code> is the dialog element and <code>returnValue</code> is the dialog’s return value on close (empty string on open)."],
  ["mero:peek", "/components/sortable-table", "Sortable Table",
    "Fires on the <code>data-mero-peek</code> region when the row preview opens, moves to another row or closes (or on <code>document</code> if the region was removed). Swaps that keep the same row open do not repeat the event.",
    "{ open, key, href, link, panel }", "<code>open</code> is a boolean, <code>key</code> is the row’s ID or link <code>href</code>, and <code>href</code>, <code>link</code> and <code>panel</code> are set while open and <code>null</code> on close."],
  ["mero:dirty", "/components/fieldset", "Fieldset",
    "Fires on a <code>form[data-mero-dirty]</code> when its dirty state changes between clean and modified. Does not fire at load or from <code>MeroUI.init()</code>. Requires <code>mero-forms.js</code>.",
    "{ dirty, form }", "<code>dirty</code> is a boolean and <code>form</code> is the form element."],
  ["mero:boost-unmatched", "/components/drawer", "Drawer",
    "Fires on a boosted non-GET element (or on <code>document</code> when detached) when the server’s response does not contain the <code>data-mero-boost</code> region. Mero cancels the swap and keeps the current page instead of navigating to the action URL with GET.",
    "{ source, status, method, url, text, response }", "<code>source</code> is the requesting element, <code>status</code> is the HTTP status code (or 0), <code>method</code> is the uppercase HTTP method, <code>url</code> is the final response or action URL, <code>text</code> is the raw response body and <code>response</code> is the htmx response object."],
  ["mero:query", "/components/autocomplete", "Autocomplete",
    "Fires on a remote combobox input when it needs fresh options, for example an arrow key after a failed request. Add it to <code>hx-trigger</code> next to <code>input</code>. To follow the option a person chooses, listen for <code>mero:select</code> or the native <code>change</code> event on the input, both of which bubble.",
    "", ""],
  ["mero:action", "/components/action-button", "Action Button",
    "Fires on a <code>data-mero-action</code> button or a <code>data-mero-form</code> when its request starts and when it ends, or on the document when a swap removed the element. Requires <code>mero-forms.js</code>.",
    "{ state, status, message, source, id }", "<code>state</code> is <code>pending</code>, <code>succeeded</code>, <code>rejected</code> or <code>unknown</code>. <code>source</code> is the originating form or button (even when detached by a swap) and <code>id</code> is its <code>id</code> or <code>null</code>. <code>status</code> and <code>message</code> are set once the request ends; <code>status</code> is 0 when no response arrived."],
  ["mero:refresh", "/components/live-progress", "Live Progress",
    "Fires on a <code>data-mero-live</code> region to read the latest status. Set <code>hx-trigger=\"mero:refresh\"</code> on the region. Requires <code>mero-live.js</code>.",
    "", ""],
  ["mero:kanban-move", "/components/kanban", "Kanban",
    "Fires on a card after it moves to another lane. Requires <code>mero-collections.js</code>.",
    "{ card, from, to }", "<code>from</code> and <code>to</code> are the lanes’ <code>data-lane</code> values."],
  ["mero:reorder", "/components/reorder-rows", "Reorder Rows",
    "Fires on a row of a <code>data-mero-reorder</code> list after it moves up or down by Alt+Up Arrow, Alt+Down Arrow or a <code>data-mero-reorder-move</code> control. Moves past the first or last row do nothing and fire nothing. To save each move, set <code>hx-trigger=\"mero:reorder\"</code> and <code>hx-sync=\"this:queue last\"</code> on the enclosing form; without <code>queue last</code>, moves made while a save is in flight can leave the server one move behind. Requires <code>mero-collections.js</code>.",
    "{ id, row, from, to, order }", "<code>id</code> is the row’s <code>data-mero-reorder-id</code> and <code>row</code> is the row element. <code>from</code> and <code>to</code> are its zero-based indexes before and after the move. <code>order</code> is the array of every row’s <code>data-mero-reorder-id</code> in the new order."],
  ["mero:reaction", "/components/emoji-reaction-button", "Emoji Reaction Button",
    "Fires on a reaction button after its count and pressed state change. Requires <code>mero-insights.js</code>.",
    "{ label, pressed }", "<code>label</code> is the button’s <code>data-label</code>. <code>pressed</code> is the new state."],
];

const received = [
  ["mero:toast", "Shows a notification. <code>message</code> is required. <code>tone</code> and <code>duration</code> match <code>MeroUI.toast</code>.",
    `HX-Trigger: {"mero:toast":{"message":"Export ready","tone":"success"}}`],
  ["mero:form-saved", "Requires <code>mero-forms.js</code>. Closes the dialog around the <code>data-mero-form</code> that received the event, returns focus and shows <code>message</code> as a success toast. Set <code>target</code> to a selector when the form is not the element that made the request.",
    `HX-Reswap: none\nHX-Trigger: {"mero:form-saved":{"message":"Saved"}}`],
];

const methods = [
  ["MeroUI.open(dialog, { trigger })", "Opens a <code>&lt;dialog&gt;</code> as a modal. Pass the element or its ID. Focus returns to <code>trigger</code> on close, by default the element focused when you call it."],
  ["MeroUI.close(dialog, { focus, value, preserveToasts })", "Closes an open dialog. <code>focus</code> overrides where focus returns. <code>value</code> becomes the dialog’s <code>returnValue</code>. Set <code>preserveToasts: true</code> to move live toasts inside the dialog to <code>document.body</code> instead of removing them."],
  ["MeroUI.toast(message, { tone, duration, trigger })", "Shows a notification. <code>tone</code> is <code>accent</code>, <code>success</code>, <code>warning</code> or <code>danger</code>. <code>duration</code> is in milliseconds, 4800 by default. Use 0 to keep it until dismissed. <code>trigger</code> is the element the notification belongs to, by default the focused element. When it is inside an open dialog, the notification shows in that dialog."],
  ["MeroUI.init(root)", "Sets up tabs, listboxes, comboboxes, auto-opening dialogs, and—when loaded—<code>mero-forms.js</code> state helpers (<code>data-mero-dirty</code>, <code>data-mero-show-when</code>, <code>data-mero-confirm</code>) and <code>mero-live.js</code> polling inside <code>root</code>. Mero calls it for every htmx swap. Call it yourself for markup you insert another way."],
  ["MeroUI.cleanup(root)", "Tears down Mero state inside <code>root</code> before removing it outside htmx: stops and aborts <code>data-mero-live</code> polls, clears tracked tooltips and closes any open row preview in <code>root</code>."],
  ["MeroUI.selectTab(tab, { focus, silent })", "Selects a tab inside <code>data-mero-tabs</code> the way a person choosing it would, without a synthetic click: updates the tabs and panels, then fires <code>mero:tab</code> if the selection changed. Set <code>focus: true</code> to move focus to the tab, or <code>silent: true</code> to skip the event, for example when restoring a tab after a swap. Returns whether the selection changed. Does nothing and returns <code>false</code> for a disabled tab, a tab outside <code>data-mero-tabs</code> or one outside the current document."],
  ["MeroUI.configure({ messages, locale, dialogBackdrop })", "Configures runtime strings (<code>messages</code>), default formatting locale (<code>locale</code>, or <code>\"document\"</code> / <code>\"browser\"</code>) and backdrop light-dismiss scope (<code>dialogBackdrop</code>: <code>\"mero-only\"</code> by default, or <code>\"all\"</code>). Returns the resolved configuration snapshot."],
];

// [attribute, description]. A leading "*" marks an attribute Mero sets itself.
// test/reference.test.mjs fails when ui/ gains a data-mero-* attribute missing here.
const attributes = [
  ["Core", "mero.js", [
    ["data-mero-open", "On a button. The value is the ID of the <code>&lt;dialog&gt;</code> to open as a modal."],
    ["data-mero-close", "On a control inside a dialog. Closes it. The value becomes the dialog’s <code>returnValue</code>. A submit button still submits its form, including one named by <code>form=</code>, unless the effective method is <code>dialog</code>: the button’s <code>formmethod</code> when set, otherwise the form’s <code>method</code>. So <code>formmethod=\"dialog\"</code> in a POST form only closes, and <code>formmethod=\"post\"</code> in a <code>method=\"dialog\"</code> form submits."],
    ["data-mero-autoopen", "On a dialog. Opens it as soon as it is on the page or swapped in."],
    ["data-mero-static", "On a dialog. A click on the backdrop does not close it."],
    ["data-mero-dialog", "On a dialog without <code>.mero-dialog</code>. Opts the dialog into backdrop light-dismiss under the default <code>dialogBackdrop: \"mero-only\"</code> mode."],
    ["data-mero-toast", "On a button. Shows the value as a notification on click."],
    ["data-mero-tone", "With <code>data-mero-toast</code>. One of <code>accent</code>, <code>success</code>, <code>warning</code> or <code>danger</code>."],
    ["data-mero-toggle", "On a button. Flips <code>aria-pressed</code> on click."],
    ["data-mero-remove", "On a button inside <code>.mero-chip</code>. Removes the chip and moves focus to a neighbour."],
    ["data-mero-tabs", "Root of a tab set. Selects tabs in the <code>role=\"tablist\"</code> inside and shows the matching panel. Also scopes IDs like <code>data-mero-scope</code>."],
    ["*data-mero-tabs-ready", "On the tab root once a tab is selected."],
    ["data-mero-accordion", "On the parent of <code>&lt;details&gt;</code> elements. Only one stays open at a time."],
    ["data-mero-radio-group", "Around radios that sit outside a form. Repeated copies with the same <code>name</code> stay independent."],
    ["*data-mero-radio-owner", "On the hidden form Mero adds to own those radios."],
    ["data-mero-scope", "On a repeated snippet or fragment. Mero renames duplicate IDs inside it and updates <code>for</code>, ARIA, <code>popovertarget</code>, <code>data-mero-open</code> and ID selectors in <code>hx-target</code>, <code>data-mero-return-focus</code>, <code>data-mero-fallback-focus</code>, <code>data-mero-action-unknown</code>, <code>data-mero-action-reread</code> and <code>data-mero-ephemeral-dismiss</code> to match."],
    ["data-mero-listbox", "On a <code>role=\"listbox\"</code>. Adds arrow-key navigation and selection, and fires <code>mero:selection</code>."],
    ["data-mero-combo", "Root of a combobox. Wraps the <code>role=\"combobox\"</code> input and its options."],
    ["data-mero-combo-remote", "On the combobox root when the options come from your server. Mero then leaves filtering to the response."],
    ["data-mero-combo-status", "Inside a combobox. The element that receives loading and error text."],
    ["data-mero-multiselect", `With <code>data-mero-combo</code>. Turns a combobox into a multi-select tag picker whose selected chips submit as hidden inputs and emit <code>mero:selection</code>. See the <a href="/components/combo-box">Combo Box</a> Multi-select variant.`],
    ["data-mero-multiselect-chips", "Inside a <code>data-mero-multiselect</code>. The list element holding selected <code>.mero-chip</code> items and their hidden inputs."],
    ["data-mero-multiselect-name", "On a <code>data-mero-multiselect</code>. The field <code>name</code> used for generated hidden inputs."],
    ["data-mero-multiselect-remove", "On a chip’s remove button inside <code>data-mero-multiselect</code>. Removes the chip, updates <code>aria-selected</code> and moves focus to a neighbour or the combobox input."],
    ["data-mero-empty-option", "On the option to show when nothing matches. It cannot be selected."],
    ["*data-mero-active", "On the option highlighted with the keyboard."],
    ["*data-mero-combo-pending", "On the combobox input while a request for options is in flight."],
    ["*data-mero-combo-error", "On the combobox input after a request for options failed."],
    ["*data-mero-combo-dismissed", "On the combobox input after Escape. Dismissal clears the active option and keeps results closed through late responses and swaps inside the combo, until the person types or presses Arrow Down. Arrow Down requests fresh options when the server has yet to confirm the current query."],
    ["*data-mero-error", "On the combobox status element while it shows an error."],
    ["*data-mero-tooltip-below", "On a tooltip placed below its anchor because there is no room above."],
    ["*data-mero-tooltip-dismissed", "On a tooltip closed with Escape, until the pointer and focus leave it."],
    ["data-mero-cell-label", `On an <code>aria-hidden=&quot;true&quot;</code> span inside a table cell. Copy its column heading here for the card layout. Add <code>mero-table-cards</code> to the table wrapper for cards below 768 px, or <code>mero-table-cards-wide</code> for 1024 px. See the <a href="/components/sortable-table">Sortable Table</a> for the table roles and sort links.`],
    ["data-mero-card-hidden", `On a <code>th</code> or <code>td</code> in a <code>mero-table-cards</code> table. Hides that column in the card layout below 768 px, or 1024 px with <code>mero-table-cards-wide</code>. Put it on the column's header and on each of its cells. See the <a href="/components/table?variant=Cards%20on%20phones">Table</a>.`],
    ["data-mero-command", "On a <code>&lt;dialog&gt;</code> holding a local or remote combobox. Cmd or Ctrl K opens it with an empty query (skipping dialogs inside <code>[inert]</code> or <code>[hidden]</code> ancestors), and choosing an option runs that option’s link, <code>hx-*</code> request, copy action or toast. Give the shortcut to one command menu per page. Group server results with <code>role=&quot;group&quot;</code> and <code>aria-labelledby</code> pointing to a visible heading. Give each option a unique ID. Up and Down cross groups, Home and End reach the first and last result, and the status counts selectable options. Omit empty groups and return one disabled “No results” option when nothing matches."],
    ["data-mero-peek", `Around a table wrapper whose rows have a <code>.mero-row-link</code>. With a row link focused, Space shows the row’s <code>data-mero-peek-body</code> template in a Preview panel beside the table, or in a bottom sheet below 768 px. While it is open, Up and Down Arrow move between rows and the panel follows focus. Space or Escape closes it and focuses the row. See the <a href="/components/sortable-table">Sortable Table</a> Row peek variant.`],
    ["data-mero-peek-body", "On a <code>&lt;template&gt;</code> inside a row of a <code>data-mero-peek</code> table. Holds the server-rendered preview for that row. Give the row a stable <code>id</code> so the preview follows it through swaps; otherwise Mero matches the row link’s <code>href</code>."],
    ["*data-mero-peek-close", "On the Close button of the Preview panel Mero adds."],
    ["data-mero-restore-focus", "On a list container. After Back to this page, focuses the link in it that was opened. Links are matched by <code>href</code>."],
    ["data-mero-copy-target", `On a button. A selector for an input, textarea or element whose value or text the button copies, then confirms with a “Copied” notification. When the browser blocks clipboard access, Mero selects the text instead. Prefer it for secrets. See the <a href="/components/button">Button</a> Copy to clipboard variant.`],
    ["data-mero-copy-message", "With <code>data-mero-copy</code> or <code>data-mero-copy-target</code>. Replaces the “Copied” notification."],
    ["data-mero-drop", `On a <code>.mero-drop-zone</code> around one file input. Dropping files anywhere on it fills that input, whatever its <code>name</code> (only the first file unless it has <code>multiple</code>), and fires <code>input</code> and <code>change</code>. Mero sets <code>data-dragging</code> on the zone while files are over it. A disabled input, or one inside a disabled fieldset, ignores drops. Without scripts the native input shows inside the zone with its own file name. See the <a href="/components/file-drop-zone">File Drop Zone</a>.`],
    ["*data-mero-drop-ready", "On a <code>data-mero-drop</code> zone once <code>MeroUI.init</code> has run. The stylesheet then lays the file input over the whole zone, so a click or a drop anywhere reaches it."],
    ["data-mero-file-name", `Inside a <code>data-mero-drop</code> zone or a <code>.mero-field</code>. Mero writes the names of the files chosen in that file input, separated by commas, and empties it when the input's form resets. Hidden while empty. Add <code>aria-live="polite"</code> to announce the change. See the <a href="/components/file-field">File Field</a>.`],
    ["data-mero-time", `On a <code>&lt;time datetime&gt;</code>. Rewrites its text in the resolved locale and reader’s time zone: <code>absolute</code> (date and time), <code>date</code>, <code>time</code> or <code>relative</code> (“5 minutes ago”, refreshed every minute, with the full date in <code>title</code>). Follows a differing <code>[lang]</code> ancestor automatically, or <code>data-mero-locale</code> / <code>MeroUI.configure({ locale })</code>. Render the UTC time as its text for readers without scripts. See the <a href="/components/typography">Typography</a> Local time variant.`],
    ["data-mero-locale", "On a <code>&lt;time data-mero-time&gt;</code>, a <code>data-mero-live</code> region or an ancestor. Overrides the BCP-47 locale used to format dates and times, or accepts <code>document</code> (follow <code>[lang]</code>) or <code>browser</code> (always use the browser locale)."],
    ["data-mero-shortcut", `On a control. A single key such as <code>/</code> or <code>n</code>, or a two-key sequence such as <code>g r</code>, that focuses a field or clicks anything else. Ignored while typing in a field, in a menu, list, tab list, grid or combobox, with Ctrl, Cmd or Alt held, and outside an open modal dialog. Mero sets <code>aria-keyshortcuts</code> for single keys. See the <a href="/components/kbd">Kbd</a> Keyboard shortcuts variant.`],
    ["data-mero-shortcuts-toggle", "On a checkbox, switch, <code>menuitemcheckbox</code> or button. Turns single-key shortcuts off and on for every page in this browser, as WCAG 2.1.4 requires, and removes <code>aria-keyshortcuts</code> while they are off. Mero keeps its checked or pressed state in step."],
    ["data-mero-focus-fallback", "On one focusable element inside an htmx swap target, or inside a <code>data-mero-restore-focus</code> container. When a swap or morph removes the focused element and leaves focus on the page body, Mero focuses the same element if it survived, else the element with its ID, else this fallback. Mero only acts when focus was inside the target as the swap began, never after the person moved focus elsewhere, and a server <code>autofocus</code> wins."],
    ["data-mero-focus-manual", "On an htmx swap target, or an ancestor. Mero leaves focus after swaps inside it to your own code."],
    ["data-mero-boost", `On an element with <code>hx-boost:inherited</code>, such as <code>&lt;body&gt;</code>. A selector for the region every boosted page contains. Guards both boosted requests and declarative <code>hx-get</code> requests whose target is or contains the region (unless opted out with <code>data-mero-boost-ignore</code>), automatically selecting the region from full-page answers when the control omits <code>hx-select</code>. The newest GET wins and older ones are aborted; boosted forms that change data are never aborted. A guarded GET response without the region and without <code>HX-Redirect</code>, <code>HX-Location</code> or <code>HX-Refresh</code>, or a GET that fails without a response, becomes a full page load. A boosted non-GET response without the region cancels the swap, leaves the page intact and fires <code>mero:boost-unmatched</code> instead of issuing a GET to the action URL. When a guarded page swaps in, open dialogs other than static and alert dialogs close, and focus moves to the region unless htmx <code>autofocus</code> placed it or the person moved it during the load. See the <a href="/components/drawer">Drawer</a> Boosted navigation variant.`],
    ["data-mero-boost-ignore", "On a control or ancestor inside a <code>data-mero-boost</code> container. Opts declarative <code>hx-get</code> fragment requests targeting the boosted region out of the boost guard, automatic region selection, dialog closing and full-load fallback."],
    ["data-mero-pending", "On any element. Shows a <code>.mero-indicator</code> inside it, as <code>.htmx-request</code> does."],
    ["data-mero-request", "With a pending state. Sets a progress cursor on the element."],
  ]],
  ["Forms", "mero-forms.js", [
    ["data-mero-confirm", 'Add to a <code>data-mero-form</code> inside a static alert dialog. <a href="/components/typed-confirmation">Typed Confirmation</a> is a UX guard only. The server must re-check the phrase and permissions. Return HTTP 422 with the replacement form and mark its invalid field. Other 4xx responses report rejection. A 5xx or network failure leaves the dialog open with an unknown outcome. On a confirmed 2xx send <code>HX-Reswap: none</code> and <code>mero:form-saved</code> to close and return focus.'],
    ["data-mero-confirm-phrase", "On the visible code element containing the exact phrase. Reference its ID in the input’s <code>aria-describedby</code>."],
    ["data-mero-confirm-input", "On the text input. Matching is case-sensitive and ignores leading and trailing whitespace."],
    ["data-mero-confirm-reason", "On the optional reason field. Add <code>required</code> to require a non-empty, trimmed value."],
    ["data-mero-confirm-submit", "On the danger submit button. Render it disabled until the phrase and any required reason are ready."],
    ["data-mero-confirm-hint", "A polite status in the form explaining what still needs to be entered. Associate it with the input and the confirm button."],
    ["data-mero-form", "On a form that htmx submits. Disables its submit buttons and marks editable fields and multi-select containers <code>inert</code> while the request runs (without affecting submitted form data; pass <code>data-mero-form=\"keep-editable\"</code> for composers that preserve mid-flight drafts), keeps a surrounding dialog open by disabling its <code>data-mero-close</code> buttons and ignoring Escape and backdrop clicks until the request settles, swaps in the replacement form on HTTP 422 and focuses the first invalid field. Reports the outcome like <code>data-mero-action</code>: the submitter gets <code>data-mero-action-state</code>, the form fires <code>mero:action</code>, and <code>Mero-Action-Outcome</code> and <code>Mero-Action-Message</code> override the state and the error text. A <code>mero:form-saved</code> trigger only acts on a succeeded outcome. A succeeded <code>Mero-Action-Message</code> shows as a toast."],
    ["data-mero-lock", "On the wrapper of a host widget inside a <code>data-mero-form</code>, such as a rich-text editor with its own toolbar. Mero makes the whole wrapper <code>inert</code>, <code>type=\"button\"</code> controls and any modal dialog open inside it included, while the form’s request runs and releases it when the request settles. Ignored with <code>data-mero-form=\"keep-editable\"</code>."],
    ["data-mero-clear-passwords", "On a <code>data-mero-form</code>. Empties its password fields after every response, whatever the outcome, and in the replacement form after a 422."],
    ["data-mero-action", "On a button outside a form that makes an htmx request. Shows its outcome and ignores clicks while the request runs. <code>Mero-Action-Outcome</code> and <code>Mero-Action-Message</code> response headers override the state and the text."],
    ["*data-mero-action-state", "On a <code>data-mero-action</code> button, or on the button that submitted a <code>data-mero-form</code> (the form itself when there is none): <code>pending</code>, then <code>succeeded</code> (2xx), <code>rejected</code> (4xx other than 408) or <code>unknown</code> (anything else, including network errors, timeouts and a request aborted after it was sent). A request cancelled before it was sent clears the state."],
    ["data-mero-action-expect", "On a <code>data-mero-action</code> button, a <code>data-mero-form</code> or its submit button. A selector the response body must contain. A success without a match becomes <code>unknown</code>, is not swapped and does not show the server’s success message. Use it when the response carries something the person cannot get again, such as a new token."],
    ["data-mero-action-unknown", "On a <code>data-mero-action</code> button, a <code>data-mero-form</code> or its submit button. The text to show for an unknown outcome when the server sent no <code>Mero-Action-Message</code>, or <code>#id</code> of a hidden recovery panel to reveal. Mero hides the panel again when the next request starts. Wrap a <code>.mero-alert</code> in the hidden element, because the alert sets its own display."],
    ["data-mero-action-reread", `On a <code>data-mero-action</code> button, a <code>data-mero-form</code> or an ancestor. A selector for the region to read again after an <code>unknown</code> outcome. Mero GETs the current page with a <code>Mero-Reread</code> request header, morphs the region from the response and shows the unknown message again. It never repeats the action. The answer is dropped when it is not a 2xx, lacks the region, the URL changed or a newer read started. See the <a href="/components/action-button">Action Button</a> Re-read after unknown variant.`],
    ["data-mero-action-status", "A live region next to the button. Receives the outcome message and a <code>data-tone</code>. Without one, the message shows as a toast."],
    ["data-mero-search", `On a search or filter form whose htmx GET replaces a list. A failed read never replaces the list: Mero skips the swap of a non-2xx response and of a response without the <code>hx-select</code> region, shows a message in <code>data-mero-search-error</code> and, once no search is pending, returns selects, checkboxes and radios to the values of the list on screen. Text the person typed stays. A redirected response without the region, such as a login page, loads as a full page. Use <code>hx-sync=&quot;this:replace&quot;</code> so the newest search wins. See the <a href="/components/search-field">Search Field</a> Filtered list variant.`],
    ["data-mero-search-error", "Inside a <code>data-mero-search</code> form. A hidden alert that receives the failure message and hides again after the next successful read. Its attribute value, when set, is the message; otherwise Mero uses <code>Mero-Form-Error</code> or a default."],
    ["data-mero-form-error", "Inside the form. Receives the message when a request fails with a status other than 422. Send your own text in a <code>Mero-Form-Error</code> response header."],
    ["data-mero-return-focus", "On the form. Selector for the element to focus after <code>mero:form-saved</code>."],
    ["data-mero-fallback-focus", "On the form. Selector to focus when the return-focus element is gone."],
    ["data-mero-show-when", `On a branch inside a form, ideally a <code>&lt;fieldset&gt;</code>. <code>field=value other</code> shows the branch while the form’s field has one of the values (or <code>field!=value other</code> when it has none of them) and hides and disables it otherwise, so its fields neither validate nor submit. Render the right state on the server too. See the <a href="/components/fieldset">Fieldset</a> Conditional fields variant.`],
    ["data-mero-show-when-keep-enabled", "With <code>data-mero-show-when</code>. Hides the branch visually without disabling its controls, so hidden fields still submit."],
    ["data-mero-dirty", "On a form. Keeps its submit buttons disabled until a field or <code>data-mero-multiselect</code> differs from the value the server rendered, emits <code>mero:dirty</code> on transitions, and resets its baseline after <code>mero:form-saved</code> when the form stays in the page."],
    ["data-mero-dirty-guard", "With <code>data-mero-dirty</code>. Prompts before boosted navigation or page unload while the form has unsaved edits. Optional value overrides the confirmation message."],
    ["data-mero-conflict-swap", "On a <code>data-mero-form</code>. Allows HTTP 409 responses to swap a conflict or merge replacement form (like HTTP 422) without overwriting the form error banner."],
    ["data-mero-conflict-focus", "On a control inside a swapped 409 conflict form. Receives focus automatically after the swap, ahead of <code>aria-invalid</code>."],
    ["data-mero-close-all", "On a form in a nested dialog. A save closes the parent dialogs too."],
    ["data-mero-hold", `Keeps the page while something the person cannot get back is on its way or on screen. On a <code>data-mero-form</code> or <code>data-mero-action</code> button it holds while the request is pending. On a <code>data-mero-ephemeral</code> element it holds while the element has content. While held, Mero cancels boosted navigation, history restores and requests whose target is the body or contains the held element, undoes Back to another htmx history entry and asks before the page unloads. Requests from controls inside the held content still run. The value is the warning shown as a toast; empty uses a generic text. See the <a href="/components/form">Form</a> One-time credential variant.`],
    ["data-mero-ephemeral", "On the element that receives a one-time secret, such as a new API token. Mero empties it when its dialog closes, when a <code>data-mero-ephemeral-dismiss</code> button inside it is activated, and when the page is hidden, so the back-forward cache cannot show it again. Add <code>data-mero-hold</code> to keep the page while it has content."],
    ["data-mero-ephemeral-dismiss", "On a button inside a <code>data-mero-ephemeral</code> element. Empties that element. The optional value is a selector to focus afterwards; otherwise the emptied element takes focus."],
  ]],
  ["Live progress", "mero-live.js", [
    ["data-mero-live", "On a region with <code>hx-get</code> and <code>hx-trigger=\"mero:refresh\"</code>. Its value is the interval in milliseconds, 3000 by default. Polling pauses while the page is hidden. Send <code>Mero-Live: done</code> on the final successful response."],
    ["data-mero-live-status", "Use this polite status region as the innerHTML target. Return a status label as an HTML fragment. Mero skips a repeated label so it is announced once."],
    ["data-mero-live-error", "An initially empty status region that announces a failed read. The last good status stays visible until a successful read. The attribute value, when set, replaces the default text; <code>{time}</code> becomes the time of the last good read in the browser’s locale, or the page load when no read has succeeded yet."],
    ["data-mero-live-follow", "On the <code>data-mero-live</code> region. An error response with <code>HX-Redirect</code>, <code>HX-Location</code> or <code>HX-Refresh: true</code>, such as a 401 for an expired session, is handed to htmx instead of retried, and polling stops. Without it Mero ignores those headers on an error response and keeps retrying."],
    ["data-mero-live-retry", "On a hidden button. Mero shows it after a failed read. Activating it refreshes the status immediately. If a successful read hides the focused button, focus returns to the region."],
    ["*data-mero-live-done", "On an operation with a final status. Mero sets it after a successful response with the terminal header, and after following a redirect with <code>data-mero-live-follow</code>. Render it yourself if the operation has already finished."],
  ]],
  ["Gallery", "mero-gallery.js", [
    ["data-mero-slide", "On each slide. Its value links the slide to a choice control."],
    ["data-mero-gallery-choice", "On a radio or select whose value names a slide. Changing it shows that slide."],
    ["data-mero-prev", "On a button. Goes to the previous slide."],
    ["data-mero-next", "On a button. Goes to the next slide."],
    ["data-mero-gallery-label", "Receives the current slide’s <code>data-label</code> text."],
    ["data-mero-gallery-link", "On a link. Its <code>href</code> follows the current slide’s <code>data-href</code>."],
    ["data-mero-hover-preview", "On the gallery element. Hovering a choice with a mouse previews its slide."],
    ["data-mero-before", "On the first image of an image diff. The slider clips this one."],
  ]],
  ["Collections", "mero-collections.js", [
    ["data-mero-grid", "Root of a data grid. Keeps select-all, the selection count and the bulk action bar in step with enabled <code>input[type=checkbox][name=row]</code> controls. Disabled rows, including those inside disabled fieldsets, are neither counted nor changed by select-all or Clear."],
    ["data-mero-grid-focus", "On the grid in a server response. Focuses the enabled control with a matching <code>data-mero-grid-focus-key</code> after the swap. Legacy recipe keys still work: <code>field</code>, <code>cancel</code>, <code>invalid</code>, <code>add</code>, <code>search</code> (input named q), <code>filter</code>, <code>sort-name</code>, <code>sort-status</code>, or <code>edit-ID</code> and <code>delete-ID</code> for that row’s Actions button. IDs may be UUIDs or other nonempty strings. If the target is missing or disabled, focus falls back to <code>data-mero-focus-fallback</code> and then <code>data-grid-add</code>. Mero removes the attribute once processed."],
    ["data-mero-grid-focus-key", "On a focusable control inside a grid. An application-defined exact key, unique within that grid. Takes precedence over legacy recipe keys; use it for arbitrary search fields, sort controls and row actions."],
    ["data-mero-grid-revision", "On the grid. Its current numeric, monotonically increasing revision. Responses with a lower revision are not swapped. Render the updated revision on the replacement grid element (for example with <code>outerHTML</code> or <code>outerMorph</code>) so the revision stays in step with the rendered content. If absent or blank, the legacy <code>data-inventory-revision</code> value is used."],
    ["data-mero-grid-revision-header", "On the grid. Response header carrying its numeric revision, such as <code>Assets-Revision</code>. Defaults to the legacy <code>Inventory-Revision</code> header. Responses without a valid numeric value in this header are not revision-checked. This guards stale rendering; the server must still enforce write conflicts."],
    ["data-mero-agenda", "Root of an agenda. Restores focus after a swap from its <code>data-agenda-focus</code> value, and swaps an error response only on HTTP 422."],
    ["*data-mero-load-superseded", "On a grid or agenda mount when the person acted before its first refresh returned. That refresh is then discarded."],
    ["data-mero-kanban", "Root of a board. Cards move between its <code>data-lane</code> columns by drag or by the Move to menu, and fire <code>mero:kanban-move</code>."],
    ["data-mero-reorder", `On a <code>&lt;tbody&gt;</code> or a List View whose rows carry <code>data-mero-reorder-id</code>. With focus anywhere in a row, outside a field or open menu, Alt+Up Arrow and Alt+Down Arrow move the row one place. Focus stays where it was, a polite status announces the new position (message <code>reorderMoved</code>, “{label} moved to position {position} of {count}”) and the row fires <code>mero:reorder</code>. Put a hidden input with the row’s ID in each row and the enclosing form submits the rows in their new order. In a <code>data-mero-dirty</code> form a move counts as a change, and while a <code>data-mero-form</code> request is pending its rows do not move unless the form is <code>keep-editable</code>. See <a href="/components/reorder-rows">Reorder Rows</a>.`],
    ["data-mero-reorder-id", "On each direct child of a <code>data-mero-reorder</code> list that can move. Its value is the row’s ID in <code>event.detail.order</code>."],
    ["data-mero-reorder-label", "Optional, on a <code>data-mero-reorder-id</code> row. The name the move announcement uses. Without it Mero uses the text of the row header, else of the first <code>strong</code>, else of the row, leaving out <code>data-mero-cell-label</code> text."],
    ["data-mero-reorder-move", "<code>up</code> or <code>down</code>, on a menu item or button inside a <code>data-mero-reorder-id</code> row. Moves the row one place. A menu item returns focus to its menu button in the moved row. Mero sets <code>aria-disabled=&quot;true&quot;</code> on Move up in the first row and Move down in the last."],
    ["data-mero-reorder-status", "On a polite status element, such as <code>&lt;p class=&quot;mero-sr-only&quot; role=&quot;status&quot;&gt;</code>, near a <code>data-mero-reorder</code> list. Receives the move announcement; Mero uses the nearest one. Without one, moves are not announced."],
    ["data-mero-hover-card", "Around a trigger and its preview panel. Opens the panel on hover or focus."],
    ["data-mero-toc", "Root of a floating table of contents. Its links scroll the content and mark the current section."],
    ["data-mero-place-map", "Root of a map. Choosing a <code>data-place</code> pin shows the matching <code>data-place-detail</code>."],
    ["data-mero-widget", "Around a checklist. Updates its <code>&lt;progress&gt;</code> and <code>&lt;output&gt;</code> as boxes are checked."],
  ]],
  ["Insights", "mero-insights.js", [
    ["data-mero-chart", "On a chart figure. The chart type, used to style the legend. <code>renderChart</code> writes it."],
    ["data-mero-plot-value", "On each chart mark. The text announced and shown when the mark has focus or hover."],
    ["data-mero-series", "On each chart mark. Arrow up and down move between series at the same category."],
    ["data-mero-plot-readout", "Receives the text of the active mark for assistive technology."],
    ["data-mero-plot-tooltip", "The tooltip positioned at the active mark."],
    ["data-mero-copy", "On a button in a code block or chat message, empty: copies the code or the message text (<code>mero-insights.js</code>). With a value, on any button: copies that text and confirms it with a notification (<code>mero.js</code>)."],
    ["*data-mero-copy-label", "On a copy button. Its original label, restored after “Copied”."],
    ["data-mero-message-text", "Inside a chat message. The text a copy button copies."],
    ["data-mero-reaction", "On a reaction button. Toggles <code>aria-pressed</code>, updates the count and fires <code>mero:reaction</code>."],
    ["data-mero-count", "Inside a reaction button. The element holding the count."],
    ["data-mero-pressable", "On a button. Flips <code>aria-pressed</code> and swaps its star icon."],
    ["data-mero-press-icon", "Inside a pressable button. The element holding the icon."],
    ["data-mero-suggest", "On a button in a prompt form. Puts its text into the form’s textarea."],
    ["data-mero-compose", "On a chat form. Shows progress in its status element, keeps the draft when sending fails and blocks error swaps."],
    ["data-mero-chat-status", "Inside a chat form. Receives “Preparing reply…” and send errors."],
    ["data-mero-topic", "On each conversation link in a chat inbox. Its value is the conversation’s ID."],
    ["data-mero-current-topic", "In a thread response. Marks the link with the same value as current."],
    ["data-mero-report-status", "In a chat inbox, Markdown editor or report filter. Receives the result of the last update."],
  ]],
  ["Workspace", "mero-workspace.js", [
    ["data-mero-ws-shell", "Root of an app shell. A <code>data-mero-ws-open</code> button inside opens its dialog."],
    ["data-mero-ws-open", "On a button inside a shell or emoji picker. Opens that component’s dialog."],
    ["data-mero-ws-emoji", "Root of an emoji picker. Choosing an emoji fills its hidden input and closes the dialog."],
    ["data-mero-ws-context", "Root of a context menu. A right click, the menu key or Shift and F10 on a row opens its <code>role=\"menu\"</code>."],
    ["data-mero-ws-context-open", "On the button that opens the same context menu."],
    ["data-mero-ws-action", "On a context menu item. Only <code>pin</code> has built-in behavior: it toggles the pinned state."],
    ["data-mero-ws-editor", "On a rich text form. Copies the formatted text into its <code>runs</code> and <code>body</code> fields. Buttons with <code>data-format</code> apply formatting."],
    ["data-mero-ws-number", "Around a number input. Buttons with <code>data-step</code> step the value and disable at the limits."],
    ["data-mero-ws-upload", "On an upload form. Shows the chosen file name and ignores the response for a file that has since been replaced."],
    ["data-mero-ws-wizard", "On a multi-step form. Shows one panel at a time."],
    ["data-mero-ws-next", "On the wizard’s button to the next step."],
    ["data-mero-ws-back", "On the wizard’s button to the previous step."],
    ["data-mero-ws-finish", "On the wizard’s submit button. Shown on the last step only."],
    ["data-mero-ws-review", "In the wizard. Receives a summary of the <code>project</code> and <code>access</code> fields."],
    ["data-mero-ws-split", "Root of a resizable split. The separator inside resizes it by drag or arrow keys."],
    ["data-mero-ws-snap", "With <code>data-mero-ws-split</code>. Adds a snap point learned from the widths the person has chosen."],
    ["data-mero-ws-snap-key", "With a snapping split. A name under which the width is remembered for the browser session."],
    ["*data-mero-ws-split-ready", "On a snapping split once it is set up."],
    ["*data-mero-ws-dragging", "On the split handle during a drag."],
    ["*data-mero-ws-snapped", "On the split handle while it rests on the snap point."],
    ["*data-mero-ws-width", "On the split handle. The current width in pixels, shown by the stylesheet."],
  ]],
  ["Composition", "mero-composition.js", [
    ["data-mero-text-cycle", "Around rotating text. Buttons with <code>data-cycle-next</code> and <code>data-cycle-play</code> step or auto-advance its <code>data-cycle-item</code> elements."],
    ["data-mero-theme-scope", "On a section. Receives the theme chosen in the picker inside it."],
    ["data-mero-theme-picker", "On a select or radio. Its value becomes the scope’s <code>data-theme</code>."],
    ["data-mero-cutoff-hour", "Around a <code>&lt;time&gt;</code>. Counts down to that hour, 0 to 23 in UTC."],
  ]],
];

// [component, script, state Mero writes]. Covers mero.js, mero-forms.js and mero-live.js only.
// test/reference.test.mjs fails when one of those scripts writes an aria-* attribute missing here.
const owned = [
  ["Dialog", "mero.js", "The <code>open</code> state of a dialog opened with <code>data-mero-open</code> or <code>MeroUI.open</code>."],
  ["Scoped IDs", "mero.js", "Inside a <code>data-mero-scope</code> or <code>data-mero-tabs</code>: the <code>id</code> of an element whose ID is already used elsewhere on the page, and every reference to it in that scope: <code>for</code>, <code>aria-controls</code>, <code>aria-labelledby</code>, <code>aria-describedby</code>, <code>aria-activedescendant</code>, <code>popovertarget</code>, <code>data-mero-open</code> and the ID selectors <code>data-mero-scope</code> lists. Read these from the element. Do not write back the ID you rendered."],
  ["Tabs", "mero.js", "<code>aria-selected</code> and <code>tabindex</code> on each tab, and <code>hidden</code> on each panel a tab names in <code>aria-controls</code>."],
  ["List box", "mero.js", "<code>aria-selected</code> and <code>tabindex</code> on each option."],
  ["Combobox", "mero.js", "On the input: <code>aria-expanded</code>, <code>aria-activedescendant</code> and, while a remote query runs, <code>aria-busy</code>. On the list it controls: <code>hidden</code> on the list, on options that do not match and on the empty row, and <code>aria-selected</code> on options. The input’s value when a person chooses an option. Opening a <code>data-mero-command</code> dialog clears its combobox input."],
  ["Accordion", "mero.js", "The <code>name</code> of each <code>details</code> directly inside a <code>data-mero-accordion</code>."],
  ["Toggle button", "mero.js", "<code>aria-pressed</code> on a <code>data-mero-toggle</code> button."],
  ["Menu", "mero.js", "<code>aria-expanded</code> on the button that opens a popover with <code>role=\"menu\"</code>."],
  ["Shortcuts", "mero.js", "<code>aria-keyshortcuts</code> on a <code>data-mero-shortcut</code> element. On a <code>data-mero-shortcuts-toggle</code>: <code>checked</code> on a checkbox, otherwise <code>aria-checked</code> or <code>aria-pressed</code>."],
  ["Radio group", "mero.js", "For a <code>data-mero-radio-group</code> outside a form: the <code>form</code> attribute on each radio, pointing at a hidden form Mero adds, and <code>checked</code> on the selected radio."],
  ["Toast and peek", "mero.js", "Mero creates these elements and sets their <code>role</code>, <code>aria-label</code>, <code>aria-live</code> and <code>aria-hidden</code>."],
  ["Form", "mero-forms.js", "On a <code>data-mero-form</code> while its request runs: <code>aria-busy</code> on the form, <code>disabled</code> on its submit buttons and <code>inert</code> on its editable fields, reset buttons and multi-select containers (restored when the request ends if the form survives). <code>hidden</code> on its <code>data-mero-form-error</code> element and on a <code>data-mero-action-unknown</code> panel. With <code>data-mero-clear-passwords</code>: the value of its password inputs, cleared when the request ends unless it was cancelled."],
  ["Action button", "mero-forms.js", "On a <code>data-mero-action</code> button while its request runs: <code>aria-busy</code> and <code>aria-disabled</code>. <code>hidden</code> on a <code>data-mero-action-unknown</code> panel, and <code>hidden</code> and <code>data-tone</code> on <code>data-mero-action-status</code>. <code>aria-busy</code> on the region a <code>data-mero-action-reread</code> selector names, while Mero reads it again. That is the selected region, not the button, form or ancestor that carries the attribute, and it applies to a <code>data-mero-form</code> too."],
  ["Typed confirmation", "mero-forms.js", "<code>disabled</code> on <code>data-mero-confirm-submit</code>. The value of <code>data-mero-confirm-input</code>, cleared when its dialog closes."],
  ["Show-when", "mero-forms.js", "<code>hidden</code> on the branch, and <code>disabled</code> on a fieldset branch and on the controls inside a branch."],
  ["Dirty", "mero-forms.js", "<code>disabled</code> on the submit buttons of a <code>data-mero-dirty</code> form."],
  ["Search", "mero-forms.js", "<code>hidden</code> on <code>data-mero-search-error</code>. After a successful read: <code>defaultSelected</code> on each option and <code>defaultChecked</code> on each checkbox and radio of the form, set to the current choice, so a form reset returns to the last search that worked. After a failed read: <code>selected</code> and <code>checked</code>, put back to those defaults."],
  ["Live progress", "mero-live.js", "<code>aria-busy</code> on the <code>data-mero-live</code> region while a read runs, and <code>hidden</code> on <code>data-mero-live-retry</code>."],
  ["Focus targets", "mero.js, mero-forms.js, mero-live.js", "<code>tabindex=\"-1\"</code> on a region Mero moves focus to when it has no <code>tabindex</code>: the boosted region, a <code>data-mero-live</code> region and an emptied <code>data-mero-ephemeral</code> element."],
];

// [name, direction, values, script]. test/reference.test.mjs fails when ui/*.js names a Mero-* header missing here.
const headers = [
  ["Mero-Action-Outcome", "response", "<code>succeeded</code>, <code>rejected</code> or <code>unknown</code>. Overrides the outcome Mero derives from the status code of a <code>data-mero-action</code> or <code>data-mero-form</code> request. Any other value is ignored.", "mero-forms.js"],
  ["Mero-Action-Message", "response", "Text to show for the outcome of a <code>data-mero-action</code> or <code>data-mero-form</code> request.", "mero-forms.js"],
  ["Mero-Form-Error", "response", "Fallback text for a failed request. A form shows it when there is no <code>Mero-Action-Message</code> and no <code>data-mero-action-unknown</code> text, and never for a 422 without <code>Mero-Action-Outcome</code>, where the replacement form shows its own errors. A search shows it when <code>data-mero-search-error</code> has no value.", "mero-forms.js"],
  ["Mero-Live", "response", "<code>done</code> on the final successful read of a <code>data-mero-live</code> region. Polling stops.", "mero-live.js"],
  ["Mero-Live-Interval", "response", "Positive interval in milliseconds returned on a successful <code>data-mero-live</code> read to adjust subsequent polling cadence.", "mero-live.js"],
  ["Mero-Reread", "request", "A number Mero sends with the GET that reads again the region a <code>data-mero-action-reread</code> selector names.", "mero-forms.js"],
];

const ownedIntro = "The native and ARIA state Mero writes besides the attributes marked <em>set by Mero</em> above. Render the starting state in your markup, then leave these to Mero: a second writer and Mero overwrite each other. This list covers <code>mero.js</code>, <code>mero-forms.js</code> and <code>mero-live.js</code>. The state the other scripts write is not listed.";
const headersIntro = "The <code>Mero-*</code> HTTP headers. Your server sends the response headers. Mero sends the request header.";

// [topic, rule]. Each rule is asserted by test/alpine-coexistence-browser.test.mjs; add the case there before a rule here.
// test/reference.test.mjs fails when alpineIntro does not name the pinned Alpine and htmx versions.
const alpine = [
  ["Script order", "With Mero and Alpine both loaded as deferred scripts, either order works."],
  ["Listen, do not read", "Put <code>x-on:mero:selection</code>, <code>x-on:mero:tab</code>, <code>x-on:mero:toggle</code>, <code>x-on:mero:select</code>, <code>x-on:mero:dialog</code> or <code>x-on:mero:dirty</code> on an <code>x-data</code> ancestor of the component. Each event arrives after Mero has written the state, so the listener sees the new state. Mero selecting a tab or flipping a toggle inside an <code>x-data</code> root leaves Alpine’s own state alone."],
  ["mero:action", "For a form or <code>data-mero-action</code> button that stays in the page, or a form that a 422 response replaces with another <code>data-mero-form</code>, a listener on an ancestor hears both the pending and the final event. When the swap removes the element and leaves no replacement, the final event fires on the document; use <code>@mero:action.window</code> on an Alpine component or a native listener on <code>document</code>. The detail is <code>{ state, source, id }</code> while pending and <code>{ state, status, message, source, id }</code> at the end, so a window listener can identify which form or button settled by <code>id</code> or <code>source</code> even after removal. Tested with <code>data-mero-form</code> and <code>data-mero-action</code> across succeeded, rejected and unknown outcomes."],
  ["Combobox", "Use <code>@mero:select</code> or <code>x-model.lazy</code> on the combobox input. Choosing an option fires <code>change</code> and <code>mero:select</code>, and never fires a synthetic <code>input</code> event (so remote comboboxes do not trigger a redundant server search)."],
  ["Writing a field value", "A script that sets an input’s value fires no event. Dispatch a bubbling <code>change</code> on the input afterwards, or <code>data-mero-dirty</code>, <code>mero:dirty</code> and <code>data-mero-show-when</code> keep their old state."],
  ["htmx swaps", "After an <code>innerHTML</code> swap into an <code>x-data</code> element, and after an <code>innerMorph</code> or <code>outerMorph</code> swap of one with <code>hx-alpine-compat</code> loaded, the Alpine state survives, Alpine binds the new children and Mero sets up the tabs in the new content."],
  ["Markup Alpine inserts or removes", "Mero does not watch <code>x-if</code> or <code>x-teleport</code> insertions automatically. Call <code>MeroUI.init(el)</code> on the inserted element to set up tabs, <code>mero-forms.js</code> state helpers (<code>data-mero-dirty</code>, <code>data-mero-show-when</code>, <code>data-mero-confirm</code>) and <code>mero-live.js</code> polling (<code>mero-live.js</code> also invokes <code>htmx.process()</code> on an unprocessed live region; call <code>htmx.process(el)</code> explicitly for any other manually inserted <code>hx-*</code> controls). Repeated calls do not duplicate setup and reconcile state that changed between calls. Call <code>MeroUI.cleanup(el)</code> before removing a subtree with a <code>data-mero-live</code> region so pending polls stop immediately."],
];
const alpineIntro = "What a browser test proves about Mero next to Alpine. It runs Alpine 3.14.8, the oldest version tested, and Alpine 3.17.5, with htmx 4.0.2 and its <code>hx-alpine-compat</code> extension loaded straight after htmx. Other Alpine versions and setups without the extension are not tested.";

export function referencePage() {
  return `<article class="design-guide" aria-labelledby="reference-title">
    <header class="docs-heading"><h1 id="reference-title">Reference</h1>
      <p>The events Mero UI sends and acts on, the functions on <code>window.MeroUI</code>, every <code>data-mero-*</code> attribute, the state Mero writes, the <code>Mero-*</code> headers and what is tested with Alpine.</p>
    </header>

    <section aria-labelledby="reference-emitted">
      <h2 id="reference-emitted">Events Mero sends</h2>
      <p>Each event bubbles, so you can listen on the component or on <code>document</code>.</p>
      ${emitted.map(([name, href, label, when, detail, detailNote]) => `<h3 id="${name.replace(":", "-")}"><code>${name}</code></h3>
      <p>${when} See <a class="mero-link" href="${href}">${label}</a>.</p>
      ${detail ? `<p><code>event.detail</code> is <code>${detail}</code>. ${detailNote}</p>` : "<p>The event has no detail.</p>"}`).join("")}
      ${codePanel(`document.addEventListener("mero:kanban-move", (event) => {
  const { card, from, to } = event.detail;
  // Persist the move in your own service.
});`, "JavaScript")}
    </section>

    <section aria-labelledby="reference-received">
      <h2 id="reference-received">Events Mero acts on</h2>
      <p>Send these from your server in an htmx trigger header, or dispatch them from a script. The object after the event name becomes <code>event.detail</code>.</p>
      ${received.map(([name, what, header]) => `<h3 id="${name.replace(":", "-")}"><code>${name}</code></h3>
      <p>${what}</p>
      ${codePanel(header, "Response headers")}`).join("")}
    </section>

    <section aria-labelledby="reference-api">
      <h2 id="reference-api">window.MeroUI</h2>
      <p><code>mero.js</code> defines these once it has loaded.</p>
      ${methods.map(([signature, what]) => `<h3><code>${signature}</code></h3><p>${what}</p>`).join("")}
    </section>
    <section aria-labelledby="reference-attributes">
      <h2 id="reference-attributes">Attributes</h2>
      <p>Every <code>data-mero-*</code> attribute, grouped by the file that reads it. You write most of them in your templates. Mero sets the ones marked <em>set by Mero</em>, which you can use in selectors.</p>
      ${attributes.map(([group, file, items]) => `<h3>${group} · <code>${file}</code></h3>
      <dl class="reference-list">${items.map(([name, what]) => `<div><dt><code>${name.replace("*", "")}</code>${name[0] === "*" ? " <em>set by Mero</em>" : ""}</dt><dd>${what}</dd></div>`).join("")}</dl>`).join("")}
    </section>

    <section aria-labelledby="reference-owned">
      <h2 id="reference-owned">State Mero owns</h2>
      <p>${ownedIntro}</p>
      <dl class="reference-list">${owned.map(([component, script, what]) => `<div><dt>${component} · ${script}</dt><dd>${what}</dd></div>`).join("")}</dl>
    </section>

    <section aria-labelledby="reference-headers">
      <h2 id="reference-headers">Headers</h2>
      <p>${headersIntro}</p>
      <dl class="reference-list">${headers.map(([name, direction, what, script]) => `<div><dt><code>${name}</code> <em>${direction}</em></dt><dd>${what} Used by <code>${script}</code>.</dd></div>`).join("")}</dl>
    </section>

    <section aria-labelledby="reference-alpine">
      <h2 id="reference-alpine">With Alpine or your own scripts</h2>
      <p>${alpineIntro} The events are listed under <a class="mero-link" href="#reference-emitted">Events Mero sends</a>.</p>
      <dl class="reference-list">${alpine.map(([topic, rule]) => `<div><dt>${topic}</dt><dd>${rule}</dd></div>`).join("")}</dl>
    </section>
  </article>`;
}

// Reference descriptions use only inline code, emphasis and links to catalog components.
function inlineMarkdown(html) {
  return html.replaceAll(/<\/?code>/g, "`").replaceAll(/<\/?em>/g, "")
    .replaceAll(/<a href="\/components\/([^"]+)">([^<]+)<\/a>/g, "[$2](components/$1.md)")
    .replaceAll("&lt;", "<").replaceAll("&gt;", ">").replaceAll("&quot;", '"');
}

export function referenceMarkdown() {
  const sections = ["## Events Mero sends", "Events bubble to the document."];
  for (const [name, , , when, detail, note] of emitted) {
    sections.push("### " + name, inlineMarkdown(when));
    if (detail) sections.push(`event.detail: \`${detail}\`. ${inlineMarkdown(note)}`);
  }
  sections.push("## Events Mero acts on");
  for (const [name, what, header] of received) {
    sections.push("### " + name, inlineMarkdown(what), "```http\n" + header + "\n```");
  }
  sections.push("## window.MeroUI");
  for (const [signature, what] of methods) sections.push("### " + signature, inlineMarkdown(what));
  sections.push("## Component attributes");
  for (const [group, file, items] of attributes) {
    sections.push(`### ${group} · ${file}`, items.map(([name, what]) => {
      const managed = name.startsWith("*") ? " (set by Mero)" : "";
      return `- \`${name.replace(/^\*/, "")}\`${managed} — ${inlineMarkdown(what)}`;
    }).join("\n"));
  }
  sections.push("## State Mero owns", inlineMarkdown(ownedIntro),
    owned.map(([component, script, what]) => `- ${component} (${script}) — ${inlineMarkdown(what)}`).join("\n"));
  sections.push("## Headers", inlineMarkdown(headersIntro),
    headers.map(([name, direction, what, script]) => `- \`${name}\` (${direction}, ${script}) — ${inlineMarkdown(what)}`).join("\n"));
  sections.push("## With Alpine or your own scripts", inlineMarkdown(alpineIntro) + " The events are listed under “Events Mero sends”.",
    alpine.map(([topic, rule]) => `- ${topic} — ${inlineMarkdown(rule)}`).join("\n"));
  return sections.join("\n\n");
}
