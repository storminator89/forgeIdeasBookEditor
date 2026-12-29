import { createProject } from "@/lib/server/draft-journal";
import { z } from "zod";
import { readBody, respond } from "@/lib/server/api";
import { getTextStatistics } from "@/lib/text-statistics";

export async function POST(request: Request) {
  return respond(async () => {
    const { locale } = await readBody(request, z.object({ locale: z.enum(["de", "en"]) }));
    const t = (de: string, en: string) => (locale === "de" ? de : en);
    const content = t(
      "<p>Am Morgen, als das Licht erlosch, lag der Hafen still. Kein Schlagen der Fallen an den Masten, kein Schrei der Möwen. Nur das Wasser, das langsam von den Steinen wich.</p><p>Mara stand am Fenster und zählte die Sekunden. Vier, fünf, sechs. Jetzt musste der Strahl über die Dächer streichen.</p><p>Doch die Scheiben blieben dunkel.</p><p>»Du hast es auch gesehen«, sagte sie.</p><p>Hinter ihr stellte jemand eine Tasse auf den Tisch. Sie hörte das leise Klirren von Porzellan und wusste, noch ehe sie sich umdrehte, dass es nicht ihr Bruder war.</p><p>Jonas trank seinen Kaffee aus dem zerbeulten Blechbecher ihres Vaters. Selbst an dem Tag, an dem sie ihn begraben hatten.</p><p>»Wie lange haben wir?«, fragte Inez.</p><p>Mara sah zur Sandbank hinüber. Schon jetzt zeichneten sich die ersten schwarzen Steine ab.</p><p>»Bis der Weg wieder unter Wasser liegt? Zwei Stunden.«</p><p>»Nein«, sagte Inez. »Bis Jonas merkt, dass wir ihn gefunden haben.«</p>",
      "<p>The morning the light went out, the harbour fell still. No halyards tapping against masts, no gulls crying. Just water slipping away from the stones.</p><p>Mara stood at the window, counting the seconds. Four, five, six. Now the beam should sweep the rooftops.</p><p>But the windows stayed dark.</p><p>“You saw it too,” she said.</p><p>Someone set a cup on the table behind her. She heard the faint chime of porcelain and knew, even before she turned, that it wasn’t her brother.</p><p>Jonas drank his coffee from their father’s dented tin mug. Even on the day they buried him.</p><p>“How long have we got?” Inez asked.</p><p>Mara looked across the sandbank. The first black stones were already showing.</p><p>“Before the path goes under again? Two hours.”</p><p>“No,” Inez said. “Before Jonas realises we’ve found him.”</p>",
    );
    const scenes = [
      [
        "hook",
        t("Bei Ebbe", "Low tide"),
        t(
          "Mara und Inez sehen das Leuchtfeuer erlöschen. Der Weg zum Turm ist nur zwei Stunden frei.",
          "Mara and Inez see the light go out. They have two hours to reach the tower.",
        ),
      ],
      [
        "rising_action",
        t("Der Brief", "The letter"),
        t(
          "Im Turm liegt ein Brief in Maras Handschrift. Auf der Rückseite stehen die Koordinaten eines Wracks.",
          "A letter in Mara’s handwriting lies in the tower. The back bears the coordinates of a wreck.",
        ),
      ],
      [
        "climax",
        t("Sechs Sekunden", "Six seconds"),
        t(
          "Jonas gesteht, dass ihr Vater das Licht absichtlich falsch gesetzt hat. Die Flut schneidet ihnen den Rückweg ab.",
          "Jonas admits their father deliberately moved the light. The tide cuts them off.",
        ),
      ],
      [
        "falling_action",
        t("Das Logbuch", "The logbook"),
        t(
          "Inez entziffert die letzte Seite. Mara muss zwischen ihrem Bruder und der Wahrheit wählen.",
          "Inez deciphers the final page. Mara must choose between her brother and the truth.",
        ),
      ],
      [
        "resolution",
        t("Land in Sicht", "Land in sight"),
        t(
          "Im ersten Licht läuft das Rettungsboot ein. Wer wird am Kai auf sie warten?",
          "A lifeboat arrives at first light. Who will be waiting on the quay?",
        ),
      ],
    ];
    return createProject("sample", async (tx) => {
      const book = await tx.book.create({
        data: {
          title: t("Das letzte Leuchtfeuer", "The Last Beacon"),
          language: locale,
          genre: t("Krimi", "Crime"),
          author: t("Beispielbuch", "Sample book"),
          description: t(
            "Auf einer schottischen Insel erlischt zum ersten Mal seit hundert Jahren das Licht. Als Mara den Turm betritt, findet sie einen Brief in ihrer eigenen Handschrift.",
            "For the first time in a century, the light goes out on a Scottish island. In the tower Mara finds a letter in her own handwriting.",
          ),
          writingStyle: t(
            "Personale Erzählweise aus Maras Sicht, Präteritum, knappe Dialoge",
            "Close third person from Mara’s perspective, past tense, spare dialogue",
          ),
          aiSettings: { create: {} },
          characters: {
            create: [
              {
                name: "Mara Lind",
                role: "protagonist",
                imageUrl: "/atelier/mara.webp",
                voiceProfile: {
                  create: {
                    voice: "marin",
                    speed: 1.05,
                    instructions: t(
                      "Kurze, präzise Sätze. Pausen vor jeder Zahl. Sprich leise, mit wachsender Unruhe.",
                      "Short, precise sentences. Pause before each number. Speak quietly with growing unease.",
                    ),
                  },
                },
                appearance: t(
                  "Rotbraunes Haar, Sommersprossen, blauer Wollmantel, senfgelber Schal.",
                  "Auburn hair, freckles, navy coat, mustard scarf.",
                ),
                personality: t(
                  "Beobachtet genau und spricht in kurzen, präzisen Sätzen. Zählt bei Nervosität die Sekunden.",
                  "An exact observer who speaks in short, precise sentences. Counts seconds when anxious.",
                ),
                motivation: t(
                  "Den letzten Kurs ihres Vaters rekonstruieren, bevor die Flut das Wrack verdeckt.",
                  "Retrace her father’s last course before the tide covers the wreck.",
                ),
                description: t(
                  "Kartografin und Tochter des letzten Leuchtturmwärters.",
                  "Cartographer and daughter of the last lighthouse keeper.",
                ),
              },
              {
                name: "Jonas Lind",
                role: "antagonist",
                imageUrl: "/atelier/jonas.webp",
                voiceProfile: {
                  create: {
                    voice: "cedar",
                    speed: 0.95,
                    instructions: t(
                      "Bedächtig und höflich, mit einer kleinen Pause vor jedem Geständnis.",
                      "Deliberate and polite, with a small pause before each admission.",
                    ),
                  },
                },
                appearance: t(
                  "Rötlicher Bart, runde Drahtbrille, dunkle Tweedjacke.",
                  "A red beard, round wire glasses and a dark tweed jacket.",
                ),
                personality: t(
                  "Bedächtig und höflich. Je mehr er verbergen will, desto länger werden seine Sätze.",
                  "Deliberate and polite. The more he hides, the longer his sentences grow.",
                ),
                motivation: t(
                  "Seine Schwester von der Sandbank fernhalten.",
                  "Keep his sister away from the sandbank.",
                ),
                description: t(
                  "Maras Bruder verwaltet das Hafenarchiv. Seit der Beerdigung fehlt eine Karte.",
                  "Mara’s brother keeps the harbour archive. A chart has been missing since the funeral.",
                ),
              },
              {
                name: "Inez Bell",
                role: "supporting",
                imageUrl: "/atelier/inez.webp",
                voiceProfile: {
                  create: {
                    voice: "sage",
                    speed: 0.9,
                    instructions: t(
                      "Ruhige, tiefe Stimme. Setze bei Fragen klare Akzente.",
                      "Low and steady voice. Emphasize the questions clearly.",
                    ),
                  },
                },
                appearance: t(
                  "Kurze graue Locken unter einer Wollmütze, rotorange Wetterjacke.",
                  "Short grey curls under a wool cap and an orange-red storm jacket.",
                ),
                personality: t(
                  "Eine tiefe, ruhige Stimme. Am Funk wird sie knapp und direkt.",
                  "A low, steady voice. Brisk and direct on the radio.",
                ),
                motivation: t(
                  "Die Besatzung des havarierten Kutters retten.",
                  "Rescue the crew of the stranded cutter.",
                ),
                description: t(
                  "Seenotretterin. Sie kennt die Sandbank besser als jeder Lotse.",
                  "Lifeboat captain. She knows the sandbank better than any pilot.",
                ),
              },
            ],
          },
          worldElements: {
            create: [
              {
                name: t("Der Nordturm", "North Tower"),
                type: "location",
                description: t(
                  "Alle sechs Sekunden zieht der Lichtkegel über das Dorf.",
                  "Every six seconds the beam sweeps the village.",
                ),
              },
              {
                name: t("Vaters Logbuch", "Father’s logbook"),
                imageUrl: "/atelier/logbook.webp",
                type: "item",
                description: t(
                  "Die letzten Einträge sind in Spiegelschrift verfasst.",
                  "The last entries are written in mirror script.",
                ),
              },
            ],
          },
          plotPoints: {
            create: scenes.map(([type, title, description], orderIndex) => ({
              type,
              title,
              description,
              orderIndex,
            })),
          },
          chapters: {
            create: scenes.map(([, title, summary], orderIndex) => ({
              title,
              summary,
              orderIndex,
              ...(orderIndex === 0
                ? { content, wordCount: getTextStatistics(content).wordCount, status: "in_progress" }
                : {}),
            })),
          },
        },
        select: {
          id: true,
          characters: { select: { id: true, name: true, imageUrl: true } },
          worldElements: {
            where: { imageUrl: { not: null } },
            select: { id: true, name: true, imageUrl: true },
          },
          chapters: { select: { id: true, orderIndex: true } },
          plotPoints: { select: { id: true, orderIndex: true } },
        },
      });
      const id = (name: string) => book.characters.find((c) => c.name === name)!.id;
      await tx.characterRelation.createMany({
        data: [
          { characterId: id("Mara Lind"), relatedCharacterId: id("Jonas Lind"), relationType: "family" },
          { characterId: id("Mara Lind"), relatedCharacterId: id("Inez Bell"), relationType: "friend" },
        ],
      });
      await tx.studioAsset.createMany({
        data: [...book.characters, ...book.worldElements].map((c) => ({
          bookId: book.id,
          kind: "image",
          title: c.name,
          url: c.imageUrl!,
          source: c.id,
          model: t("Beispielillustration", "Example illustration"),
        })),
      });
      await tx.studioAsset.create({
        data: {
          bookId: book.id,
          kind: "ambience",
          title: t("Hafen bei Ebbe", "Harbour at low tide"),
          url: "/atelier/harbour.mp3",
          source: book.chapters.find((ch) => ch.orderIndex === 0)!.id,
          model: "OpenAI Sound",
        },
      });
      await tx.bookTerm.createMany({
        data: [
          {
            bookId: book.id,
            term: "Inez",
            spoken: t("Inés", "Ee-nez"),
            target: "character-" + id("Inez Bell"),
          },
          {
            bookId: book.id,
            term: t("Logbuch", "Logbook"),
            spoken: "",
            target: "world-" + book.worldElements[0].id,
          },
          {
            bookId: book.id,
            term: t("die Kartografin", "the mapmaker"),
            spoken: "",
            target: "character-" + id("Mara Lind"),
          },
        ],
      });
      const appearances = [
        ["Mara Lind", "Inez Bell", "Jonas Lind"],
        ["Mara Lind", "Inez Bell"],
        ["Mara Lind", "Jonas Lind"],
        ["Mara Lind", "Inez Bell"],
        ["Mara Lind", "Jonas Lind", "Inez Bell"],
      ];
      await tx.chapterCharacter.createMany({
        data: book.chapters.flatMap((ch) =>
          appearances[ch.orderIndex].map((name) => ({
            chapterId: ch.id,
            characterId: id(name),
            prominence: "featured",
          })),
        ),
      });
      await tx.chapterPlotPoint.createMany({
        data: book.chapters.map((ch) => ({
          chapterId: ch.id,
          plotPointId: book.plotPoints.find((point) => point.orderIndex === ch.orderIndex)!.id,
        })),
      });
      return { id: book.id };
    });
  }, 201);
}
