import { browserConfig } from "../scripts/browser-config.mjs";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const root = new URL("../", import.meta.url);
const playwright = await import(browserConfig.playwrightModule || "playwright").catch(error => {
  if (error.code === "ERR_MODULE_NOT_FOUND" && !browserConfig.playwrightModule) return null;
  throw error;
});

test("issue #91: a data-mero-close submit button closes its dialog and still submits a non-dialog form",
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
      <form id="remove" method="post" action="/things/1/remove" hidden></form>
      <dialog class="mero-dialog" role="alertdialog" id="outside" data-mero-static>
        <button type="button" id="outside-cancel" data-mero-close>Cancel</button>
        <button type="submit" id="outside-submit" form="remove" data-mero-close="remove">Remove</button>
      </dialog>
      <dialog class="mero-dialog" id="inside">
        <form id="rename" method="post" action="/rename">
          <button id="inside-submit" data-mero-close="save">Save</button>
          <button type="submit" id="inside-formmethod" formmethod="dialog" data-mero-close="later">Later</button>
        </form>
      </dialog>
      <dialog class="mero-dialog" id="native">
        <form id="native-form" method="dialog">
          <button type="submit" id="native-submit" data-mero-close="ok">OK</button>
        </form>
      </dialog>
      <dialog class="mero-dialog" id="shadowed">
        <form id="shadowed-form" method="dialog">
          <input type="hidden" name="method" value="post">
          <button type="submit" id="shadowed-submit" data-mero-close="kept">Keep</button>
          <button type="submit" id="shadowed-formmethod" formmethod="post" data-mero-close="sent">Send</button>
        </form>
      </dialog>
      <dialog class="mero-dialog" id="linked">
        <a href="#elsewhere" id="link-close" data-mero-close>Close</a>
      </dialog>
    </body></html>`;

    await page.route("http://mero.test/**", async route => {
      const { pathname } = new URL(route.request().url());
      if (pathname === "/") return route.fulfill({ contentType: "text/html", body: html });
      if (pathname === "/mero.css") return route.fulfill({ contentType: "text/css", body: await readFile(new URL("ui/mero.css", root)) });
      if (pathname === "/mero.js") return route.fulfill({ contentType: "text/javascript", body: await readFile(new URL("ui/mero.js", root)) });
      return route.fulfill({ status: 404, body: "" });
    });

    await page.goto("http://mero.test/");
    await page.waitForFunction(() => Boolean(window.MeroUI));
    await page.evaluate(() => {
      window.submits = [];
      // Record the submission and stop navigation so the page stays inspectable.
      document.addEventListener("submit", event => {
        window.submits.push({ form: event.target.id, submitter: event.submitter?.id ?? null });
        event.preventDefault();
      });
    });

    const run = async (dialog, button) => {
      await page.evaluate(id => { window.submits = []; window.MeroUI.open(id); }, dialog);
      await page.locator(`#${button}`).click();
      return page.evaluate(id => {
        const el = document.getElementById(id);
        return { open: el.open, returnValue: el.returnValue, submits: window.submits, hash: location.hash };
      }, dialog);
    };

    assert.deepEqual(await run("outside", "outside-submit"),
      { open: false, returnValue: "remove", submits: [{ form: "remove", submitter: "outside-submit" }], hash: "" },
      "a closer that submits a form through form= closes the dialog and submits the form");
    assert.deepEqual(await run("inside", "inside-submit"),
      { open: false, returnValue: "save", submits: [{ form: "rename", submitter: "inside-submit" }], hash: "" },
      "a default-type closer inside a post form closes the dialog and submits the form");

    assert.deepEqual(await run("outside", "outside-cancel"),
      { open: false, returnValue: "", submits: [], hash: "" }, "a plain closer only closes");
    assert.deepEqual(await run("inside", "inside-formmethod"),
      { open: false, returnValue: "later", submits: [], hash: "" }, "formmethod=dialog keeps the closer from submitting");
    assert.deepEqual(await run("native", "native-submit"),
      { open: false, returnValue: "ok", submits: [], hash: "" }, "a closer in a method=dialog form closes as before");
    assert.deepEqual(await run("shadowed", "shadowed-submit"),
      { open: false, returnValue: "kept", submits: [], hash: "" }, "a field named method does not hide a method=dialog form");
    assert.deepEqual(await run("shadowed", "shadowed-formmethod"),
      { open: false, returnValue: "sent", submits: [{ form: "shadowed-form", submitter: "shadowed-formmethod" }], hash: "" },
      "formmethod=post on a closer in a method=dialog form submits");
    assert.deepEqual(await run("linked", "link-close"),
      { open: false, returnValue: "", submits: [], hash: "" }, "a link closer does not navigate");
    assert.deepEqual(errors, []);
  });
