import { browserConfig } from "../scripts/browser-config.mjs";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const root = new URL("../", import.meta.url);
const playwright = await import(browserConfig.playwrightModule || "playwright").catch(error => {
  if (error.code === "ERR_MODULE_NOT_FOUND" && !browserConfig.playwrightModule) return null;
  throw error;
});

test("issue #80: a rejected or unknown data-mero-form outcome is toasted when the form has left the page",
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
    const form = `
      <form id="row-form" data-mero-form hx-post="/save" hx-swap="none">
        <input id="name" name="name" value="Alpha" aria-label="Name">
        <p id="err" data-mero-form-error role="alert" hidden></p>
        <button id="save" type="submit">Save</button>
      </form>`;
    const html = `<!doctype html><html lang="en"><head>
      <link rel="stylesheet" href="/mero.css">
      <script src="/htmx.js"></script>
      <script defer src="/mero.js"></script>
      <script defer src="/mero-forms.js"></script>
    </head><body><main id="main">${form}</main></body></html>`;

    let respond = null;
    let arrived = null;
    await page.route("http://mero.test/**", async route => {
      const { pathname } = new URL(route.request().url());
      if (pathname === "/") return route.fulfill({ contentType: "text/html", body: html });
      if (assets[pathname]) {
        const [contentType, file] = assets[pathname];
        return route.fulfill({ contentType, body: await readFile(new URL(file, root)) });
      }
      if (pathname === "/save") {
        arrived?.();
        const answer = await new Promise(resolve => { respond = resolve; });
        return route.fulfill(answer);
      }
      return route.fulfill({ status: 404, body: "" });
    });

    await page.goto("http://mero.test/");
    await page.waitForFunction(() => Boolean(window.MeroUI && window.htmx));

    async function submitAndDetach(answer, markup = form) {
      await page.evaluate(html => {
        document.querySelector(".mero-toast-region")?.replaceChildren();
        document.getElementById("main").innerHTML = html;
        window.htmx.process(document.getElementById("main"));
      }, markup);
      const waitArrived = new Promise(resolve => { arrived = resolve; });
      await page.locator("#save").click();
      await waitArrived;
      // Another swap removes the form while its request is in flight.
      await page.evaluate(() => document.getElementById("row-form").remove());
      respond(answer);
      await page.waitForFunction(() => document.querySelector(".mero-toast [role]")?.textContent);
    }

    await submitAndDetach({ status: 409, headers: { "Mero-Action-Message": "Someone else changed this row." }, body: "" });
    assert.deepEqual(await page.evaluate(() => [...document.querySelectorAll(".mero-toast")].map(item => ({
      tone: item.dataset.tone, text: item.querySelector("[role]").textContent,
    }))), [{ tone: "warning", text: "Someone else changed this row." }]);

    await submitAndDetach({ status: 500, headers: { "Mero-Form-Error": "Try again later." }, body: "" });
    assert.deepEqual(await page.evaluate(() => [...document.querySelectorAll(".mero-toast")].map(item => ({
      tone: item.dataset.tone, text: item.querySelector("[role]").textContent,
    }))), [{ tone: "danger", text: "Try again later." }]);

    // A 422 or conflict-swap 409 normally swaps in a replacement form; with none connected, it is toasted too.
    await submitAndDetach({ status: 422, headers: { "Mero-Form-Error": "Check the name." }, contentType: "text/html", body: form });
    assert.deepEqual(await page.evaluate(() => [...document.querySelectorAll(".mero-toast")].map(item => ({
      tone: item.dataset.tone, text: item.querySelector("[role]").textContent,
    }))), [{ tone: "warning", text: "Check the name." }]);
    await submitAndDetach({ status: 409, headers: { "Mero-Form-Error": "Changed elsewhere." }, contentType: "text/html", body: form },
      form.replace("data-mero-form", "data-mero-form data-mero-conflict-swap"));
    assert.deepEqual(await page.evaluate(() => [...document.querySelectorAll(".mero-toast")].map(item => ({
      tone: item.dataset.tone, text: item.querySelector("[role]").textContent,
    }))), [{ tone: "warning", text: "Changed elsewhere." }]);

    // A form that is still on the page shows the message inline instead of a toast.
    await page.evaluate(html => {
      document.querySelector(".mero-toast-region")?.replaceChildren();
      document.getElementById("main").innerHTML = html;
      window.htmx.process(document.getElementById("main"));
    }, form);
    const waitArrived = new Promise(resolve => { arrived = resolve; });
    await page.locator("#save").click();
    await waitArrived;
    respond({ status: 409, headers: { "Mero-Action-Message": "Refused." }, body: "" });
    await page.locator("#err").waitFor({ state: "visible" });
    assert.equal(await page.locator("#err").textContent(), "Refused.");
    assert.equal(await page.locator(".mero-toast").count(), 0);
    assert.deepEqual(errors, []);
  });
