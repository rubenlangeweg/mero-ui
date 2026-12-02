import { browserConfig } from "../scripts/browser-config.mjs";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const root = new URL("../", import.meta.url);
const playwright = await import(browserConfig.playwrightModule || "playwright").catch(error => {
  if (error.code === "ERR_MODULE_NOT_FOUND" && !browserConfig.playwrightModule) return null;
  throw error;
});

test("issue #86: core File Input and Drop Zone echo and accept files whatever the input's name",
  { skip: !playwright && "Install Playwright to run the browser regression" }, async t => {
    const engine = browserConfig.engine || "chromium";
    const browser = await playwright[engine].launch({ executablePath: engine === "chromium" ? browserConfig.chromeExecutable : undefined });
    t.after(() => browser.close());
    const page = await browser.newPage({ reducedMotion: "reduce" });
    page.setDefaultTimeout(5000);
    const errors = [];
    page.on("pageerror", error => errors.push(error.message));

    const assets = { "/mero.css": ["text/css", "ui/mero.css"], "/mero.js": ["text/javascript", "ui/mero.js"] };
    const html = `<!doctype html><html lang="en"><head>
      <link rel="stylesheet" href="/mero.css"><script defer src="/mero.js"></script>
    </head><body>
      <form id="upload" method="post" enctype="multipart/form-data" action="/import">
        <div class="mero-field">
          <label class="mero-label" for="logo">Favicon</label>
          <input class="mero-file" id="logo" name="favicon" type="file" accept="image/png" aria-describedby="logo-hint">
          <p class="mero-description" id="logo-hint">PNG, 512 px.</p>
          <span data-mero-file-name aria-live="polite"></span>
        </div>
        <div class="mero-field">
          <label class="mero-label" for="sheet">Import</label>
          <div class="mero-drop-zone" id="zone" data-mero-drop>
            <input class="mero-file" id="sheet" name="import" type="file" multiple>
            <p aria-hidden="true"><strong>Drop CSV files here</strong></p>
            <span id="echo" data-mero-file-name aria-live="polite"></span>
          </div>
        </div>
        <fieldset disabled>
          <div class="mero-drop-zone" id="locked-zone" data-mero-drop>
            <input class="mero-file" id="locked" name="locked" type="file" aria-label="Locked">
            <span data-mero-file-name></span>
          </div>
        </fieldset>
        <button class="mero-button" type="reset">Reset</button>
      </form>
      <div class="mero-field">
        <label class="mero-label" for="outside">Attachment</label>
        <input class="mero-file" id="outside" name="attachment" type="file" form="upload">
        <span id="outside-echo" data-mero-file-name></span>
      </div>
    </body></html>`;
    await page.route("http://mero.test/**", async route => {
      const { pathname } = new URL(route.request().url());
      if (pathname === "/") return route.fulfill({ contentType: "text/html", body: html });
      const asset = assets[pathname];
      if (!asset) return route.fulfill({ status: 404, body: "" });
      return route.fulfill({ contentType: asset[0], body: await readFile(new URL(asset[1], root), "utf8") });
    });
    await page.goto("http://mero.test/");
    await page.waitForFunction(() => window.MeroUI);
    assert.equal(await page.locator("#zone").getAttribute("data-mero-drop-ready"), "", "mero.js marks the zone ready");
    assert.equal(await page.locator("#sheet").evaluate(input => getComputedStyle(input).opacity), "0", "the ready zone covers itself with the input");

    const file = name => ({ name, mimeType: "text/csv", buffer: Buffer.from("a,b\n1,2\n") });
    await page.locator("#logo").setInputFiles({ name: "favicon.png", mimeType: "image/png", buffer: Buffer.from([137, 80, 78, 71]) });
    assert.equal(await page.locator(".mero-field").first().locator("[data-mero-file-name]").textContent(), "favicon.png");

    await page.locator("#sheet").setInputFiles(file("first.csv"));
    assert.equal(await page.locator("#echo").textContent(), "first.csv");

    const dragging = () => page.locator("#zone").evaluate(zone => zone.hasAttribute("data-dragging"));
    const fire = (type, names = []) => page.locator("#zone strong").evaluate((target, [type, names]) => {
      const transfer = new DataTransfer();
      for (const name of names) transfer.items.add(new File(["a,b\n"], name, { type: "text/csv" }));
      const event = new DragEvent(type, { bubbles: true, cancelable: true, dataTransfer: transfer });
      target.dispatchEvent(event);
      return event.defaultPrevented;
    }, [type, names]);

    assert.equal(await fire("dragenter", ["a.csv"]), true, "dragenter with files is accepted");
    assert.equal(await dragging(), true);
    assert.equal(await fire("dragover", ["a.csv"]), true, "dragover with files allows the drop");
    await page.locator("#zone").evaluate(zone => zone.dispatchEvent(new DragEvent("dragleave", { bubbles: true, relatedTarget: document.body })));
    assert.equal(await dragging(), false, "leaving the zone clears data-dragging");

    await fire("dragenter", ["a.csv"]);
    const changes = page.locator("#sheet").evaluate(input => new Promise(resolve => input.addEventListener("change", () => resolve(true), { once: true })));
    assert.equal(await fire("drop", ["orders.csv", "returns.csv"]), true, "the zone takes the drop instead of the browser");
    assert.equal(await changes, true, "a drop fires change on the input");
    assert.equal(await dragging(), false);
    assert.deepEqual(await page.locator("#sheet").evaluate(input => Array.from(input.files, file => file.name)), ["orders.csv", "returns.csv"]);
    assert.equal(await page.locator("#echo").textContent(), "orders.csv, returns.csv");

    const sent = await page.evaluate(() => new FormData(document.querySelector("form")).getAll("import").map(file => file.name));
    assert.deepEqual(sent, ["orders.csv", "returns.csv"], "the dropped files submit under the input's own name");

    const lockedDrop = await page.locator("#locked-zone").evaluate(zone => {
      const transfer = new DataTransfer();
      transfer.items.add(new File(["x"], "locked.csv", { type: "text/csv" }));
      const event = new DragEvent("drop", { bubbles: true, cancelable: true, dataTransfer: transfer });
      zone.dispatchEvent(event);
      return { prevented: event.defaultPrevented, files: zone.querySelector("input").files.length, echo: zone.querySelector("[data-mero-file-name]").textContent };
    });
    assert.deepEqual(lockedDrop, { prevented: false, files: 0, echo: "" }, "an input disabled by its fieldset ignores drops");

    await page.locator("#outside").setInputFiles(file("outside.csv"));
    assert.equal(await page.locator("#outside-echo").textContent(), "outside.csv");

    await page.getByRole("button", { name: "Reset" }).click();
    await page.waitForFunction(() => document.querySelector("#echo").textContent === "");
    assert.equal(await page.locator("#echo").isVisible(), false, "an empty echo is hidden");
    await page.waitForFunction(() => document.querySelector("#outside-echo").textContent === "");
    assert.equal(await page.locator("#outside").evaluate(input => input.files.length), 0, "reset follows form ownership");

    assert.deepEqual(errors, []);
  });

test("issue #86: the workspace upload form works when its file input is not named photo",
  { skip: !playwright && "Install Playwright to run the browser regression" }, async t => {
    const engine = browserConfig.engine || "chromium";
    const browser = await playwright[engine].launch({ executablePath: engine === "chromium" ? browserConfig.chromeExecutable : undefined });
    t.after(() => browser.close());
    const page = await browser.newPage({ reducedMotion: "reduce" });
    page.setDefaultTimeout(5000);
    const errors = [];
    page.on("pageerror", error => errors.push(error.message));

    const assets = {
      "/mero.js": ["text/javascript", "ui/mero.js"],
      "/mero-workspace.js": ["text/javascript", "ui/mero-workspace.js"],
      "/htmx.js": ["text/javascript", "public/vendor/htmx.min.js"],
    };
    const html = `<!doctype html><html lang="en"><head>
      <script src="/htmx.js"></script><script defer src="/mero.js"></script><script defer src="/mero-workspace.js"></script>
    </head><body>
      <form method="post" enctype="multipart/form-data" hx-post="/upload" hx-encoding="multipart/form-data" hx-target="find output" data-mero-ws-upload>
        <label class="mero-ws-drop"><input name="attachment" type="file" aria-label="Attachment"></label>
        <span class="mero-ws-file-name"></span>
        <button type="submit">Upload</button>
        <output></output>
      </form>
    </body></html>`;
    await page.route("http://mero.test/**", async route => {
      const { pathname } = new URL(route.request().url());
      if (pathname === "/") return route.fulfill({ contentType: "text/html", body: html });
      if (pathname === "/upload") return route.fulfill({ contentType: "text/html", body: "notes.pdf received" });
      const asset = assets[pathname];
      if (!asset) return route.fulfill({ status: 404, body: "" });
      return route.fulfill({ contentType: asset[0], body: await readFile(new URL(asset[1], root), "utf8") });
    });
    await page.goto("http://mero.test/");
    await page.waitForFunction(() => window.MeroUI && window.htmx);

    await page.locator('input[type="file"]').setInputFiles({ name: "notes.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.4") });
    assert.equal(await page.locator(".mero-ws-file-name").textContent(), "notes.pdf");
    await page.getByRole("button", { name: "Upload" }).click();
    await page.locator("output").filter({ hasText: "notes.pdf received" }).waitFor();
    assert.deepEqual(errors, []);
  });

test("issue #86: without scripts the drop zone shows the native input and its chosen file",
  { skip: !playwright && "Install Playwright to run the browser regression" }, async t => {
    const engine = browserConfig.engine || "chromium";
    const browser = await playwright[engine].launch({ executablePath: engine === "chromium" ? browserConfig.chromeExecutable : undefined });
    t.after(() => browser.close());
    const context = await browser.newContext({ javaScriptEnabled: false });
    const page = await context.newPage();
    page.setDefaultTimeout(5000);
    const css = await readFile(new URL("ui/mero.css", root), "utf8");
    await page.setContent(`<!doctype html><html lang="en"><head><style>${css}</style></head><body>
      <form method="post" enctype="multipart/form-data">
        <div class="mero-drop-zone" data-mero-drop>
          <input class="mero-file" id="sheet" name="import" type="file" aria-label="Import">
          <p><strong>Drop a CSV file</strong></p>
        </div>
      </form></body></html>`);
    const input = page.locator("#sheet");
    assert.equal(await input.evaluate(el => getComputedStyle(el).opacity), "1");
    assert.equal(await input.isVisible(), true);
    const box = await input.boundingBox();
    assert.ok(box.width > 0 && box.height > 0, "the native input takes up space in the zone");
  });

test("issue #86: a workspace upload is stale when any of its file inputs changed",
  { skip: !playwright && "Install Playwright to run the browser regression" }, async t => {
    const engine = browserConfig.engine || "chromium";
    const browser = await playwright[engine].launch({ executablePath: engine === "chromium" ? browserConfig.chromeExecutable : undefined });
    t.after(() => browser.close());
    const page = await browser.newPage({ reducedMotion: "reduce" });
    page.setDefaultTimeout(5000);
    const errors = [];
    page.on("pageerror", error => errors.push(error.message));
    const assets = {
      "/mero.js": ["text/javascript", "ui/mero.js"],
      "/mero-workspace.js": ["text/javascript", "ui/mero-workspace.js"],
      "/htmx.js": ["text/javascript", "public/vendor/htmx.min.js"],
    };
    const html = `<!doctype html><html lang="en"><head>
      <script src="/htmx.js"></script><script defer src="/mero.js"></script><script defer src="/mero-workspace.js"></script>
    </head><body>
      <form method="post" enctype="multipart/form-data" hx-post="/upload" hx-encoding="multipart/form-data" hx-target="find output" hx-sync="this:replace" data-mero-ws-upload>
        <input name="notes" type="file" aria-label="Notes">
        <input name="photo" type="file" aria-label="Photo">
        <button type="submit">Upload</button>
        <output></output>
      </form>
    </body></html>`;
    let release;
    const delayed = new Promise(resolve => { release = resolve; });
    await page.route("http://mero.test/**", async route => {
      const { pathname } = new URL(route.request().url());
      if (pathname === "/") return route.fulfill({ contentType: "text/html", body: html });
      if (pathname === "/upload") { await delayed; return route.fulfill({ contentType: "text/html", body: "A.png passed" }); }
      const asset = assets[pathname];
      if (!asset) return route.fulfill({ status: 404, body: "" });
      return route.fulfill({ contentType: asset[0], body: await readFile(new URL(asset[1], root), "utf8") });
    });
    await page.goto("http://mero.test/");
    await page.waitForFunction(() => window.MeroUI && window.htmx);
    const photo = page.getByLabel("Photo");
    const png = name => ({ name, mimeType: "image/png", buffer: Buffer.from([137, 80, 78, 71]) });
    await photo.setInputFiles(png("A.png"));
    await Promise.all([page.waitForRequest("**/upload"), page.getByRole("button", { name: "Upload" }).click()]);
    await photo.setInputFiles(png("B.png"));
    await page.evaluate(() => document.addEventListener("htmx:finally:request", () => { document.body.dataset.settled = "true"; }, { once: true }));
    release();
    await page.waitForFunction(() => document.body.dataset.settled === "true");
    assert.equal(await page.locator("output").textContent(), "", "the answer for A.png does not show after B.png was chosen");
    assert.deepEqual(errors, []);
  });

test("issue #86: a ready zone overlays a wrapped input and echoes a file chosen before mero.js ran",
  { skip: !playwright && "Install Playwright to run the browser regression" }, async t => {
    const engine = browserConfig.engine || "chromium";
    const browser = await playwright[engine].launch({ executablePath: engine === "chromium" ? browserConfig.chromeExecutable : undefined });
    t.after(() => browser.close());
    const page = await browser.newPage({ reducedMotion: "reduce" });
    page.setDefaultTimeout(5000);
    const css = await readFile(new URL("ui/mero.css", root), "utf8");
    await page.setContent(`<!doctype html><html lang="en"><head><style>${css}</style></head><body>
      <div class="mero-drop-zone" id="zone" data-mero-drop>
        <div class="mero-field"><input class="mero-file" id="sheet" name="import" type="file" aria-label="Import"></div>
        <p><strong>Drop a CSV file</strong></p>
        <span id="echo" data-mero-file-name></span>
      </div></body></html>`);
    await page.locator("#sheet").setInputFiles({ name: "early.csv", mimeType: "text/csv", buffer: Buffer.from("a") });
    await page.addScriptTag({ content: await readFile(new URL("ui/mero.js", root), "utf8") });
    await page.waitForFunction(() => document.querySelector("#zone").hasAttribute("data-mero-drop-ready"));
    assert.equal(await page.locator("#echo").textContent(), "early.csv", "the echo shows the earlier choice once the native name is hidden");
    await page.locator("#sheet").evaluate(input => {
      const fresh = Object.assign(document.createElement("input"), { type: "file", name: "import", className: "mero-file", id: "sheet" });
      input.replaceWith(fresh);
      window.MeroUI.init(document.querySelector("#zone"));
    });
    assert.equal(await page.locator("#echo").textContent(), "", "init clears the name of a file the replaced input no longer holds");
    const [zone, input] = await Promise.all([page.locator("#zone").boundingBox(), page.locator("#sheet").boundingBox()]);
    for (const key of ["x", "y", "width", "height"]) assert.ok(Math.abs(zone[key] - input[key]) <= 2, `the wrapped input covers the zone (${key})`);
  });

test("issue #86: a workspace upload tracks a file input attached with the form attribute",
  { skip: !playwright && "Install Playwright to run the browser regression" }, async t => {
    const engine = browserConfig.engine || "chromium";
    const browser = await playwright[engine].launch({ executablePath: engine === "chromium" ? browserConfig.chromeExecutable : undefined });
    t.after(() => browser.close());
    const page = await browser.newPage({ reducedMotion: "reduce" });
    page.setDefaultTimeout(5000);
    const errors = [];
    page.on("pageerror", error => errors.push(error.message));
    const assets = {
      "/mero.js": ["text/javascript", "ui/mero.js"],
      "/mero-workspace.js": ["text/javascript", "ui/mero-workspace.js"],
      "/htmx.js": ["text/javascript", "public/vendor/htmx.min.js"],
    };
    const html = `<!doctype html><html lang="en"><head>
      <script src="/htmx.js"></script><script defer src="/mero.js"></script><script defer src="/mero-workspace.js"></script>
    </head><body>
      <input name="photo" type="file" form="upload" multiple aria-label="Photo">
      <input name="other" type="file" form="elsewhere" aria-label="Other">
      <form id="upload" method="post" enctype="multipart/form-data" hx-post="/upload" hx-encoding="multipart/form-data" hx-target="find output" hx-sync="this:replace" data-mero-ws-upload>
        <input type="file" aria-label="Unsubmitted">
        <input name="archive" type="file" aria-label="Archive" disabled>
        <button type="submit">Upload</button>
        <output></output>
      </form>
      <form id="elsewhere"></form>
    </body></html>`;
    let release;
    let delayed = new Promise(resolve => { release = resolve; });
    await page.route("http://mero.test/**", async route => {
      const { pathname } = new URL(route.request().url());
      if (pathname === "/") return route.fulfill({ contentType: "text/html", body: html });
      if (pathname === "/upload") { await delayed; return route.fulfill({ contentType: "text/html", body: "A.png passed" }); }
      const asset = assets[pathname];
      if (!asset) return route.fulfill({ status: 404, body: "" });
      return route.fulfill({ contentType: asset[0], body: await readFile(new URL(asset[1], root), "utf8") });
    });
    await page.goto("http://mero.test/");
    await page.waitForFunction(() => window.MeroUI && window.htmx);
    const png = name => ({ name, mimeType: "image/png", buffer: Buffer.from([137, 80, 78, 71]) });
    const upload = async change => {
      await page.evaluate(() => { delete document.body.dataset.settled; document.querySelector("output").textContent = ""; });
      await Promise.all([page.waitForRequest("**/upload"), page.getByRole("button", { name: "Upload" }).click()]);
      await change();
      await page.evaluate(() => document.addEventListener("htmx:finally:request", () => { document.body.dataset.settled = "true"; }, { once: true }));
      release();
      await page.waitForFunction(() => document.body.dataset.settled === "true");
      delayed = new Promise(resolve => { release = resolve; });
      return page.locator("output").textContent();
    };
    await page.getByLabel("Photo").setInputFiles(png("A.png"));
    assert.equal(await upload(() => page.getByLabel("Photo").setInputFiles(png("B.png"))), "", "a changed form-owned photo makes the answer stale");
    assert.equal(await upload(() => page.getByLabel("Other").setInputFiles(png("C.png"))), "A.png passed", "an input owned by another form does not");
    assert.equal(await upload(() => page.getByLabel("Unsubmitted").setInputFiles(png("D.png"))), "A.png passed", "an unnamed input is not submitted, so it does not");
    await page.getByLabel("Photo").setInputFiles([png("A.png"), png("B.png")]);
    const dropLater = () => page.getByLabel("Photo").evaluate(input => {
      const transfer = new DataTransfer();
      transfer.items.add(input.files[0]);
      input.files = transfer.files;
      input.dispatchEvent(new Event("change", { bubbles: true }));
    });
    assert.equal(await upload(dropLater), "", "removing a later file of a multiple input makes the answer stale");
    // Lock the photo as hx-disable would once the request starts, then reset the form while it is pending.
    await page.evaluate(() => document.addEventListener("htmx:before:request", () => { document.querySelector('[name="photo"]').disabled = true; }, { capture: true, once: true }));
    assert.equal(await upload(() => page.evaluate(() => document.querySelector("#upload").reset())), "", "clearing a locked input during the request makes the answer stale");
    // An input disabled before submit was never sent, so clearing it does not make the answer stale.
    await page.getByLabel("Photo").setInputFiles(png("A.png"));
    await page.getByLabel("Archive").evaluate(input => {
      const transfer = new DataTransfer();
      transfer.items.add(new File(["x"], "old.png", { type: "image/png" }));
      input.files = transfer.files;
    });
    assert.equal(await upload(() => page.getByLabel("Archive").evaluate(input => { input.value = ""; })), "A.png passed", "clearing an input that was disabled before submit keeps the answer");
    assert.deepEqual(errors, []);
  });
