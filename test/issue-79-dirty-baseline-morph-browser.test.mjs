import { browserConfig } from "../scripts/browser-config.mjs";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const root = new URL("../", import.meta.url);
const playwright = await import(browserConfig.playwrightModule || "playwright").catch(error => {
  if (error.code === "ERR_MODULE_NOT_FOUND" && !browserConfig.playwrightModule) return null;
  throw error;
});

test("issue #79: data-mero-dirty baseline follows server defaults after a re-read morphs the form",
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
    let role = "a";
    let note = "first";
    const html = () => `<!doctype html><html lang="en"><head>
      <link rel="stylesheet" href="/mero.css">
      <script src="/htmx.js"></script>
      <script defer src="/mero.js"></script>
      <script defer src="/mero-forms.js"></script>
    </head><body><main id="main">
      <form id="role-form" data-mero-form data-mero-dirty hx-post="/role" hx-swap="none" data-mero-action-reread="#main">
        <select id="role" name="role" aria-label="Role">
          <option value="a" ${role === "a" ? "selected" : ""}>a</option>
          <option value="b" ${role === "b" ? "selected" : ""}>b</option>
        </select>
        <input id="note" name="note" value="${note}" aria-label="Note">
        <p data-mero-form-error role="alert" hidden></p>
        <button id="apply" type="submit" disabled>Apply</button>
      </form>
    </main></body></html>`;

    let rereads = 0;
    await page.route("http://mero.test/**", async route => {
      const { pathname } = new URL(route.request().url());
      if (pathname === "/") {
        if (route.request().headers()["mero-reread"]) rereads++;
        return route.fulfill({ contentType: "text/html", body: html() });
      }
      if (assets[pathname]) {
        const [contentType, file] = assets[pathname];
        return route.fulfill({ contentType, body: await readFile(new URL(file, root)) });
      }
      if (pathname === "/role") {
        // The server commits the change, but the answer is lost: an unknown outcome.
        const body = new URLSearchParams(route.request().postData() || "");
        role = body.get("role");
        note = body.get("note");
        return route.fulfill({ status: 502, body: "" });
      }
      return route.fulfill({ status: 404, body: "" });
    });

    await page.goto("http://mero.test/");
    await page.waitForFunction(() => Boolean(window.MeroUI && window.htmx));
    const applyDisabled = () => page.locator("#apply").evaluate(button => button.disabled);

    await page.locator("#role").selectOption("b");
    await page.locator("#note").fill("second");
    assert.equal(await applyDisabled(), false);
    await page.locator("#apply").click();
    await page.waitForFunction(() => document.getElementById("role").options[1].defaultSelected &&
      !document.getElementById("main").hasAttribute("aria-busy"));
    assert.equal(rereads, 1, "the unknown outcome re-read the page");
    assert.equal(await applyDisabled(), true, "the form matches what the server shows, so it is clean");

    // Undo: choose the previous value again. It differs from the server's state, so Apply enables.
    await page.locator("#role").selectOption("a");
    assert.equal(await applyDisabled(), false, "changing back to the old value is a change");
    await page.locator("#role").selectOption("b");
    assert.equal(await applyDisabled(), true);
    await page.locator("#note").fill("first");
    assert.equal(await applyDisabled(), false);
    assert.deepEqual(errors, []);
  });

test("issue #79: only a swap that re-renders a dirty form rebases it, using normalized defaults and the same multi-select Reset baseline",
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
    const form = (chip, id = "f", skip = "", { formAttr = "", chipsAttr = "", listAttr = "", extra = "" } = {}) => `
      <form id="${id}" ${formAttr} data-mero-form data-mero-dirty hx-post="/save" hx-swap="none">
        <input id="${id}-token" type="hidden" name="token" value="a">${extra}
        <input id="${id}-volume" type="range" name="volume" aria-label="Volume">
        <input id="${id}-reset" name="reset" value="" aria-label="Reset reason">
        <select id="${id}-plan" name="plan" aria-label="Plan">
          <optgroup label="Retired" disabled><option value="old">Old</option></optgroup>
          <option value="new">New</option>
        </select>
        <div id="${id}-tags" ${skip} class="mero-multiselect" data-mero-multiselect data-mero-combo data-mero-multiselect-name="tags">
          <ul id="${id}-chips" ${chipsAttr} class="mero-tag-group mero-multiselect-chips" data-mero-multiselect-chips>
            <li class="mero-chip" data-value="${chip}">${chip.toUpperCase()}<input type="hidden" name="tags" value="${chip}"><button type="button" aria-label="Remove" data-mero-multiselect-remove>×</button></li>
          </ul>
          <input role="combobox" aria-label="Tags" aria-expanded="false" aria-controls="${id}-tag-list">
          <ul id="${id}-tag-list" ${listAttr} role="listbox" hidden><li role="option" data-value="a">A</li><li role="option" data-value="b">B</li></ul>
        </div>
        <button id="${id}-save" type="submit" disabled>Save</button>
      </form>`;
    // The submit button carries the request, so a 422 morph that renames it replaces the source element.
    const rejectForm = (title, button) => `
      <form id="t" data-mero-form data-mero-dirty>
        <input id="t-title" name="title" value="${title}" aria-label="Title">
        <button id="${button}" type="submit" hx-post="/reject" hx-target="#t" hx-swap="outerMorph">Save</button>
      </form>`;
    const html = `<!doctype html><html lang="en"><head>
      <link rel="stylesheet" href="/mero.css">
      <script src="/htmx.js"></script>
      <script defer src="/mero.js"></script>
      <script defer src="/mero-forms.js"></script>
    </head><body><section id="area">${form("a")}</section><div id="fresh"></div><section id="skip-area">${form("a", "k", "hx-morph-skip")}</section>
      ${form("a", "h", "", { formAttr: "hx-morph-skip-children hx-preserve" })}${form("a", "p", "data-hx-preserve")}${form("a", "s", "", { chipsAttr: "hx-morph-skip" })}
      ${form("a", "n", "", { extra: '<input name="children" value="a" aria-label="Children">' })}${form("a", "c", "data-keep")}
      ${form("a", "m", "", { formAttr: "hx-morph-skip-children" })}${form("a", "l", "", { listAttr: "hx-preserve" })}
      ${form("a", "r")}${form("a", "i", "", { extra: '<input id="i-note" name="note" value="a" hx-morph-skip-children aria-label="Note">' })}${form("a", "v", "", { chipsAttr: "data-veto" })}${rejectForm("a", "t-save")}
      ${form("a", "x")}<input id="x-ext" type="hidden" name="ext" form="x" value="a">
      ${form("a", "o", "", { extra: '<ul id="o-rows" data-mero-reorder><li data-mero-reorder-id="1">1</li><li data-mero-reorder-id="2">2</li></ul>' })}${form("a", "u")}</body></html>`;

    await page.route("http://mero.test/**", async route => {
      const { pathname } = new URL(route.request().url());
      if (pathname === "/") return route.fulfill({ contentType: "text/html", body: html });
      if (assets[pathname]) {
        const [contentType, file] = assets[pathname];
        return route.fulfill({ contentType, body: await readFile(new URL(file, root)) });
      }
      if (pathname === "/notice") return route.fulfill({ contentType: "text/html", body: '<p class="notice">Someone else is editing.</p>' });
      if (pathname === "/form-b") return route.fulfill({ contentType: "text/html", body: form("b") });
      if (pathname === "/form-c") return route.fulfill({ contentType: "text/html", body: form("c") });
      if (pathname === "/form-k") return route.fulfill({ contentType: "text/html", body: form("b", "k", "hx-morph-skip") });
      if (pathname === "/form-h") return route.fulfill({ contentType: "text/html", body: form("b", "h", "", { formAttr: "hx-morph-skip-children hx-preserve" }) });
      if (pathname === "/form-p") return route.fulfill({ contentType: "text/html", body: form("b", "p", "data-hx-preserve") });
      if (pathname === "/form-s") return route.fulfill({ contentType: "text/html", body: form("b", "s", "", { chipsAttr: "hx-morph-skip" }) });
      if (pathname === "/form-n") return route.fulfill({ contentType: "text/html", body: form("b", "n", "", { extra: '<input name="children" value="b" aria-label="Children">' }) });
      if (pathname === "/form-cfg") return route.fulfill({ contentType: "text/html", body: form("b", "c", "data-keep") });
      if (pathname === "/form-m") return route.fulfill({ contentType: "text/html", body: form("b", "m", "", { formAttr: "hx-morph-skip-children" }) });
      if (pathname === "/form-l") return route.fulfill({ contentType: "text/html", body: form("b", "l", "", { listAttr: "hx-preserve" }) });
      if (pathname === "/form-r") return route.fulfill({ contentType: "text/html", body: form("b", "r", "hx-preserve") });
      if (pathname === "/form-i") return route.fulfill({ contentType: "text/html", body: form("b", "i", "", { extra: '<input id="i-note" name="note" value="b" hx-morph-skip-children aria-label="Note">' }) });
      if (pathname === "/form-v") return route.fulfill({ contentType: "text/html", body: form("b", "v", "", { chipsAttr: "data-veto" }) });
      if (pathname === "/reject") return route.fulfill({ status: 422, contentType: "text/html", body: rejectForm("x", "t-retry") });
      if (pathname === "/form-x") return route.fulfill({ contentType: "text/html", body: form("a", "x") });
      if (pathname === "/row") return route.fulfill({ contentType: "text/html", body: '<li data-mero-reorder-id="3">3</li>' });
      if (pathname === "/form-u-c") return route.fulfill({ contentType: "text/html", body: form("c", "u") });
      if (pathname === "/form-u") return route.fulfill({ contentType: "text/html", body: form("b", "u") });
      if (pathname === "/fresh") return route.fulfill({ contentType: "text/html", body: form("a", "g") });
      return route.fulfill({ status: 404, body: "" });
    });

    await page.goto("http://mero.test/");
    await page.waitForFunction(() => Boolean(window.MeroUI && window.htmx));
    const saveDisabled = (id = "f") => page.locator(`#${id}-save`).evaluate(button => button.disabled);
    // Resolves after Mero's own after:settle listener has run.
    const swap = (url, target, swapStyle, select) => page.evaluate(([url, target, swapStyle, select]) => new Promise(resolve => {
      document.addEventListener("htmx:after:settle", () => resolve(), { once: true });
      window.htmx.ajax("GET", url, { target, swap: swapStyle, ...(select ? { select } : {}) });
    }), [url, target, swapStyle, select]);
    assert.equal(await saveDisabled(), true, "an untouched form starts clean");

    // A widget changes the hidden field; an append next to the form does not re-render it.
    await page.evaluate(() => {
      const token = document.getElementById("f-token");
      token.value = "draft";
      token.dispatchEvent(new Event("change", { bubbles: true }));
    });
    assert.equal(await saveDisabled(), false);
    await swap("/notice", "#area", "beforeend");
    assert.equal(await saveDisabled(), false, "an unrelated append keeps the unsaved edit dirty");

    // A morph of the form to the server's state rebases it: range and disabled-optgroup defaults stay clean.
    await swap("/form-b", "#f", "outerMorph");
    assert.equal(await page.evaluate(() => document.querySelector("#f-chips [data-value]")?.dataset.value), "b");
    assert.equal(await page.evaluate(() => document.getElementById("f-token").value), "a");
    assert.equal(await saveDisabled(), true, "the morphed form matches the server and is clean");

    // Reset restores the same chips the dirty baseline acknowledges.
    await page.evaluate(() => {
      document.querySelector("#f-chips").replaceChildren();
      document.getElementById("f").dispatchEvent(new Event("change", { bubbles: true }));
    });
    assert.equal(await saveDisabled(), false);
    await page.evaluate(() => HTMLFormElement.prototype.reset.call(document.getElementById("f")));
    await page.waitForFunction(() => document.querySelector("#f-chips [data-value]")?.dataset.value === "b");
    await page.waitForFunction(() => document.getElementById("f-save").disabled);

    // An inner morph of the form itself re-renders all of its content.
    await swap("/form-c", "#f", "innerMorph", "#f > *");
    assert.equal(await page.evaluate(() => document.querySelector("#f-chips [data-value]")?.dataset.value), "c");
    assert.equal(await saveDisabled(), true, "an inner morph of the whole form rebases it");

    // A morph that skips the multi-select keeps its unsaved chips dirty.
    await page.evaluate(() => {
      document.querySelector("#k-chips").replaceChildren();
      document.getElementById("k").dispatchEvent(new Event("change", { bubbles: true }));
    });
    assert.equal(await saveDisabled("k"), false);
    await swap("/form-k", "#k", "outerMorph");
    assert.equal(await page.evaluate(() => document.querySelectorAll("#k-chips [data-value]").length), 0, "the skipped multi-select kept its local chips");
    assert.equal(await saveDisabled("k"), false, "a morph-skipped edit stays unsaved");

    // The prefixed data-hx-preserve marker, and a morph-skipped chip list inside the widget, keep it dirty too.
    for (const id of ["p", "s"]) {
      await page.evaluate(id => {
        document.querySelector(`#${id}-chips`).replaceChildren();
        document.getElementById(id).dispatchEvent(new Event("change", { bubbles: true }));
      }, id);
      assert.equal(await saveDisabled(id), false);
      await swap(`/form-${id}`, `#${id}`, "outerMorph");
      assert.equal(await page.evaluate(id => document.querySelectorAll(`#${id}-chips [data-value]`).length, id), 0, `#${id} kept its local chips`);
      assert.equal(await saveDisabled(id), false, `#${id}: a preserved chip edit stays unsaved`);
    }

    // innerHTML replaces the children of a form marked hx-morph-skip-children or hx-preserve, so it rebases.
    await swap("/form-h", "#h", "innerHTML", "#h > *");
    assert.equal(await page.evaluate(() => document.querySelector("#h-chips [data-value]")?.dataset.value), "b");
    assert.equal(await saveDisabled("h"), true, "an innerHTML swap of a skip-children form rebases it");

    // A control named "children" does not break reading the new defaults.
    await swap("/form-n", "#n", "outerMorph");
    assert.equal(await page.evaluate(() => document.querySelector("#n-chips [data-value]")?.dataset.value), "b");
    assert.equal(await saveDisabled("n"), true, "a form with a control named children rebases");

    // A multi-select kept by a configured htmx.config.morphSkip selector keeps its unsaved chips dirty.
    await page.evaluate(() => {
      window.htmx.config.morphSkip = "[hx-morph-skip],[data-keep]";
      document.querySelector("#c-chips").replaceChildren();
      document.getElementById("c").dispatchEvent(new Event("change", { bubbles: true }));
    });
    assert.equal(await saveDisabled("c"), false);
    await swap("/form-cfg", "#c", "outerMorph");
    await page.evaluate(() => { window.htmx.config.morphSkip = "[hx-morph-skip]"; });
    assert.equal(await page.evaluate(() => document.querySelectorAll("#c-chips [data-value]").length), 0, "the configured skip kept its local chips");
    assert.equal(await saveDisabled("c"), false, "a configured morph-skip edit stays unsaved");

    // innerMorph morphs the target's children despite its own hx-morph-skip-children, so it rebases.
    await swap("/form-m", "#m", "innerMorph", "#m > *");
    assert.equal(await page.evaluate(() => document.querySelector("#m-chips [data-value]")?.dataset.value), "b");
    assert.equal(await saveDisabled("m"), true, "an inner morph of a skip-children form rebases it");

    // A preserved option list does not hold back the re-rendered chips.
    await swap("/form-l", "#l", "outerMorph");
    assert.equal(await page.evaluate(() => document.querySelector("#l-chips [data-value]")?.dataset.value), "b");
    assert.equal(await saveDisabled("l"), true, "a preserved listbox does not keep the old chip baseline");

    // hx-preserve only in the response still restores the old widget, so its unsaved chips stay dirty.
    // So does a chip list whose morph an extension vetoes.
    await page.evaluate(() => window.htmx.registerExtension("veto", { htmx_before_morph_node: node => !node.matches?.("[data-veto]") }));
    for (const id of ["r", "v"]) {
      await page.evaluate(id => {
        document.querySelector(`#${id}-chips`).replaceChildren();
        document.getElementById(id).dispatchEvent(new Event("change", { bubbles: true }));
      }, id);
      assert.equal(await saveDisabled(id), false);
      await swap(`/form-${id}`, `#${id}`, "outerMorph");
      assert.equal(await page.evaluate(id => document.querySelectorAll(`#${id}-chips [data-value]`).length, id), 0, `#${id} kept its local chips`);
      assert.equal(await saveDisabled(id), false, `#${id}: an edit htmx did not re-render stays unsaved`);
    }

    // hx-morph-skip-children on an input still lets the morph update its value attribute, so it rebases.
    await swap("/form-i", "#i", "outerMorph");
    assert.equal(await page.evaluate(() => document.getElementById("i-note").value), "b");
    assert.equal(await saveDisabled("i"), true, "a skip-children input rebases on its new default");

    // A 422 morph that replaces the submitting button does not rebase the rejected draft as saved.
    await page.fill("#t-title", "x");
    assert.equal(await saveDisabled("t"), false);
    await page.evaluate(() => new Promise(resolve => {
      document.addEventListener("htmx:finally:request", () => setTimeout(resolve), { once: true });
      document.getElementById("t-save").click();
    }));
    assert.equal(await page.evaluate(() => document.getElementById("t-title").value), "x");
    assert.equal(await page.locator("#t-retry").evaluate(button => button.disabled), false, "the rejected draft stays unsaved");

    // A form="x" control outside the morphed form keeps its unsaved value dirty.
    await page.evaluate(() => {
      const ext = document.getElementById("x-ext");
      ext.value = "draft";
      ext.dispatchEvent(new Event("change", { bubbles: true }));
    });
    assert.equal(await saveDisabled("x"), false);
    await swap("/form-x", "#x", "outerMorph");
    assert.equal(await saveDisabled("x"), false, "an external control outside the swap stays dirty");

    // An unrelated swap keeps an unsaved reorder dirty.
    await page.evaluate(() => {
      const rows = document.getElementById("o-rows");
      rows.prepend(rows.lastElementChild);
      rows.dispatchEvent(new CustomEvent("mero:reorder", { bubbles: true }));
    });
    assert.equal(await saveDisabled("o"), false);
    await swap("/notice", "#area", "beforeend");
    await page.evaluate(() => document.getElementById("o").dispatchEvent(new Event("change", { bubbles: true })));
    assert.equal(await saveDisabled("o"), false, "an unrelated swap keeps the reorder unsaved");
    // A server row appended to the list does not acknowledge the reorder of the existing rows.
    await swap("/row", "#o-rows", "beforeend");
    await page.evaluate(() => document.getElementById("o").dispatchEvent(new Event("change", { bubbles: true })));
    assert.equal(await page.evaluate(() => document.querySelectorAll("#o-rows [data-mero-reorder-id]").length), 3);
    assert.equal(await saveDisabled("o"), false, "an appended row keeps the reorder unsaved");

    // Chips the user changes while an unrelated swap settles stay unsaved, and Reset restores the server's chips.
    await page.evaluate(() => document.addEventListener("htmx:before:settle", () => {
      const chips = document.getElementById("u-chips");
      chips.replaceChildren();
      chips.closest("[data-mero-multiselect]").querySelector("[role=combobox]").dispatchEvent(new Event("change", { bubbles: true }));
    }, { once: true }));
    await swap("/notice", "#area", "beforeend");
    await page.evaluate(() => document.getElementById("u").dispatchEvent(new Event("change", { bubbles: true })));
    assert.equal(await saveDisabled("u"), false, "a chip edit made mid-swap stays unsaved");
    await page.evaluate(() => HTMLFormElement.prototype.reset.call(document.getElementById("u")));
    await page.waitForFunction(() => document.querySelector("#u-chips [data-value]")?.dataset.value === "a");
    // A chip edit made while an unrelated swap waits to run stays unsaved.
    await page.evaluate(() => document.addEventListener("htmx:before:swap", () => {
      const chips = document.getElementById("u-chips");
      chips.replaceChildren();
      chips.closest("[data-mero-multiselect]").querySelector("[role=combobox]").dispatchEvent(new Event("change", { bubbles: true }));
    }, { once: true }));
    await swap("/notice", "#area", "beforeend");
    await page.evaluate(() => document.getElementById("u").dispatchEvent(new Event("change", { bubbles: true })));
    assert.equal(await saveDisabled("u"), false, "a chip edit made during a swap delay stays unsaved");
    await page.evaluate(() => HTMLFormElement.prototype.reset.call(document.getElementById("u")));
    await page.waitForFunction(() => document.querySelector("#u-chips [data-value]")?.dataset.value === "a");

    // A morph that renders new chips rebases on them even when the person edits before settle.
    await page.evaluate(() => document.addEventListener("htmx:before:settle", () => {
      const chips = document.getElementById("u-chips");
      chips.replaceChildren();
      chips.closest("[data-mero-multiselect]").querySelector("[role=combobox]").dispatchEvent(new Event("change", { bubbles: true }));
    }, { once: true }));
    await swap("/form-u", "#u", "outerMorph");
    await page.evaluate(() => document.getElementById("u").dispatchEvent(new Event("change", { bubbles: true })));
    assert.equal(await saveDisabled("u"), false, "an edit made after the morph rendered its chips stays unsaved");
    await page.evaluate(() => HTMLFormElement.prototype.reset.call(document.getElementById("u")));
    await page.waitForFunction(() => document.querySelector("#u-chips [data-value]")?.dataset.value === "b");
    await page.waitForFunction(() => document.getElementById("u-save").disabled);
    // So does a swap that replaces the multi-select element itself.
    await page.evaluate(() => document.addEventListener("htmx:before:settle", () => {
      const chips = document.getElementById("u-chips");
      chips.replaceChildren();
      chips.closest("[data-mero-multiselect]").querySelector("[role=combobox]").dispatchEvent(new Event("change", { bubbles: true }));
    }, { once: true }));
    await swap("/form-u-c", "#u", "innerHTML", "#u > *");
    await page.evaluate(() => document.getElementById("u").dispatchEvent(new Event("change", { bubbles: true })));
    assert.equal(await saveDisabled("u"), false, "an edit to a replaced multi-select stays unsaved");
    await page.evaluate(() => HTMLFormElement.prototype.reset.call(document.getElementById("u")));
    await page.waitForFunction(() => document.querySelector("#u-chips [data-value]")?.dataset.value === "c");

    // A newly inserted form starts from its live values.
    await swap("/fresh", "#fresh", "innerHTML");
    assert.equal(await saveDisabled("g"), true, "a fresh form with a range input starts clean");
    assert.deepEqual(errors, []);
  });
