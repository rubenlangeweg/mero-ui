import { browserConfig } from "../scripts/browser-config.mjs";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const root = new URL("../", import.meta.url);
const playwright = await import(browserConfig.playwrightModule || "playwright").catch(error => {
  if (error.code === "ERR_MODULE_NOT_FOUND" && !browserConfig.playwrightModule) return null;
  throw error;
});

test("issue #90: dialogs size through --mero-dialog-size and .mero-dialog-wide and keep the viewport gutter",
  { skip: !playwright && "Install Playwright to run the browser regression" }, async t => {
    const engine = browserConfig.engine || "chromium";
    const browser = await playwright[engine].launch({ executablePath: engine === "chromium" ? browserConfig.chromeExecutable : undefined });
    t.after(() => browser.close());
    const page = await browser.newPage({ reducedMotion: "reduce" });
    page.setDefaultTimeout(5000);

    const html = `<!doctype html><html lang="en"><head>
      <link rel="stylesheet" href="/mero.css">
      <style>.host-sized { --mero-dialog-size: 36rem; }</style>
    </head><body>
      <dialog class="mero-dialog" id="base"><p>Base</p></dialog>
      <dialog class="mero-dialog mero-dialog-wide" id="wide"><p>Wide</p></dialog>
      <dialog class="mero-dialog host-sized" id="custom"><p>Custom</p></dialog>
      <dialog class="mero-dialog mero-sheet" id="sheet"><p>Sheet</p></dialog>
    </body></html>`;

    await page.route("http://mero.test/**", async route => {
      const { pathname } = new URL(route.request().url());
      if (pathname === "/") return route.fulfill({ contentType: "text/html", body: html });
      if (pathname === "/mero.css") return route.fulfill({ contentType: "text/css", body: await readFile(new URL("ui/mero.css", root)) });
      return route.fulfill({ status: 404, body: "" });
    });

    const widths = () => page.evaluate(() => Object.fromEntries(["base", "wide", "custom", "sheet"].map(id => {
      const dialog = document.getElementById(id);
      dialog.showModal();
      const width = dialog.getBoundingClientRect().width;
      dialog.close();
      return [id, width];
    })));

    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto("http://mero.test/");
    assert.deepEqual(await widths(), { base: 448, wide: 704, custom: 576, sheet: 704 },
      "28rem by default, 44rem for mero-dialog-wide like the sheet, and the host's --mero-dialog-size");

    // Narrow viewports keep Mero's 1.5rem gutter for every centered size.
    await page.setViewportSize({ width: 390, height: 800 });
    assert.deepEqual(await widths(), { base: 366, wide: 366, custom: 366, sheet: 390 });
  });
