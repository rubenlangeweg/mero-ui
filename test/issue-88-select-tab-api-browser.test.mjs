import { browserConfig } from "../scripts/browser-config.mjs";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const root = new URL("../", import.meta.url);
const playwright = await import(browserConfig.playwrightModule || "playwright").catch(error => {
  if (error.code === "ERR_MODULE_NOT_FOUND" && !browserConfig.playwrightModule) return null;
  throw error;
});

test("issue #88: MeroUI.selectTab chooses a tab like a person, without a click, and reports whether it changed",
  { skip: !playwright && "Install Playwright to run the browser regression" }, async t => {
    const engine = browserConfig.engine || "chromium";
    const browser = await playwright[engine].launch({ executablePath: engine === "chromium" ? browserConfig.chromeExecutable : undefined });
    t.after(() => browser.close());
    const page = await browser.newPage({ reducedMotion: "reduce" });
    page.setDefaultTimeout(5000);
    const errors = [];
    page.on("pageerror", err => errors.push(err.message));

    const html = `<!doctype html><html lang="en"><head>
      <link rel="stylesheet" href="/mero.css">
      <script defer src="/mero.js"></script>
    </head><body>
      <button id="elsewhere" type="button">Elsewhere</button>
      <div class="mero-tabs" data-mero-tabs>
        <div role="tablist" aria-label="Settings">
          <button id="tab-general" role="tab" type="button" aria-selected="true" aria-controls="panel-general">General</button>
          <button id="tab-billing" role="tab" type="button" aria-selected="false" aria-controls="panel-billing">Billing</button>
          <button id="tab-legacy" role="tab" type="button" aria-selected="false" aria-controls="panel-legacy" aria-disabled="true">Legacy</button>
        </div>
        <section id="panel-general" role="tabpanel" aria-labelledby="tab-general">General settings</section>
        <section id="panel-billing" role="tabpanel" aria-labelledby="tab-billing" hidden>Billing settings</section>
        <section id="panel-legacy" role="tabpanel" aria-labelledby="tab-legacy" hidden>Legacy settings</section>
      </div>
      <div role="tablist" aria-label="Host tabs">
        <button id="host-a" role="tab" type="button" aria-selected="true">A</button>
        <button id="host-b" role="tab" type="button" aria-selected="false">B</button>
      </div>
    </body></html>`;

    await page.route("http://mero.test/**", async route => {
      const { pathname } = new URL(route.request().url());
      if (pathname === "/") return route.fulfill({ contentType: "text/html", body: html });
      if (pathname === "/mero.css") return route.fulfill({ contentType: "text/css", body: await readFile(new URL("ui/mero.css", root)) });
      if (pathname === "/mero.js") return route.fulfill({ contentType: "text/javascript", body: await readFile(new URL("ui/mero.js", root)) });
      return route.fulfill({ status: 404, body: "" });
    });

    await page.goto("http://mero.test/");
    await page.waitForFunction(() => window.MeroUI && document.querySelector("[data-mero-tabs-ready]"));
    await page.evaluate(() => {
      window.log = [];
      document.addEventListener("mero:tab", event => window.log.push("tab:" + event.detail.tab.id + ":" + event.detail.panel?.id));
      document.addEventListener("click", event => window.log.push("click:" + event.target.id));
      document.querySelector("#elsewhere").focus();
    });
    assert.equal(await page.evaluate(() => typeof window.MeroUI.selectTab), "function");

    const call = (id, options) => page.evaluate(([id, options]) => window.MeroUI.selectTab(document.getElementById(id), options), [id, options]);
    const state = () => page.evaluate(() => ({
      selected: [...document.querySelectorAll("[data-mero-tabs] [role=tab]")].filter(tab => tab.getAttribute("aria-selected") === "true").map(tab => tab.id),
      tabindex: [...document.querySelectorAll("[data-mero-tabs] [role=tab]")].map(tab => tab.tabIndex),
      visible: [...document.querySelectorAll("[role=tabpanel]")].filter(panel => !panel.hidden).map(panel => panel.id),
      focused: document.activeElement?.id,
      log: window.log.splice(0),
    }));

    // Same path as a person choosing the tab, but no synthetic click.
    assert.equal(await call("tab-billing"), true);
    assert.deepEqual(await state(), { selected: ["tab-billing"], tabindex: [-1, 0, -1], visible: ["panel-billing"], focused: "elsewhere", log: ["tab:tab-billing:panel-billing"] });

    // Choosing the selected tab again changes nothing and fires nothing.
    assert.equal(await call("tab-billing"), false);
    assert.deepEqual((await state()).log, []);

    // silent restores without the event; focus moves focus to the tab.
    assert.equal(await call("tab-general", { silent: true }), true);
    assert.deepEqual(await state(), { selected: ["tab-general"], tabindex: [0, -1, -1], visible: ["panel-general"], focused: "elsewhere", log: [] });
    assert.equal(await call("tab-billing", { focus: true }), true);
    assert.deepEqual(await state(), { selected: ["tab-billing"], tabindex: [-1, 0, -1], visible: ["panel-billing"], focused: "tab-billing", log: ["tab:tab-billing:panel-billing"] });

    // Disabled tabs and tabs outside data-mero-tabs are a no-op.
    await page.evaluate(() => document.querySelector("#elsewhere").focus());
    assert.equal(await call("tab-legacy", { focus: true }), false);
    assert.deepEqual(await state(), { selected: ["tab-billing"], tabindex: [-1, 0, -1], visible: ["panel-billing"], focused: "elsewhere", log: [] });
    assert.equal(await call("host-b", { focus: true }), false);
    assert.deepEqual(await page.evaluate(() => [...document.querySelectorAll("#host-a, #host-b")].map(tab => tab.getAttribute("aria-selected"))), ["true", "false"]);
    assert.equal(await page.evaluate(() => [window.MeroUI.selectTab(null), window.MeroUI.selectTab(document.body)]).then(r => r.join()), "false,false");
    assert.deepEqual((await state()).log, []);

    // A tab in a detached copy is a no-op: its aria-controls would resolve against the live page.
    assert.equal(await page.evaluate(() => {
      const copy = document.querySelector("[data-mero-tabs]").cloneNode(true);
      return window.MeroUI.selectTab(copy.querySelector("#tab-general"), { focus: true });
    }), false);
    assert.deepEqual(await state(), { selected: ["tab-billing"], tabindex: [-1, 0, -1], visible: ["panel-billing"], focused: "elsewhere", log: [] });
    // So is a tab connected to another document.
    assert.equal(await page.evaluate(() => {
      const other = document.implementation.createHTMLDocument("");
      other.body.append(other.importNode(document.querySelector("[data-mero-tabs]"), true));
      return window.MeroUI.selectTab(other.querySelector("#tab-general"), { focus: true });
    }), false);
    assert.deepEqual(await state(), { selected: ["tab-billing"], tabindex: [-1, 0, -1], visible: ["panel-billing"], focused: "elsewhere", log: [] });

    assert.deepEqual(errors, []);
  });
