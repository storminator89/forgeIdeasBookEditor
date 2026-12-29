import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import JSZip from "jszip";
import {
  Document,
  Packer,
  Paragraph,
  TextRun,
  CommentRangeStart,
  CommentRangeEnd,
  CommentReference,
} from "docx";
import { api, book, create } from "./studio.mjs";

export async function readerWorkflow(page, snap) {
  const path = await book("Das letzte Leuchtfeuer");
  const title = "Die letzte Fähre";
  const quote =
    "Noch bevor Mara den Hafen erreichte, schlug die Glocke zum dritten Mal.";
  const message =
    "Warum zählt Mara die Schläge? Wenn sie beim zweiten schon stehen bleibt, spüren wir die Gefahr früher.";
  const initial = await create(path + "/chapters", {
    title,
    content:
      "<p>Noch bevor Mara den <strong>Hafen</strong> erreichte, schlug die Glocke zum dritten Mal.</p><p>Niemand antwortete. Hinter ihr stand Inez.</p><p>Niemand antwortete.</p>",
    notes: "Hintergrundwissen",
    summary: "Verräterische Zusammenfassung",
  });
  const doc = new Document({
    comments: {
      children: [
        message,
        "Wiederholt sich der Satz hier absichtlich?",
        "Das Motiv mit dem Wind gefällt mir.",
        "Ein schöner Anfang.",
      ].map((text, id) => ({
        id,
        author: id % 2 === 0 ? "Anna Weber" : "Lennart Vogt",
        initials: "LW",
        children: [new Paragraph(text)],
      })),
    },
    sections: [
      {
        children: [
          quote,
          "Niemand antwortete.",
          "Der Wind zog auf.",
          "Nur ein Hinweis",
        ].map(
          (text, id) =>
            new Paragraph({
              children: [
                ...(id === 3 ? [] : [new CommentRangeStart(id)]),
                new TextRun(text.slice(0, 6)),
                new TextRun({ text: text.slice(6), bold: true }),
                ...(id === 3 ? [] : [new CommentRangeEnd(id)]),
                new TextRun({ children: [new CommentReference(id)] }),
              ],
            }),
        ),
      },
    ],
  });
  const docx = await Packer.toBuffer(doc);
  const uses = [];
  page.on("request", (r) => {
    if (
      r.url().includes("/api/ai/") ||
      r.url().includes("/api/books/import") ||
      r.url().includes("/api/upload")
    )
      uses.push(r.url());
  });
  const click = (name) =>
    page.getByRole("button", { name, exact: true }).first().click();
  async function review() {
    await page.keyboard.press("Control+Shift+e");
    await click("Feedback");
  }
  await page.goto(path + "/chapter/" + initial.id);
  await page.locator(".tiptap").first().click();
  await review();
  await snap?.("feedback-export");
  const cache = page.waitForEvent("download");
  await click("Lesekopie laden");
  const download = await cache;
  const bytes = await readFile(await download.path());
  const zip = await JSZip.loadAsync(bytes);
  const result = await zip.file("word/document.xml").async("text");
  assert.doesNotMatch(
    result,
    /Hintergrundwissen|Verräterische Zusammenfassung/,
  );
  assert.match(result, /Noch bevor Mara den Hafen/);
  const choose = (buffer) =>
    page.getByLabel("Kommentierte DOCX").setInputFiles({
      name: "Die letzte Fähre · Feedback.docx",
      mimeType:
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      buffer,
    });
  await choose(bytes);
  await page.getByText(/Keine Word-Kommentare/).waitFor();
  // Ignore malformed review copies and retain the active document.
  const malformed = new JSZip();
  malformed.file("word/document.xml", "<!DOCTYPE document><document/>");
  malformed.file("word/comments.xml", "<comments/>");
  await choose(await malformed.generateAsync({ type: "nodebuffer" }));
  await page.getByText(/Diese Datei lässt sich nicht lesen/).waitFor();
  await choose(docx);
  const matched = page.locator(".feedback-review");
  await matched.getByText("1 / 4 eindeutig zugeordnet").waitFor();
  assert.equal(await matched.locator("blockquote").innerText(), quote);
  await snap?.("feedback");
  if (snap) {
    await page.setViewportSize({ width: 390, height: 844 });
    await snap("mobil-feedback");
    await page.setViewportSize({ width: 1440, height: 940 });
  }
  for (const [index, display] of [
    [1, "Mehrere Treffer"],
    [2, "Textstelle fehlt"],
    [3, "Ohne Markierung"],
  ]) {
    await matched.locator("nav button").nth(index).click();
    await matched.getByText(display).waitFor();
    assert.equal(await matched.getByText("Im Text öffnen").count(), 0);
    assert.equal(await matched.getByText("Mit Muse prüfen").count(), 0);
  }
  await matched.locator("nav button").first().click();
  const write = page.waitForResponse(
    (r) =>
      r.request().method() === "PATCH" &&
      r.url().endsWith("/chapters/" + initial.id),
  );
  await click("Als Notiz übernehmen");
  await matched.getByText("In den Notizen").waitFor();
  assert.equal((await write).status(), 200);
  const saved = await api(path + "/chapters/" + initial.id);
  assert.equal(saved.content, initial.content);
  assert.ok(saved.notes.endsWith(message));
  assert.match(saved.notes, /Hintergrundwissen/);
  await click("Im Text öffnen");
  await page.waitForFunction(
    (value) => window.getSelection()?.toString() === value,
    quote,
  );
  await review();
  await click("Mit Muse prüfen");
  const muse = page.locator(".muse-panel");
  await muse.getByText("Auswahl · " + quote.length).waitFor();
  const prompt = await muse.getByRole("textbox").first().inputValue();
  assert.ok(prompt.includes(message));
  assert.doesNotMatch(prompt, /Anna Weber|Hintergrundwissen/);
  assert.deepEqual(uses, []);
  await page.keyboard.press("Escape");
}
