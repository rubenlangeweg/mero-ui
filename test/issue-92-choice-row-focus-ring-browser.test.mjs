import { browserConfig } from "../scripts/browser-config.mjs";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const root = new URL("../", import.meta.url);
const playwright = await import(browserConfig.playwrightModule || "playwright").catch(error => {
  if (error.code === "ERR_MODULE_NOT_FOUND" && !browserConfig.playwrightModule) return null;
  throw error;
});

test("issue #92: the focus ring of a choice in label.mero-row never overlaps its label text",
  { skip: !playwright && "Install Playwright to run the browser regression" }, async t => {
    const engine = browserConfig.engine || "chromium";
    const browser = await playwright[engine].launch({ executablePath: engine === "chromium" ? browserConfig.chromeExecutable : undefined });
    t.after(() => browser.close());
    const page = await browser.newPage({ reducedMotion: "reduce" });
    page.setDefaultTimeout(5000);

    const long = "I understand that the main text becomes Dutch (NL) nl-NL and that existing Dutch (NL) translations will be hidden.";
    const html = `<!doctype html><html lang="en"><head>
      <link rel="stylesheet" href="/mero.css">
    </head><body style="inline-size: 420px">
      <label class="mero-row"><input id="long-cb" class="mero-checkbox" type="checkbox" name="acknowledge" value="true" />
        <span id="long-cb-text">${long}</span>
      </label>
      <label class="mero-row"><input id="short-cb" class="mero-checkbox" type="checkbox" /> <span id="short-cb-text">Notify me</span></label>
      <label class="mero-row"><input id="long-radio" class="mero-radio" type="radio" name="r" /> <span id="long-radio-text">${long}</span></label>
      <label class="mero-row" id="narrow-row" style="inline-size: 100px"><input id="narrow-switch" class="mero-switch" type="checkbox" role="switch" /> <span id="narrow-switch-text">Weekly inventory digest</span></label>
      <div class="mero-row" id="buttons" style="inline-size: 120px">
        <button class="mero-button">First</button><button class="mero-button">Second</button>
      </div>
    </body></html>`;

    await page.route("http://mero.test/**", async route => {
      const { pathname } = new URL(route.request().url());
      if (pathname === "/") return route.fulfill({ contentType: "text/html", body: html });
      if (pathname === "/mero.css") return route.fulfill({ contentType: "text/css", body: await readFile(new URL("ui/mero.css", root)) });
      return route.fulfill({ status: 404, body: "" });
    });
    await page.goto("http://mero.test/");

    for (const [control, label] of [["long-cb", "long-cb-text"], ["short-cb", "short-cb-text"], ["long-radio", "long-radio-text"], ["narrow-switch", "narrow-switch-text"]]) {
      await page.keyboard.press("Tab");
      const metrics = await page.evaluate(([controlId, labelId]) => {
        const input = document.getElementById(controlId);
        const style = getComputedStyle(input);
        const extent = parseFloat(style.outlineWidth) + parseFloat(style.outlineOffset);
        const box = input.getBoundingClientRect();
        const ring = { left: box.left - extent, right: box.right + extent, top: box.top - extent, bottom: box.bottom + extent };
        const range = document.createRange();
        range.selectNodeContents(document.getElementById(labelId));
        const lines = [...range.getClientRects()].filter(rect => rect.width > 1)
          .map(({ left, right, top, bottom }) => ({ left, right, top, bottom }));
        return { focusVisible: input.matches(":focus-visible"), outline: style.outlineStyle, extent, ring, lines };
      }, [control, label]);

      assert.equal(metrics.focusVisible, true, `${control} is keyboard focused`);
      assert.notEqual(metrics.outline, "none", `${control} shows a focus outline`);
      assert.ok(metrics.lines.length > 0, `${label} renders text`);
      for (const line of metrics.lines) {
        const overlaps = line.left < metrics.ring.right && line.right > metrics.ring.left
          && line.top < metrics.ring.bottom && line.bottom > metrics.ring.top;
        assert.equal(overlaps, false, `${control} focus ring ${JSON.stringify(metrics.ring)} overlaps text line ${JSON.stringify(line)}`);
        assert.ok(line.left >= metrics.ring.right, `${label} wraps beside the control, not below its ring (line starts at ${line.left}px, ring ends at ${metrics.ring.right}px)`);
      }
    }

    const narrow = await page.evaluate(() => {
      const row = document.getElementById("narrow-row");
      return { scrollWidth: row.scrollWidth, clientWidth: row.clientWidth };
    });
    assert.ok(narrow.scrollWidth <= narrow.clientWidth, `a narrow switch row breaks its label instead of overflowing (${narrow.scrollWidth}px in ${narrow.clientWidth}px)`);

    const buttons = await page.evaluate(() => {
      const row = document.getElementById("buttons");
      const [first, second] = row.querySelectorAll("button");
      return { gap: getComputedStyle(row).columnGap, wraps: second.getBoundingClientRect().top >= first.getBoundingClientRect().bottom };
    });
    assert.equal(buttons.gap, "10.56px", "button rows keep the .66rem .mero-row gap");
    assert.equal(buttons.wraps, true, "button rows still wrap in a narrow container");
  });
