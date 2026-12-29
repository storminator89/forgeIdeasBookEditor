import { questionsSchema, conceptSchema } from "@/lib/ai/structured";
import { z } from "zod";
import { completeChat, type Provider } from "@/lib/server/chat";
import { NextRequest, NextResponse } from "next/server";
import { buildGenreInstructions } from "@/lib/ai/genre-prompts";
import prisma from "@bucherstellung/db";

const required = z.string().trim().min(1);
const questionSchema = z
  .array(
    z.object({
      id: required,
      question: required,
      type: z.enum(["text", "select"]),
      options: z.array(required).optional(),
    }),
  )
  .min(1)
  .max(8);
const resultSchema = z.object({
  book: z.object({
    title: required,
    description: z.string(),
    genre: z.string(),
    targetAudience: z.string(),
    writingStyle: z.string(),
  }),
  characters: z.array(
    z.object({
      name: required,
      role: required,
      description: z.string(),
      personality: z.string().default(""),
      appearance: z.string().default(""),
      arc: z.string().default(""),
      motivation: z.string().default(""),
      backstory: z.string().default(""),
    }),
  ),
  plotPoints: z.array(z.object({ title: required, type: required, description: z.string() })),
  worldElements: z.array(z.object({ name: required, type: required, description: z.string() })),
  chapterOutline: z.array(z.object({ title: required, summary: z.string() })).min(1),
});
type WizardProvider = Provider & { model: string; signal: AbortSignal };
type WizardQuestion = z.infer<typeof questionSchema>;
type WizardResult = z.infer<typeof resultSchema>;

// Generate follow-up questions based on user's story idea
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const parsed = z
      .object({
        action: z.enum(["questions", "generate"]),
        storyIdea: required.max(24000),
        genre: z.string().max(200).default(""),
        answers: z.record(z.string(), z.string()).default({}),
        locale: z.enum(["de", "en"]).default("de"),
      })
      .safeParse(body);
    if (!parsed.success) return NextResponse.json({ error: "Invalid draft" }, { status: 400 });
    const { action, storyIdea, genre, answers, locale } = parsed.data;

    // Always read API config from global settings (never from client body)
    const settings = await prisma.globalSettings.findUnique({
      where: { id: "default" },
    });

    if (!settings?.apiKey) {
      return NextResponse.json(
        {
          error:
            "API-Konfiguration fehlt. Bitte konfiguriere deine KI-Einstellungen unter Einstellungen.",
        },
        { status: 400 },
      );
    }

    const provider = {
      apiKey: settings.apiKey,
      apiEndpoint: settings.apiEndpoint,
      model: settings.model,
      signal: request.signal,
      maxTokens: settings.maxTokens,
      temperature: settings.temperature,
    };
    if (action === "questions") {
      // Generate follow-up questions
      const questions = await generateQuestions(storyIdea, genre, provider, locale);
      return NextResponse.json({ questions });
    }

    if (action === "generate") {
      // Generate full book structure
      const result = await generateBookStructure(storyIdea, genre, answers, provider, locale);
      return NextResponse.json(result);
    }

    return NextResponse.json({ error: "Unknown action" }, { status: 400 });
  } catch (error) {
    console.error("Story wizard error", error instanceof Error ? error.name : "Unknown error");
    return NextResponse.json({ error: "Fehler bei der KI-Generierung" }, { status: 500 });
  }
}

async function generateQuestions(
  storyIdea: string,
  genre: string,
  provider: WizardProvider,
  locale: string,
): Promise<WizardQuestion> {
  const systemPrompt = `Du bist ein erfahrener Buchautor-Assistent. Basierend auf der Geschichtsidee des Nutzers, stelle 3 präzise Nachfragen, um die Geschichte besser zu verstehen.

Antworte nur mit einem JSON-Objekt. Bei Freitext ist options ein leeres Array.
{"questions":[
  {"id": "q1", "question": "Frage 1?", "type": "text"},
  {"id": "q2", "question": "Frage 2?", "type": "select", "options": ["Option A", "Option B", "Option C"]},
  {"id": "q3", "question": "Frage 3?", "type": "text"}
]}

Stelle Fragen zu:
1. Zeitepoche/Setting
2. Hauptkonflikt oder Stimmung
3. Zielgruppe oder Erzählperspektive
${locale === "en" ? "Ask questions and give options in English." : ""}`;

  const userPrompt = `Geschichtsidee: "${storyIdea}"
Genre: ${genre || "Nicht angegeben"}

Generiere 3 Nachfragen.`;

  const response = await completeChat(provider, systemPrompt, userPrompt, 2048, {
    schema: questionsSchema,
    name: "story_questions",
    signal: provider.signal,
  });

  try {
    return questionSchema.parse(extractJson(response, "[", "]"));
  } catch {
    if (locale === "en")
      return [
        { id: "q1", question: "Where and when does your story take place?", type: "text" },
        { id: "q2", question: "What is at stake?", type: "text" },
        { id: "q3", question: "Whose perspective should we follow?", type: "text" },
      ];
    // Fallback questions if parsing fails
    return [
      { id: "q1", question: "In welcher Zeit oder Welt spielt deine Geschichte?", type: "text" },
      { id: "q2", question: "Was ist der Hauptkonflikt oder das zentrale Thema?", type: "text" },
      {
        id: "q3",
        question: "Welche Stimmung soll die Geschichte haben?",
        type: "select",
        options: ["Spannend/Thriller", "Romantisch", "Dunkel/Düster", "Humorvoll", "Episch/Heroisch"],
      },
    ];
  }
}

async function generateBookStructure(
  storyIdea: string,
  genre: string,
  answers: Record<string, string>,
  provider: WizardProvider,
  locale: string,
): Promise<WizardResult> {
  const answersText = Object.entries(answers)
    .map(([key, value]) => `${key}: ${value}`)
    .join("\n");

  const systemPrompt = `Du bist ein erfahrener Buchautor und Geschichtenentwickler. Erstelle eine vollständige Buchstruktur basierend auf der Geschichtsidee.

Antworte NUR mit einem JSON-Objekt in diesem exakten Format:
{
  "book": {
    "title": "Buchtitel",
    "description": "Kurze Beschreibung der Geschichte (2-3 Sätze)",
    "genre": "Genre",
    "targetAudience": "Zielgruppe",
    "writingStyle": "Schreibstil"
  },
  "characters": [
    {
      "name": "Name",
      "role": "protagonist|antagonist|supporting|minor",
      "description": "Kurzbeschreibung",
      "personality": "Persönlichkeit und sprachliche Eigenheiten",
      "appearance": "Zwei charakteristische sichtbare Merkmale für eine Illustration",
      "arc": "Geplante innere Entwicklung",
      "motivation": "Was treibt den Charakter an?",
      "backstory": "Hintergrund"
    }
  ],
  "plotPoints": [
    {
      "title": "Titel",
      "type": "hook|rising_action|climax|falling_action|resolution",
      "description": "Was passiert?",
      "orderIndex": 0
    }
  ],
  "worldElements": [
    {
      "name": "Name",
      "type": "location|item|concept|organization",
      "description": "Beschreibung"
    }
  ],
  "chapterOutline": [
    {
      "title": "Kapiteltitel",
      "summary": "Kurze Zusammenfassung"
    }
  ]
}

WICHTIG:
- Erstelle 2-3 interessante Charaktere (mindestens 1 Protagonist)
- Erstelle 5-7 Handlungspunkte für einen klassischen Spannungsbogen
- Erstelle 3-5 relevante Weltelemente
- Erstelle 5-8 Kapitelvorschläge
- Alle Texte auf ${locale === "en" ? "Englisch" : "Deutsch"}

${buildGenreInstructions(genre)}`;

  const userPrompt = `Geschichtsidee: "${storyIdea}"
Genre: ${genre || "Aus der Idee ableiten"}

Zusätzliche Details vom Autor:
${answersText}

Generiere jetzt die vollständige Buchstruktur als JSON.`;

  const response = await completeChat(provider, systemPrompt, userPrompt, 8192, {
    schema: conceptSchema,
    name: "story_outline",
    signal: provider.signal,
  });

  try {
    return resultSchema.parse(extractJson(response, "{", "}"));
  } catch (error) {
    throw new Error("Fehler beim Parsen der KI-Antwort");
  }
}

function extractJson(text: string, start: string, end: string): unknown {
  const content = text.match(/```(?:json)?\s*([\s\S]*?)```/i)?.[1] ?? text;
  return JSON.parse(content.slice(content.indexOf(start), content.lastIndexOf(end) + 1));
}
