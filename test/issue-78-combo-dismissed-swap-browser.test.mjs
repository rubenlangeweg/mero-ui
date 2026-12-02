import { browserConfig } from "../scripts/browser-config.mjs";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const root = new URL("../", import.meta.url);
const playwright = await import(browserConfig.playwrightModule || "playwright").catch(error => {
  if (error.code === "ERR_MODULE_NOT_FOUND" && !browserConfig.playwrightModule) return null;
  throw error;
});

test("issue #78: a swap inside a static combo keeps results closed after Escape until the person types",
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
      "/htmx.js": ["text/javascript", "public/vendor/htmx.min.js"],
    };

    // A command menu with static destinations and one lazily loaded group that refreshes on a body event.
    const html = `<!doctype html><html lang="en"><head>
      <link rel="stylesheet" href="/mero.css">
      <script src="/htmx.js"></script>
      <script defer src="/mero.js"></script>
    </head><body>
      <button id="opener" class="mero-button" type="button" data-mero-open="cmd">Search commands</button>
      <dialog class="mero-dialog mero-command" id="cmd" data-mero-command aria-label="Commands">
        <div class="mero-combo" data-mero-combo>
          <input id="q" class="mero-input" type="text" role="combobox" aria-label="Search commands" aria-expanded="false"
            aria-controls="cmd-options" aria-autocomplete="list" autocomplete="off">
          <div class="mero-listbox mero-combo-list" id="cmd-options" role="listbox" aria-label="Commands" hidden>
            <div role="group" aria-labelledby="pages-label">
              <div id="pages-label" role="presentation">Pages</div>
              <a id="opt-home" role="option" href="#home">Home</a>
              <a id="opt-settings" role="option" href="#settings">Settings</a>
            </div>
            <div id="lazy" role="none" hx-get="/recent" hx-trigger="load, recent-changed from:body" hx-swap="innerHTML"></div>
          </div>
          <span class="mero-description" data-mero-combo-status role="status"></span>
        </div>
        <div hidden hx-get="/list" hx-trigger="list-changed from:body" hx-target="#cmd-options" hx-swap="outerHTML"></div>
      </dialog>
    </body></html>`;

    let served = 0;
    await page.route("http://mero.test/**", async route => {
      const { pathname } = new URL(route.request().url());
      if (pathname === "/") return route.fulfill({ contentType: "text/html", body: html });
      if (assets[pathname]) {
        const [contentType, file] = assets[pathname];
        return route.fulfill({ contentType, body: await readFile(new URL(file, root)) });
      }
      if (pathname === "/recent") {
        served += 1;
        return route.fulfill({ contentType: "text/html", body: `
          <div role="group" aria-labelledby="recent-label">
            <div id="recent-label" role="presentation">Recent</div>
            ${served === 4 ? '<a id="opt-inbox-4" role="option" href="#inbox">Inbox</a>' : ""}
            <a id="opt-recent-${served}" role="option" href="#recent">Recent report ${served}</a>
          </div>` });
      }
      // Replaces the whole listbox with markup that omits hidden.
      if (pathname === "/list") return route.fulfill({ contentType: "text/html", body: `
        <div class="mero-listbox mero-combo-list" id="cmd-options" role="listbox" aria-label="Commands">
          <a id="opt-replaced" role="option" href="#replaced">Replaced report</a>
        </div>` });
      return route.fulfill({ status: 404, body: "" });
    });

    await page.goto("http://mero.test/");
    await page.waitForFunction(() => window.MeroUI && document.querySelector("#opt-recent-1"));

    const input = page.locator("#q");
    const list = page.locator("#cmd-options");
    const settled = count => page.waitForFunction(n => document.querySelector("#opt-recent-" + n), count);

    await page.click("#opener");
    await page.waitForFunction(() => document.activeElement?.id === "q");
    assert.equal(await list.isHidden(), false, "results open with the menu");

    await page.keyboard.press("Escape");
    assert.equal(await list.isHidden(), true, "Escape closes the results");
    assert.equal(await input.getAttribute("data-mero-combo-dismissed"), "");
    assert.equal(await page.locator("#cmd").evaluate(d => d.open), true, "first Escape keeps the dialog open");

    // A refresh swaps new options into the lazily loaded group while results are dismissed.
    await page.evaluate(() => document.body.dispatchEvent(new CustomEvent("recent-changed")));
    await settled(2);
    await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
    assert.equal(await list.isHidden(), true, "a swap keeps dismissed results closed");
    assert.equal(await input.getAttribute("aria-expanded"), "false");
    assert.equal(await input.getAttribute("data-mero-combo-dismissed"), "");

    // Typing clears the dismissal and reopens the reconciled results.
    await page.keyboard.type("rep");
    assert.equal(await list.isHidden(), false, "typing reopens the results");
    assert.equal(await input.getAttribute("data-mero-combo-dismissed"), null);
    assert.equal(await page.locator("#opt-recent-2").isHidden(), false);
    assert.equal(await page.locator("#opt-home").isHidden(), true, "the query filters static options");

    // A swap while results are open still reconciles and keeps them open.
    await page.evaluate(() => document.body.dispatchEvent(new CustomEvent("recent-changed")));
    await settled(3);
    await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
    assert.equal(await list.isHidden(), false, "a swap keeps open results open");
    assert.equal(await page.locator("#opt-home").isHidden(), true, "the swap re-applies the query");

    // Escape closes results, the next Escape closes the dialog.
    await page.keyboard.press("Escape");
    assert.equal(await list.isHidden(), true);
    await page.evaluate(() => document.body.dispatchEvent(new CustomEvent("recent-changed")));
    await settled(4);
    await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
    assert.equal(await list.isHidden(), true, "a second dismissal also survives a swap");
    assert.equal(await input.getAttribute("aria-expanded"), "false");
    assert.equal(await page.locator("#opt-inbox-4").evaluate(option => option.hidden), true, "a swap while dismissed still applies the query");
    // Arrow Down reopens the results on an option that matches the query, so a later swap reconciles them in place.
    await page.keyboard.press("ArrowDown");
    assert.equal(await list.isHidden(), false, "Arrow Down reopens the results");
    assert.equal(await input.getAttribute("aria-activedescendant"), "opt-recent-4");
    assert.equal(await input.getAttribute("data-mero-combo-dismissed"), null);
    await page.evaluate(() => document.body.dispatchEvent(new CustomEvent("recent-changed")));
    await settled(5);
    await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
    assert.equal(await list.isHidden(), false);
    assert.equal(await page.locator("#opt-recent-5").isHidden(), false);
    await page.keyboard.press("Escape");
    assert.equal(await list.isHidden(), true);
    // An outerHTML swap of the listbox itself keeps dismissed results closed and inactive.
    await page.evaluate(() => document.body.dispatchEvent(new CustomEvent("list-changed")));
    await page.waitForFunction(() => document.querySelector("#opt-replaced"));
    await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
    assert.equal(await list.isHidden(), true, "a replaced listbox stays closed while dismissed");
    assert.equal(await input.getAttribute("aria-expanded"), "false");
    assert.equal(await input.getAttribute("aria-activedescendant"), null);
    await page.keyboard.press("Escape");
    assert.equal(await page.locator("#cmd").evaluate(d => d.open), false, "the next Escape closes the dialog");

    assert.deepEqual(errors, []);
  });
