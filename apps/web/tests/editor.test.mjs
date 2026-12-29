import { projectWorkflow, sectionsWorkflow } from "./transfer.mjs";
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
      response.request().method() === "PATCH" &&
      response.request().postData()?.includes("Zweite Änderung."),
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

test("Muse previews a rewrite, applies it on request and supports undo", async (t) => {
  const { page, path } = await openEditor(t, "<p>Am Hafen.</p>");
  await api(path + "/ai-settings", "PATCH", {
    apiKey: "fixture",
    apiEndpoint: "http://localhost:9001/v1",
  });
  let request;
  await page.route("**/api/ai/muse", (route) => {
    request = route.request().postDataJSON();
    return route.fulfill({
      contentType: "text/event-stream",
      body: 'data: {"sources":[{"title":"Kai","text":"Stein","area":"world"}]}\n\ndata: {"token":"Bei"}\n\ndata: {"text":"Bei Ebbe."}\n\n',
    });
  });
  const doc = page.locator(".tiptap").first();
  await doc.click();
  await page.keyboard.press("Control+a");
  await page.getByRole("button", { name: "Umschreiben", exact: true }).click();
  const panel = page.getByRole("dialog", { name: "Muse" });
  await panel.getByRole("button", { name: "Senden" }).click();
  await panel.locator(".muse-answer").filter({ hasText: "Bei Ebbe." }).waitFor();
  assert.equal(request.selection, "Am Hafen.");
  await panel.getByText("Mit Auswahl vergleichen").click();
  await panel.locator("ins").first().waitFor();
  assert.equal(await doc.innerText(), "Am Hafen.");
  await panel.getByText("Mitgesendete Quellen", { exact: false }).click();
  await panel.getByText("[1] Kai").waitFor();
  await panel.getByRole("button", { name: "Auswahl ersetzen" }).click();
  await panel.waitFor({ state: "hidden" });
  assert.equal(await doc.innerText(), "Bei Ebbe.");
  await doc.click();
  await page.keyboard.press("Control+z");
  assert.equal(await doc.innerText(), "Am Hafen.");
});

test("Outline cards search chapter summaries and the rail saves notes", async (t) => {
  const { page, path, saved } = await openEditor(t, "<p>Ein Text.</p>");
  await page.getByRole("button", { name: "Notizen", exact: true }).click();
  await page.locator(".writing-rail textarea").fill("Frage für morgen");
  await save(page);
  assert.equal((await saved()).notes, "Frage für morgen");
  await create(path + "/chapters", { title: "Epilog", summary: "Verschlossene Tür" });
  await page.goto(path + "?tab=chapters");
  await page.getByRole("button", { name: "Karten", exact: true }).click();
  await page.getByRole("searchbox", { name: "Kapitel suchen" }).fill("Tür");
  assert.equal(await page.locator(".chapter-board a").count(), 1);
  await page.getByRole("link", { name: /Epilog/ }).click();
  await page.locator(".tiptap").first().waitFor();
});

test("Source preview works without credentials and Muse refuses a stale replacement", async (t) => {
  const { page, path } = await openEditor(t, "<p>Am Hafen.</p>");
  await create(path + "/characters", { name: "Ilse", description: "Lebt in Berlin" });
  await page.keyboard.press("Control+j");
  const panel = page.getByRole("dialog", { name: "Muse" });
  await panel.getByRole("textbox").fill("Ilse");
  await panel.getByText("Quellen prüfen").click();
  await panel.getByText("Ilse", { exact: true }).first().waitFor();
  await panel.getByText("Auswahl verwenden").click();
  await page.keyboard.press("Escape");
  await api(path + "/ai-settings", "PATCH", {
    apiKey: "fixture",
    apiEndpoint: "http://localhost:9001/v1",
  });
  await page.route("**/api/ai/muse", (route) =>
    route.fulfill({ contentType: "text/event-stream", body: 'data: {"text":"Nacht."}\n\n' }),
  );
  const doc = page.locator(".tiptap").first();
  await doc.click();
  await page.keyboard.press("Control+a");
  await page.getByRole("button", { name: "Kürzen", exact: true }).click();
  await panel.getByRole("button", { name: "Senden" }).click();
  await panel.locator(".muse-answer").filter({ hasText: "Nacht." }).waitFor();
  await page.keyboard.press("Escape");
  await doc.click();
  await page.keyboard.press("Control+End");
  await page.keyboard.insertText(" Es regnet.");
  await page.keyboard.press("Control+j");
  await panel.getByRole("button", { name: "Auswahl ersetzen" }).click();
  await panel.getByRole("alert").waitFor();
  assert.equal(await doc.innerText(), "Am Hafen. Es regnet.");
});

test("The optional sample opens with editable relationships and no provider", async (t) => {
  const page = await browser.newPage({ locale: "de-DE", baseURL: origin });
  t.after(() => page.close());
  await page.goto("/books");
  // This suite shares a library, so create the same local sample via its endpoint.
  const path = "/books/" + (await create("/books/example", { locale: "de" })).id;
  const project = await api(path);
  assert.equal(project.chapters.length, 5);
  assert.equal(project.aiSettings.hasApiKey, false);
  await page.goto(path + "?tab=characters");
  const open = () =>
    page
      .locator(".character-card")
      .filter({ hasText: "Mara Lind" })
      .getByTitle("Beziehungen bearbeiten")
      .click();
  await open();
  const dialog = page.getByRole("dialog", { name: "Beziehungen verwalten" });
  await dialog.getByText("Jonas Lind").waitFor();
  await page.keyboard.press("Escape");
  await dialog.waitFor({ state: "hidden" });
  await open();
  await dialog.getByPlaceholder("Beschreibung (optional)...").first().fill("Seit Jahren zerstritten");
  await dialog.getByRole("button", { name: "Speichern" }).click();
  await dialog.waitFor({ state: "hidden" });
  await open();
  assert.equal(
    await dialog.getByPlaceholder("Beschreibung (optional)...").first().inputValue(),
    "Seit Jahren zerstritten",
  );
  await page.reload();
  await open();
  assert.equal(
    await dialog.getByPlaceholder("Beschreibung (optional)...").first().inputValue(),
    "Seit Jahren zerstritten",
  );
});

test("chapter playback follows the visible manuscript and keeps its position in fullscreen", async (t) => {
  const page = await browser.newPage({
    locale: "de-DE",
    baseURL: origin,
    viewport: { width: 1400, height: 900 },
  });
  t.after(() => page.close());
  const path = "/books/" + (await create("/books/example", { locale: "de" })).id;
  const recordings = await api(path + "/media?recordings=1");
  assert.equal(recordings.length, 1);
  assert.equal(recordings[0].kind, "ambience");
  assert.equal(recordings[0].url, "/atelier/harbour.mp3");
  const other = await book("Ohne Aufnahme");
  assert.deepEqual(await api(other + "/media?recordings=1"), []);
  await page.goto(path + "?tab=preview");
  await page.getByRole("button", { name: "Kap. 1", exact: true }).click();
  const bar = page.getByRole("group", { name: "Aufnahme anhören" });
  await bar.getByText("Hörkulisse · Hafen bei Ebbe").waitFor();
  await page.waitForFunction(() => document.querySelector("audio")?.duration > 22);
  const el = await page.locator("audio").elementHandle();
  assert.ok(await el.evaluate((node) => node.paused));
  await bar.getByRole("button", { name: "Aufnahme abspielen" }).click();
  await page.waitForFunction(() => document.querySelector("audio")?.currentTime > 0.1);
  await page.getByRole("button", { name: "Vollbild umschalten" }).click();
  await page.locator('.reading-preview[data-fullscreen="true"]').waitFor();
  await bar.getByRole("button", { name: "Wiedergabe pausieren" }).click();
  assert.ok(await el.evaluate((node) => node.paused && node.isConnected && node.currentTime > 0));
  const position = bar.getByRole("slider", { name: "Wiedergabeposition" });
  await position.focus();
  await page.keyboard.press("Home");
  await page.keyboard.press("ArrowRight");
  await page.waitForFunction(() => Math.abs(document.querySelector("audio").currentTime - 0.1) < 0.02);
  await bar.getByRole("button", { name: "Aufnahme abspielen" }).click();
  await page.getByRole("button", { name: "Kap. 2", exact: true }).click();
  await bar.waitFor({ state: "detached" });
  await page.waitForFunction((node) => node.paused, el);
});

test("The chapter generator previews before insertion and respects empty context lists", async (t) => {
  const { page, path } = await openEditor(t, "<p>Am Hafen.</p>");
  await api(path + "/ai-settings", "PATCH", {
    apiKey: "example",
    apiEndpoint: "http://localhost:9001/v1",
  });
  let request;
  await page.route("**/ai/generate", (route) => {
    request = route.request().postDataJSON();
    return route.fulfill({
      contentType: "text/event-stream",
      body: 'data: {"text":"<p>Ein neues Licht.</p>"}\n\n',
    });
  });
  await page.reload();
  const doc = page.locator(".tiptap").first();
  await doc.click();
  await page.keyboard.press("Control+End");
  await page.getByRole("button", { name: "KI-Assistent öffnen" }).click();
  await page.locator(".chapter-tool-panel textarea").fill("Weiter");
  await page.getByRole("button", { name: "Text generieren" }).click();
  await page.locator(".generation-text").waitFor();
  assert.equal(await doc.innerText(), "Am Hafen.");
  assert.deepEqual(request.characterIds, []);
  assert.equal(request.precedingText, "Am Hafen.");
  await page.getByRole("button", { name: "Am Cursor einfügen" }).click();
  assert.match(await doc.innerText(), /Ein neues Licht/);
});

test("Git separates accepted AI drafts from immediate typing, compares and restores without erasing history", async (t) => {
  const { path, page, saved } = await openEditor(t, "<p>Am Hafen.</p>");
  await api(path + "/ai-settings", "PATCH", {
    apiKey: "example",
    apiEndpoint: "http://localhost:9001/v1",
  });
  await page.route("**/api/ai/muse", (route) =>
    route.fulfill({ contentType: "text/event-stream", body: 'data: {"text":"Bei Ebbe."}\n\n' }),
  );
  const doc = page.locator(".tiptap").first();
  await doc.click();
  await page.keyboard.press("Control+a");
  await page.getByRole("button", { name: "Umschreiben", exact: true }).click();
  const panel = page.getByRole("dialog", { name: "Muse" });
  await panel.getByRole("button", { name: "Senden" }).click();
  await panel.getByRole("button", { name: "Auswahl ersetzen" }).click();
  await panel.waitFor({ state: "hidden" });
  await doc.click();
  await page.keyboard.press("Control+End");
  await page.keyboard.insertText(" Im Regen.");
  await page.getByRole("button", { name: "Versionsverlauf", exact: true }).click();
  const history = page.getByRole("dialog", { name: "Versionsverlauf" });
  const commits = history.locator(".git-entries button");
  await commits.nth(2).waitFor();
  assert.equal(await commits.count(), 3);
  assert.match(await commits.first().innerText(), /Ich/);
  assert.match(await commits.nth(1).innerText(), /KI/);
  await history.getByRole("button", { name: "Herkunft", exact: true }).click();
  const annotated = history.locator(".trace-words");
  await annotated.waitFor();
  assert.match(await annotated.locator('[data-actor="ai"]').innerText(), /Bei Ebbe/);
  assert.match(await annotated.locator('[data-actor="manual"]').innerText(), /Im Regen/);
  await history.locator('.trace-actors [data-actor="ai"]').click();
  assert.equal(await annotated.locator('[data-actor="manual"]').getAttribute("data-active"), "false");
  await history.locator(".trace-sources summary").click();
  await history.locator('.trace-sources button[data-actor="ai"]').click();
  await history.locator('.git-entries button[aria-pressed="true"]').filter({ hasText: "KI" }).waitFor();
  await history.locator(".git-fields ins").filter({ hasText: "Bei Ebbe" }).first().waitFor();
  assert.match(await history.locator(".git-fields del").first().innerText(), /Am Hafen/);
  await history.getByRole("button", { name: "Vergleichen", exact: true }).click();
  await history.locator(".git-fields ins").filter({ hasText: "Im Regen." }).first().waitFor();
  await history.getByLabel("Vergleichen mit", { exact: true }).selectOption({ index: 2 });
  await history.locator(".git-fields ins").filter({ hasText: "Am Hafen" }).first().waitFor();
  await history.getByRole("button", { name: "Stand markieren" }).click();
  await history.getByLabel("Name des Stands").fill("Vor der Revision");
  await history.getByRole("button", { name: "Sichern", exact: true }).click();
  await history.getByText("Vor der Revision").first().waitFor();
  const search = history.getByLabel("Stand oder Git-ID suchen");
  await search.fill("Revision");
  await commits.nth(1).waitFor({ state: "detached" });
  await commits.first().getByText("Vor der Revision").waitFor();
  await search.fill("");
  await commits.nth(3).click();
  await history.getByRole("button", { name: "Kapitel wiederherstellen" }).click();
  await Promise.all([
    page.waitForEvent("load"),
    history.getByRole("button", { name: "Jetzt wiederherstellen" }).click(),
  ]);
  await doc.waitFor();
  assert.equal(await doc.innerText(), "Am Hafen.");
  const log = await api(path + "/history?chapterId=" + (await saved()).id);
  assert.deepEqual(
    log.entries.slice(0, 5).map((e) => e.origin),
    ["restore", "checkpoint", "manual", "ai", "manual"],
  );
});

test("global connection auto-discovers models and media uses unsaved character traits and chapter selections", async (t) => {
  const { path, page, saved } = await openEditor(t, "<p>Spuren im Sand.</p>");
  const chapterUrl = page.url();
  const image = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIW2P4//8/AwAI/AL+KDvKAAAAAElFTkSuQmCC",
    "base64",
  );
  const form = new FormData();
  form.append("file", new Blob([image], { type: "image/png" }), "portrait.png");
  const upload = await api("/upload", "POST", form);
  const calls = [];
  await page.route("**/api/settings/models*", (route) =>
    route.fulfill({
      json: {
        models: ["gpt-test", "gpt-image-2.6-flare", "gpt-4o-mini-tts"],
        text: ["gpt-test"],
        image: ["gpt-image-2.6-flare"],
        speech: ["gpt-4o-mini-tts"],
        other: [],
      },
    }),
  );
  await page.route("**/api/books/*/media", (route) => {
    if (route.request().method() === "GET") return route.continue();
    const data = route.request().postDataJSON();
    calls.push(data);
    return route.fulfill({
      status: 201,
      json: {
        ...data,
        id: "mock-" + calls.length,
        createdAt: new Date().toISOString(),
        url: upload.url,
      },
    });
  });
  t.after(async () => {
    await api("/settings", "DELETE");
  });
  await page.goto("/settings");
  await page.getByLabel("API-Schlüssel", { exact: true }).fill("test-key");
  await page.locator(".provider-form fieldset details").first().locator("summary").click();
  await page.getByLabel("API-Endpunkt", { exact: true }).fill("http://localhost:9001/v1");
  await page.getByRole("button", { name: "Einstellungen speichern" }).click();
  await page.locator(".provider-media select").first().waitFor();
  assert.equal(
    await page.locator(".provider-media select").first().inputValue(),
    "gpt-image-2.6-flare",
  );
  const c = await create(path + "/characters", {
    name: "Inez",
    description: "Alte Fährfrau",
    notes: "Nicht senden",
  });
  await page.goto(path + "?tab=characters");
  await page.locator(".character-card").filter({ hasText: "Inez" }).click();
  const edit = page.getByRole("dialog", { name: "Charakter bearbeiten" });
  await edit.locator("textarea").first().fill("Kapitänin mit einem goldenen Ring.");
  await edit.getByRole("button", { name: "Porträt & Stimme" }).click();
  const studio = page.getByRole("dialog", { name: "Medienatelier" });
  await studio
    .locator(".references input[type=file]")
    .setInputFiles({ name: "Referenz.png", mimeType: "image/png", buffer: image });
  await studio.locator(".reference-preview img").waitFor();
  assert.equal(calls.length, 0);
  await studio.getByRole("button", { name: "Bild erstellen" }).click();
  await studio.locator(".media-preview[data-empty=false] img").waitFor();
  await studio.locator(".media-row a[download]").first().waitFor();
  await studio.getByRole("button", { name: "Als Porträt verwenden" }).click();
  assert.equal(calls[0].references.length, 1);
  assert.match(calls[0].prompt, /goldenen Ring/);
  assert.doesNotMatch(JSON.stringify(calls[0]), /Nicht senden|test-key/);
  await edit.getByRole("button", { name: "Porträt & Stimme" }).click();
  await studio.getByRole("button", { name: "Vertonung" }).click();
  await studio.getByRole("combobox", { name: "KI-Stimme" }).selectOption("sage");
  await studio.getByLabel("Sprechweise").fill("Heiser vom Seewind.");
  await studio.getByRole("button", { name: "Stimme für Figur übernehmen" }).click();
  await edit.locator(".voice-profile").waitFor();
  await edit.getByRole("button", { name: "Speichern", exact: true }).click();
  await edit.waitFor({ state: "hidden" });
  assert.equal((await api(path + "/characters/" + c.id)).imageUrl, upload.url);
  await page.goto(chapterUrl);
  const doc = page.locator(".tiptap").first();
  await doc.click();
  await page.keyboard.press("Control+a");
  await page.getByRole("button", { name: "Bild & Ton" }).click();
  await studio.getByRole("button", { name: "Vertonung" }).click();
  assert.equal(await studio.getByLabel("Sprechtext").inputValue(), "Spuren im Sand.");
  await studio.getByLabel("Sprecherrolle").selectOption(c.id);
  assert.equal(await studio.getByRole("combobox", { name: "KI-Stimme" }).inputValue(), "sage");
  assert.equal(await studio.getByLabel("Sprechweise").inputValue(), "Heiser vom Seewind.");
  await studio.getByRole("button", { name: "Vertonen", exact: true }).click();
  await studio.locator("audio").waitFor();
  assert.equal(calls.at(-1).model, "gpt-4o-mini-tts");
  assert.equal(calls.at(-1).voice, "sage");
  assert.equal(calls.at(-1).instructions, "Heiser vom Seewind.");
  const speech = "Spuren im Sand. ".repeat(30);
  await studio.getByLabel("Sprechtext").fill(speech);
  await studio.locator(".media-audition summary").click();
  const sample = await studio.locator(".media-audition p").innerText();
  assert.ok(sample.length <= 200 && speech.startsWith(sample));
  await studio.getByRole("button", { name: "Hörprobe erstellen" }).click();
  await studio.locator(".media-preview strong").filter({ hasText: "Hörprobe" }).waitFor();
  assert.equal(calls.at(-1).input, sample);
  assert.equal(calls.at(-1).source, undefined);
  assert.equal(calls.at(-1).voice, "sage");
  assert.equal(await studio.getByLabel("Sprechtext").inputValue(), speech);
  await studio.getByLabel("Sprecherrolle").selectOption("");
  await studio.getByLabel("Sprechtext").fill("»Halt!«, rief Inez. »Die Flut!«");
  await studio.getByRole("button", { name: /Mit verteilten Rollen/ }).click();
  assert.equal(await studio.getByLabel("Rolle für Abschnitt 1").inputValue(), c.id);
  await studio.getByLabel("Rolle für Abschnitt 3").selectOption(c.id);
  await studio.getByRole("button", { name: "Vertonen · 3 Anfragen" }).click();
  await studio.getByRole("button", { name: "Vertonen · 3 Anfragen" }).waitFor();
  assert.deepEqual(calls.at(-1).roles, [c.id, null, c.id]);
  await studio.getByRole("button", { name: "Bild", exact: true }).click();
  await studio.getByRole("button", { name: "Bild erstellen" }).click();
  await studio.getByRole("button", { name: "In Kapitel einfügen" }).click();
  await studio.waitFor({ state: "hidden" });
  await doc.locator("img").waitFor();
  await page.getByRole("button", { name: "Versionsverlauf", exact: true }).click();
  await page.locator(".git-entries button").first().waitFor();
  assert.match(await page.locator(".git-entries button").first().innerText(), /KI/);
  assert.match((await saved()).content, /Spuren im Sand\./);
});

test("narrow preview keeps its pages and export controls fully visible", async (t) => {
  const { page, path } = await openEditor(t, "<p>Eine kurze Szene.</p>");
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto(path + "?tab=preview");
  await page.getByText("Kap. 1", { exact: true }).click();
  await page.getByRole("button", { name: "Nächste Seite" }).click();
  await page.locator(".book-content").getByText("Eine kurze Szene.").waitFor();
  const frame = await page.locator(".reading-page").boundingBox();
  assert.ok(frame.x >= 0 && frame.width + frame.x <= 360);
  assert.ok(
    await page.locator(".book-workspace-main").evaluate((el) => el.scrollWidth === el.clientWidth),
  );
  await page.getByRole("button", { name: "Vollbild umschalten" }).click();
  await page.locator(".reading-preview[data-fullscreen=true]").waitFor();
  await page.keyboard.press("Escape");
  await page.locator(".reading-preview[data-fullscreen=false]").waitFor();
});

test("the shared AI key can be set without losing an unsaved portrait or a Muse question", async (t) => {
  const { path, page } = await openEditor(t, "<p>Am Meer</p>");
  await api("/settings", "DELETE");
  t.after(async () => {
    await api("/settings", "DELETE");
  });
  await page.route("**/api/settings/models*", (route) =>
    route.fulfill({
      json: {
        models: ["gpt-test", "gpt-image-2"],
        text: ["gpt-test"],
        image: ["gpt-image-2"],
        speech: [],
        other: [],
      },
    }),
  );
  await page.goto(path + "?tab=characters");
  await page.getByRole("button", { name: "Neuer Charakter" }).click();
  await page.locator("textarea").first().fill("Unveröffentlicht.");
  await page.getByRole("button", { name: "Porträt & Stimme" }).click();
  const media = page.getByRole("dialog", { name: "Medienatelier" });
  await media.getByLabel("Bildbeschreibung").fill("Kapuze aus rotem Tuch");
  await media.getByRole("button", { name: "KI einrichten" }).click();
  const dialog = page.getByRole("dialog", { name: "KI einrichten" });
  await dialog.getByLabel("API-Schlüssel", { exact: true }).fill("only-a-test");
  await dialog.getByRole("button", { name: "Einstellungen speichern" }).click();
  await dialog.locator(".provider-media select").first().waitFor();
  await dialog.getByRole("button", { name: "Zurück zum Entwurf" }).click();
  await media.getByLabel("Bildmodell").locator("option").first().waitFor({ state: "attached" });
  assert.equal(await media.getByLabel("Bildbeschreibung").inputValue(), "Kapuze aus rotem Tuch");
  await page.keyboard.press("Escape");
  await media.waitFor({ state: "hidden" });
  assert.equal(await page.locator("textarea").first().inputValue(), "Unveröffentlicht.");
  await page.keyboard.press("Escape");
  await api("/settings", "DELETE");
  await page.goto("/books");
  await page.locator(".library-spotlight .muse-trigger").click();
  const muse = page.getByRole("dialog", { name: "Muse" });
  await muse.getByRole("textbox").fill("Eine neue Szene");
  await muse.getByRole("button", { name: "KI einrichten" }).click();
  await dialog.waitFor();
  await page.keyboard.press("Escape");
  await dialog.waitFor({ state: "hidden" });
  assert.equal(await muse.getByRole("textbox").inputValue(), "Eine neue Szene");
});

test("character refinement only writes chosen fields and refuses stale suggestions", async (t) => {
  const { path, page } = await openEditor(t, "<p>Am Hafen.</p>");
  const person = {
    name: "Mara",
    description: "Kartografin",
    personality: "Ruhig",
    motivation: "Fliehen",
    arc: "Freiheit",
    appearance: "Roter Schal",
    role: "protagonist",
    backstory: "Am Hafen geboren.",
  };
  const saved = await create(path + "/characters", { ...person, notes: "NOTIZ-PRIVAT" });
  let sent;
  await page.route("**/characters/ai", (route) => {
    sent = route.request().postDataJSON();
    return route.fulfill({
      json: { character: { ...person, motivation: "Bleiben", appearance: "Blauer Schal" } },
    });
  });
  await page.goto(path + "?tab=characters");
  await page.locator(".character-card").filter({ hasText: "Mara" }).click();
  const edit = page.getByRole("dialog", { name: "Charakter bearbeiten" });
  await edit.getByRole("button", { name: "Figur mit KI vertiefen" }).click();
  await edit.getByLabel("KI-Auftrag").fill("Passe den Schal an");
  await edit.getByRole("button", { name: "Vorschlag erstellen" }).click();
  const changes = edit.locator(".refine-draft");
  await changes.locator("label").filter({ hasText: "Motivation" }).locator("input").uncheck();
  assert.equal(sent.workingCopy.appearance, "Roter Schal");
  assert.doesNotMatch(JSON.stringify(sent), /NOTIZ-PRIVAT|notes/);
  const field = edit.locator("textarea").filter({ hasText: "Roter Schal" });
  await field.fill("Eigener Text");
  const apply = changes.getByRole("button", { name: "Auswahl übernehmen" });
  assert.equal(await apply.isDisabled(), true);
  await edit.locator("textarea").filter({ hasText: "Eigener Text" }).fill("Roter Schal");
  await apply.click();
  await edit.locator("textarea").filter({ hasText: "Kartografin" }).first().fill("Kartenzeichnerin");
  await edit.getByRole("button", { name: "Speichern", exact: true }).click();
  await edit.waitFor({ state: "hidden" });
  const changed = await api(path + "/characters/" + saved.id);
  assert.equal(changed.appearance, "Blauer Schal");
  assert.equal(changed.motivation, "Fliehen");
  assert.equal(changed.notes, "NOTIZ-PRIVAT");
  const entry = (await api(path + "/history")).entries[0];
  assert.equal(entry.origin, "mixed");
  const detail = await api(path + "/history?seq=" + entry.seq);
  assert.deepEqual(detail.credits, { description: "manual", appearance: "ai" });
  await page.getByRole("button", { name: "Versionsverlauf", exact: true }).first().click();
  await page.locator(".git-credit").first().waitFor();
  assert.deepEqual((await page.locator(".git-credit").allTextContents()).sort(), ["Ich", "KI"]);
});

test("a planned scene can become a variant, picture or voice without touching the chapter", async (t) => {
  const { path, page, saved } = await openEditor(t, "<p>Am Hafen.</p>");
  await api(path + "/ai-settings", "PATCH", {
    apiKey: "example",
    apiEndpoint: "http://localhost:9001/v1",
  });
  await page.route("**/api/settings/models**", (route) =>
    route.fulfill({
      json: {
        text: ["gpt-4o"],
        image: ["gpt-image-2"],
        speech: ["gpt-audio-1.5", "gpt-4o-mini-tts"],
      },
    }),
  );
  await page.route("**/ai/scene-planning", (route) =>
    route.fulfill({
      json: {
        chapterArc: "Das Boot ist fort.",
        tensionCurve: "rising",
        scenes: [
          {
            title: "Zwei Stunden",
            type: "opening",
            description: "Mara findet den Schlüssel.",
            characters: ["Mara"],
            emotion: "Bestürzt",
            estimatedLength: "medium",
            goal: "Öffnet das Bootshaus.",
          },
        ],
      },
    }),
  );
  await page.reload();
  await page.locator(".tiptap").first().waitFor();
  await page.getByRole("button", { name: "KI-Tools öffnen" }).click();
  await page.getByRole("button", { name: "Szenenplan erstellen" }).click();
  await page.locator(".workshop-actions .media-trigger").click();
  const studio = page.getByRole("dialog").last();
  await studio.getByRole("button", { name: "Vertonung" }).click();
  const voice = studio.getByRole("combobox", { name: "Sprachsynthese" });
  await voice.waitFor();
  assert.equal(await voice.inputValue(), "gpt-4o-mini-tts");
  await voice.selectOption("gpt-audio-1.5");
  await studio.getByText(/Dialogmodell für kurze/).waitFor();
  assert.match(await studio.getByLabel("Sprechtext").inputValue(), /Mara findet den Schlüssel/);
  assert.equal(await studio.getByLabel("Sprechweise").inputValue(), "Bestürzt");
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Varianten planen" }).click();
  assert.match(
    await page.locator(".workshop-status + div textarea").inputValue(),
    /Öffnet das Bootshaus/,
  );
  assert.equal((await saved()).content, "<p>Am Hafen.</p>");
});

test("links render the requested project area on the first response", async () => {
  const b = await create("/books/example", { locale: "de" });
  for (const area of ["plot", "world", "characters", "preview", "settings", "chapters", "other"]) {
    const response = await fetch(origin + "/books/" + b.id + "?tab=" + area);
    assert.equal(response.status, 200);
    const html = await response.text();
    assert.ok(
      html.includes('data-area="' + (area === "other" ? "overview" : area) + '"'),
      area + " rendered a different tab",
    );
    if (area === "plot") assert.match(html, /class="story-tile/);
  }
});

test("reading reflows long paragraphs across leaves without losing words or inline formatting", async (t) => {
  const words = Array.from({ length: 265 }, (_, index) => "Möwe" + index);
  const passage = words.join(" ");
  const { page, path } = await openEditor(
    t,
    "<p><em>" + passage + "</em></p><p><strong>Der letzte Satz.</strong></p>",
  );
  await page.setViewportSize({ width: 375, height: 810 });
  await page.goto(path + "?tab=preview");
  await page.locator('.reading-preview[data-paginated="true"]').waitFor();
  await page.getByRole("button", { name: "Kap. 1", exact: true }).click();
  const next = page.getByRole("button", { name: "Nächste Seite" });
  const fragments = [];
  do {
    await next.click();
    const paragraph = page.locator(".book-content");
    const result = await paragraph.evaluate((el) => ({
      emphasis: el.querySelector("em")?.textContent,
      text: el.textContent,
      overflow: el.parentElement.scrollHeight - el.parentElement.clientHeight,
      horizontal: el.scrollWidth - el.clientWidth,
    }));
    assert.ok(result.overflow <= 1, "page content taller than leaf by " + result.overflow);
    assert.ok(result.horizontal <= 1, "page content wider than leaf by " + result.horizontal);
    if (result.emphasis) fragments.push(result.emphasis);
    assert.ok(fragments.length < 20);
  } while (await next.isEnabled());
  assert.ok(fragments.length >= 3, "long paragraph must span multiple leaves");
  assert.equal(fragments.join(""), passage);
  assert.equal(await page.locator(".book-content strong").innerText(), "Der letzte Satz.");
  const last = page.locator(".book-content").getByText("Der letzte Satz.");
  await page.setViewportSize({ width: 1380, height: 940 });
  await page.locator('.reading-page[data-spread="true"]').waitFor();
  await page.locator('.reading-preview[data-paginated="true"]').waitFor();
  await last.waitFor();
  await page.getByRole("button", { name: "Vollbild umschalten" }).click();
  await page.locator('.reading-preview[data-fullscreen="true"][data-paginated="true"]').waitFor();
  await last.waitFor();
});

test("a character can recover its earlier voice without reverting a new name or chapter", async (t) => {
  const { path, page, saved } = await openEditor(t, "<p>Später Text</p>");
  const initial = { voice: "marin", instructions: "Warm.", speed: 0.9 };
  const person = await create(path + "/characters", { name: "Inez", voiceProfile: initial });
  const url = path + "/characters/" + person.id;
  await api(url, "PATCH", { name: "Inez Bell", voiceProfile: { ...initial, voice: "echo" } });
  await page.goto(path + "?tab=characters");
  const click = (name) => page.getByRole("button", { name, exact: true }).click();
  await click("Verlauf von Inez Bell");
  await page.locator(".git-entries button").nth(1).click();
  await click("Figur wiederherstellen");
  const review = page.locator(".git-recover");
  await review.waitFor();
  assert.equal(
    await review.getByRole("button", { name: "Auswahl wiederherstellen" }).isDisabled(),
    true,
  );
  await review.getByRole("checkbox", { name: "Figurenstimme" }).check();
  assert.equal(await review.getByRole("checkbox", { name: "Name", exact: true }).isChecked(), false);
  const post = page.waitForResponse(
    (r) => r.request().method() === "POST" && r.url().endsWith("/history"),
  );
  await click("Auswahl wiederherstellen");
  assert.equal((await post).status(), 200);
  await page.locator(".history-shell").waitFor({ state: "hidden" });
  await page.getByRole("button", { name: "Inez Bell", exact: true }).waitFor();
  const personNow = await api(url);
  assert.equal(personNow.name, "Inez Bell");
  assert.deepEqual(personNow.voiceProfile, initial);
  assert.equal((await saved()).content, "<p>Später Text</p>");
});

test("the project overview opens the latest comparison and character without changing tabs", async (t) => {
  const { path, page } = await openEditor(t, "<p>Am Meer.</p>");
  const voiceProfile = { voice: "marin", speed: 0.9, instructions: "Ruhig." };
  await create(path + "/characters", { name: "Mara Lind", voiceProfile });
  await page.goto(path);
  const last = page.locator(".quick-history");
  await last.locator("code").waitFor();
  assert.match(await last.innerText(), /Mara Lind/);
  const oid = await last.locator("code").innerText();
  await last.click();
  await page.locator(".git-file").getByText(oid, { exact: false }).first().waitFor();
  assert.equal(await page.locator(".git-file h3").innerText(), "Mara Lind");
  await page.keyboard.press("Escape");
  await page.locator(".history-shell").waitFor({ state: "hidden" });
  await page
    .locator(".quick-cast")
    .getByRole("button", { name: /marin.*Mara Lind/ })
    .click();
  await page.getByRole("button", { name: "Porträt & Stimme" }).waitFor();
  assert.equal(new URL(page.url()).pathname, path);
});

test("map links, pronunciation previews and jumps to a formatted mention keep chapter text intact", async (t) => {
  const { page, path, saved } = await openEditor(t, "<p>Am Kai wartet <em>Sternchen</em>.</p>");
  const original = (await saved()).content;
  const person = await create(path + "/characters", { name: "Inez Bell" });
  await page.goto(path + "?tab=matrix");
  const click = (name) => page.getByRole("button", { name, exact: true }).click();
  await page.locator(".map-cell").first().waitFor();
  await click("Namen & Aussprache");
  const dialog = page.locator(".story-glossary");
  await dialog.getByLabel("Im Manuskript 1").fill("Sternchen");
  await dialog.getByLabel("Gehört zu 1").selectOption("character-" + person.id);
  await dialog.getByLabel("So vorlesen 1").fill("Schternchen");
  await click("Wörterbuch sichern");
  await dialog.waitFor({ state: "hidden" });
  await page.locator('.map-cell[data-state="mention"]').waitFor();
  assert.equal(await page.locator(".map-detail mark").innerText(), "Sternchen");
  await click("Mit Kapitel verknüpfen");
  await page.locator('.map-cell[data-state="both"]').waitFor();
  await click("Szene vertonen oder illustrieren");
  await click("Vertonung");
  await page.locator(".pronunciation summary").click();
  await click("Aussprache anwenden");
  assert.match(
    await page.getByRole("textbox", { name: "Sprechtext" }).inputValue(),
    /wartet Schternchen/,
  );
  await click("Schreibweise zurücksetzen");
  assert.match(
    await page.getByRole("textbox", { name: "Sprechtext" }).inputValue(),
    /wartet Sternchen/,
  );
  await page.keyboard.press("Escape");
  await page.locator(".media-dialog").waitFor({ state: "hidden" });
  await click("Verlauf mit Muse prüfen");
  await page.locator(".muse-panel textarea").first().waitFor();
  assert.match(await page.locator(".muse-panel textarea").first().inputValue(), /Inez Bell/);
  await page.keyboard.press("Escape");
  await page.locator(".muse-panel").waitFor({ state: "hidden" });
  await click("Zur Textstelle");
  await page.locator(".tiptap").first().waitFor();
  await page.waitForFunction(() => window.getSelection()?.toString() === "Sternchen");
  assert.doesNotMatch(page.url(), /Sternchen/);
  assert.equal((await saved()).content, original);
  assert.equal((await saved()).chapterCharacters[0].character.id, person.id);
});

test("the manuscript review opens a saved profile, and project search opens the exact matching record", async (t) => {
  const { path, page, saved } = await openEditor(
    t,
    "<p>Am Ufer kartiert Ada Herbst die Küste von Lindow.</p>",
  );
  const original = await saved();
  await api(path + "/ai-settings", "PATCH", {
    apiEndpoint: "http://localhost:9001/v1",
    apiKey: "fixture",
    model: "test",
  });
  let sent = 0;
  await page.route("**/ai/discover", async (route) => {
    if (route.request().postDataJSON().action !== "suggest") return route.continue();
    sent++;
    return route.fulfill({
      json: {
        entries: [
          {
            kind: "character",
            name: "Ada Herbst",
            description: "Sie kartiert die Küste.",
            chapter: 1,
            quote: "Am Ufer kartiert Ada Herbst die Küste von Lindow.",
          },
          {
            kind: "location",
            name: "Lindow",
            description: "Eine Küstenstadt.",
            chapter: 1,
            quote: "Am Ufer kartiert Ada Herbst die Küste von Lindow.",
          },
        ],
        excluded: 0,
      },
    });
  });
  const click = (name) => page.getByRole("button", { name, exact: true }).click();
  await page.goto(path);
  await click("Aus Text erkennen");
  await page.locator(".discovery-sample summary").click();
  assert.match(await page.locator(".discovery-sample blockquote").innerText(), /Ada Herbst/);
  assert.equal(sent, 0);
  await click("Mit KI untersuchen");
  await page.getByLabel("Ada Herbst auswählen").check();
  await page.getByLabel("Beschreibung 1", { exact: true }).fill("Kartografin aus dem Norden.");
  await click("Auswahl anlegen · 1");
  await page.locator(".discovery-success").getByRole("button", { name: "Ada Herbst" }).click();
  await page.getByRole("button", { name: "Porträt & Stimme" }).waitFor();
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Porträt & Stimme" }).waitFor({ state: "hidden" });
  await page.keyboard.press("Control+k");
  const box = page.locator('input[placeholder*="such" i]:visible').first();
  await box.fill("Kartografin");
  await page.getByRole("button").filter({ hasText: "Kartografin aus dem Norden" }).first().click();
  await page.getByRole("button", { name: "Porträt & Stimme" }).waitFor();
  assert.equal((await saved()).content, original.content);
  assert.equal((await api(path + "/characters")).length, 1);
  assert.equal((await api(path + "/world")).length, 0);
  assert.equal(sent, 1);
});

test("rhythm opens an exact marked sentence without altering the chapter and offers contextual narration or Muse", async (t) => {
  const sentence = "Sie bleibt eigentlich bei der Fähre.";
  const { page, saved } = await openEditor(
    t,
    "<h2>Nebel</h2><p>Sie wartet. Sie hofft.</p><blockquote><p>Sie bleibt <strong>eigentlich</strong> bei der Fähre.</p></blockquote><p>Am Kai nennt Ulrike den Namen noch einmal.</p>",
  );
  const original = await saved();
  const click = (name) => page.getByRole("button", { name, exact: true }).click();
  async function rhythm() {
    await page.locator(".tiptap").first().click();
    await page.keyboard.press("Control+Shift+e");
    await click("Rhythmus");
    assert.equal(await page.locator(".rhythm-bars button").count(), 4);
    await page.getByRole("button", { name: /^Gleicher Anfang/ }).click();
    await click("Nächster Satz");
    await click("Nächster Satz");
    assert.equal(await page.locator(".rhythm-focus blockquote").innerText(), sentence);
    assert.equal(await page.locator(".rhythm-focus mark").innerText(), "eigentlich");
  }
  await rhythm();
  await click("Im Text öffnen");
  await page.waitForFunction((text) => window.getSelection()?.toString() === text, sentence);
  await rhythm();
  await click("Satz vertonen");
  assert.equal(await page.getByRole("textbox", { name: "Sprechtext" }).inputValue(), sentence);
  await page.keyboard.press("Escape");
  await page.locator(".media-dialog").waitFor({ state: "hidden" });
  await click("Mit Muse prüfen");
  const muse = page.locator(".muse-panel");
  await muse.getByText("Auswahl · " + sentence.length, { exact: true }).waitFor();
  assert.match(await muse.locator("textarea").first().inputValue(), /Füllwörter/);
  assert.equal((await saved()).content, original.content);
});

test("project backup downloads a readable ZIP and opens in a separate book", async (t) => {
  const page = await browser.newPage({
    locale: "de-DE",
    baseURL: origin,
    viewport: { width: 1440, height: 940 },
  });
  t.after(() => page.close());
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await projectWorkflow(page);
  assert.deepEqual(errors, []);
});

test("manuscript preview applies editable headings and keeps joined sections in their chapter", async (t) => {
  const page = await browser.newPage({
    locale: "de-DE",
    baseURL: origin,
    viewport: { width: 1440, height: 940 },
  });
  t.after(() => page.close());
  await sectionsWorkflow(page);
});

test("Muse opens the cited passage and separates answers across story horizons", async (t) => {
  const { storyHorizon } = await import("./story-horizon.mjs");
  const page = await browser.newPage({
    locale: "de-DE",
    baseURL: origin,
    viewport: { width: 1440, height: 940 },
  });
  t.after(() => page.close());
  await storyHorizon(page);
});

test("Word comments map to unique passages, remain local and can be copied into notes or reviewed in Muse", async (t) => {
  const { readerWorkflow } = await import("./reader-workflow.mjs");
  const page = await browser.newPage({
    locale: "de-DE",
    baseURL: origin,
    viewport: { width: 1440, height: 940 },
  });
  t.after(() => page.close());
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await readerWorkflow(page);
  assert.deepEqual(errors, []);
});

test("missing chapter offers local text copies without restoring or overwriting", async (t) => {
  const { readFile } = await import("node:fs/promises");
  const { page, path } = await openEditor(t, "<p>Ein früher Satz.</p>");
  const initialUrl = page.url();
  const id = initialUrl.split("/").at(-1);
  const suffix = path.split("/").at(-1) + ":" + id;
  const keys = ["forge-draft:" + suffix, "forge-history:" + suffix];
  await page.goto("/books");
  const local = {
    savedAt: new Date().toISOString(),
    payload: {
      title: "Die Überfahrt",
      content: "<p>Fährhaus &amp; Hafen.</p><p>Hinter ihr stand Mara.</p>",
      notes: "VERTRAULICH",
      summary: "VERTRAULICH",
      status: "draft",
    },
  };
  const last = {
    ...local,
    id: "local",
    kind: "automatic",
    payload: { ...local.payload, content: "<p>Ein früher Satz.</p>" },
  };
  const values = [JSON.stringify(local), JSON.stringify([last])];
  await page.evaluate(({ keys, values }) => {
    keys.forEach((key, i) => localStorage.setItem(key, values[i]));
  }, { keys, values });
  await api(path + "/chapters/" + id, "DELETE");
  const calls = [];
  page.on("request", (req) => {
    if (req.method() !== "GET") calls.push(req.method());
  });
  await page.goto(initialUrl);
  const rescue = page.locator(".chapter-rescue");
  await rescue.getByText("Kapitel nicht gefunden").waitFor();
  assert.equal(await rescue.getByText("Im Buch gespeicherte Fassung").count(), 0);
  for (const [label, expected] of [
    [/Entwurf auf diesem Gerät/, "Fährhaus & Hafen.\nHinter ihr stand Mara."],
    [/Letzter lokaler Textstand/, "Ein früher Satz."],
  ]) {
    const file = page.waitForEvent("download");
    await rescue.getByRole("button", { name: label }).click();
    const text = await readFile(await (await file).path(), "utf8");
    assert.equal(text, "Die Überfahrt\n\n" + expected + "\n");
  }
  assert.deepEqual(await page.evaluate((keys) => keys.map((key) => localStorage.getItem(key)), keys), values);
  assert.deepEqual(calls, []);
  await rescue.getByText("Zurück zum Buch").click();
  await page.waitForURL(path);
  const project = await api(path);
  assert.equal(project.chapters.length, 0);
});

test("the New chapter button opens one writable sheet with private, optional starting points", async (t) => {
  const { chapterStart } = await import("./chapter-start.mjs");
  const page = await browser.newPage({
    locale: "de-DE",
    baseURL: origin,
    viewport: { width: 1440, height: 940 },
  });
  t.after(() => page.close());
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await chapterStart(page);
  assert.deepEqual(errors, []);
});

test("a sample keeps its own byline and omits unselected and unwritten chapters", async (t) => {
  const { default: JSZip } = await import("jszip");
  const { page, path } = await openEditor(t, "<p>Das geheime Ende.</p>");
  await create(path + "/chapters", { title: "Der Brief", content: "<p>Post aus Łódź.</p>" });
  await create(path + "/chapters", { title: "Offener Entwurf", content: "" });
  await page.goto(path + "?tab=preview");
  await page.getByText("Export", { exact: true }).first().click();
  await page.getByRole("menuitem", { name: /Leseprobe gestalten/ }).click();
  const dialog = page.locator(".edition-dialog");
  await dialog.waitFor();
  assert.equal(await dialog.locator(".edition-list input:checked").count(), 2);
  await dialog.locator(".edition-list input").first().uncheck();
  await dialog.getByLabel("Titel der Leseprobe").fill("Die Flut");
  await dialog.getByLabel("Name im Buch").fill("Klara Weiß");
  await dialog.locator(".edition-types label").filter({ hasText: "DOCX" }).click();
  const waiting = page.waitForEvent("download");
  await dialog.getByRole("button", { name: "DOCX herunterladen" }).click();
  const file = await waiting;
  assert.match(file.suggestedFilename(), /Leseprobe\.docx$/);
  const chunks = [];
  for await (const chunk of await file.createReadStream()) chunks.push(chunk);
  const zip = await JSZip.loadAsync(Buffer.concat(chunks));
  const xml = await zip.file("word/document.xml").async("string");
  assert.match(xml, /Die Flut/);
  assert.match(xml, /Klara Weiß/);
  assert.match(xml, /Post aus Łódź/);
  assert.doesNotMatch(xml, /geheime Ende|Offener Entwurf|Testroman/);
  assert.equal((await api(path)).title, "Testroman");
});
