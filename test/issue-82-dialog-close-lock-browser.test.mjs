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
  { skip: !playwright && "Install Playwright to run the browser regression" }, async t => {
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
