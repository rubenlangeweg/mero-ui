import { browserConfig } from "../scripts/browser-config.mjs";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { components } from "../site/catalog.mjs";

const root = new URL("../", import.meta.url);
const playwright = await import(browserConfig.playwrightModule || "playwright").catch(error => {
  if (error.code === "ERR_MODULE_NOT_FOUND" && !browserConfig.playwrightModule) return null;
  throw error;
});

test("issue #84: the App Layout skip link is the first Tab stop, appears on focus and moves focus to the content region",
  { skip: !playwright && "Install Playwright to run the browser regression" }, async t => {
    const engine = browserConfig.engine || "chromium";
    const browser = await playwright[engine].launch({ executablePath: engine === "chromium" ? browserConfig.chromeExecutable : undefined });
    t.after(() => browser.close());
    const page = await browser.newPage({ viewport: { width: 1024, height: 700 }, reducedMotion: "reduce" });
    page.setDefaultTimeout(5000);
    const errors = [];
    page.on("pageerror", err => errors.push(err.message));

    const assets = {
      "/mero.css": ["text/css", "ui/mero.css"],
      "/mero-workspace.css": ["text/css", "ui/mero-workspace.css"],
      "/mero.js": ["text/javascript", "ui/mero.js"],
      "/mero-workspace.js": ["text/javascript", "ui/mero-workspace.js"],
      "/htmx.js": ["text/javascript", "public/vendor/htmx.min.js"],
    };
    // The copyable template on a plain host page.
    const html = `<!doctype html><html lang="en"><head><meta charset="utf-8">
      <link rel="stylesheet" href="/mero.css">
      <link rel="stylesheet" href="/mero-workspace.css">
      <script src="/htmx.js"></script>
      <script defer src="/mero.js"></script>
      <script defer src="/mero-workspace.js"></script>
    </head><body>${components.get("app-layout").code}</body></html>`;

    await page.route("http://mero.test/**", async route => {
      const { pathname } = new URL(route.request().url());
      if (pathname === "/") return route.fulfill({ contentType: "text/html", body: html });
      if (assets[pathname]) {
        const [contentType, file] = assets[pathname];
        return route.fulfill({ contentType, body: await readFile(new URL(file, root)) });
      }
      return route.fulfill({ status: 404, body: "" });
    });
    await page.goto("http://mero.test/");

    const skip = page.getByRole("link", { name: "Skip to content" });
    assert.ok((await skip.boundingBox()).width <= 1, "the skip link is visually hidden before it has focus");

    await page.keyboard.press("Tab");
    assert.ok(await skip.evaluate(link => link === document.activeElement), "the first Tab focuses the skip link");
    const shown = await skip.boundingBox();
    assert.ok(shown.width > 40 && shown.height > 20, "the focused skip link is visible");

    const target = await skip.evaluate(link => {
      const region = document.querySelector(link.getAttribute("href"));
      return region && { tabindex: region.getAttribute("tabindex"), main: region.classList.contains("mero-ws-shell-main") };
    });
    assert.deepEqual(target, { tabindex: "-1", main: true }, "the link targets the layout's content region");

    await page.keyboard.press("Enter");
    await page.waitForFunction(() => document.activeElement?.id === "workspace-main");
    const ring = await page.evaluate(() => {
      const style = getComputedStyle(document.activeElement);
      return { style: style.outlineStyle, inset: parseFloat(style.outlineOffset) < 0 };
    });
    assert.deepEqual(ring, { style: "solid", inset: true }, "the focused content region shows its keyboard ring inside the shell's clip");
    assert.ok((await skip.boundingBox()).width <= 1, "the skip link hides again after focus moves on");

    await page.keyboard.press("Tab");
    assert.equal(await page.evaluate(() => document.activeElement.textContent.trim()), "Open inventory →",
      "the next Tab continues inside the content, past the sidebar");
    assert.deepEqual(errors, []);
  });
