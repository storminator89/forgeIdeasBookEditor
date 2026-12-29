import assert from "node:assert/strict";
import { api, create } from "./studio.mjs";

export async function storyHorizon(page, snap) {
  const path = "/books/" + (await create("/books/example", { locale: "de" })).id;
  await api(path + "/ai-settings", "PATCH", {
    apiKey: "fixture",
    model: "Testmodell",
    apiEndpoint: "http://localhost:9001/v1",
  });
  const chapters = (await api(path)).chapters;
  const second = chapters[1].id;
  await api(path + "/chapters/" + second, "PATCH", {
    content:
      "<p>Im Türrahmen blieb Mara stehen. Inez ließ den Schlüssel in ihre Tasche gleiten.</p><p>Erst am Abend sollte sie erfahren, wer ihn ihr gegeben hatte.</p>",
  });
  await page.goto(path + "/chapter/" + second);
  const passage = page.locator(".tiptap p").first();
  await passage.click();
  // End only reaches the end of the current visual line, which varies by viewport.
  await page.keyboard.press("Control+Home");
  await page.keyboard.press("Control+ArrowDown");
  await page.keyboard.press("ArrowLeft");
  await page.waitForFunction(() => {
    const start = document.querySelector(".tiptap p");
    const selection = document.getSelection();
    return (
      start?.contains(selection?.anchorNode) &&
      selection.isCollapsed &&
      selection.anchorOffset === start.textContent.length
    );
  });
  await page.keyboard.press("Control+j");
  const panel = page.locator(".muse-panel");
  await panel.getByLabel("Kontext für Muse").selectOption("past");
  await panel
    .getByRole("textbox")
    .fill("Was wissen wir schon über Jonas, wenn Mara ihn an dieser Stelle erwähnt?");
  await panel.getByRole("button", { name: "Quellen prüfen" }).click();
  await panel.locator(".muse-research").getByRole("checkbox", { name: "Kapitel 1" }).waitFor();
  await panel.getByText("Vor dem Cursor und Auswahl").click();
  assert.match(await panel.locator(".muse-research").innerText(), /Schlüssel/);
  assert.doesNotMatch(await panel.locator(".muse-research").innerText(), /Erst am Abend/);
  await snap?.("lesestand");
  await panel.getByRole("button", { name: "Auswahl verwenden" }).click();
  let payload;
  const answer =
    "Mara kennt Jonas’ Gewohnheiten. Sie erkennt ihn an der Tasse, die er sonst benutzt [1]. Wie Inez an den Schlüssel kam, ist an dieser Stelle noch offen.";
  await page.route("**/api/ai/muse", async (route) => {
    payload = route.request().postDataJSON();
    await route.fulfill({
      contentType: "text/event-stream",
      body:
        "data: " +
        JSON.stringify({ sources: payload.excerpts }) +
        "\n\ndata: " +
        JSON.stringify({ text: answer }) +
        "\n\n",
    });
  });
  await panel.getByRole("button", { name: "Senden" }).click();
  await panel.getByRole("button", { name: /Quelle anzeigen/ }).click();
  await panel.locator("article details[open] details[open] p").waitFor();
  assert.equal(payload.cursorOnly, true);
  assert.ok(!payload.after);
  assert.deepEqual(payload.history, []);
  assert.equal(payload.excerpts.length, 1);
  assert.match(payload.before, /Schlüssel/);
  assert.doesNotMatch(JSON.stringify(payload), /Erst am Abend/);
  assert.equal(
    await panel.locator("article details[open] details[open] p").innerText(),
    payload.excerpts[0].text,
  );
  await snap?.("quellenzitat");
  await panel.getByLabel("Kontext für Muse").selectOption("book");
  assert.equal(await panel.locator(".muse-answer").count(), 0);
  await panel.getByLabel("Kontext für Muse").selectOption("past");
  await panel.locator(".muse-answer").waitFor();
  await page.unroute("**/api/ai/muse");
  await page.keyboard.press("Escape");
}
