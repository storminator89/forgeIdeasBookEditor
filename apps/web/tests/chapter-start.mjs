import assert from "node:assert/strict";
import { api, book, create } from "./studio.mjs";

export async function chapterStart(page, snap) {
  const calls = [];
  const monitor = (req) => {
    if (req.url().includes("/api/ai/") || req.url().includes("/ai/generate"))
      calls.push(req.method());
  };
  page.on("request", monitor);
  const path = await book("Die Insel im Nebel");
  const click = (name) =>
    page.getByRole("button", { name, exact: true }).first().click();
  const starter = page.locator(".chapter-starter");
  const editor = page.locator(".tiptap").first();
  const open = async () => {
    await page.goto(path);
    await click("Neues Kapitel");
    await page.waitForURL(/\/chapter\/[\w-]+$/);
    await editor.waitFor();
    await starter.waitFor();
    return page.url().split("/").at(-1);
  };
  const id = await open();
  assert.equal((await api(path)).chapters.length, 1);
  assert.equal(await starter.getByText("Zuvor").count(), 0);
  const first = await starter.locator("p").innerText();
  await click("Anderer Impuls");
  assert.notEqual(await starter.locator("p").innerText(), first);
  await snap?.("erstes-kapitel");
  // No dismissal is required to begin writing.
  await editor.click();
  const saved = page.waitForResponse(
    (r) =>
      r.request().method() === "PATCH" && r.url().endsWith("/chapters/" + id),
  );
  const words =
    "Mara war allein am Steg. Dann antwortete jemand aus der Tiefe.";
  await page.keyboard.insertText(words);
  await page.keyboard.press("Control+s");
  assert.equal((await saved).status(), 200);
  // A response can arrive while the editor is still guarding against an
  // accidental close. Wait for the acknowledged save before reloading.
  await page.locator(".chapter-save-state").filter({ hasText: "Alles gespeichert" }).first().waitFor();
  assert.equal(await starter.count(), 0);
  await page.reload();
  await editor.getByText(words).waitFor();
  assert.equal(await starter.count(), 0);
  await api(path + "/chapters/" + id, "PATCH", {
    title: "Unter dem Steg",
    notes: "PRIVATE-NOTIZ",
  });
  const second = await open();
  assert.notEqual(id, second);
  assert.equal((await api(path)).chapters.length, 2);
  assert.equal(await starter.locator("p").innerText(), words);
  await snap?.("neues-kapitel");
  if (snap) {
    await page.setViewportSize({ width: 390, height: 844 });
    await snap("mobil-neues-kapitel");
    await page.setViewportSize({ width: 1440, height: 940 });
  }
  await click("Einstieg mit Muse");
  const prompt = await page
    .locator(".muse-panel")
    .getByRole("textbox")
    .first()
    .inputValue();
  assert.ok(prompt.includes(words));
  assert.doesNotMatch(prompt, /PRIVATE-NOTIZ/);
  await page.keyboard.press("Escape");
  const summary = "Eine zweite Stimme erkennt den Namen der Fremden.";
  const url = path + "/chapters/" + second;
  await api(url, "PATCH", { summary });
  await create(path + "/chapters", {
    title: "Später",
    content: "<p>NACHFOLGE-TEXT</p>",
  });
  await page.reload();
  await starter.getByText(summary).waitFor();
  await click("Zuvor");
  assert.equal(await starter.locator("p").innerText(), words);
  await snap?.("anschluss");
  await click("Selbst schreiben");
  await page.waitForFunction(() =>
    document.activeElement?.classList.contains("tiptap"),
  );
  await starter.waitFor({ state: "detached" });
  const empty = await api(url);
  assert.equal(empty.content, "");
  assert.equal(empty.notes || "", "");
  assert.equal(empty.summary, summary);
  page.off("request", monitor);
  assert.deepEqual(calls, []);
}
