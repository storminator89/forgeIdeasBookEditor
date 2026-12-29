// Library and manuscript fixtures shared by the desktop and mobile captures.
import { join } from "node:path";
import assert from "node:assert/strict";
const out = process.env.SCREENSHOTS_DIR || "tmp/screenshots";
import { test } from "node:test";
import { chromium } from "playwright";
import { origin, create, api } from "./studio.mjs";
test("Studio review", async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
  const p = await b.newPage({ locale: "de-DE", viewport: { width: 1440, height: 940 } });
  const errors = [];
  p.on("pageerror", (err) => errors.push(err.message));
  p.setDefaultTimeout(20000);

  const click = async (name) => p.getByRole("button", { name, exact: true }).first().click();
  const snap = async (name, url) => {
    if (url) await p.goto(origin + url, { waitUntil: "networkidle" });
    if (url === "/books") await p.locator(".library-spotlight").waitFor();
    if (url === "/books") await p.waitForTimeout(1200);
    if (url?.includes("?tab=preview"))
      await p.locator('.reading-preview[data-paginated="true"]').waitFor();
    if (url?.includes("?tab=plot")) await p.locator(".story-tile").first().waitFor();
    await p.waitForTimeout(550);
    await p.evaluate(async () => {
      await document.fonts.ready;
      await Promise.all(
        [
          ...document.querySelectorAll(
            ".starter,.library-spotlight,.creation-option,.book-art-stage,.world-art,.section-heading",
          ),
        ].map(async (el) => {
          const url = getComputedStyle(
            el,
            el.classList.contains("starter") ? "::before" : null,
          ).backgroundImage.match(/url\(["']?([^)"']+)/)?.[1];
          if (url) {
            const img = new Image();
            img.src = url;
            await img.decode();
          }
        }),
      );
    });
    console.log(name, await p.evaluate(() => document.body.scrollWidth));
    await p.mouse.move(1, 1);
    await p.screenshot({ path: join(out, name + ".png") });
  };
  try {
    await snap("start", "/books");
    await p.setViewportSize({ width: 390, height: 844 });
    await snap("mobil-start", "/books");
    await p.setViewportSize({ width: 1440, height: 940 });
    await snap("neu", "/books/new");
    await snap("import", "/books/new?mode=import");
    await snap("formular", "/books/new?template=1");
    await snap("anbieter", "/settings");
    for (const [title, genre] of [
      ["Orion 7", "Science-Fiction"],
      ["Die Kartografin", "Historischer Roman"],
      ["Herz aus Glas", "Liebesroman"],
      ["Winterkrone", "Fantasy"],
      ["Nordlicht", "Abenteuer"],
    ])
      await create("/books", { title, genre, author: "Clara Berg" });
    const path =
      "/books/" +
      (
        await create("/books", {
          title: "Das letzte Leuchtfeuer",
          genre: "Krimi",
          author: "Clara Berg",
          description:
            "Auf einer einsamen Insel vor Schottland erlischt zum ersten Mal seit hundert Jahren das Licht. Als Mara den Turm betritt, findet sie einen Brief in ihrer eigenen Handschrift.",
        })
      ).id;
    const ch = await create(path + "/chapters", {
      title: "Bei Ebbe",
      content:
        "<p>Am Morgen, als das Licht erlosch, lag der Hafen still. Kein Schlagen der Fallen an den Masten, kein Schrei der Möwen. Nur das Wasser, das langsam von den Steinen wich.</p><p>Mara stand am Fenster und zählte die Sekunden. Vier, fünf, sechs. Jetzt musste der Strahl über die Dächer streichen.</p><p>Doch die Scheiben blieben dunkel.</p><p>»Du hast es auch gesehen«, sagte sie.</p><p>Hinter ihr stellte jemand eine Tasse auf den Tisch. Sie hörte das leise Klirren von Porzellan und wusste, noch ehe sie sich umdrehte, dass es nicht ihr Bruder war.</p>",
      summary: "Mara entdeckt, dass der Leuchtturm erloschen ist.",
      status: "in_progress",
    });
    await create(path + "/chapters", { title: "Der Brief", summary: "Im Turm wartet eine Nachricht." });
    await create(path + "/characters", {
      name: "Mara Lind",
      role: "protagonist",
      description: "Kartografin und Tochter des letzten Leuchtturmwärters.",
    });
    await create(path + "/world", {
      name: "Insel Skye",
      type: "location",
      description: "Ein Dorf am Rand der Klippen.",
    });
    await create(path + "/plot", {
      title: "Das Licht erlischt",
      type: "hook",
      description: "Das Signal bleibt zum ersten Mal aus.",
    });
    await snap("bibliothek", "/books");
    await snap("favoriten", "/books?shelf=favorites");
    await snap("zuletzt", "/books?shelf=recent");
    {
      await p.goto(origin + path + "?tab=chapters");
      await click("Karten");
      await snap("karten");
    }

    for (const tab of ["overview", "chapters", "characters", "plot", "world", "settings", "preview"])
      await snap(tab, path + "?tab=" + tab);
    const chapter = path + "/chapter/" + ch.id;
    await snap("editor", chapter);
    await p.keyboard.press("Control+Shift+f");
    await snap("fokus");
    await p.keyboard.press("Escape");
    await p.keyboard.press("Control+Shift+e");
    await snap("lektorat");
    await p.keyboard.press("Escape");
    await p.waitForTimeout(400);
    await p.goto(origin + chapter, { waitUntil: "networkidle" });
    await p.locator(".tiptap").first().waitFor();
    await click("Kapitelaktionen");
    await p.getByText("Textstände", { exact: true }).first().click();
    await snap("verlauf");
    await p.keyboard.press("Escape");
    await p.goto(origin + chapter, { waitUntil: "networkidle" });
    await p.locator(".tiptap").first().waitFor();
    await click("KI-Assistent öffnen");
    await snap("generator");
    await p.goto(origin + chapter, { waitUntil: "networkidle" });
    await p.locator(".tiptap").first().waitFor();
    await click("KI-Tools öffnen");
    await snap("werkzeuge");
    {
      await p.goto(origin + chapter, { waitUntil: "networkidle" });
      await p.locator(".tiptap").first().waitFor();
      await p.keyboard.press("Control+j");
      await snap("muse");
      const dialog = p.getByRole("dialog", { name: "Muse" });
      await dialog.getByRole("textbox").fill("Welche Verbindung hat Mara zum Leuchtturm?");
      await click("Quellen prüfen");
      await dialog.getByText("Quellen auswählen").waitFor();
      await snap("quellen");
      await p.keyboard.press("Escape");
      await p.waitForTimeout(350);
      await api(path + "/ai-settings", "PATCH", {
        apiKey: "example",
        model: "Testmodell",
        apiEndpoint: "http://localhost:9001/v1",
      });
      await p.route("**/api/ai/muse", (route) =>
        route.fulfill({
          contentType: "text/event-stream",
          body: 'data: {"text":"Als das Licht erlosch, verstummte der Hafen. Keine Falle schlug an einen Mast. Keine Möwe schrie. Nur das Wasser zischte noch zwischen den Steinen."}\n\n',
        }),
      );
      await p.locator(".tiptap p").first().click();
      await p.keyboard.press("Home");
      await p.keyboard.press("Control+Shift+ArrowDown");
      await click("Umschreiben");
      await click("Senden");
      await dialog.getByText("Mit Auswahl vergleichen").click();
      await snap("vergleich");
      await p.keyboard.press("Escape");
    }
    await p.emulateMedia({ colorScheme: "dark" });
    await snap("nacht", "/books");
    await p.emulateMedia({ colorScheme: "light" });
    await p.setViewportSize({ width: 390, height: 844 });
    for (const [name, url] of Object.entries({
      bibliothek: "/books",
      projekt: path,
      editor: chapter,
      neu: "/books/new",
      anbieter: "/settings",
      figuren: path + "?tab=characters",
    }))
      await snap("mobil-" + name, url);
    await snap("mobil-vorschau", path + "?tab=preview");
    await p.goto(origin + chapter, { waitUntil: "networkidle" });
    await p.keyboard.press("Control+Shift+f");
    await snap("mobil-fokus");
    {
      await p.keyboard.press("Escape");
      await p.keyboard.press("Control+j");
      await snap("mobil-muse");
      await p.keyboard.press("Escape");
    }
    assert.deepEqual(errors, []);
  } finally {
    await b.close();
  }
});
