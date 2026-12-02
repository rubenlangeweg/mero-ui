import { browserConfig } from "../scripts/browser-config.mjs";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const root = new URL("../", import.meta.url);
const playwright = await import(browserConfig.playwrightModule || "playwright").catch(error => {
  if (error.code === "ERR_MODULE_NOT_FOUND" && !browserConfig.playwrightModule) return null;
  throw error;
});

test("issue #81: data-mero-lock makes a host widget, its buttons included, inert while its data-mero-form is pending",
  { skip: !playwright && "Install Playwright to run the browser regression" }, async t => {
    const engine = browserConfig.engine || "chromium";
    const browser = await playwright[engine].launch({ executablePath: engine === "chromium" ? browserConfig.chromeExecutable : undefined });
    t.after(() => browser.close());
    const page = await browser.newPage({ reducedMotion: "reduce" });
    page.setDefaultTimeout(5000);
    const errors = [];
    page.on("pageerror", err => errors.push(err.message));

    const assets = {
      "/mero.css": ["text/css", "ui/mero.css"],
      "/mero.js": ["text/javascript", "ui/mero.js"],
      "/mero-forms.js": ["text/javascript", "ui/mero-forms.js"],
      "/htmx.js": ["text/javascript", "public/vendor/htmx.min.js"],
    };
    const html = `<!doctype html><html lang="en"><head>
      <link rel="stylesheet" href="/mero.css">
      <script src="/htmx.js"></script>
      <script defer src="/mero.js"></script>
      <script defer src="/mero-forms.js"></script>
    </head><body>
      <form id="doc-form" data-mero-form hx-post="/save" hx-swap="none">
        <div id="editor" data-mero-lock>
          <div role="toolbar" aria-label="Formatting">
            <button id="insert-table" type="button" onclick="document.getElementById('body').value += '|table|'">Insert table</button>
          </div>
          <div id="surface" contenteditable="true">Draft</div>
          <textarea id="body" name="body" aria-label="Body">Draft</textarea>
          <dialog id="table-dialog" aria-label="Table">
            <button id="dialog-insert" type="button" onclick="document.getElementById('body').value += '|row|'">Insert row</button>
            <button id="dialog-save" type="submit">Save from dialog</button>
          </dialog>
        </div>
        <button id="other" type="button">Outside the lock</button>
        <p data-mero-form-error role="alert" hidden></p>
        <button id="save" type="submit">Save</button>
      </form>
    </body></html>`;

    let arrived = null;
    let release = null;
    const bodies = [];
    await page.route("http://mero.test/**", async route => {
      const { pathname } = new URL(route.request().url());
      if (pathname === "/") return route.fulfill({ contentType: "text/html", body: html });
      if (assets[pathname]) {
        const [contentType, file] = assets[pathname];
        return route.fulfill({ contentType, body: await readFile(new URL(file, root)) });
      }
      if (pathname === "/save") {
        bodies.push(route.request().postData() || "");
        arrived?.();
        await new Promise(resolve => { release = resolve; });
        return route.fulfill({ status: 500, headers: { "Mero-Form-Error": "Try again" }, body: "" });
      }
      return route.fulfill({ status: 404, body: "" });
    });

    await page.goto("http://mero.test/");
    await page.waitForFunction(() => Boolean(window.MeroUI && window.htmx));

    const waitArrived = new Promise(resolve => { arrived = resolve; });
    await page.locator("#save").click();
    await waitArrived;
    assert.match(bodies[0], /body=Draft/, "the locked textarea still submits");
    assert.deepEqual(await page.evaluate(() => ({
      editor: document.getElementById("editor").inert,
      surface: document.getElementById("surface").inert,
      body: document.getElementById("body").inert,
      other: document.getElementById("other").inert,
    })), { editor: true, surface: false, body: false, other: false }, "Mero locks the wrapper as one widget");

    const box = await page.locator("#insert-table").boundingBox();
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    assert.equal(await page.locator("#body").inputValue(), "Draft", "the toolbar cannot change the draft while the save is pending");

    release();
    await page.locator("[data-mero-form-error]").waitFor({ state: "visible" });
    assert.equal(await page.locator("#editor").evaluate(el => el.inert), false, "the lock is released on settle");
    await page.locator("#insert-table").click();
    assert.equal(await page.locator("#body").inputValue(), "Draft|table|");

    // A modal dialog open inside the wrapper escapes the wrapper's inert, so Mero locks it too.
    await page.evaluate(() => document.getElementById("table-dialog").showModal());
    const waitDialogArrived = new Promise(resolve => { arrived = resolve; });
    await page.locator("#dialog-save").click();
    await waitDialogArrived;
    assert.equal(await page.locator("#table-dialog").evaluate(el => el.inert), true, "the open modal dialog is locked");
    const dialogBox = await page.locator("#dialog-insert").boundingBox();
    await page.mouse.click(dialogBox.x + dialogBox.width / 2, dialogBox.y + dialogBox.height / 2);
    assert.equal(await page.locator("#body").inputValue(), "Draft|table|", "a button in the modal dialog cannot change the draft while pending");
    release();
    await page.waitForFunction(() => !document.getElementById("table-dialog").inert && !document.getElementById("editor").inert);
    await page.locator("#dialog-insert").click();
    assert.equal(await page.locator("#body").inputValue(), "Draft|table||row|");
    assert.deepEqual(errors, []);
  });

test("issue #81: modal dialogs in a data-mero-lock wrapper are locked even inside a root widget or an inert section",
  { skip: !playwright && "Install Playwright to run the browser regression" }, async t => {
    const engine = browserConfig.engine || "chromium";
    const browser = await playwright[engine].launch({ executablePath: engine === "chromium" ? browserConfig.chromeExecutable : undefined });
    t.after(() => browser.close());
    const page = await browser.newPage({ reducedMotion: "reduce" });
    page.setDefaultTimeout(5000);
    const errors = [];
    page.on("pageerror", err => errors.push(err.message));

    const assets = {
      "/mero.css": ["text/css", "ui/mero.css"],
      "/mero.js": ["text/javascript", "ui/mero.js"],
      "/mero-forms.js": ["text/javascript", "ui/mero-forms.js"],
      "/htmx.js": ["text/javascript", "public/vendor/htmx.min.js"],
    };
    const html = `<!doctype html><html lang="en"><head>
      <link rel="stylesheet" href="/mero.css">
      <script src="/htmx.js"></script>
      <script defer src="/mero.js"></script>
      <script defer src="/mero-forms.js"></script>
    </head><body>
      <form id="doc-form" data-mero-form hx-post="/save" hx-swap="none">
        <div id="root-editor" contenteditable="true">
          <dialog id="host-dialog" data-mero-lock aria-label="Lock host"><button type="button">Insert</button></dialog>
          <div id="nested-lock" data-mero-lock contenteditable="false">
            <dialog id="nested-dialog" aria-label="Nested"><button type="button">Insert</button></dialog>
          </div>
        </div>
        <div id="lock" data-mero-lock>
          <section id="host-inert" inert>
            <dialog id="inert-dialog" aria-label="Inside inert"><button type="button">Insert</button></dialog>
          </section>
        </div>
        <p data-mero-form-error role="alert" hidden></p>
        <button id="save" type="submit">Save</button>
      </form>
      <div id="page-lock" data-mero-lock>
        <form id="other-form" data-mero-form hx-post="/save" hx-swap="none">
          <dialog id="unlocked-dialog" aria-label="Not opted in"><button type="button">Help</button></dialog>
          <button type="submit">Save</button>
        </form>
      </div>
    </body></html>`;

    let arrived = null;
    let release = null;
    await page.route("http://mero.test/**", async route => {
      const { pathname } = new URL(route.request().url());
      if (pathname === "/") return route.fulfill({ contentType: "text/html", body: html });
      if (assets[pathname]) {
        const [contentType, file] = assets[pathname];
        return route.fulfill({ contentType, body: await readFile(new URL(file, root)) });
      }
      if (pathname === "/save") {
        arrived?.();
        await new Promise(resolve => { release = resolve; });
        return route.fulfill({ status: 500, body: "" });
      }
      return route.fulfill({ status: 404, body: "" });
    });

    await page.goto("http://mero.test/");
    await page.waitForFunction(() => Boolean(window.MeroUI && window.htmx));
    const state = () => page.evaluate(() => ({
      nested: document.getElementById("nested-dialog").inert,
      insideInert: document.getElementById("inert-dialog").inert,
      host: document.getElementById("host-dialog").inert,
      section: document.getElementById("host-inert").hasAttribute("inert"),
    }));
    const settledState = { nested: false, insideInert: false, host: false, section: true };

    for (const id of ["nested-dialog", "inert-dialog", "host-dialog"]) {
      await page.evaluate(id => document.getElementById(id).showModal(), id);
      const waitArrived = new Promise(resolve => { arrived = resolve; });
      await page.evaluate(() => document.getElementById("doc-form").requestSubmit());
      await waitArrived;
      const pending = await state();
      assert.equal({ "nested-dialog": pending.nested, "inert-dialog": pending.insideInert, "host-dialog": pending.host }[id], true, `${id} is locked while pending`);
      assert.equal(pending.section, true);
      release();
      await page.waitForFunction(() => !document.getElementById("doc-form").hasAttribute("aria-busy"));
      assert.deepEqual(await state(), settledState, "settle releases only Mero's locks");
      await page.evaluate(id => document.getElementById(id).close(), id);
    }

    // A data-mero-lock wrapper around the whole form is not an opt-in inside it: its modal stays usable.
    await page.evaluate(() => document.getElementById("unlocked-dialog").showModal());
    const waitArrived = new Promise(resolve => { arrived = resolve; });
    await page.evaluate(() => document.getElementById("other-form").requestSubmit());
    await waitArrived;
    assert.equal(await page.locator("#unlocked-dialog").evaluate(el => el.inert), false, "a modal outside any lock inside the form is not locked");
    release();
    await page.waitForFunction(() => !document.getElementById("other-form").hasAttribute("aria-busy"));
    assert.deepEqual(errors, []);
  });

test("issue #81: a dialog closed when the request starts and opened mid-request stays locked inside a data-mero-lock wrapper",
  { skip: !playwright && "Install Playwright to run the browser regression" }, async t => {
    const engine = browserConfig.engine || "chromium";
    const browser = await playwright[engine].launch({ executablePath: engine === "chromium" ? browserConfig.chromeExecutable : undefined });
    t.after(() => browser.close());
    const page = await browser.newPage({ reducedMotion: "reduce" });
    page.setDefaultTimeout(5000);
    const errors = [];
    page.on("pageerror", err => errors.push(err.message));

    const assets = {
      "/mero.css": ["text/css", "ui/mero.css"],
      "/mero.js": ["text/javascript", "ui/mero.js"],
      "/mero-forms.js": ["text/javascript", "ui/mero-forms.js"],
      "/htmx.js": ["text/javascript", "public/vendor/htmx.min.js"],
    };
    const html = `<!doctype html><html lang="en"><head>
      <link rel="stylesheet" href="/mero.css">
      <script src="/htmx.js"></script>
      <script defer src="/mero.js"></script>
      <script defer src="/mero-forms.js"></script>
    </head><body>
      <form id="doc-form" data-mero-form hx-post="/save" hx-swap="none">
        <div id="editor" data-mero-lock>
          <dialog id="late-dialog" aria-label="Link">
            <input id="late-field" name="href" value="a" aria-label="Link">
            <div id="late-surface" contenteditable="true">Caption</div>
          </dialog>
        </div>
        <p data-mero-form-error role="alert" hidden></p>
        <button id="save" type="submit">Save</button>
      </form>
    </body></html>`;

    let arrived = null;
    let release = null;
    await page.route("http://mero.test/**", async route => {
      const { pathname } = new URL(route.request().url());
      if (pathname === "/") return route.fulfill({ contentType: "text/html", body: html });
      if (assets[pathname]) {
        const [contentType, file] = assets[pathname];
        return route.fulfill({ contentType, body: await readFile(new URL(file, root)) });
      }
      if (pathname === "/save") {
        arrived?.();
        await new Promise(resolve => { release = resolve; });
        return route.fulfill({ status: 500, body: "" });
      }
      return route.fulfill({ status: 404, body: "" });
    });

    await page.goto("http://mero.test/");
    await page.waitForFunction(() => Boolean(window.MeroUI && window.htmx));
    const locks = () => page.evaluate(() => ({
      field: document.getElementById("late-field").inert,
      surface: document.getElementById("late-surface").inert,
    }));

    const waitArrived = new Promise(resolve => { arrived = resolve; });
    await page.locator("#save").click();
    await waitArrived;
    // Host code opens the modal while the save is pending; a modal does not inherit the wrapper's inert.
    await page.evaluate(() => document.getElementById("late-dialog").showModal());
    assert.deepEqual(await locks(), { field: true, surface: true }, "the dialog's field and widget keep their own locks");
    const box = await page.locator("#late-field").boundingBox();
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    await page.keyboard.type("z");
    assert.equal(await page.locator("#late-field").inputValue(), "a", "the field cannot be edited while pending");

    release();
    await page.waitForFunction(() => !document.getElementById("late-field").inert);
    assert.deepEqual(await locks(), { field: false, surface: false }, "settle releases them");
    await page.locator("#late-field").fill("b");
    assert.equal(await page.locator("#late-field").inputValue(), "b");
    assert.deepEqual(errors, []);
  });
