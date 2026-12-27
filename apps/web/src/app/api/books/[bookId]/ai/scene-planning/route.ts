import { requestChat } from "@/lib/server/chat";
import prisma from "@bucherstellung/db";
import { NextRequest, NextResponse } from "next/server";
import { buildGenreInstructions } from "@/lib/ai/genre-prompts";
import { fetchBookContext, formatContextForPrompt } from "@/lib/ai/fetch-book-context";
import { extractAIContent, extractJSON } from "@/lib/ai/extract-content";

type RouteContext = {
    params: Promise<{ bookId: string }>;
};

export async function POST(request: NextRequest, { params }: RouteContext) {
    try {
        const { bookId } = await params;
        const body = await request.json();
        const { chapterId, sceneCount = 3 } = body;

        const aiSettings = await prisma.aISettings.findUnique({ where: { bookId } });
        if (!aiSettings?.apiKey) {
            return NextResponse.json({ error: "KI-API-Key nicht konfiguriert." }, { status: 400 });
        }

        const ctx = await fetchBookContext(bookId, chapterId);
        const genreInstructions = buildGenreInstructions(ctx.book.genre);
        const storyContext = formatContextForPrompt(ctx);

        const systemPrompt = `Du bist ein erfahrener Schriftsteller und Story-Strukturexperte. Du erstellst detaillierte Szenenpläne für Kapitel.

${genreInstructions}

Antworte AUSSCHLIESSLICH mit gültigem JSON (kein anderer Text, nur JSON):
{
  "scenes": [
    {
      "title": "Szenen-Titel",
      "type": "opening|rising|confrontation|resolution|transition|cliffhanger",
      "description": "Was in dieser Szene passiert",
      "characters": ["Charaktername1", "Charaktername2"],
      "emotion": "Emotionaler Ton der Szene",
      "goal": "Was diese Szene in der Geschichte erreichen soll",
      "estimatedLength": "short|medium|long"
    }
  ],
  "chapterArc": "Kurze Beschreibung des gesamten Kapitel-Bogens",
  "tensionCurve": "rising|falling|wave|constant"
}`;

        const userPrompt = `Vollständiger Kontext der Geschichte:\n${storyContext}\n\n---\n\nErstelle einen Szenenplan mit ${sceneCount} Szenen für dieses Kapitel.`;

        const response = await requestChat(aiSettings, {
                model: aiSettings.model,
                messages: [
                    { role: "system", content: systemPrompt },
                    { role: "user", content: userPrompt },
                ],
                temperature: aiSettings.temperature,
                max_tokens: 4000,
            }, request.signal);

        if (!response.ok) {
            console.error("Scene planning - AI API error:", response.status);
            return NextResponse.json({ error: "KI-Generierung fehlgeschlagen" }, { status: response.status });
        }

        const data = await response.json();

        const content = extractAIContent(data);
        if (!content) {
            return NextResponse.json({ error: "Keine Antwort von KI erhalten" }, { status: 500 });
        }

        const scenePlan = extractJSON(content);
        if (!scenePlan) {
            return NextResponse.json({ error: "KI-Antwort konnte nicht verarbeitet werden" }, { status: 500 });
        }

        return NextResponse.json(scenePlan);
    } catch (error) {
        console.error("Scene planning error:", error);
        return NextResponse.json({ error: "Interner Serverfehler" }, { status: 500 });
    }
}
