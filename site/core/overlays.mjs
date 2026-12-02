import { escapeHtml } from "../html.mjs"
import { item, section } from "./helpers.mjs"
import { typedConfirmation } from "./typed-confirmation.mjs"

const boostPages = {
  overview: ["Overview", "Three deployments ran today. All of them succeeded."],
  reports: ["Reports", "The weekly usage report is ready to download."],
  settings: ["Settings", "Only workspace managers can change these settings."],
}

// The region each boosted page returns in the Drawer's Boosted navigation variant.
export function boostPage(name) {
  const [title, text] = boostPages[name] ?? boostPages.overview
  return `<section class="mero-card" id="boost-demo-main" aria-labelledby="boost-demo-title">
              <h2 class="mero-card-title" id="boost-demo-title">${title}</h2>
              <p class="mero-description">${text}</p>
            </section>`
}

export function commandResults(query, pages) {
  const matches = name => name.toLowerCase().includes(query)
  const actions = matches("Export catalog")
    ? ['<div class="mero-option" role="option" aria-selected="false" id="cmd-export" data-mero-toast="Export requested">Export catalog</div>']
    : []
  const links = pages.filter(({ name }) => matches(name)).slice(0, query ? 6 - actions.length : 4).map(({ id, name }) =>
    `<a class="mero-option" role="option" aria-selected="false" tabindex="-1" id="cmd-${id}" href="/components/${id}">${escapeHtml(name)}</a>`)
  return [["Pages", links], ["Actions", actions]].filter(([, options]) => options.length).map(([name, options]) => {
    // aria-labelledby exposes the visible heading as the group name. Only options belong in its accessible children.
    const heading = `cmd-group-${name.toLowerCase()}`
    return `<div role="group" aria-labelledby="${heading}">
  <h3 class="mero-command-heading" aria-hidden="true" id="${heading}">${name}</h3>
  ${options.join("\n  ")}
</div>`
  }).join("\n") || '<div class="mero-option" role="option" aria-disabled="true" id="cmd-empty">No results</div>'
}

function overlay(id, name, intro, options = {}) {
  const { variant = "", trigger = name, action, role = "" } = options
  const isDanger = role === "alertdialog"
  return `
    <button class="mero-button ${isDanger ? "mero-button-danger" : "mero-button-primary"}" type="button" data-mero-open="${id}">${trigger}</button>
    <dialog class="mero-dialog${variant ? ` mero-${variant}` : ""}" id="${id}"${role ? ` role="${role}"` : ""} aria-labelledby="${id}-title" aria-describedby="${id}-description">
      <div class="mero-dialog-body">
        <h2 class="mero-dialog-title" id="${id}-title">${name}</h2>
        <p class="mero-description" id="${id}-description">${intro}</p>
        <div class="mero-dialog-footer">
          <button class="mero-button mero-button-secondary" type="button" data-mero-close autofocus>${action ? "Cancel" : "Done"}</button>
          ${action ? `<button class="mero-button ${isDanger ? "mero-button-danger" : "mero-button-primary"}" type="button" data-mero-close>${action}</button>` : ""}
        </div>
      </div>
    </dialog>`
}

export const groups = [
  section("Overlays", [
    item("alert-dialog", "Alert Dialog", "Ask for confirmation on a decision that calls for attention.",
      overlay("demo-alert-dialog", "Archive project?", "This removes the project from active views.", { trigger: "Archive project", action: "Archive", role: "alertdialog" }),
      "Focus starts on Cancel. Connect the confirmation to a form action in your application."),
    typedConfirmation,
    item("drawer", "Drawer", "Open a full-height edge panel for work that benefits from more room.",
      overlay("demo-drawer", "Review deployment", "The staging build is ready to review.", { variant: "drawer", trigger: "Open drawer" }),
      "The drawer opens from the inline end. Add mero-drawer-start to open it from the start edge.", [
      ["Start edge", `
      <button class="mero-button mero-button-outline" type="button" data-mero-open="demo-nav-drawer">Menu</button>
      <dialog class="mero-dialog mero-drawer mero-drawer-start" id="demo-nav-drawer" aria-labelledby="demo-nav-drawer-title">
        <div class="mero-dialog-body">
          <div class="mero-dialog-header">
            <h2 class="mero-dialog-title" id="demo-nav-drawer-title">Navigation</h2>
            <button class="mero-button mero-close-button" type="button" aria-label="Close navigation" data-mero-close><span class="mero-dismiss-mark" aria-hidden="true"></span></button>
          </div>
          <nav aria-label="Main">
            <ul class="mero-stack">
              <li><a class="mero-link" href="/components" aria-current="page">Components</a></li>
              <li><a class="mero-link" href="/layouts">Layouts</a></li>
              <li><a class="mero-link" href="/start">Quick start</a></li>
            </ul>
          </nav>
        </div>
      </dialog>`, {
        description: "Open app navigation from the start edge on small screens.",
        notes: "Add mero-drawer-start to a mero-drawer. It slides in from the left, or from the right in RTL, and rounds its inline-end corners. Give it a visible close button so touch users don't have to find the backdrop; Escape and the backdrop also close it, and focus returns to the opener.",
      }],
      ["Boosted navigation", `
        <div class="mero-stack" hx-boost:inherited="true" hx-select:inherited="#boost-demo-main" hx-target:inherited="#boost-demo-main"
          hx-swap:inherited="outerHTML" hx-push-url:inherited="false" data-mero-boost="#boost-demo-main">
          <button class="mero-button mero-button-outline" type="button" data-mero-open="boost-demo-drawer">Open navigation</button>
          <dialog class="mero-dialog mero-drawer" id="boost-demo-drawer" aria-labelledby="boost-demo-drawer-title">
            <div class="mero-dialog-body">
              <div class="mero-dialog-header">
                <h2 class="mero-dialog-title" id="boost-demo-drawer-title">Navigation</h2>
                <button class="mero-button mero-close-button" type="button" aria-label="Close navigation" data-mero-close><span class="mero-dismiss-mark" aria-hidden="true"></span></button>
              </div>
              <nav aria-label="Sections">
                <ul class="mero-stack">
                  <li><a class="mero-link" href="/demo/catalog/boost-page?page=overview">Overview</a></li>
                  <li><a class="mero-link" href="/demo/catalog/boost-page?page=reports">Reports</a></li>
                  <li><a class="mero-link" href="/demo/catalog/boost-page?page=settings">Settings</a></li>
                </ul>
              </nav>
            </div>
          </dialog>
          ${boostPage("overview")}
        </div>`, {
        description: "Navigate from a drawer with boosted links that swap only the page region.",
        notes: "data-mero-boost names the region every boosted page must contain. The newest boosted GET wins and older ones are aborted, never a boosted form that changes data. A response without the region, such as a login page, or a failed GET becomes a full page load. Open dialogs close, and focus moves to the new region unless the person moved it during the load. This demo keeps the URL; in your app, let boosted links push it.",
      }],
    ]),
    item("modal", "Modal", "Open a centered, named dialog with native focus containment.",
      overlay("demo-modal", "Workspace details", "Only workspace managers can change access."),
      "The dialog is 28rem wide and keeps a 1.5rem gutter on narrow screens. Add mero-dialog-wide for 44rem, the width of a sheet, or set --mero-dialog-size on the dialog for another width; the gutter stays.", [
      ["Wide", `
      <button class="mero-button mero-button-primary" type="button" data-mero-open="demo-wide-dialog">Restore changes</button>
      <dialog class="mero-dialog mero-dialog-wide" id="demo-wide-dialog" aria-labelledby="demo-wide-dialog-title" aria-describedby="demo-wide-dialog-description">
        <div class="mero-dialog-body mero-stack">
          <div>
            <h2 class="mero-dialog-title" id="demo-wide-dialog-title">Restore changes</h2>
            <p class="mero-description" id="demo-wide-dialog-description">Compare each field before you restore it.</p>
          </div>
          <div class="mero-table-wrap">
            <table class="mero-table mero-table-compact">
              <thead><tr><th scope="col">Field</th><th scope="col">Recorded</th><th scope="col">Current</th><th scope="col">Restore to</th></tr></thead>
              <tbody>
                <tr><th scope="row">Name</th><td>Studio North</td><td>Studio North East</td><td>Studio North</td></tr>
                <tr><th scope="row">Region</th><td>Amsterdam</td><td>Rotterdam</td><td>Amsterdam</td></tr>
              </tbody>
            </table>
          </div>
          <div class="mero-dialog-footer">
            <button class="mero-button mero-button-secondary" type="button" data-mero-close autofocus>Cancel</button>
            <button class="mero-button mero-button-primary" type="button" data-mero-close>Restore</button>
          </div>
        </div>
      </dialog>`, {
        description: "Give side-by-side content more room in a centered dialog.",
        notes: "Add mero-dialog-wide to a mero-dialog for 44rem. For another width, set --mero-dialog-size on the dialog itself, for example --mero-dialog-size: 36rem. Narrow screens keep Mero's 1.5rem gutter either way, so don't restate it in your own inline-size.",
      }],
    ]),
    item("command-menu", "Command Menu", "Press Cmd or Ctrl K to search pages and actions returned by your server.", `
      <button class="mero-button mero-button-outline" type="button" data-mero-open="demo-command" aria-keyshortcuts="Meta+K Control+K">Search commands <kbd class="mero-kbd">Ctrl K</kbd></button>
      <dialog class="mero-dialog mero-command" id="demo-command" data-mero-command aria-label="Commands">
        <div class="mero-combo" data-mero-combo data-mero-combo-remote>
          <input class="mero-input" name="q" type="text" role="combobox" aria-label="Search commands" aria-expanded="false"
            aria-controls="demo-command-options" aria-autocomplete="list" autocomplete="off" placeholder="Search pages and actions…" autofocus
            hx-get="/demo/catalog/command-menu" hx-trigger="input changed delay:150ms, mero:query"
            hx-target="next [role=listbox]" hx-swap="innerHTML" hx-sync="this:replace">
          <div class="mero-listbox mero-combo-list" id="demo-command-options" role="listbox" aria-label="Commands" hidden>
            ${commandResults("", [{ id: "button", name: "Button" }]).replaceAll("\n", "\n            ")}
          </div>
          <span class="mero-description" data-mero-combo-status role="status"></span>
        </div>
      </dialog>`,
      "Return each group with a visible heading and a unique ID for every option. Omit empty groups. For an empty search result, return one disabled option with the text “No results”. Arrow keys move across groups. Home and End reach the first and last result. Enter follows the link or runs the action. Escape closes the results, then the dialog, and returns focus to the opener. Give the shortcut to one command menu per page."),
    item("popover", "Popover", "Display contextual information using the browser’s top layer.", `
      <button class="mero-button mero-button-outline" type="button" popovertarget="demo-popover">Deployment info</button>
      <div class="mero-popover" id="demo-popover" popover>
        <strong>Staging</strong>
        <p class="mero-description">Last published 12 minutes ago.</p>
      </div>`,
      "This example uses native popover dismissal. The browser owns its default positioning."),
    item("sheet", "Sheet", "Present concise secondary content from the bottom edge.",
      overlay("demo-sheet", "Choose a workspace", "Your current workspace is Studio North.", { variant: "sheet", trigger: "Open sheet" })),
    item("toast", "Toast", "Announce a completed action without interrupting the current task.", `
      <button class="mero-button mero-button-secondary" type="button" data-mero-toast="Changes saved" data-mero-tone="success">Show confirmation</button>`),
    item("tooltip", "Tooltip", "Show a brief hint on pointer hover or keyboard focus.", `
      <span class="mero-tooltip">
        <button class="mero-button mero-button-outline mero-button-icon" type="button" aria-label="Publish information" aria-describedby="demo-tooltip">?</button>
        <span class="mero-tooltip-content" id="demo-tooltip" role="tooltip">Publishing updates the current workspace.</span>
      </span>`),
  ]),
]
