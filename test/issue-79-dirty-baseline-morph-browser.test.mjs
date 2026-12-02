import { browserConfig } from "../scripts/browser-config.mjs";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const root = new URL("../", import.meta.url);
const playwright = await import(browserConfig.playwrightModule || "playwright").catch(error => {
  if (error.code === "ERR_MODULE_NOT_FOUND" && !browserConfig.playwrightModule) return null;
  throw error;
});

test("issue #79: data-mero-dirty baseline follows server defaults after a re-read morphs the form",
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
    let role = "a";
    let note = "first";
    const html = () => `<!doctype html><html lang="en"><head>
      <link rel="stylesheet" href="/mero.css">
      <script src="/htmx.js"></script>
      <script defer src="/mero.js"></script>
      <script defer src="/mero-forms.js"></script>
    </head><body><main id="main">
      <form id="role-form" data-mero-form data-mero-dirty hx-post="/role" hx-swap="none" data-mero-action-reread="#main">
        <select id="role" name="role" aria-label="Role">
          <option value="a" ${role === "a" ? "selected" : ""}>a</option>
          <option value="b" ${role === "b" ? "selected" : ""}>b</option>
        </select>
        <input id="note" name="note" value="${note}" aria-label="Note">
        <p data-mero-form-error role="alert" hidden></p>
        <button id="apply" type="submit" disabled>Apply</button>
      </form>
    </main></body></html>`;

    let rereads = 0;
    await page.route("http://mero.test/**", async route => {
      const { pathname } = new URL(route.request().url());
      if (pathname === "/") {
        if (route.request().headers()["mero-reread"]) rereads++;
        return route.fulfill({ contentType: "text/html", body: html() });
      }
      if (assets[pathname]) {
        const [contentType, file] = assets[pathname];
        return route.fulfill({ contentType, body: await readFile(new URL(file, root)) });
      }
      if (pathname === "/role") {
        // The server commits the change, but the answer is lost: an unknown outcome.
        const body = new URLSearchParams(route.request().postData() || "");
        role = body.get("role");
        note = body.get("note");
        return route.fulfill({ status: 502, body: "" });
      }
      return route.fulfill({ status: 404, body: "" });
    });

    await page.goto("http://mero.test/");
    await page.waitForFunction(() => Boolean(window.MeroUI && window.htmx));
    const applyDisabled = () => page.locator("#apply").evaluate(button => button.disabled);

    await page.locator("#role").selectOption("b");
    await page.locator("#note").fill("second");
    assert.equal(await applyDisabled(), false);
    await page.locator("#apply").click();
    await page.waitForFunction(() => document.getElementById("role").options[1].defaultSelected &&
      !document.getElementById("main").hasAttribute("aria-busy"));
    assert.equal(rereads, 1, "the unknown outcome re-read the page");
    assert.equal(await applyDisabled(), true, "the form matches what the server shows, so it is clean");

    // Undo: choose the previous value again. It differs from the server's state, so Apply enables.
    await page.locator("#role").selectOption("a");
    assert.equal(await applyDisabled(), false, "changing back to the old value is a change");
    await page.locator("#role").selectOption("b");
    assert.equal(await applyDisabled(), true);
    await page.locator("#note").fill("first");
    assert.equal(await applyDisabled(), false);
    assert.deepEqual(errors, []);
  });
