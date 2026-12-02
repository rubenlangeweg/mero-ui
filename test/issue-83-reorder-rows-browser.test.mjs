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

test("issue #83 review: autosave ends on the latest order and a swapped row resyncs its list's boundary moves",
  { skip: !playwright && "Install Playwright to run the browser regression" }, async t => {
    const engine = browserConfig.engine || "chromium";
    const browser = await playwright[engine].launch({ executablePath: engine === "chromium" ? browserConfig.chromeExecutable : undefined });
    t.after(() => browser.close());
    const tab = await browser.newPage({ reducedMotion: "reduce" });
    tab.setDefaultTimeout(5000);
    const errors = [];
    tab.on("pageerror", error => errors.push(error.message));
    const posts = [];
    let release;
    const held = new Promise(resolve => { release = resolve; });
    const withHtmx = body => page(body).replace("<link", '<script src="/htmx.js"></script><link');
    await tab.route("http://mero.test/**", async route => {
      const url = new URL(route.request().url());
      if (url.pathname === "/list") return route.fulfill({ contentType: "text/html", body: withHtmx(listView) });
      if (url.pathname === "/table") return route.fulfill({ contentType: "text/html", body: withHtmx(template) });
      if (url.pathname === "/mero.css") return route.fulfill({ contentType: "text/css", body: await readFile(new URL("ui/mero.css", root)) });
      if (url.pathname === "/htmx.js") return route.fulfill({ contentType: "text/javascript", body: await readFile(new URL("public/vendor/htmx.min.js", root)) });
      if (url.pathname === "/mero.js" || url.pathname === "/mero-collections.js") return route.fulfill({ contentType: "text/javascript", body: await readFile(new URL("ui" + url.pathname, root)) });
      if (url.pathname === "/demo/collections/order") {
        posts.push(new URLSearchParams(route.request().postData() ?? "").getAll("order").join(","));
        if (posts.length === 1) await held;
        return route.fulfill({ contentType: "text/html", body: "<p>Saved</p>" });
      }
      if (url.pathname === "/row") {
        return route.fulfill({ contentType: "text/html", body: `<tr data-mero-reorder-id="en"><th scope="row">English<input type="hidden" name="order" value="en"></th><td><code>en</code></td><td><div role="menu"><button type="button" role="menuitem" data-mero-reorder-move="up">Move up</button><button type="button" role="menuitem" data-mero-reorder-move="down">Move down</button></div></td></tr>` });
      }
      return route.fulfill({ status: 404, body: "" });
    });

    // Three quick moves while the first save is still in flight: the last request carries the final order.
    await tab.goto("http://mero.test/list");
    await tab.focus('[data-mero-reorder-id="en"]');
    const firstPost = tab.waitForRequest(request => request.url().endsWith("/demo/collections/order"));
    await tab.keyboard.press("Alt+ArrowDown");
    // Bounded by the page's 5 s default timeout, so a missing save fails instead of hanging.
    await firstPost;
    const finalPost = tab.waitForRequest(request => request.url().endsWith("/demo/collections/order") && new URLSearchParams(request.postData() ?? "").getAll("order").join(",") === "de,fr,nl,en");
    await tab.keyboard.press("Alt+ArrowDown");
    await tab.keyboard.press("Alt+ArrowDown");
    const order = await tab.evaluate(() => [...document.querySelectorAll(".mero-list-view > a")].map(row => row.dataset.meroReorderId).join(","));
    assert.equal(order, "de,fr,nl,en");
    release();
    await tab.waitForFunction(() => document.querySelector("#reorder-list-result").textContent === "Saved");
    // The final save's response arrives only after the route recorded it.
    await (await finalPost).response();
    assert.equal(posts.at(-1), order, `posts: ${posts.join(" | ")}`);

    // Replacing the first row with an htmx swap marks its Move up disabled again.
    await tab.goto("http://mero.test/table");
    await tab.evaluate(() => {
      const row = document.querySelector('[data-mero-reorder-id="en"]');
      window.htmx.ajax("GET", "/row", { target: row, swap: "outerHTML" });
    });
    await tab.waitForFunction(() => !document.querySelector("#language-en-actions"));
    await tab.waitForFunction(() => document.querySelector('[data-mero-reorder-id="en"] [data-mero-reorder-move="up"]')?.getAttribute("aria-disabled") === "true");
    assert.equal(await tab.evaluate(() => document.querySelector('[data-mero-reorder-id="en"] [data-mero-reorder-move="down"]').hasAttribute("aria-disabled")), false);

    // Appending a row and initialising it moves the last-row boundary to the new row.
    await tab.evaluate(() => {
      const row = document.querySelector('[data-mero-reorder-id="nl"]').cloneNode(true);
      row.dataset.meroReorderId = "it";
      document.querySelector("tbody[data-mero-reorder]").append(row);
      window.MeroUI.init(row);
    });
    assert.deepEqual(await tab.evaluate(() => ["nl", "it"].map(id => document.querySelector(`[data-mero-reorder-id="${id}"] [data-mero-reorder-move="down"]`).getAttribute("aria-disabled"))), [null, "true"]);
    assert.deepEqual(errors, []);
  });

test("issue #83 review: a move makes a data-mero-dirty form dirty and waits while a data-mero-form request is pending",
  { skip: !playwright && "Install Playwright to run the browser regression" }, async t => {
    const engine = browserConfig.engine || "chromium";
    const browser = await playwright[engine].launch({ executablePath: engine === "chromium" ? browserConfig.chromeExecutable : undefined });
    t.after(() => browser.close());
    const tab = await browser.newPage({ reducedMotion: "reduce" });
    tab.setDefaultTimeout(5000);
    const errors = [];
    tab.on("pageerror", error => errors.push(error.message));
    let release;
    const held = new Promise(resolve => { release = resolve; });
    const rows = ["en", "de", "fr"].map(code => `<tr data-mero-reorder-id="${code}"><th scope="row"><button type="button" id="row-${code}">${code}</button><input type="hidden" name="order" value="${code}"></th></tr>`).join("");
    const body = `<form data-mero-form data-mero-dirty hx-post="/save" hx-swap="none"><table><tbody data-mero-reorder>${rows}</tbody></table><button id="save">Save</button></form>`;
    await tab.route("http://mero.test/**", async route => {
      const url = new URL(route.request().url());
      if (url.pathname === "/") return route.fulfill({ contentType: "text/html", body: page(body).replace("<link", '<script src="/htmx.js"></script><script defer src="/mero-forms.js"></script><link') });
      if (url.pathname === "/mero.css") return route.fulfill({ contentType: "text/css", body: await readFile(new URL("ui/mero.css", root)) });
      if (url.pathname === "/htmx.js") return route.fulfill({ contentType: "text/javascript", body: await readFile(new URL("public/vendor/htmx.min.js", root)) });
      if (/^\/mero(-collections|-forms)?\.js$/.test(url.pathname)) return route.fulfill({ contentType: "text/javascript", body: await readFile(new URL("ui" + url.pathname, root)) });
      if (url.pathname === "/save") {
        await held;
        return route.fulfill({ status: 200, body: "", headers: { "HX-Trigger": JSON.stringify({ "mero:form-saved": {} }) } });
      }
      return route.fulfill({ status: 404, body: "" });
    });
    await tab.goto("http://mero.test/");
    const order = () => tab.evaluate(() => [...document.querySelectorAll("tbody > tr")].map(row => row.dataset.meroReorderId).join(","));
    const saveDisabled = () => tab.evaluate(() => document.querySelector("#save").disabled);
    assert.equal(await saveDisabled(), true);

    // A move enables Save; moving back to the saved order disables it again.
    await tab.focus("#row-fr");
    await tab.keyboard.press("Alt+ArrowUp");
    assert.equal(await order(), "en,fr,de");
    assert.equal(await saveDisabled(), false);
    await tab.keyboard.press("Alt+ArrowDown");
    assert.equal(await saveDisabled(), true);

    // A row replaced by a swap still counts: moving it is a change, moving it back is not.
    await tab.evaluate(() => {
      const fresh = document.querySelector('[data-mero-reorder-id="fr"]').cloneNode(true);
      document.querySelector('[data-mero-reorder-id="fr"]').replaceWith(fresh);
      window.MeroUI.init(fresh);
    });
    await tab.focus("#row-fr");
    await tab.keyboard.press("Alt+ArrowUp");
    assert.equal(await saveDisabled(), false);
    await tab.keyboard.press("Alt+ArrowDown");
    assert.equal(await saveDisabled(), true);
    await tab.keyboard.press("Alt+ArrowUp");
    assert.equal(await saveDisabled(), false);

    // While the save is pending the rows stay put.
    await tab.click("#save");
    await tab.waitForFunction(() => document.querySelector("form").getAttribute("aria-busy") === "true");
    await tab.focus("#row-fr");
    await tab.keyboard.press("Alt+ArrowUp");
    assert.equal(await order(), "en,fr,de");
    release();
    await tab.waitForFunction(() => !document.querySelector("form").hasAttribute("aria-busy"));
    // The saved order is the new baseline.
    await tab.waitForFunction(() => document.querySelector("#save").disabled);
    await tab.focus("#row-fr");
    await tab.keyboard.press("Alt+ArrowUp");
    assert.equal(await order(), "fr,en,de");
    assert.equal(await saveDisabled(), false);
    assert.deepEqual(errors, []);
  });

test("issue #83 review: dirty order is tracked per list and includes rows the server adds",
  { skip: !playwright && "Install Playwright to run the browser regression" }, async t => {
    const engine = browserConfig.engine || "chromium";
    const browser = await playwright[engine].launch({ executablePath: engine === "chromium" ? browserConfig.chromeExecutable : undefined });
    t.after(() => browser.close());
    const tab = await browser.newPage({ reducedMotion: "reduce" });
    tab.setDefaultTimeout(5000);
    const errors = [];
    tab.on("pageerror", error => errors.push(error.message));
    const row = (list, id) => `<tr data-mero-reorder-id="${id}"><th scope="row"><button type="button" id="${list}-${id}">${id}</button><input type="hidden" name="${list}" value="${id}"></th></tr>`;
    const body = `<form data-mero-dirty>${["one", "two"].map(list => `<table><tbody id="${list}" data-mero-reorder>${row(list, "a")}${row(list, "b")}</tbody></table>`).join("")}<button id="save">Save</button></form>`;
    await tab.route("http://mero.test/**", async route => {
      const url = new URL(route.request().url());
      if (url.pathname === "/") return route.fulfill({ contentType: "text/html", body: page(body).replace("<link", '<script defer src="/mero-forms.js"></script><link') });
      if (url.pathname === "/mero.css") return route.fulfill({ contentType: "text/css", body: await readFile(new URL("ui/mero.css", root)) });
      if (/^\/mero(-collections|-forms)?\.js$/.test(url.pathname)) return route.fulfill({ contentType: "text/javascript", body: await readFile(new URL("ui" + url.pathname, root)) });
      return route.fulfill({ status: 404, body: "" });
    });
    await tab.goto("http://mero.test/");
    const saveDisabled = () => tab.evaluate(() => document.querySelector("#save").disabled);
    assert.equal(await saveDisabled(), true);

    // Removing a row whose ID another list shares is not a reorder.
    await tab.evaluate(() => {
      document.querySelector('#one [data-mero-reorder-id="a"]').remove();
      window.MeroUI.init(document.querySelector("#one"));
    });
    assert.equal(await saveDisabled(), true);

    // A row the server adds is clean where it arrives; moving it is a change and moving it back is not.
    await tab.evaluate(() => {
      const added = document.querySelector('#two [data-mero-reorder-id="b"]').cloneNode(true);
      added.dataset.meroReorderId = "c";
      added.querySelector("button").id = "two-c";
      added.querySelector("input").value = "c";
      document.querySelector("#two").append(added);
      window.MeroUI.init(added);
    });
    assert.equal(await saveDisabled(), true);
    await tab.focus("#two-c");
    await tab.keyboard.press("Alt+ArrowUp");
    assert.equal(await tab.evaluate(() => [...document.querySelectorAll("#two > tr")].map(row => row.dataset.meroReorderId).join(",")), "a,c,b");
    assert.equal(await saveDisabled(), false);
    await tab.keyboard.press("Alt+ArrowDown");
    assert.equal(await saveDisabled(), true);

    // Each list keeps its own baseline: removing an earlier list does not hide a move in a later one.
    await tab.evaluate(markup => {
      document.body.insertAdjacentHTML("beforeend", markup);
      window.MeroUI.init(document.querySelector("#keyed"));
    }, `<form id="keyed" data-mero-dirty><table id="three-table"><tbody id="three" data-mero-reorder>${row("three", "b")}${row("three", "a")}</tbody></table><table><tbody id="four" data-mero-reorder>${row("four", "a")}${row("four", "b")}</tbody></table><button id="keyed-save">Save</button></form>`);
    const keyedDisabled = () => tab.evaluate(() => document.querySelector("#keyed-save").disabled);
    assert.equal(await keyedDisabled(), true);
    await tab.focus("#four-b");
    await tab.keyboard.press("Alt+ArrowUp");
    assert.equal(await keyedDisabled(), false);
    await tab.evaluate(() => {
      document.querySelector("#three-table").remove();
      window.MeroUI.init(document.querySelector("#keyed"));
    });
    assert.equal(await keyedDisabled(), false);

    // A row added while a multiselect differs keeps its arrival position, so moving it stays dirty once the multiselect is restored.
    await tab.evaluate(markup => {
      document.body.insertAdjacentHTML("beforeend", markup);
      window.MeroUI.init(document.querySelector("#multi-form"));
    }, `<form id="multi-form" data-mero-dirty><div data-mero-multiselect data-mero-multiselect-name="tags"><ul data-mero-multiselect-chips><li><input type="hidden" name="tags" value="web"></li></ul></div><table><tbody id="five" data-mero-reorder>${row("five", "a")}${row("five", "b")}</tbody></table><button id="multi-save">Save</button></form>`);
    const multiDisabled = () => tab.evaluate(() => document.querySelector("#multi-save").disabled);
    const setTag = value => tab.evaluate(value => {
      const tag = document.querySelector('#multi-form input[name="tags"]');
      tag.value = value;
      tag.dispatchEvent(new Event("change", { bubbles: true }));
    }, value);
    assert.equal(await multiDisabled(), true);
    await setTag("pos");
    assert.equal(await multiDisabled(), false);
    await tab.evaluate(() => {
      const added = document.querySelector('#five [data-mero-reorder-id="b"]').cloneNode(true);
      added.dataset.meroReorderId = "c";
      added.querySelector("button").id = "five-c";
      added.querySelector("input").value = "c";
      document.querySelector("#five").append(added);
      window.MeroUI.init(added);
    });
    await tab.focus("#five-c");
    await tab.keyboard.press("Alt+ArrowUp");
    assert.equal(await tab.evaluate(() => [...document.querySelectorAll("#five > tr")].map(row => row.dataset.meroReorderId).join(",")), "a,c,b");
    await setTag("web");
    assert.equal(await multiDisabled(), false);
    assert.deepEqual(errors, []);
  });
