import { escapeHtml } from "../html.mjs"
import { field, item, section } from "./helpers.mjs"

const searchProjects = [["Atlas", "active"], ["Beacon", "paused"], ["Cobalt", "active"], ["Delta", "archived"], ["Ember", "active"]]

// Results for the Search Field's Filtered list variant. The demo route answers "archived" with HTTP 503.
export function searchResults(query = "", status = "") {
  const q = query.trim().toLowerCase()
  const rows = searchProjects.filter(([name, state]) => name.toLowerCase().includes(q) && (!status || state === status))
  return `<ul class="mero-stack" id="search-demo-results" aria-label="Projects">${rows.length
    ? rows.map(([name, state]) => `<li>${escapeHtml(name)} <span class="mero-badge">${state}</span></li>`).join("")
    : "<li>No projects match.</li>"}</ul>`
}

export const groups = [
  section("Forms", [
    item("checkbox", "Checkbox", "Include an independent binary choice in a form.", `
      <label class="mero-row">
        <input class="mero-checkbox" type="checkbox" name="newsletter" value="yes" checked>
        Send release notes
      </label>`),
    item("checkbox-group", "Checkbox Group", "Group related independent choices with a fieldset and legend.", `
      <fieldset class="mero-fieldset">
        <legend class="mero-label">Notifications</legend>
        <div class="mero-checkbox-group">
          <label><input class="mero-checkbox" type="checkbox" name="notify" value="build" checked> Build status</label>
          <label><input class="mero-checkbox" type="checkbox" name="notify" value="review"> Review requests</label>
          <label><input class="mero-checkbox" type="checkbox" name="notify" value="access"> Access changes</label>
        </div>
      </fieldset>`),
    item("description", "Description", "Connect persistent help text to a control.",
      field("demo-description", "Workspace slug", 'value="studio-north"', { hint: "Use lowercase letters and hyphens." })),
    item("error-message", "Error Message", "Present a form-level failure where the user can act on it.", `
      <div class="mero-alert mero-alert-danger" role="alert">
        <strong>Changes could not be saved</strong>
        <p>Reconnect to the workspace and try again.</p>
      </div>`),
    item("field-error", "Field Error", "Associate a validation error with the field that needs attention.", `
      <div class="mero-field">
        <label class="mero-label" for="demo-field-error">Workspace slug</label>
        <input class="mero-input" id="demo-field-error" name="slug" value="studio" aria-invalid="true" aria-describedby="demo-field-error-message">
        <p class="mero-field-error" id="demo-field-error-message">This slug is already in use.</p>
      </div>`,
      "Render the invalid state only when the value has failed validation."),
    item("fieldset", "Fieldset", "Add a shared label to a related set of form controls.", `
      <fieldset class="mero-fieldset">
        <legend class="mero-label">Contact details</legend>
        <div class="mero-stack">
          ${field("demo-fieldset-name", "Name", 'autocomplete="name"').trim()}
          ${field("demo-fieldset-email", "Email address", 'autocomplete="email"', { type: "email" }).trim()}
        </div>
      </fieldset>`, undefined, [
        ["Conditional fields", `
          <form class="mero-stack" action="/demo/stock-summary" method="get" hx-get="/demo/stock-summary" hx-target="find output"
            data-mero-form data-mero-dirty>
            <fieldset class="mero-fieldset">
              <legend class="mero-label">Owner</legend>
              <div class="mero-radio-group">
                <label><input class="mero-radio" type="radio" name="owner" value="me" checked> Only me</label>
                <label><input class="mero-radio" type="radio" name="owner" value="team"> A team</label>
                <label><input class="mero-radio" type="radio" name="owner" value="org"> The organisation</label>
              </div>
            </fieldset>
            <fieldset class="mero-fieldset" data-mero-show-when="owner=team org" hidden disabled>
              <legend class="mero-label">Sharing</legend>
              <div class="mero-field">
                <label class="mero-label" for="branch-demo-team">Team name</label>
                <input class="mero-input" id="branch-demo-team" name="team" required>
              </div>
            </fieldset>
            <div class="mero-row">
              <button class="mero-button mero-button-primary" type="submit" disabled>Apply</button>
              <output class="mero-description mero-form-status" aria-live="polite"></output>
            </div>
          </form>`, {
          description: "Show fields for the chosen option and enable Apply only after a change.",
          notes: "data-mero-show-when names a field and the values that show the branch. A hidden branch is disabled, so its required fields neither block nor join the submission. Use a fieldset so its controls keep their own disabled state. data-mero-dirty keeps the submit buttons disabled until a field differs from the value the server rendered, and again after it is changed back. Render both states on the server so the form is right before scripts run.",
        }],
      ]),
    item("file-drop-zone", "File Drop Zone", "Drop files on a large target or click it to use the native file picker.", `
      <div class="mero-field">
        <label class="mero-label" for="demo-drop-zone">Import contacts</label>
        <div class="mero-drop-zone" data-mero-drop>
          <input class="mero-file" id="demo-drop-zone" name="import" type="file" accept=".csv,.xlsx" aria-describedby="demo-drop-zone-hint">
          <p aria-hidden="true"><strong>Drop a CSV or XLSX file</strong></p>
          <p id="demo-drop-zone-hint">or click to choose one, up to 5 MB</p>
          <span data-mero-file-name aria-live="polite"></span>
        </div>
      </div>`,
      "Put the field in a plain <form method=\"post\" enctype=\"multipart/form-data\">. Without scripts the native file input shows inside the zone with its own file name, and the form submits as usual. With mero.js the input covers the whole zone, and a drop anywhere on a data-mero-drop zone fills its file input, whatever its name, and fires change. The zone gets data-dragging while files are over it, and data-mero-file-name lists the chosen files. Add multiple to accept several files. Your server still checks the type and size."),
    item("file-field", "File Field", "Choose a file with a native file input styled like Mero buttons.",
      `
      <div class="mero-field">
        <label class="mero-label" for="demo-file-field">Favicon</label>
        <input class="mero-file" id="demo-file-field" name="favicon" type="file" accept="image/png,image/svg+xml" aria-describedby="demo-file-field-hint">
        <p class="mero-description" id="demo-file-field-hint">PNG or SVG, at least 512 px square.</p>
      </div>`,
      "Use it in a plain <form method=\"post\" enctype=\"multipart/form-data\">. The browser shows the chosen file name next to the button. For your own echo, such as a list of several files, put an element with data-mero-file-name in the same mero-field.", [
        ["Error", `
          <div class="mero-field">
            <label class="mero-label" for="demo-file-error">Watermark</label>
            <input class="mero-file" id="demo-file-error" name="watermark" type="file" accept="image/png" aria-invalid="true" aria-describedby="demo-file-error-message">
            <p class="mero-field-error" id="demo-file-error-message">The watermark must be a PNG under 1 MB.</p>
          </div>`, {
          description: "Ask for a different file after the server rejected the last one.",
          notes: "Render aria-invalid and the error from your server. The browser cannot keep the rejected file, so the person chooses it again.",
        }],
      ]),
    item("form", "Form", "Submit native fields to the server and render an HTML response in place.", `
      <form class="mero-stack" action="/demo/catalog/form" method="get"
        hx-get="/demo/catalog/form" hx-target="#catalog-form-result" hx-swap="innerHTML">
        <div class="mero-field">
          <label class="mero-label" for="demo-form-name">Name</label>
          <input class="mero-input" id="demo-form-name" name="name" autocomplete="given-name" required maxlength="80" placeholder="Taylor">
        </div>
        <button class="mero-button mero-button-primary" type="submit">Send to server</button>
        <div class="mero-form-status" id="catalog-form-result" role="status"></div>
      </form>`,
      "This demo uses a read-only GET. Use POST for changes and keep validation on the server.", [
        ["One-time credential", `
          <div class="mero-stack">
          <form class="mero-stack" method="post" action="/demo/catalog/form-credential" hx-post="/demo/catalog/form-credential"
            hx-target="#api-token-secret" data-mero-form data-mero-hold="Wait for the new token. Leaving now would lose it.">
            <div class="mero-field">
              <label class="mero-label" for="api-token-name">Token name</label>
              <input class="mero-input" id="api-token-name" name="name" required maxlength="40" value="Deploy bot">
            </div>
            <p class="mero-field-error" data-mero-form-error role="alert" hidden></p>
            <div class="mero-row">
              <button class="mero-button mero-button-primary" type="submit" id="api-token-create">
                <span class="mero-button-label">Create token</span>
                <span class="mero-indicator mero-spinner" aria-hidden="true"></span>
              </button>
            </div>
          </form>
          <div class="mero-stack" id="api-token-secret" data-mero-ephemeral
            data-mero-hold="Copy the token before you leave. It is shown only once."></div>
          </div>`, {
          description: "Create an API token and keep the page until the person has copied it.",
          notes: "While the request runs, and while the token is shown, Mero cancels boosted navigation and requests that would replace the token, undoes Back and asks before the page unloads. The token is cleared on I copied it, when a surrounding dialog closes and when the page is hidden. Render the secret only in this response, never in a page the server can send again.",
        }],
        ["Action outcome", `
          <form class="mero-stack" method="post" action="/demo/catalog/form-outcome" hx-post="/demo/catalog/form-outcome"
            hx-target="#rotate-key-result" hx-headers='{"Idempotency-Key":"rotate-demo-7f3a"}'
            data-mero-form data-mero-clear-passwords data-mero-action-expect="[data-rotated-key]" data-mero-action-unknown="#rotate-key-unknown">
            <div class="mero-field">
              <label class="mero-label" for="rotate-key-outcome">Simulated server response</label>
              <select class="mero-select" id="rotate-key-outcome" name="outcome">
                <option value="succeeded">Key rotated</option>
                <option value="rejected">Refused: wrong password</option>
                <option value="unknown">Gateway timeout</option>
                <option value="incomplete">200 without the new key</option>
              </select>
            </div>
            <div class="mero-field">
              <label class="mero-label" for="rotate-key-password">Your password</label>
              <input class="mero-input" id="rotate-key-password" name="password" type="password" autocomplete="current-password" required>
            </div>
            <p class="mero-field-error" data-mero-form-error role="alert" hidden></p>
            <div id="rotate-key-unknown" hidden>
              <div class="mero-alert mero-alert-warning">
                <strong class="mero-alert-title">The key may have rotated</strong>
                <p>Check the key list before you try again. A retry sends the same request ID, so the server will not rotate twice.</p>
              </div>
            </div>
            <div class="mero-row">
              <button class="mero-button mero-button-primary" type="submit">
                <span class="mero-button-label">Rotate signing key</span>
                <span class="mero-indicator mero-spinner" aria-hidden="true"></span>
              </button>
            </div>
            <div class="mero-form-status" id="rotate-key-result" role="status"></div>
          </form>`, {
          description: "Rotate a key and report whether it succeeded, was refused or has an unknown result.",
          notes: "The submit button gets data-mero-action-state. A 2xx response must contain data-mero-action-expect, otherwise the outcome is unknown and nothing is swapped. An unknown outcome reveals the data-mero-action-unknown panel and never closes the dialog or shows success, including a request aborted after it was sent. data-mero-clear-passwords empties password fields after every response. A retry resubmits the same form, so keep the idempotency key in the markup.",
        }],
      ["Two columns", `
      <form class="mero-form" action="/demo/catalog/form" method="get" style="inline-size:min(100%,40rem)"
        hx-get="/demo/catalog/form" hx-target="#catalog-form-grid-result" hx-swap="innerHTML">
        <fieldset class="mero-fieldset">
          <legend class="mero-label">Profile</legend>
          <div class="mero-form-grid">
            <div class="mero-field">
              <label class="mero-label" for="demo-grid-name">Name</label>
              <input class="mero-input" id="demo-grid-name" name="name" autocomplete="given-name" required maxlength="80" placeholder="Taylor">
            </div>
            <div class="mero-field">
              <label class="mero-label" for="demo-grid-email">Email</label>
              <input class="mero-input" id="demo-grid-email" name="email" type="email" autocomplete="email" aria-describedby="demo-grid-email-hint">
              <p class="mero-description" id="demo-grid-email-hint">Used for release notifications.</p>
            </div>
            <div class="mero-field">
              <label class="mero-label" for="demo-grid-team">Team</label>
              <select class="mero-select" id="demo-grid-team" name="team">
                <option>Platform</option>
                <option>Design</option>
                <option>Support</option>
              </select>
            </div>
            <div class="mero-field">
              <label class="mero-label" for="demo-grid-region">Region</label>
              <select class="mero-select" id="demo-grid-region" name="region">
                <option>Europe West</option>
                <option>US East</option>
              </select>
            </div>
            <div class="mero-field mero-field-wide">
              <label class="mero-label" for="demo-grid-notes">Notes</label>
              <textarea class="mero-textarea" id="demo-grid-notes" name="notes" rows="3"></textarea>
            </div>
          </div>
        </fieldset>
        <div class="mero-row">
          <button class="mero-button mero-button-primary" type="submit">Save profile</button>
        </div>
        <div class="mero-form-status" id="catalog-form-grid-result" role="status"></div>
      </form>`, {
        description: "Arrange a longer form in two columns that stack on small screens.",
        notes: "Put fields in a mero-form-grid. Fields fill two columns in source order, which is also the tab order, and add mero-field-wide to a field that needs the whole row, such as a text area. The grid stacks below 768 px and in containers too narrow for two fields, such as a dialog. Use a fieldset with a legend to name each group of fields.",
      }],
    ]),
    item("input", "Input", "A styled native input with browser validation and autocomplete.",
      field("demo-input", "Email address", 'name="email" autocomplete="email" placeholder="you@example.com"', { type: "email" })),
    item("input-group", "Input Group", "Combine a control and contextual prefix with a single outline.", `
      <div class="mero-field">
        <label class="mero-label" for="demo-input-group">Project URL</label>
        <div class="mero-input-group">
          <span class="mero-input-prefix" id="demo-project-prefix">mero.example/</span>
          <input class="mero-input" id="demo-input-group" aria-describedby="demo-project-prefix" name="project" placeholder="my-project">
        </div>
      </div>`),
    item("input-otp", "Input OTP", "Collect a six-digit code in one input with mobile autofill.",
      field("demo-otp", "Verification code", 'name="otp" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]{6}" maxlength="6" placeholder="000000"', { hint: "Enter the six digits from your authenticator.", className: "mero-input-otp" }),
      "A single field supports paste and full-code autofill."),
    item("label", "Label", "Name an input and expand its activation area.",
      field("demo-label", "Display name", 'name="displayName" placeholder="Your name"')),
    item("number-field", "Number Field", "Set numeric bounds and increments for a native field.",
      field("demo-number", "Seats", 'name="seats" min="1" max="50" step="1" value="5"', { type: "number" })),
    item("radio-group", "Radio Group", "Choose exactly one option from a labeled set.", `
      <fieldset class="mero-fieldset" data-mero-radio-group>
        <legend class="mero-label">Visibility</legend>
        <div class="mero-radio-group">
          <label><input class="mero-radio" type="radio" name="demo-visibility" value="private" checked> Private</label>
          <label><input class="mero-radio" type="radio" name="demo-visibility" value="team"> Team</label>
          <label><input class="mero-radio" type="radio" name="demo-visibility" value="public"> Public</label>
        </div>
      </fieldset>`),
    item("search-field", "Search Field", "Use a native search field with the platform’s clear affordance.",
      field("demo-search", "Find a component", 'name="q" placeholder="Buttons, drawers, tabs…"', { type: "search" }), undefined, [
        ["Filtered list", `
          <form class="mero-stack" role="search" action="/demo/catalog/search-results" method="get" data-mero-search
            hx-get="/demo/catalog/search-results" hx-trigger="input delay:250ms, submit" hx-sync="this:replace"
            hx-target="#search-demo-results" hx-select="#search-demo-results" hx-swap="outerHTML">
            ${field("search-demo-q", "Search projects", 'name="q" autocomplete="off"', { type: "search" }).trim()}
            <div class="mero-field">
              <label class="mero-label" for="search-demo-status">Status</label>
              <select class="mero-select" id="search-demo-status" name="status">
                <option value="" selected>Any status</option>
                <option value="active">Active</option>
                <option value="paused">Paused</option>
                <option value="archived">Archived (simulated server error)</option>
              </select>
            </div>
            <p class="mero-field-error" data-mero-search-error role="alert" hidden></p>
          </form>
          ${searchResults()}`, {
          description: "Filter a list as you type without losing it when the server fails.",
          notes: "Choose Archived to see a failed read: the list keeps its previous results, the error explains why and the status select returns to the filter the list shows. Mero also skips a 2xx response without the hx-select region, and loads a redirected response without it as a full page, such as a login page after the session expired.",
        }],
      ]),
    item("text-area", "Text Area", "Let users edit multiple lines of text with an optional autosizing surface.", `
      <div class="mero-field">
        <label class="mero-label" for="demo-textarea">Release summary</label>
        <textarea class="mero-textarea mero-textarea-autosize" id="demo-textarea" name="summary" rows="3" placeholder="What changed?"></textarea>
      </div>`),
    item("text-field", "Text Field", "Compose a label, input, and hint into a reusable form field.",
      field("demo-text-field", "Repository name", 'name="repository" required maxlength="64" placeholder="mero-ui"', { hint: "This name is visible in the workspace." })),
  ]),
]
