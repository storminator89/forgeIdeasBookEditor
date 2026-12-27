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
        const { chapterId, currentContent, style = "suspense" } = body;

        const aiSettings = await prisma.aISettings.findUnique({ where: { bookId } });
        if (!aiSettings?.apiKey) {
            return NextResponse.json({ error: "KI-API-Key nicht konfiguriert." }, { status: 400 });
        }

        const ctx = await fetchBookContext(bookId, chapterId);
        const genreInstructions = buildGenreInstructions(ctx.book.genre);
        const storyContext = formatContextForPrompt(ctx);

        const styleDescriptions: Record<string, string> = {
            suspense: "Spannung und Ungewissheit - der Leser muss wissen, was als nächstes passiert",
            emotional: "Emotionaler Cliffhanger - berührende oder schockierende Enthüllung",
            mystery: "Geheimnisvolle Wendung - neue Fragen, die beantwortet werden müssen",
            action: "Action-geladener Cliffhanger - Gefahr oder Konfrontation steht bevor",
            revelation: "Enthüllung - ein langes Geheimnis wird enthüllt oder angedeutet",
        };

        const systemPrompt = `Du bist ein Meister des Cliffhanger-Schreibens. Du schreibst ${styleDescriptions[style] || styleDescriptions.suspense}.
${genreInstructions}

Erstelle 3 verschiedene Cliffhanger-Vorschläge für das Kapitelende.

Antworte AUSSCHLIESSLICH mit gültigem JSON (kein anderer Text, nur JSON):
{
  "cliffhangers": [
    {
      "title": "Kurzer Titel",
      "style": "suspense|emotional|mystery|action|revelation",
      "text": "Der vollständige Cliffhanger-Text in HTML (TipTap-kompatibel)",
      "setup": "Was der Cliffhanger aufbaut",
      "hook": "Warum der Leser weiterlesen muss",
      "intensity": "low|medium|high"
    }
  ]
}`;

        let userPrompt = `Vollständiger Kontext der Geschichte:\n${storyContext}\n\n---\n\nErstelle Cliffhanger-Vorschläge für das Ende dieses Kapitels.`;

        if (currentContent) {
            const plainText = currentContent.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
            const lastPart = plainText.slice(-1000);
            userPrompt += `\n\nAktueller Kapitelinhalt (Ende):\n${lastPart}`;
        }

        if (ctx.nextChapters.length > 0) {
            const next = ctx.nextChapters[0];
            userPrompt += `\n\nNächstes Kapitel: "${next.title}"`;
            if (next.summary) userPrompt += `\nGeplante Zusammenfassung: ${next.summary}`;
            userPrompt += `\n\nDer Cliffhanger sollte nahtlos zum nächsten Kapitel überleiten.`;
        }

        const response = await requestChat(aiSettings, {
                model: aiSettings.model,
                messages: [
                    { role: "system", content: systemPrompt },
                    { role: "user", content: userPrompt },
                ],
                temperature: Math.min(aiSettings.temperature + 0.1, 1.0),
                max_tokens: 4000,
            }, request.signal);

        if (!response.ok) {
            console.error("Cliffhanger - AI API error:", response.status);
            return NextResponse.json({ error: "KI-Generierung fehlgeschlagen" }, { status: response.status });
        }

        const data = await response.json();

        const content = extractAIContent(data);
        if (!content) {
            return NextResponse.json({ error: "Keine Antwort von KI erhalten" }, { status: 500 });
        }

        const result = extractJSON(content);
        if (!result) {
            return NextResponse.json({ error: "KI-Antwort konnte nicht verarbeitet werden" }, { status: 500 });
        }

        return NextResponse.json(result);
    } catch (error) {
        console.error("Cliffhanger error:", error);
        return NextResponse.json({ error: "Interner Serverfehler" }, { status: 500 });
    }
}
