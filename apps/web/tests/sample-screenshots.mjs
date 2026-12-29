import { chapterStart } from "./chapter-start.mjs";
import { readerWorkflow } from "./reader-workflow.mjs";
import { storyHorizon } from "./story-horizon.mjs";
import { projectWorkflow, sectionsWorkflow } from "./transfer.mjs";
// End-to-end visual walkthrough. Network responses for generative models
// are deterministic fixtures. No API credentials, external calls or billing.
import { join as joinPath } from "node:path";
const out = process.env.SCREENSHOTS_DIR || "tmp/screenshots";
import { test } from "node:test";
import { chromium } from "playwright";
import { origin, api } from "./studio.mjs";
import { createServer } from "node:http";
import { attachRealtime } from "./realtime.mjs";
import { once } from "node:events";
import { readFile } from "node:fs/promises";
import assert from "node:assert/strict";
test("Artwork, media, Git and writer workflow", async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
  const p = await b.newPage({
    locale: "de-DE",
    baseURL: origin,
    viewport: { width: 1440, height: 940 },
  });
  const errors = [];
  const failed = [];
  p.on("pageerror", (err) => errors.push(err.message));
  p.on("response", (response) => {
    if (response.status() >= 400) failed.push([response.status(), response.url()]);
  });
  const sample = await readFile(new URL("../public/atelier/mara.webp", import.meta.url));
  const discoveries = [
    {
      kind: "character",
      name: "Nele Sommer",
      chapter: 1,
      quote:
        "Nele Sommer hielt den letzten Stadtplan fest, während das Wasser durch die Straßen stieg.",
      description: "Hält den letzten Stadtplan fest, als das Wasser die Straßen erreicht.",
    },
    {
      kind: "location",
      name: "Grauhafen",
      chapter: 2,
      quote: "In Grauhafen führte die einzige Brücke zum alten Fährhaus.",
      description: "Ein Ort mit einer einzigen Brücke, die zum alten Fährhaus führt.",
    },
    {
      kind: "character",
      name: "Hanno",
      chapter: 3,
      quote: "Hanno zog das leere Ruderboot zurück auf die Steine.",
      description: "Zieht ein leeres Boot auf den steinigen Strand.",
    },
  ];
  const mock = createServer(async (req, res) => {
    const bytes = [];
    for await (const chunk of req) bytes.push(chunk);
    const raw = Buffer.concat(bytes).toString();
    if (req.url.endsWith("/audio/speech")) {
      if (JSON.parse(raw).response_format === "pcm") {
        res.writeHead(200, { "Content-Type": "audio/pcm" });
        res.end(Buffer.alloc(48000));
        return;
      }
      res.writeHead(200, { "Content-Type": "audio/mpeg" }); // 268 silent MPEG-1 Layer III frames (128 kb/s at 44.1 kHz).
      const frame = Buffer.alloc(417);
      frame.writeUInt32BE(0xfffb9000);
      res.end(Buffer.concat(Array(268).fill(frame)));
      return;
    }
    res.writeHead(200, { "Content-Type": "application/json" });
    if (req.url.endsWith("/models"))
      res.end(
        JSON.stringify({
          data: [
            "gpt-6.3-astra",
            "gpt-6-luna",
            "gpt-4o",
            "gpt-5.4",
            "gpt-5-mini",
            "gpt-4o-mini",
            "gpt-image-2.5-flare",
            "gpt-image-2.5-sunburst",
            "gpt-image-2",
            "gpt-realtime-2.1-mini",
            "gpt-realtime-2.1",
            "gpt-4o-mini-tts",
            "gpt-audio-1.5",
            "tts-1",
            "tts-1-hd",
            "whisper-1",
          ].map((id, i) => ({ id, created: 100 - i })),
        }),
      );
    else if (req.url.includes("images/"))
      res.end(JSON.stringify({ data: [{ b64_json: sample.toString("base64") }] }));
    else {
      const questions = [
        { id: "a", question: "Was darf Mara auf keinen Fall verlieren?", type: "text" },
        {
          id: "b",
          question: "Aus wessen Sicht lesen wir die Geschichte?",
          type: "select",
          options: ["Mara", "Jonas", "Mehrere Perspektiven"],
        },
        { id: "c", question: "Welche Entdeckung verändert alles?", type: "text" },
      ];
      const outline = {
        book: {
          title: "Das letzte Leuchtfeuer",
          genre: "Krimi",
          writingStyle: "Personale Erzählweise, Präteritum",
          targetAudience: "Erwachsene",
          description:
            "Als das Leuchtfeuer erlischt, findet Mara im Turm einen Brief in ihrer eigenen Handschrift. Auf der Rückseite entdeckt sie die Koordinaten eines Wracks.",
        },
        characters: [
          {
            name: "Mara Lind",
            role: "protagonist",
            description: "Die Kartografin kehrt nach dem Tod des Vaters auf die Insel zurück.",
          },
          {
            name: "Jonas Lind",
            role: "antagonist",
            description: "Ihr Bruder bewahrt das Archiv und seine Geheimnisse.",
          },
        ],
        plotPoints: [
          { title: "Das Signal", type: "hook", description: "Der Turm bleibt dunkel." },
          { title: "Der Brief", type: "climax", description: "Ein Brief in Maras Handschrift." },
        ],
        worldElements: [
          { name: "Der Nordturm", type: "location", description: "Der alte Leuchtturm." },
        ],
        chapterOutline: [
          { title: "Bei Ebbe", summary: "Das Licht am Hafen erlischt." },
          { title: "Der Brief", summary: "Mara betritt den Turm." },
        ],
      };
      const cast = {
        name: "Mara Lind",
        description: "Kartografin und Tochter des letzten Leuchtturmwärters.",
        role: "protagonist",
        appearance: "Rotbraunes Haar, Sommersprossen, blauer Wollmantel, ausgefranster gelber Schal.",
        motivation:
          "Vor der Flut muss Mara das Wrack erreichen. Die Route ihres Vaters kennt nur Jonas.",
        backstory: "",
        personality:
          "Spricht in knappen Sätzen. Wenn sie nervös ist, zählt sie die Sekunden zwischen den Lichtsignalen.",
        arc: "",
      };
      const report = {
        summary: "Ein Detail zum Weg über die Sandbank verdient eine zweite Prüfung.",
        issues: [
          {
            type: "timeline",
            severity: "warning",
            title: "Zeitfenster für den Rückweg",
            description:
              "Mara rechnet mit zwei Stunden bis zur Flut. Das ist die gesamte Zeit für Hinweg, Suche und Rückkehr.",
            suggestion:
              "Zeige an der Uhr im Turm, wie viel Zeit noch bleibt, als Mara den Brief findet.",
            chapters: [1, 2],
            evidence: [{ chapter: 1, quote: "Bis der Weg wieder unter Wasser liegt? Zwei Stunden." }],
          },
        ],
      };
      const scenes = {
        chapterArc: "Aus einem fehlenden Licht wird ein Wettlauf mit der Flut.",
        tensionCurve: "rising",
        scenes: [
          {
            title: "Das siebte Zählen",
            description:
              "Mara wartet am Fenster auf den Lichtkegel. Als er ausbleibt, steckt sie den Kompass ihres Vaters ein.",
            goal: "Mara entscheidet sich, zum Turm aufzubrechen.",
            type: "opening",
            characters: ["Mara Lind"],
            emotion: "Leise Unruhe",
            estimatedLength: "short",
          },
          {
            title: "Zwei Stunden",
            description:
              "Inez gibt Mara den Schlüssel. Dafür muss Mara ihr versprechen, nichts vom Wrack mitzunehmen.",
            goal: "Ein Versprechen bindet Mara an Inez.",
            type: "confrontation",
            characters: ["Mara Lind", "Inez Bell"],
            emotion: "Misstrauen",
            estimatedLength: "medium",
          },
          {
            title: "Im Sand",
            description: "Auf der Sandbank findet Mara die Spur eines zweiten Paars Stiefel.",
            goal: "Jemand ist ihr voraus.",
            type: "cliffhanger",
            characters: ["Mara Lind"],
            emotion: "Ungewissheit",
            estimatedLength: "short",
          },
        ],
      };
      const illustration = {
        text: "Mara Lind steht am Kai, den Kragen ihres blauen Wollmantels hochgeschlagen. Der Wind zerrt an ihrem senfgelben Schal. Salzwasser glänzt auf den Sommersprossen. Ihr Blick geht knapp am Betrachter vorbei, zum erloschenen Turm. Halbnahes Porträt in kühlen Blautönen, tief stehende Sonne auf rotbraunem Haar, feine Tuschelinien auf rauem Papier. Keine Schrift.",
      };
      const audition = {
        text: "Zähl mit mir. Eins, zwei, drei, vier, fünf, sechs. Genau jetzt müsste das Licht über dein Gesicht streichen. Wo ist mein Vater, Jonas?",
      };
      const content = raw.includes("Find named characters")
        ? JSON.stringify({ entries: discoveries })
        : raw.includes("art director of an illustrated novel")
          ? JSON.stringify(illustration)
          : raw.includes("short voice audition")
            ? JSON.stringify(audition)
            : raw.includes("Plan 3 scenes")
              ? JSON.stringify(scenes)
              : raw.includes("Check the supplied fiction")
                ? JSON.stringify(report)
                : raw.includes("Create a specific character")
                  ? JSON.stringify(cast)
                  : raw.includes("Nachfragen")
                    ? JSON.stringify(questions)
                    : raw.includes("story") || raw.includes("chapterOutline")
                      ? JSON.stringify(outline)
                      : "Das Licht erlosch. Keine Falle schlug an einen Mast. Keine Möwe schrie. Nur das Wasser zischte noch zwischen den Steinen.";
      res.end(JSON.stringify({ choices: [{ message: { content } }] }));
    }
  });
  let hold;
  const realtime = attachRealtime(mock, { silent: true, beforeAudio: () => hold });
  mock.listen(0, "127.0.0.1");
  await once(mock, "listening");
  const click = (name) => p.getByRole("button", { name, exact: true }).first().click();
  const tablet = () => p.setViewportSize({ width: 980, height: 850 });
  const mobile = () => p.setViewportSize({ width: 390, height: 844 });
  const desktop = () => p.setViewportSize({ width: 1440, height: 940 });
  const goto = async (url) => {
    await p.goto(url, { waitUntil: "networkidle" });
  };
  const snap = async (name, url) => {
    if (url) await goto(url);
    if (name === "nacht-git") {
      await p.locator(".history-shell > header button:enabled").first().waitFor();
      await p.locator(".git-fields").first().waitFor();
    }
    if (name === "beispiel-handlung") {
      await p.locator(".story-tile").nth(4).waitFor();
    }
    if (["doppelseite", "lesemodus", "mobil-cover", "mobil-leseprobe"].includes(name))
      await p.locator('.reading-preview[data-paginated="true"]').waitFor();
    await p.waitForTimeout(540);
    await p.mouse.move(1, 1);
    await p.evaluate(async () => {
      await document.fonts.ready;
      await Promise.all(
        [...document.querySelectorAll("img")]
          .filter((i) => i.offsetHeight && i.loading !== "lazy")
          .map((i) => i.decode().catch(() => {})),
      );
    });
    console.log(
      name,
      await p.evaluate(() =>
        [
          ...document.querySelectorAll(
            "body,.book-workspace-main,.book-workspace-panel,.chapter-writing-header,.media-dialog,.history-shell,[role=dialog]",
          ),
        ]
          .filter((el) => el.offsetWidth && el.scrollWidth > el.clientWidth + 1)
          .map((el) => [el.className.substring(0, 32), el.clientWidth, el.scrollWidth]),
      ),
    );
    await p.screenshot({ path: joinPath(out, name + ".png"), animations: "disabled" });
  };
  p.setDefaultTimeout(30000);
  try {
    await goto("/books");
    await click("Beispielbuch entdecken");
    await p.waitForFunction(() => document.querySelector(".sample-dialog audio")?.duration > 22);
    await snap("beispiel");
    await mobile();
    await snap("mobil-beispiel");
    await desktop();
    await click("Aufnahme abspielen");
    await p.waitForFunction(() => document.querySelector(".sample-dialog audio")?.currentTime > 0.1);
    await click("Wiedergabe pausieren");
    await click("Beispielbuch anlegen");
    await p.waitForURL(/\/books\/c[a-z0-9]{15,}$/);
    const path = new URL(p.url()).pathname;
    const project = await api(path);
    const chapter = path + "/chapter/" + project.chapters[0].id;
    const url = path + "/chapters/" + project.chapters[0].id;
    await snap("beispiel-projekt", path);
    await snap("beispiel-figuren", path + "?tab=characters");
    await p
      .locator(".character-card")
      .filter({ hasText: "Mara Lind" })
      .getByTitle("Beziehungen bearbeiten")
      .click();
    await snap("beziehungen");
    await mobile();
    await snap("mobil-beziehungen");
    await desktop();
    await p.keyboard.press("Escape");
    await p.waitForTimeout(350);
    await p.getByTitle("Beziehungs-Graph").click();
    await p.locator("canvas").first().waitFor();
    await p.waitForTimeout(2600);
    await snap("graph");
    await p.locator(".character-web summary").click();
    await snap("graph-legende");
    await p.getByTitle("Kartenansicht").click();
    await p.locator(".character-card").filter({ hasText: "Mara Lind" }).click();
    await snap("profil");
    await p.keyboard.press("Escape");
    await snap("beispiel-handlung", path + "?tab=plot");
    await snap("beispiel-welt", path + "?tab=world");
    assert.ok(
      await p
        .locator('img[src="/atelier/logbook.webp"]')
        .first()
        .evaluate((i) => i.naturalWidth > 0),
    );
    await goto(path + "?tab=chapters");
    await click("Karten");
    await snap("beispiel-kapitel");
    await goto(path + "?tab=matrix");
    await p.locator('.map-cell[data-state="both"]').first().waitFor();
    await snap("matrix");
    await mobile();
    await snap("mobil-matrix");
    await desktop();
    await click("Namen & Aussprache");
    await p.locator(".story-glossary fieldset").nth(2).waitFor();
    await snap("woerterbuch");
    await p.keyboard.press("Escape");
    await snap("beispiel-editor", chapter);
    await goto(path + "?tab=characters");
    await p.locator(".character-card").filter({ hasText: "Mara Lind" }).click();
    await click("Porträt & Stimme");
    await click("KI einrichten");
    await p.locator(".provider-secret").waitFor();
    await snap("einrichtung");
    await api("/settings", "PATCH", {
      apiEndpoint: "http://127.0.0.1:" + mock.address().port + "/v1",
      model: "gpt-5-mini",
      apiKey: "local-test-only",
    });
    await snap("modelle", "/settings");
    await p.locator(".provider-media select").first().waitFor();
    await p
      .getByText("Modelle", { exact: true })
      .first()
      .evaluate((el) => el.scrollIntoView({ block: "start" }));
    await snap("modellwahl");
    await goto(path + "?tab=characters");
    await p.locator(".character-card").filter({ hasText: "Mara Lind" }).click();
    await click("Figur mit KI vertiefen");
    await p.getByLabel("KI-Auftrag").fill("Zeige den Zeitdruck in Maras Sprache und Motivation.");
    await click("Vorschlag erstellen");
    await p.locator(".refine-draft ins").first().waitFor();
    await snap("figur-vergleich");
    await click("Figur mit KI vertiefen");
    await click("Porträt & Stimme");
    await p.locator(".media-shelf button").first().waitFor();
    await snap("atelier");
    await click("Bildidee ausarbeiten");
    await p.locator(".media-brief input").fill("Die Anspannung nur im Blick zeigen.");
    await click("Text vorschlagen");
    await p.locator(".media-brief p").waitFor();
    await p.locator(".media-brief").evaluate((el) => el.scrollIntoView({ block: "center" }));
    await snap("bildidee");
    await click("Text übernehmen");
    assert.match(await p.getByLabel("Bildbeschreibung").inputValue(), /Mara Lind steht/);
    await click("Bild erstellen");
    await p.getByRole("button", { name: "Als Porträt verwenden" }).waitFor();
    await snap("portraet");
    await click("Vertonung");
    await click("Stimmprobe schreiben");
    await p.locator(".media-brief input").fill("Mara ahnt, dass ihr Bruder etwas verschweigt.");
    await click("Text vorschlagen");
    await p.locator(".media-brief p").waitFor();
    await p.locator(".media-brief").evaluate((el) => el.scrollIntoView({ block: "center" }));
    await snap("probe");
    await click("Text übernehmen");
    assert.match(await p.getByLabel("Sprechtext").inputValue(), /Zähl mit mir/);
    assert.equal(await p.getByLabel("Sprachsynthese").first().inputValue(), "gpt-realtime-2.1-mini");
    await click("Vertonen");
    await p.locator("audio").waitFor();
    await p.waitForFunction(() => Number.isFinite(document.querySelector("audio")?.duration));
    await p.locator("[data-sonner-toast]").first().waitFor({ state: "detached" });
    await snap("vertonung");
    await mobile();
    await snap("mobil-atelier");
    await desktop();
    await p.keyboard.press("Escape");
    await p.locator(".media-dialog").waitFor({ state: "hidden" });
    await click("Figur mit KI vertiefen");
    await click("Auswahl übernehmen");
    await p
      .getByRole("dialog", { name: "Charakter bearbeiten" })
      .locator("textarea")
      .filter({ hasText: "Kartografin und Tochter" })
      .first()
      .fill("Mara entwirft Seekarten. Im Hafen kennt jeder ihren Vater, aber kaum jemand ihren Namen.");
    await p
      .getByRole("dialog", { name: "Charakter bearbeiten" })
      .getByRole("button", { name: "Speichern", exact: true })
      .click();
    await p.getByRole("dialog", { name: "Charakter bearbeiten" }).waitFor({ state: "hidden" });
    await click("Versionsverlauf");
    await p.locator(".git-credit").first().waitFor();
    await snap("git-felder");
    await click("Verlauf dieses Eintrags");
    await p.locator(".git-show-all").waitFor();
    await p.locator(".git-entries button").nth(1).click();
    await click("Figur wiederherstellen");
    const restore = p.locator(".git-recover");
    await restore.getByRole("checkbox", { name: "Beschreibung" }).check();
    await snap("git-auswahl");
    await mobile();
    await snap("mobil-git-auswahl");
    await desktop();
    await p.keyboard.press("Escape");
    await restore.waitFor({ state: "hidden" });
    await goto(chapter);
    await p.locator(".tiptap").first().waitFor();
    await click("KI-Tools öffnen");
    await click("Szenenplan erstellen");
    await p.locator(".workshop-actions").first().waitFor();
    await snap("szenenplan");
    await goto(chapter);
    await p.locator(".tiptap").first().waitFor();
    await click("Bild & Ton");
    await p.locator(".media-cast").getByRole("button", { name: "Mara Lind" }).click();
    await p.locator(".media-cast").getByRole("button", { name: "Inez Bell" }).click();
    await p.locator(".reference-preview img").nth(1).waitFor();
    await p.locator(".reference-preview").scrollIntoViewIfNeeded();
    await snap("szenenbild");
    await click("Vertonung");
    await p.getByLabel("Sprecherrolle").selectOption({ label: "Inez Bell · sage" });
    await snap("rollen");
    await p.locator(".pronunciation summary").click();
    await p.locator(".pronunciation").evaluate((e) => e.scrollIntoView({ block: "center" }));
    await snap("aussprache");
    await p.locator(".media-audition summary").click();
    await p.locator(".media-audition").evaluate((e) => e.scrollIntoView({ block: "center" }));
    await snap("hoerprobe");
    await p.getByLabel("Sprecherrolle").selectOption("");
    await p
      .getByLabel("Sprechtext")
      .fill(
        "»Halt!«, rief Inez. Mara fragte: »Wie viel Zeit bleibt uns?«\n»Bis der Weg wieder unter Wasser liegt? Zwei Stunden«, sagte Inez.",
      );
    await p.getByRole("button", { name: /Mit verteilten Rollen/ }).click();
    await p.locator(".casting-lines").evaluate((e) => e.scrollIntoView({ block: "center" }));
    await snap("besetzung");
    let release;
    hold = new Promise((resolve) => {
      release = resolve;
    });
    await p.getByRole("button", { name: /Vertonen ·/ }).click();
    await p.locator(".recording-progress").waitFor();
    await p.locator(".recording-progress").scrollIntoViewIfNeeded();
    await snap("fortschritt");
    hold = undefined;
    release();
    await p.locator("audio").waitFor();
    await p.locator("[data-sonner-toast]").first().waitFor({ state: "detached" });
    await p.locator(".transcript-check del").first().waitFor();
    assert.equal(await p.locator(".transcript-check del").first().innerText(), "Zwei");
    assert.equal(await p.locator(".transcript-check ins").first().innerText(), "Drei");
    await snap("hoerspiel");
    await p.getByLabel("Medien filtern").selectOption("speech");
    await p.getByLabel("Mediathek durchsuchen").fill("sage");
    assert.equal(await p.locator(".media-shelf button").count(), 1);
    await p.locator(".media-shelf").scrollIntoViewIfNeeded();
    await snap("mediathek");
    await p.keyboard.press("Escape");
    await p.locator(".media-dialog").waitFor({ state: "hidden" });
    await click("Kapitelaktionen");
    await p.getByText("Textstände", { exact: true }).first().click();
    await click("Aktuellen Stand sichern");
    await p.getByRole("group", { name: "Gesicherte Textstände" }).getByRole("button").first().click();
    await p.getByText("Im Lektorat vergleichen", { exact: true }).first().waitFor();
    await p.keyboard.press("Escape");
    const old = await api(url);
    const v = await api(path + "/history");
    await api(path + "/history", "POST", {
      action: "checkpoint",
      expected: v.head,
      label: "Vor dem Feinschliff",
      chapterId: old.id,
    });
    const ai = await api(
      url,
      "PATCH",
      {
        content: old.content
          .replace(
            "Am Morgen, als das Licht erlosch, lag der Hafen still. Kein Schlagen der Fallen an den Masten, kein Schrei der Möwen.",
            "Als das Licht erlosch, verstummte der Hafen. Keine Falle schlug an einen Mast. Keine Möwe schrie.",
          )
          .replace("das langsam von den Steinen wich.", "das leise zwischen den Steinen zischte."),
      },
      200,
      { "X-Draft-Origin": "ai", "X-Chapter-Version": old.updatedAt },
    );
    await api(
      url,
      "PATCH",
      { content: ai.content.replace("Keine Möwe schrie.", "Selbst die Möwen schwiegen.") },
      200,
      { "X-Chapter-Version": ai.updatedAt },
    );
    await goto(chapter);
    await p.locator(".tiptap").first().click();
    await p.keyboard.press("Control+Shift+e");
    await click("Versionsvergleich");
    await p.locator(".ed-items button").first().waitFor();
    await snap("lektorat-vergleich");
    await p.keyboard.press("Escape");
    await p.locator(".ed-items").waitFor({ state: "hidden" });
    await click("Versionsverlauf");
    await click("Herkunft");
    await p.locator(".trace-words").waitFor();
    await snap("git-woerter");
    await mobile();
    await snap("mobil-herkunft");
    await desktop();
    await p.locator(".git-entries button").nth(1).click();
    await p.locator(".git-fields ins").first().waitFor();
    await snap("git");
    await click("Kapitel wiederherstellen");
    await snap("git-sprung");
    await click("Abbrechen");
    await mobile();
    await snap("mobil-git");
    await desktop();
    await goto(path);
    await click("Jetzt prüfen");
    await p.locator(".continuity-quote").waitFor();
    await p.locator(".continuity-quote").evaluate((el) => el.scrollIntoView({ block: "center" }));
    await snap("konsistenz");
    await goto(path);
    await click("Versionsverlauf");
    await snap("git-buch");
    await p.locator(".git-entries button").last().click();
    await p.getByLabel("Geänderter Eintrag").selectOption({ index: 1 });
    await p.getByLabel("Geänderter Eintrag").waitFor();
    await snap("git-dateien");
    await p.keyboard.press("Escape");
    await goto(path + "?tab=preview");
    await click("Kap. 1");
    await p.getByLabel("Aufnahme wählen").waitFor();
    assert.equal(await p.getByLabel("Aufnahme wählen").locator("option").count(), 2);
    await snap("doppelseite");
    await p.getByLabel("Aufnahme wählen").selectOption({ index: 1 });
    await p.waitForFunction(() => document.querySelector("audio")?.duration > 22);
    await click("Aufnahme abspielen");
    await click("Vollbild umschalten");
    await p.waitForFunction(() => document.querySelector("audio")?.currentTime > 0.2);
    await snap("lesemodus");
    await click("Wiedergabe pausieren");
    await mobile();
    await snap("mobil-cover", path + "?tab=preview");
    await click("Kap. 1");
    await click("Nächste Seite");
    await snap("mobil-leseprobe");
    await snap("mobil-portraets", path + "?tab=characters");
    await tablet();
    await snap("tablet-editor", chapter);
    await snap("tablet-buch", path);
    await snap("tablet-start", "/books");
    await desktop();
    await goto("/books/new");
    await click("Mit KI entwickeln");
    await p
      .locator("textarea")
      .first()
      .fill(
        "Eine Kartografin kommt nach dem Tod ihres Vaters auf ihre Heimatinsel zurück. Am nächsten Morgen erlischt das Leuchtfeuer.",
      );
    await p.locator(".story-fields select").selectOption("Krimi");
    await snap("wizard");
    await mobile();
    await snap("mobil-wizard");
    await desktop();
    await click("Weiter");
    await p.getByPlaceholder("Deine Antwort...").first().fill("Ihr Vertrauen in ihren Bruder Jonas.");
    await p
      .getByPlaceholder("Deine Antwort...")
      .last()
      .fill("Mara findet einen Brief in ihrer eigenen Handschrift.");
    await snap("fragen");
    await click("Konzept entwerfen");
    await p.getByRole("button", { name: "Buch erstellen" }).waitFor();
    await snap("konzept");
    await p.locator(".story-rows").scrollIntoViewIfNeeded();
    await p.locator(".story-rows").getByLabel("Name", { exact: true }).fill("Mara Rees");
    await snap("konzept-figuren");
    await click("Porträt & Stimme");
    await click("Bild erstellen");
    await click("Als Porträt verwenden");
    await p.locator(".story-entry img").waitFor();
    await click("Porträt & Stimme");
    await click("Vertonung");
    await click("Stimme für Figur übernehmen");
    await p.locator(".story-tabs button").last().click();
    await p.locator("[data-sonner-toast]").first().waitFor({ state: "detached" });
    await snap("konzept-kapitel");
    await mobile();
    await snap("mobil-konzept");
    await desktop();
    await click("Buch erstellen");
    await p.waitForURL(/\/books\/c[a-z0-9]{15,}$/);
    const saved = await api(new URL(p.url()).pathname);
    assert.equal(saved.chapters.length, 2);
    const people = await api(new URL(p.url()).pathname + "/characters");
    const renamed = people.find((c) => c.name === "Mara Rees");
    assert.ok(renamed?.imageUrl);
    assert.ok(renamed?.voiceProfile);
    assert.equal((await api(new URL(p.url()).pathname + "/media"))[0].url, renamed.imageUrl);
    const imported = new FormData();
    const headings = ["Der letzte Plan", "Das Fährhaus", "Am Strand"];
    imported.set(
      "file",
      new File(
        [discoveries.map((d, i) => "# " + headings[i] + "\n\n" + d.quote).join("\n\n")],
        "Die versunkene Stadt.md",
        { type: "text/markdown" },
      ),
    );
    const { book: readIn } = await api("/books/import", "POST", imported);
    const importedPath = "/books/" + readIn.id;
    await goto(importedPath);
    await click("Aus Text erkennen");
    await p.locator(".discovery-sample summary").first().click();
    await snap("auszuege");
    await click("Mit KI untersuchen");
    await p.getByLabel("Nele Sommer auswählen").check();
    await p.getByLabel("Grauhafen auswählen").check();
    await p
      .getByLabel("Beschreibung 1", { exact: true })
      .fill("Kartografin. Als das Wasser steigt, rettet sie den letzten Stadtplan.");
    await snap("erkennung");
    await mobile();
    await snap("mobil-erkennung");
    await desktop();
    await click("Auswahl anlegen · 2");
    await p.locator(".discovery-success").waitFor();
    await click("Kapitelmatrix");
    await p.locator('.map-cell[data-state="mention"]').first().waitFor();
    await snap("belege");
    const tide = await api(
      importedPath + "/chapters",
      "POST",
      {
        title: "Die letzte Überfahrt",
        content:
          "<p>Am Ufer zählte Nele die Stufen, die der Fluss schon verschluckt hatte. Acht. Sie schloss die Augen. Sie presste den Stadtplan an die Brust. Sie hörte den Motor der Fähre, lange bevor sie ein Licht sah.</p><p>Hinter den Speichern brannte noch eine einzelne Lampe. Der Wind kam von Osten.</p><p>Eigentlich hatte sie den Brief schon gestern abgeben wollen, aber als sie vor der Tür des alten Fährhauses gestanden hatte, war ihr irgendwie der Mut ausgegangen.</p><p>Jetzt lag der Brief in ihrer Manteltasche. Das Papier war weich geworden. Noch eine Stufe verschwand unter dem Wasser. Nele stieg ins Boot.</p>",
      },
      201,
    );
    await goto(importedPath + "/chapter/" + tide.id);
    await p.locator(".tiptap").first().click();
    await p.keyboard.press("Control+Shift+e");
    await click("Rhythmus");
    await p.locator(".rhythm-nav select").selectOption("25");
    await p.getByRole("button", { name: /^Füllwörter/ }).click();
    await snap("rhythmus");
    await mobile();
    await snap("mobil-rhythmus");
    await desktop();
    await p.keyboard.press("Escape");
    await projectWorkflow(p, snap);
    await sectionsWorkflow(p, snap);
    await storyHorizon(p, snap);
    await readerWorkflow(p, snap);
    await chapterStart(p, snap);
    await p.context().addCookies([{ url: origin, name: "locale", value: "en" }]);
    await snap("englisch", path + "?tab=characters");
    await p.setViewportSize({ width: 320, height: 740 });
    await snap("klein-start", "/books");
    await snap("klein-editor", chapter);
    await desktop();
    await p.emulateMedia({ colorScheme: "dark" });
    await snap("nacht-editor", chapter);
    await snap("nacht-projekt", path);
    await click("Version history");
    await snap("nacht-git");
    assert.deepEqual(errors, []);
    assert.deepEqual(failed, []);
  } finally {
    console.log("errors", errors, "failed", failed);
    await b.close();
    realtime.close();
    mock.closeAllConnections();
    mock.close();
  }
});
