import { browserConfig } from "../scripts/browser-config.mjs";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const root = new URL("../", import.meta.url);
const playwright = await import(browserConfig.playwrightModule || "playwright").catch(error => {
  if (error.code === "ERR_MODULE_NOT_FOUND" && !browserConfig.playwrightModule) return null;
  throw error;
});

test("issue #82: a dialog cannot be dismissed while its data-mero-form request is pending",
  { skip: !playwright && "Install Playwright to run the browser regression", timeout: 60_000 }, async t => {
    const engine = browserConfig.engine || "chromium";
    const browser = await playwright[engine].launch({ executablePath: engine === "chromium" ? browserConfig.chromeExecutable : undefined });
    t.after(() => browser.close());
    const page = await browser.newPage({ reducedMotion: "reduce", viewport: { width: 1000, height: 700 } });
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
      <button id="opener" type="button" data-mero-open="edit">Edit</button>
      <dialog id="edit" class="mero-dialog" aria-labelledby="edit-title">
        <h2 id="edit-title">Edit association</h2>
        <button id="close-x" type="button" data-mero-close aria-label="Close">×</button>
        <form id="edit-form" data-mero-form hx-post="/save" hx-swap="none">
          <input id="name" name="name" value="Alpha" aria-label="Name">
          <p data-mero-form-error role="alert" hidden></p>
          <button id="cancel" type="button" data-mero-close>Cancel</button>
          <button id="save" type="submit">Save</button>
        </form>
      </dialog>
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
        return route.fulfill({ status: 500, headers: { "Mero-Form-Error": "Try again" }, body: "" });
      }
      return route.fulfill({ status: 404, body: "" });
    });

    await page.goto("http://mero.test/");
    await page.waitForFunction(() => Boolean(window.MeroUI && window.htmx));
    const isOpen = () => page.locator("#edit").evaluate(dialog => dialog.open);
    const closersDisabled = () => page.evaluate(() => [document.getElementById("close-x").disabled, document.getElementById("cancel").disabled]);

    await page.locator("#opener").click();
    assert.equal(await isOpen(), true);
    const waitArrived = new Promise(resolve => { arrived = resolve; });
    await page.locator("#save").click();
    await waitArrived;

    assert.deepEqual(await closersDisabled(), [true, true], "the dialog's close controls are disabled while pending");
    await page.locator("#cancel").click({ force: true });
    assert.equal(await isOpen(), true, "Cancel cannot close the dialog mid-save");
    await page.keyboard.press("Escape");
    await page.keyboard.press("Escape");
    assert.equal(await isOpen(), true, "Escape cannot close the dialog mid-save");
    await page.mouse.click(5, 5);
    assert.equal(await isOpen(), true, "a backdrop click cannot close the dialog mid-save");

    release();
    await page.locator("[data-mero-form-error]").waitFor({ state: "visible" });
    assert.deepEqual(await closersDisabled(), [false, false], "the close controls are released with the submit buttons");
    assert.equal(await page.locator("#save").evaluate(button => button.disabled), false);
    await page.locator("#name").focus();
    await page.keyboard.press("Escape");
    assert.equal(await isOpen(), false, "Escape closes the dialog again once settled");

    await page.locator("#opener").click();
    await page.mouse.click(5, 5);
    assert.equal(await isOpen(), false, "a backdrop click closes the dialog again once settled");
    await page.locator("#opener").click();
    await page.locator("#cancel").click();
    assert.equal(await isOpen(), false, "Cancel closes the dialog again once settled");
    assert.deepEqual(errors, []);
  });

test("issue #82: overlapping saves keep the dialog locked until the last settles, including link closers and a held backdrop press",
  { skip: !playwright && "Install Playwright to run the browser regression", timeout: 60_000 }, async t => {
    const engine = browserConfig.engine || "chromium";
    const browser = await playwright[engine].launch({ executablePath: engine === "chromium" ? browserConfig.chromeExecutable : undefined });
    t.after(() => browser.close());
    const page = await browser.newPage({ reducedMotion: "reduce", viewport: { width: 1000, height: 700 } });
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
      <button id="opener" type="button" data-mero-open="edit">Edit</button>
      <dialog id="edit" class="mero-dialog" aria-label="Edit">
        <button id="close-x" type="button" data-mero-close aria-label="Close">×</button>
        <a id="close-link" href="#" data-mero-close>Cancel</a>
        <form id="form-a" data-mero-form hx-post="/save-a" hx-swap="none">
          <input name="a" value="1" aria-label="A"><p data-mero-form-error hidden></p>
          <button id="save-a" type="submit">Save A</button>
          <button id="save-close-a" data-mero-close>Save A and close</button>
        </form>
        <form id="form-b" data-mero-form hx-post="/save-b" hx-swap="none">
          <input name="b" value="1" aria-label="B"><p data-mero-form-error hidden></p>
          <button id="save-b" type="submit">Save B</button>
        </form>
      </dialog>
    </body></html>`;

    const arrived = {};
    const release = {};
    await page.route("http://mero.test/**", async route => {
      const { pathname } = new URL(route.request().url());
      if (pathname === "/") return route.fulfill({ contentType: "text/html", body: html });
      if (assets[pathname]) {
        const [contentType, file] = assets[pathname];
        return route.fulfill({ contentType, body: await readFile(new URL(file, root)) });
      }
      if (pathname.startsWith("/save-")) {
        const key = pathname.slice(6);
        arrived[key]?.();
        await new Promise(resolve => { release[key] = resolve; });
        return route.fulfill({ status: 500, body: "" });
      }
      return route.fulfill({ status: 404, body: "" });
    });

    await page.goto("http://mero.test/");
    await page.waitForFunction(() => Boolean(window.MeroUI && window.htmx));
    const isOpen = () => page.locator("#edit").evaluate(dialog => dialog.open);
    const locks = () => page.evaluate(() => ({
      button: document.getElementById("close-x").disabled,
      link: document.getElementById("close-link").inert,
    }));
    const submit = async key => {
      const waiting = new Promise(resolve => { arrived[key] = resolve; });
      await page.evaluate(id => document.getElementById(id).requestSubmit(), `form-${key}`);
      await waiting;
    };
    const settled = key => page.waitForFunction(id => !document.getElementById(id).hasAttribute("aria-busy"), `form-${key}`);

    await page.locator("#opener").click();
    await submit("a");
    await submit("b");
    assert.deepEqual(await locks(), { button: true, link: true }, "a link closer has no disabled state, so it goes inert");
    release.a();
    await settled("a");
    assert.deepEqual(await locks(), { button: true, link: true }, "the dialog stays locked while form B is still saving");
    assert.equal(await page.locator("#save-close-a").evaluate(button => button.disabled), true,
      "form A's submit-and-close button stays disabled while form B is saving");
    // A close control a response swaps in while the dialog is locked cannot close it either.
    await page.evaluate(() => document.getElementById("edit").insertAdjacentHTML("afterbegin", '<button id="late-close" type="button" data-mero-close>Close</button>'));
    await page.locator("#late-close").click();
    assert.equal(await isOpen(), true, "a close control inserted mid-save does not close the dialog");
    await page.locator("#close-link").click({ force: true });
    await page.mouse.click(5, 5);
    assert.equal(await isOpen(), true);
    release.b();
    await settled("b");
    assert.deepEqual(await locks(), { button: false, link: false }, "the last request releases the dialog");
    assert.equal(await page.locator("#save-close-a").evaluate(button => button.disabled), false);

    // A backdrop press held while a save starts does not close the dialog on release.
    await page.mouse.move(5, 5);
    await page.mouse.down();
    await submit("a");
    await page.mouse.up();
    assert.equal(await isOpen(), true, "releasing a held backdrop press mid-save keeps the dialog open");
    release.a();
    await settled("a");
    await page.locator("#close-link").click();
    assert.equal(await isOpen(), false, "the link closes the dialog once nothing is pending");
    assert.deepEqual(errors, []);
  });

test("issue #82: a save that closes the dialog waits for the dialog's other pending request, and restored sibling buttons keep their dirty rule",
  { skip: !playwright && "Install Playwright to run the browser regression", timeout: 60_000 }, async t => {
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
      <button id="opener" type="button" data-mero-open="edit">Edit</button>
      <dialog id="edit" class="mero-dialog" aria-label="Edit">
        <form id="form-a" data-mero-form hx-post="/save-a" hx-swap="none">
          <input name="a" value="1" aria-label="A"><p data-mero-form-error hidden></p>
          <button id="save-a" type="submit">Save A</button>
        </form>
        <form id="form-b" data-mero-form hx-post="/save-b" hx-swap="none">
          <input name="b" value="1" aria-label="B"><p data-mero-form-error hidden></p>
          <button id="save-b" type="submit">Save B</button>
        </form>
        <form id="form-c" data-mero-form data-mero-dirty hx-post="/save-c" hx-swap="none">
          <input id="c-input" name="c" value="1" aria-label="C"><p data-mero-form-error hidden></p>
          <button id="save-close-c" data-mero-close disabled>Save C and close</button>
          <select id="c-mode" name="mode" aria-label="Mode"><option value="a">a</option><option value="b">b</option></select>
          <div data-mero-show-when="mode=b" hidden><button id="branch-close" type="button" data-mero-close>Done</button></div>
          <fieldset data-mero-show-when="mode=b" hidden><input id="branch-field" name="note" aria-label="Note"><button id="fieldset-close" type="button" data-mero-close>Close</button><a id="fieldset-link" href="#" data-mero-close>Back</a></fieldset>
        </form>
      </dialog>
    </body></html>`;

    const arrived = {};
    const release = {};
    await page.route("http://mero.test/**", async route => {
      const { pathname } = new URL(route.request().url());
      if (pathname === "/") return route.fulfill({ contentType: "text/html", body: html });
      if (assets[pathname]) {
        const [contentType, file] = assets[pathname];
        return route.fulfill({ contentType, body: await readFile(new URL(file, root)) });
      }
      if (pathname.startsWith("/save-")) {
        const key = pathname.slice(6);
        arrived[key]?.();
        await new Promise(resolve => { release[key] = resolve; });
        if (key === "a") return route.fulfill({ status: 200, headers: { "HX-Trigger": '{"mero:form-saved":{}}' }, body: "" });
        return route.fulfill({ status: 500, body: "" });
      }
      return route.fulfill({ status: 404, body: "" });
    });

    await page.goto("http://mero.test/");
    await page.waitForFunction(() => Boolean(window.MeroUI && window.htmx));
    const isOpen = () => page.locator("#edit").evaluate(dialog => dialog.open);
    const submit = async key => {
      const waiting = new Promise(resolve => { arrived[key] = resolve; });
      await page.evaluate(id => document.getElementById(id).requestSubmit(), `form-${key}`);
      await waiting;
    };
    const settled = key => page.waitForFunction(id => !document.getElementById(id).hasAttribute("aria-busy"), `form-${key}`);

    // Form A saves and asks to close while form B is still saving: the dialog closes only after B settles.
    await page.locator("#opener").click();
    await submit("a");
    await submit("b");
    release.a();
    await settled("a");
    assert.equal(await isOpen(), true, "the dialog stays open while form B is pending");
    release.b();
    await settled("b");
    await page.waitForFunction(() => !document.getElementById("edit").open);

    // A sibling's submit-and-close button enabled when the lock starts follows its form's dirty rule on release.
    await page.locator("#opener").click();
    await page.locator("#c-input").fill("2");
    assert.equal(await page.locator("#save-close-c").evaluate(button => button.disabled), false);
    await submit("b");
    await page.locator("#c-input").fill("3");
    assert.equal(await page.locator("#save-close-c").evaluate(button => button.disabled), true, "editing a dirty sibling does not unlock its close button mid-save");
    await page.locator("#c-input").evaluate(input => {
      input.value = "1";
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
    release.b();
    await settled("b");
    assert.equal(await page.locator("#save-close-c").evaluate(button => button.disabled), true, "the clean form's button stays disabled");
    assert.equal(await isOpen(), true, "a failed save does not close the dialog");
    // A clean sibling made dirty mid-save gets its close button once the lock releases.
    await submit("b");
    await page.locator("#c-input").fill("2");
    assert.equal(await page.locator("#save-close-c").evaluate(button => button.disabled), true);
    release.b();
    await settled("b");
    assert.equal(await page.locator("#save-close-c").evaluate(button => button.disabled), false);
    await page.locator("#c-input").fill("1");
    // A branch revealed mid-save keeps its close control locked, then follows the branch on release.
    await submit("b");
    await page.locator("#c-mode").selectOption("b");
    assert.equal(await page.locator("#branch-close").evaluate(button => button.disabled), true, "a revealed branch does not unlock its close control mid-save");
    assert.equal(await page.locator("#fieldset-close").evaluate(button => button.disabled), true, "nor does a revealed fieldset");
    assert.equal(await page.locator("#branch-field").evaluate(input => input.matches(":disabled")), false, "the revealed fieldset's fields are editable mid-save");
    release.b();
    await settled("b");
    assert.equal(await page.locator("#branch-close").evaluate(button => button.disabled), false);
    assert.equal(await page.locator("#fieldset-close").evaluate(button => button.disabled), false);
    assert.deepEqual(await page.locator("#fieldset-link").evaluate(link => [link.inert, "disabled" in link]), [false, false], "a close link in the fieldset is usable again");
    await page.locator("#c-mode").selectOption("a");

    // A close queued for one opening does not close the dialog after the host closes and reopens it.
    await submit("a");
    await submit("b");
    release.a();
    await settled("a");
    await page.locator("#edit").evaluate(dialog => { dialog.close(); dialog.showModal(); });
    release.b();
    await settled("b");
    assert.equal(await isOpen(), true, "the reopened dialog stays open");

    // So does one reopened synchronously by a listener on the final request.
    await submit("a");
    await submit("b");
    release.a();
    await settled("a");
    await page.locator("#form-b").evaluate(form => form.addEventListener("htmx:finally:request", () => {
      const dialog = form.closest("dialog");
      dialog.close();
      dialog.showModal();
    }, { once: true }));
    release.b();
    await settled("b");
    assert.equal(await isOpen(), true, "a dialog reopened in the final request's listener stays open");

    // Setting open again on the open dialog keeps the queued close.
    await submit("a");
    await submit("b");
    release.a();
    await settled("a");
    await page.locator("#edit").evaluate(dialog => dialog.setAttribute("open", ""));
    release.b();
    await settled("b");
    await page.waitForFunction(() => !document.getElementById("edit").open);
    assert.deepEqual(errors, []);
  });
