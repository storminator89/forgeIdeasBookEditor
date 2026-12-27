import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { chromium } from "playwright";
import { api, book, create, origin } from "./studio.mjs";

let browser;
before(async () => {
  browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
});
after(async () => browser?.close());

async function openEditor(t, content) {
  const path = await book("Testroman");
  const chapter = await create(path + "/chapters", { title: "Prolog", content });
  const url = path + "/chapter/" + chapter.id;
  const context = await browser.newContext({
    baseURL: origin,
    locale: "de-DE",
    viewport: { width: 1440, height: 960 },
  });
  const errors = [];
  context.on("page", (page) => page.on("pageerror", (error) => errors.push(error.message)));
  context.setDefaultTimeout(12_000);
  t.after(async () => {
    await context.close();
    assert.deepEqual(errors, []);
  });
  async function openTab() {
    const page = await context.newPage();
    await page.goto(url);
    await page.locator(".tiptap").first().waitFor();
    return page;
  }
  return {
    path,
    openTab,
    page: await openTab(),
    saved: () => api(path + "/chapters/" + chapter.id),
  };
}

async function save(page, expected = 200) {
  const saved = page.waitForResponse(
    (response) => response.request().method() === "PATCH" && response.url().includes("/chapters/"),
  );
  await page.keyboard.press("Control+s");
  assert.equal((await saved).status(), expected);
}

test("a stale editor tab cannot silently overwrite a newer manuscript", async (t) => {
  const { page, openTab, saved } = await openEditor(t, "<p>Morgen.</p>");
  const other = await openTab();
  for (const [tab, text, status] of [
    [page, "Erste Fassung.", 200],
    [other, "Zweite Fassung.", 409],
  ]) {
    await tab.locator(".tiptap").first().click();
    await tab.keyboard.insertText(text);
    await save(tab, status);
  }
  await other.getByRole("alert").filter({ hasText: "inzwischen" }).waitFor();
  assert.match((await saved()).content, /Erste Fassung/);
  assert.match(await other.locator(".tiptap").first().innerText(), /Zweite Fassung/);
});

test("reused illustrations retain their own sizes and only the selected copy is removed", async (t) => {
  const src =
    "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFgAI/ScL1WQAAAABJRU5ErkJggg==";
  const { page, saved } = await openEditor(
    t,
    '<p>Anfang</p><img src="' + src + '" alt="Original"><p>Ende</p>',
  );
  const images = page.locator(".tiptap img");
  await page.locator(".tiptap p").last().click();
  await page.keyboard.press("Control+End");
  await page.getByRole("button", { name: "Bild einfügen", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "Klein", exact: true }).click();
  await dialog.getByLabel("Bild-URL").fill(src);
  await dialog.getByRole("button", { name: "Einfügen", exact: true }).click();
  await images.nth(1).waitFor();
  await save(page);
  await page.reload();
  await images.nth(1).waitFor();
  assert.match(await images.nth(1).getAttribute("class"), /w-\[30%\]/);
  await images.first().click();
  await page.locator(".image-edit-toolbar").getByTitle("Mittel").click();
  await save(page);
  assert.match(await images.first().getAttribute("class"), /w-\[45%\]/);
  assert.match(await images.nth(1).getAttribute("class"), /w-\[30%\]/);
  await images.first().click();
  await page.locator(".image-edit-toolbar").getByTitle("Löschen").click();
  await save(page);
  const { content } = await saved();
  assert.doesNotMatch(content, /Original/);
  assert.equal((content.match(/<img/g) ?? []).length, 1);
  assert.match(content, /w-\[30%\]/);
});

test("preview navigates chapters and downloads a PDF, EPUB and DOCX", async (t) => {
  const { page, path } = await openEditor(t, "<p>Ein Anfang.</p>");
  await create(path + "/chapters", { title: "Epilog", content: "<p>Der letzte Satz.</p>" });
  await page.goto(path);
  await page.getByText("Vorschau", { exact: true }).first().click();
  await page.getByText("Kap. 2", { exact: true }).click();
  await page.getByText("Der letzte Satz.").first().waitFor();
  for (const format of ["pdf", "epub", "docx"]) {
    await page
      .getByText(/Export/i)
      .first()
      .click();
    const waiting = page.waitForEvent("download", { timeout: 30_000 });
    await page
      .getByRole("menuitem")
      .filter({ hasText: new RegExp(format, "i") })
      .click();
    const file = await waiting;
    assert.ok(file.suggestedFilename().endsWith("." + format));
    const stream = await file.createReadStream();
    const chunks = [];
    for await (const chunk of stream) chunks.push(chunk);
    const bytes = Buffer.concat(chunks);
    assert.ok(bytes.length > 500);
    assert.equal(bytes.subarray(0, 2).toString(), format === "pdf" ? "%P" : "PK");
  }
});

test("the editor drains changes made while a save is in flight", async (t) => {
  const { page, saved } = await openEditor(t, "<p>Anfang.</p>");
  const release = Promise.withResolvers();
  await page.route(
    "**/chapters/*",
    async (route) => {
      await release.promise;
      await route.continue();
    },
    { times: 1 },
  );
  await page.locator(".tiptap").first().click();
  await page.keyboard.press("Control+End");
  await page.keyboard.insertText(" Erste Änderung.");
  const first = page.waitForRequest((request) => request.method() === "PATCH");
  await page.keyboard.press("Control+s");
  await first;
  const complete = page.waitForResponse(
    (response) =>
      response.request().method() === "PATCH" && response.request().postData()?.includes("Zweite Änderung."),
  );
  try {
    await page.keyboard.insertText(" Zweite Änderung.");
  } finally {
    release.resolve();
  }
  const last = await complete;
  assert.equal(last.status(), 200);
  assert.match((await saved()).content, /Erste Änderung\. Zweite Änderung\./);
});
