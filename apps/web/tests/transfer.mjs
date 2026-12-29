import { readFile } from "node:fs/promises";
import assert from "node:assert/strict";
import JSZip from "jszip";
import { api, create } from "./studio.mjs";

export async function projectWorkflow(page, snap) {
  const path = "/books/" + (await create("/books/example", { locale: "de" })).id;
  const click = (name) => page.getByRole("button", { name, exact: true }).first().click();
  await page.goto(path);
  await click("Versionsverlauf");
  await click("Projekt sichern");
  const dialog = page.locator(".project-backup");
  await dialog.getByText("Mit Bildern und Audio", { exact: true }).waitFor();
  await snap?.("sicherung");
  if (snap) {
    await page.setViewportSize({ width: 390, height: 844 });
    await snap("mobil-sicherung");
    await page.setViewportSize({ width: 1440, height: 940 });
  }
  const promise = page.waitForEvent("download");
  await click("ZIP herunterladen");
  const file = await promise;
  const name = file.suggestedFilename();
  assert.match(name, /\.forge\.zip$/);
  const buffer = await readFile(await file.path());
  const zip = await JSZip.loadAsync(buffer, { checkCRC32: true });
  assert.equal(Object.keys(zip.files).length, 7);
  assert.ok(zip.file("media/harbour.mp3"));
  await page.goto("/books/new?mode=import");
  await page
    .locator("input[type=file]")
    .first()
    .setInputFiles({ name, buffer, mimeType: "application/zip" });
  await page.getByText("Als Buchkopie importieren").waitFor();
  await snap?.("buchkopie");
  await click("Kopie anlegen");
  await page.getByText(/Neue Buchkopie mit 5 Kapiteln/).waitFor();
  await click("Zum Buch");
  await page.waitForURL(/\/books\/[a-zA-Z0-9_-]+$/);
  const dest = new URL(page.url()).pathname;
  assert.notEqual(path, dest);
  const copy = await api(dest);
  assert.equal(copy.title, "Das letzte Leuchtfeuer (Kopie)");
  assert.equal((await api(path)).title, "Das letzte Leuchtfeuer");
  await page.goto(dest + "/chapter/" + copy.chapters[0].id);
  await page
    .locator(".tiptap")
    .getByText(/Mara stand/)
    .first()
    .waitFor();
}

export async function sectionsWorkflow(page, snap) {
  const click = (name) => page.getByRole("button", { name, exact: true }).first().click();
  const manuscript =
    "Für alle, die die Wege noch kennen.\n\n# Vor dem Regen\n\nDie erste Fähre nach Grauhafen war fast leer. Nur Nele saß am Fenster und zeichnete die schmalen Gassen in ihre Karte.\n\n## Die Karte\n\nVier Häuser hatte sie bereits gestrichen. Nun verschwand auch die erste Brücke im Fluss.\n\n# Die letzte Überfahrt\n\nAls Hanno das Ruderboot zurück auf die Steine zog, hörte der Regen auf.";
  await page.goto("/books/new?mode=import");
  await page
    .locator("input[type=file]")
    .first()
    .setInputFiles({
      name: "Die versunkene Stadt.md",
      mimeType: "text/markdown",
      buffer: Buffer.from(manuscript),
    });
  await click("Nur Hauptebene");
  const action = page.getByRole("checkbox", { name: "Kapitel beginnen mit Die Karte" });
  assert.equal(await action.isChecked(), false);
  await page.getByLabel("Überschrift 1", { exact: true }).fill("Widmung");
  await page.getByLabel("Überschrift 1", { exact: true }).blur();
  await snap?.("import-kapitel");
  if (snap) {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.locator(".import-outline").scrollIntoViewIfNeeded();
    await snap("mobil-import-kapitel");
    await page.setViewportSize({ width: 1440, height: 940 });
  }
  await click("Ein Kapitel");
  assert.equal(await page.getByRole("checkbox", { checked: true }).count(), 0);
  await click("Alle Überschriften");
  await action.uncheck();
  await click("Importieren");
  await click("Zum Buch");
  await page.waitForURL(/\/books\/[a-zA-Z0-9_-]+$/);
  const dest = new URL(page.url()).pathname;
  const book = await api(dest);
  assert.equal(book.title, "Die versunkene Stadt");
  assert.deepEqual(
    book.chapters.map((c) => c.title),
    ["Widmung", "Vor dem Regen", "Die letzte Überfahrt"],
  );
  const chapter = await api(dest + "/chapters/" + book.chapters[1].id);
  assert.match(chapter.content, /<h2>Die Karte<\/h2>/);
  assert.match(chapter.content, /Vier Häuser/);
}
