import { browserConfig } from "../scripts/browser-config.mjs";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { groups } from "../site/collection-components.mjs";

const root = new URL("../", import.meta.url);
const playwright = await import(browserConfig.playwrightModule || "playwright").catch(error => {
  if (error.code === "ERR_MODULE_NOT_FOUND" && !browserConfig.playwrightModule) return null;
  throw error;
});

// The catalog's copyable templates, on a plain page without htmx so the form submits natively.
const example = groups.flatMap(group => group.items).find(item => item.id === "reorder-rows");
const template = example.code;
const listView = example.variants.find(variant => variant.name === "List View").demo;

const page = body => `<!doctype html><html lang="en"><head>
  <link rel="stylesheet" href="/mero.css"><script defer src="/mero.js"></script><script defer src="/mero-collections.js"></script>
</head><body>${body}</body></html>`;

test("issue #83: data-mero-reorder moves rows from the keyboard and the row menu, keeps focus, announces and posts the order",
  { skip: !playwright && "Install Playwright to run the browser regression" }, async t => {
    const engine = browserConfig.engine || "chromium";
    const browser = await playwright[engine].launch({ executablePath: engine === "chromium" ? browserConfig.chromeExecutable : undefined });
    t.after(() => browser.close());
    const tab = await browser.newPage({ reducedMotion: "reduce" });
    tab.setDefaultTimeout(5000);
    const errors = [];
    tab.on("pageerror", error => errors.push(error.message));
    const submitted = [];
    await tab.route("http://mero.test/**", async route => {
      const url = new URL(route.request().url());
      if (url.pathname === "/") return route.fulfill({ contentType: "text/html", body: page(template) });
      if (url.pathname === "/list") return route.fulfill({ contentType: "text/html", body: page(listView) });
      if (url.pathname === "/mero.css") return route.fulfill({ contentType: "text/css", body: await readFile(new URL("ui/mero.css", root)) });
      if (url.pathname === "/mero.js" || url.pathname === "/mero-collections.js") return route.fulfill({ contentType: "text/javascript", body: await readFile(new URL("ui" + url.pathname, root)) });
      if (url.pathname === "/demo/collections/order") {
        submitted.push([route.request().method(), new URLSearchParams(route.request().postData() ?? "").getAll("order")]);
        return route.fulfill({ contentType: "text/html", body: "<p>Saved</p>" });
      }
      return route.fulfill({ status: 404, body: "" });
    });

    await tab.goto("http://mero.test/");
    await tab.evaluate(() => {
      window.reorders = [];
      document.addEventListener("mero:reorder", event => window.reorders.push({ target: event.target.dataset.meroReorderId, ...event.detail, row: event.detail.row === event.target }));
    });
    const state = () => tab.evaluate(() => ({
      order: [...document.querySelectorAll("tbody[data-mero-reorder] > tr")].map(row => row.dataset.meroReorderId),
      focus: document.activeElement?.id ?? null,
      status: document.querySelector("[data-mero-reorder-status]").textContent,
      events: window.reorders.length,
    }));
    const disabledMoves = () => tab.evaluate(() => [...document.querySelectorAll('[data-mero-reorder-move][aria-disabled="true"]')]
      .map(item => item.closest("tr").dataset.meroReorderId + ":" + item.dataset.meroReorderMove));

    // Mero marks the boundary moves at load.
    assert.deepEqual(await disabledMoves(), ["en:up", "nl:down"]);

    // Alt+Up Arrow on a focused row moves it, keeps focus, announces and fires mero:reorder.
    await tab.focus("#language-fr-actions");
    await tab.keyboard.press("Alt+ArrowUp");
    assert.deepEqual(await state(), { order: ["en", "fr", "de", "nl"], focus: "language-fr-actions", status: "French moved to position 2 of 4", events: 1 });
    assert.deepEqual(await tab.evaluate(() => window.reorders[0]), { target: "fr", id: "fr", row: true, from: 2, to: 1, order: ["en", "fr", "de", "nl"] });
    await tab.keyboard.press("Alt+ArrowDown");
    await tab.keyboard.press("Alt+ArrowDown");
    assert.deepEqual(await state(), { order: ["en", "de", "nl", "fr"], focus: "language-fr-actions", status: "French moved to position 4 of 4", events: 3 });
    assert.deepEqual(await disabledMoves(), ["en:up", "fr:down"]);

    // Boundaries: the last row down and the first row up do nothing.
    await tab.keyboard.press("Alt+ArrowDown");
    await tab.focus("#language-en-actions");
    await tab.keyboard.press("Alt+ArrowUp");
    assert.deepEqual(await state(), { order: ["en", "de", "nl", "fr"], focus: "language-en-actions", status: "French moved to position 4 of 4", events: 3 });

    // The disabled Move up item in the first row's menu does nothing either.
    await tab.click("#language-en-actions");
    await tab.click("#language-en-menu [data-mero-reorder-move=up]", { force: true });
    assert.deepEqual((await state()).order, ["en", "de", "nl", "fr"]);
    assert.equal((await state()).events, 3);
    await tab.keyboard.press("Escape");

    // Move down in the row menu moves the row and returns focus to its menu button.
    await tab.click("#language-de-actions");
    await tab.waitForFunction(() => document.activeElement.textContent === "Move up");
    await tab.keyboard.press("ArrowDown");
    await tab.keyboard.press("Enter");
    assert.deepEqual(await state(), { order: ["en", "nl", "de", "fr"], focus: "language-de-actions", status: "German moved to position 3 of 4", events: 4 });
    assert.equal(await tab.evaluate(() => document.querySelector("#language-de-menu").matches(":popover-open")), false);
    assert.deepEqual(await tab.evaluate(() => window.reorders.at(-1).order), ["en", "nl", "de", "fr"]);

    // The announcement is localisable like the other runtime strings.
    await tab.evaluate(() => window.MeroUI.configure({ messages: { reorderMoved: "{label} staat nu op plek {position} van {count}" } }));
    await tab.focus("#language-nl-actions");
    await tab.keyboard.press("Alt+ArrowUp");
    assert.deepEqual(await state(), { order: ["nl", "en", "de", "fr"], focus: "language-nl-actions", status: "Dutch staat nu op plek 1 van 4", events: 5 });

    // Alt+Arrow keys in a field keep their own behaviour.
    await tab.evaluate(() => {
      const input = document.createElement("input");
      input.id = "note";
      document.querySelector('[data-mero-reorder-id="de"] td').append(input);
    });
    await tab.focus("#note");
    await tab.keyboard.press("Alt+ArrowUp");
    assert.equal((await state()).events, 5);
    await tab.evaluate(() => document.querySelector("#note").remove());

    // Submitting the form posts the hidden inputs in the new order.
    await Promise.all([tab.waitForURL("**/demo/collections/order"), tab.click("button[type=submit]")]);
    assert.deepEqual(submitted, [["POST", ["nl", "en", "de", "fr"]]]);

    // A List View reorders too.
    await tab.goto("http://mero.test/list");
    await tab.focus('[data-mero-reorder-id="de"]');
    await tab.keyboard.press("Alt+ArrowDown");
    assert.deepEqual(await tab.evaluate(() => ({
      order: [...document.querySelectorAll(".mero-list-view > a")].map(row => row.dataset.meroReorderId),
      focus: document.activeElement.dataset.meroReorderId,
      status: document.querySelector("[data-mero-reorder-status]").textContent,
    })), { order: ["en", "fr", "de", "nl"], focus: "de", status: "German moved to position 3 of 4" });

    assert.deepEqual(errors, []);
  });
