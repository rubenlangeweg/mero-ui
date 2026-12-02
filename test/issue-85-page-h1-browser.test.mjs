import { browserConfig } from "../scripts/browser-config.mjs";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { components } from "../site/catalog.mjs";
import { selectVariant } from "../site/examples.mjs";
import { createApp } from "../server.mjs";

const root = new URL("../", import.meta.url);
const playwright = await import(browserConfig.playwrightModule || "playwright").catch(error => {
  if (error.code === "ERR_MODULE_NOT_FOUND" && !browserConfig.playwrightModule) return null;
  throw error;
});

test("issue #85: each App Layout arrangement gives the page one h1, in the header bar or in Page Header, at every width",
  { skip: !playwright && "Install Playwright to run the browser regression" }, async t => {
    const engine = browserConfig.engine || "chromium";
    const browser = await playwright[engine].launch({ executablePath: engine === "chromium" ? browserConfig.chromeExecutable : undefined });
    t.after(() => browser.close());
    const page = await browser.newPage({ reducedMotion: "reduce" });
    page.setDefaultTimeout(5000);

    const assets = {
      "/mero.css": ["text/css", "ui/mero.css"],
      "/mero-workspace.css": ["text/css", "ui/mero-workspace.css"],
    };
    let body = "";
    await page.route("http://mero.test/**", async route => {
      const { pathname } = new URL(route.request().url());
      if (pathname === "/") {
        return route.fulfill({ contentType: "text/html", body: `<!doctype html><html lang="en"><head><meta charset="utf-8">
          <link rel="stylesheet" href="/mero.css"><link rel="stylesheet" href="/mero-workspace.css"></head><body>${body}</body></html>` });
      }
      if (assets[pathname]) {
        const [contentType, file] = assets[pathname];
        return route.fulfill({ contentType, body: await readFile(new URL(file, root)) });
      }
      return route.fulfill({ status: 404, body: "" });
    });

    const cases = [
      ["app-layout", "Default", "Release room", false],
      ["sidebar", "Default", "Workspace", false],
      ["app-layout", "Page Header in content", "Spring collection", true],
    ];
    for (const [id, variant, title, inPageHeader] of cases) {
      const item = components.get(id);
      assert.ok(variant === "Default" || item.variants?.some(option => option.name === variant), `${id} has a ${variant} variant`);
      body = selectVariant(item, new URLSearchParams({ variant })).code;
      for (const width of [1024, 360]) {
        await page.setViewportSize({ width, height: 700 });
        await page.goto("http://mero.test/");
        const label = `${id} ${variant} at ${width}px`;
        const headings = page.getByRole("heading", { level: 1 });
        assert.equal(await headings.count(), 1, `${label} has one h1`);
        assert.equal((await headings.textContent()).trim(), title, `${label} h1 names the page`);
        assert.ok(await headings.isVisible(), `${label} h1 is visible`);
        assert.equal(await headings.evaluate(h1 => Boolean(h1.closest(".mero-page-head"))), inPageHeader, `${label} h1 lives in the expected place`);
        // A title the header bar keeps beside a Page Header is not a heading of any level.
        const barHeadings = await page.locator(".mero-ws-shell-main > header:not(.mero-page-head)").evaluate(bar => bar.querySelectorAll("h1,h2,h3,h4,h5,h6,[role=heading]").length);
        assert.equal(barHeadings, inPageHeader ? 0 : 1, `${label} header bar heading count`);
      }
    }
  });

test("issue #85: the standalone preview of each App Layout arrangement keeps the template's h1 as its only h1",
  { skip: !playwright && "Install Playwright to run the browser regression" }, async t => {
    const server = createApp();
    await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
    t.after(() => new Promise(resolve => { server.close(resolve); server.closeAllConnections(); }));
    const engine = browserConfig.engine || "chromium";
    const browser = await playwright[engine].launch({ executablePath: engine === "chromium" ? browserConfig.chromeExecutable : undefined });
    t.after(() => browser.close());
    const page = await browser.newPage({ reducedMotion: "reduce" });
    page.setDefaultTimeout(8000);
    const base = "http://127.0.0.1:" + server.address().port;
    // The preview shows the copied template unchanged, so it drops the catalog's hidden title when the template has an h1.
    for (const [route, title] of [
      ["/preview/app-layout", "Release room"],
      ["/preview/app-layout?variant=Page%20Header%20in%20content", "Spring collection"],
      ["/preview/sidebar", "Workspace"],
      ["/preview/navbar", "Navbar"],
    ]) {
      await page.goto(base + route);
      // Count every h1 in the document, including visually hidden ones assistive technology still reads.
      assert.deepEqual(await page.evaluate(() => [...document.querySelectorAll("h1")].map(h1 => h1.textContent.trim())), [title], route);
    }
  });
