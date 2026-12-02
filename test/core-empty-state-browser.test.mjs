import { browserConfig } from "../scripts/browser-config.mjs";
import assert from "node:assert/strict";
import test from "node:test";
import { components } from "../site/catalog.mjs";
import { standalonePage } from "../site/catalog-pages.mjs";
import { createApp } from "../server.mjs";

const playwright = await import(browserConfig.playwrightModule || "playwright").catch(error => {
  if (error.code === "ERR_MODULE_NOT_FOUND" && !browserConfig.playwrightModule) return null;
  throw error;
});

test("the empty state ships with core and needs no collections assets", () => {
  const html = standalonePage(components.get("empty-state"), new URLSearchParams());
  assert.match(html, /mero\.css/);
  assert.doesNotMatch(html, /mero-collections\.(css|js)/);
});

test("empty state names its section with a real heading and centres its action", {
  skip: !playwright && "Install Playwright to run the browser regression",
}, async t => {
  const server = createApp();
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  t.after(() => new Promise(resolve => { server.close(resolve); server.closeAllConnections(); }));
  const engine = browserConfig.engine || "chromium";
  const browser = await playwright[engine].launch({ executablePath: engine === "chromium" ? browserConfig.chromeExecutable : undefined });
  t.after(() => browser.close());
  const page = await browser.newPage({ reducedMotion: "reduce" });
  const base = "http://127.0.0.1:" + server.address().port;

  for (const theme of ["light", "dark"]) {
    for (const width of [1024, 360]) {
      await page.setViewportSize({ width, height: 700 });
      await page.goto(base + "/preview/empty-state?theme=" + theme);
      const region = page.getByRole("region", { name: "No environments yet" });
      assert.equal(await region.ariaSnapshot(), [
        '- region "No environments yet":',
        '  - heading "No environments yet" [level=2]',
        "  - paragraph: Create the first environment to deploy a release to it.",
        '  - link "New environment":',
        "    - /url: /components/form",
      ].join("\n"));
      const [box, action, title] = await Promise.all([region.boundingBox(), region.getByRole("link").boundingBox(), region.getByRole("heading").boundingBox()]);
      const centre = rect => rect.x + rect.width / 2;
      assert.ok(Math.abs(centre(action) - centre(box)) < 1 && Math.abs(centre(title) - centre(box)) < 1, "title and action are centred");
      assert.ok(action.y > title.y + title.height, "the action follows the text");
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      await page.keyboard.press("Tab");
      assert.equal(await page.evaluate(() => document.activeElement.textContent.trim()), "New environment");
    }
  }

  // The lock and warning glyphs replace the magnifier, stay inside the tile and remain drawn under forced colors.
  for (const [variant, glyph, title] of [["Access refused", "lock", "Only administrators can open this page"], ["Failure", "warning", "The releases could not be loaded"]]) {
    for (const forcedColors of ["none", "active"]) {
      await page.emulateMedia({ forcedColors });
      await page.setViewportSize({ width: 1024, height: 700 });
      await page.goto(base + "/preview/empty-state?variant=" + encodeURIComponent(variant));
      const region = page.getByRole("region", { name: title });
      assert.equal(await region.getByRole("heading", { level: 2 }).textContent(), title);
      const drawn = await region.evaluate((section, name) => {
        const tile = section.querySelector(".mero-empty-glyph-" + name);
        const reference = document.createElement("span");
        reference.className = "mero-empty-glyph";
        tile.after(reference);
        const parts = element => ["::before", "::after"].map(pseudo => {
          const style = getComputedStyle(element, pseudo);
          return { width: style.width, height: style.height, transform: style.transform, borderTop: style.borderTopWidth + " " + style.borderTopStyle,
            borderBottom: style.borderBottomWidth, background: style.backgroundImage === "none" ? style.backgroundColor : style.backgroundImage, clipPath: style.clipPath };
        });
        const result = { glyph: parts(tile), magnifier: parts(reference), hidden: tile.getAttribute("aria-hidden"),
          textWidth: section.querySelector("p").getBoundingClientRect().width, ch: parseFloat(getComputedStyle(section.querySelector("p")).maxInlineSize) };
        reference.remove();
        return result;
      }, glyph);
      assert.equal(drawn.hidden, "true", `${glyph} glyph is decorative`);
      assert.notDeepEqual(drawn.glyph, drawn.magnifier, `${glyph} glyph draws a different mark than the magnifier`);
      const [before, after] = drawn.glyph;
      const ink = part => part.borderTop.endsWith("solid") && part.borderTop !== "0px solid" || !/^(none|rgba\(0, 0, 0, 0\))$/.test(part.background);
      assert.ok(ink(before) && ink(after), `${glyph} glyph draws both parts with forced-colors: ${forcedColors} (${JSON.stringify(drawn.glyph)})`);
      for (const part of drawn.glyph) assert.ok(parseFloat(part.width) <= 20 && parseFloat(part.height) <= 20, `${glyph} parts fit the 40px tile`);
      if (glyph === "lock") {
        assert.equal(after.borderBottom, "0px", "the shackle is open at the bottom");
        assert.match(after.background, /^(none|rgba\(0, 0, 0, 0\))$/, "the shackle is an outline, not a filled block");
      }
      if (glyph === "warning") assert.match(before.clipPath, /^polygon\(evenodd/, "the warning triangle is outlined");
      assert.ok(drawn.ch > 0 && drawn.textWidth <= drawn.ch + 1, `the description keeps a reading measure (${drawn.textWidth}px of ${drawn.ch}px)`);
    }
  }
  await page.emulateMedia({ forcedColors: "none" });

  // Collections still render their empty results with the core styles.
  await page.goto(base + "/preview/data-grid?variant=No+matches");
  // The grid may re-render its body after load, so wait for the settled element instead of reading it once.
  await page.waitForFunction(() => {
    const empty = document.querySelector(".mero-empty-state");
    return empty && getComputedStyle(empty).textAlign === "center" && getComputedStyle(empty.querySelector("strong")).display === "block";
  });
});
