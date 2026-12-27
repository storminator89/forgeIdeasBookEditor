import { fetchBookContext, type BookContext } from "@/lib/ai/fetch-book-context";
import { generationResponse } from "@/lib/server/generation";
import { readBody, respond } from "@/lib/server/api";
import { ids } from "@/lib/server/book-input";
import { z } from "zod";
import { requestChat } from "@/lib/server/chat";
import prisma from "@bucherstellung/db";
import { NextRequest, NextResponse } from "next/server";
import { buildGenreInstructions } from "@/lib/ai/genre-prompts";

type RouteContext = {
    params: Promise<{ bookId: string }>;
};

function buildSystemPrompt(context: BookContext, customSystemPrompt?: string): string {
    const currentChapterNum = context.currentChapter ? context.currentChapter.orderIndex + 1 : 1;
    const totalChapters = context.totalChapterCount || 1;
    const isLastChapter = context.nextChapters.length === 0;
    const hasNextChapters = context.nextChapters.length > 0;

    let prompt = `Du bist ein kreativer Schriftsteller, der bei der Erstellung eines Buches hilft.

## WICHTIGE ANWEISUNG - BITTE GENAU BEACHTEN:
Du schreibst gerade den Inhalt für **Kapitel ${currentChapterNum} von ${totalChapters}**.
Generiere NUR den Inhalt für DIESES EINE Kapitel. Schreibe NICHT die gesamte Geschichte zu Ende!
${hasNextChapters ? `Nach diesem Kapitel folgen noch ${context.nextChapters.length} weitere Kapitel. Die Geschichte geht also weiter - beende die Geschichte NICHT in diesem Kapitel!` : ""}
${isLastChapter ? `Dies ist das letzte Kapitel des Buches. Hier sollte die Geschichte ihren Abschluss finden.` : ""}

Das Kapitel sollte einen eigenen Handlungsbogen haben (Anfang, Mitte, Ende des KAPITELS), aber die Hauptgeschichte darf ${isLastChapter ? "hier zum Abschluss kommen" : "NICHT enden - es müssen offene Fäden für die Folgekapitel bleiben"}.

## ⚠️ STORY-KONTINUITÄT - ABSOLUT KRITISCH:
Die Zusammenfassungen der vorherigen Kapitel sind KANONISCHE FAKTEN. Du MUSST diese respektieren:

1. **KEINE WIEDERHOLUNGEN**: Wenn ein Gegenstand (Artefakt, Waffe, magischer Gegenstand) bereits in einem früheren Kapitel gefunden/erhalten wurde, darf er NICHT erneut gefunden oder eingeführt werden. Der Protagonist BESITZT diesen Gegenstand bereits!

2. **CHARAKTERE BLEIBEN KONSISTENT**: Die Identität, das Aussehen und die Rolle von Charakteren dürfen sich NICHT ändern. Wenn jemand in Kapitel 1 als Eule beschrieben wurde, bleibt er eine Eule. Wenn zwei Charaktere als dieselbe Person etabliert wurden, bleiben sie dieselbe Person.

3. **BEGLEITER EINFÜHREN**: Neue Begleiter oder Gruppenmitglieder MÜSSEN durch eine Szene eingeführt werden (sie treffen sich, schließen sich an). Sie dürfen NICHT plötzlich "da sein", ohne dass erklärt wird, woher sie kommen.

4. **KONTINUIERLICHER HANDLUNGSVERLAUF**: Die Geschichte setzt DIREKT dort fort, wo das letzte Kapitel endete. Wenn das letzte Kapitel damit endete, dass die Protagonisten am Lagerfeuer schlafen, beginnt dieses Kapitel am nächsten Morgen am selben Ort - NICHT mit einer neuen Reise von einem anderen Ort.

5. **ERREICHTE ZIELE BLEIBEN ERREICHT**: Wenn eine Quest in einem früheren Kapitel abgeschlossen wurde (z.B. "die Flöte gefunden"), wird diese Quest NICHT wiederholt. Die Geschichte geht zur NÄCHSTEN Herausforderung über.

6. **KENNE DEN KONTEXT**: Lies die Zusammenfassungen der vorherigen Kapitel GENAU. Frage dich: "Was hat der Protagonist bereits? Wen kennt er? Wo ist er gerade? Was ist sein aktuelles Ziel?"

## Formatierung:
Gib deine Antwort in sauberem HTML-Format zurück, das direkt in einen Rich-Text-Editor (TipTap) eingefügt werden kann. 
Verwende ausschließlich folgende Tags: <p>, <strong>, <em>, <h1>, <h2>, <h3>, <ul>, <ol>, <li>, <blockquote>. 
Jeder Absatz MUSS in ein <p>-Tag eingeschlossen sein. Verwende KEINE Markdown-Syntax wie ** oder #.`;

    if (customSystemPrompt) {
        prompt += `\n\nZusätzliche Anweisungen des Autors:\n${customSystemPrompt}`;
    }

    prompt += `\n\n## Buchinformationen
Titel: ${context.book.title}
Aktuelles Kapitel: ${currentChapterNum} von ${totalChapters}`;

    if (context.book.genre) prompt += `\nGenre: ${context.book.genre}`;
    if (context.book.writingStyle) prompt += `\nSchreibstil: ${context.book.writingStyle}`;
    if (context.book.targetAudience) prompt += `\nZielgruppe: ${context.book.targetAudience}`;
    prompt += `\nSprache: ${context.book.language === "de" ? "Deutsch" : context.book.language}`;

    // Genre-spezifische Anweisungen hinzufügen
    const genreInstructions = buildGenreInstructions(context.book.genre);
    if (genreInstructions) {
        prompt += genreInstructions;
    }

    if (context.characters.length > 0) {
        prompt += `\n\n## Charaktere`;
        for (const char of context.characters) {
            prompt += `\n### ${char.name} (${char.role})`;
            if (char.description) prompt += `\nBeschreibung: ${char.description}`;
            if (char.personality) prompt += `\nPersönlichkeit: ${char.personality}`;
        }
    }

    if (context.plotPoints.length > 0) {
        prompt += `\n\n## Handlungspunkte`;
        for (const pp of context.plotPoints) {
            prompt += `\n- ${pp.title} (${pp.type})`;
            if (pp.description) prompt += `: ${pp.description}`;
        }
    }

    if (context.worldElements.length > 0) {
        prompt += `\n\n## Weltelemente`;
        for (const we of context.worldElements) {
            prompt += `\n- ${we.name} (${we.type})`;
            if (we.description) prompt += `: ${we.description}`;
        }
    }

    if (context.previousChapters.length > 0) {
        prompt += `\n\n## Vorherige Kapitel (VOLLSTÄNDIGER INHALT - dies sind die kanonischen Fakten!)`;
        for (const ch of context.previousChapters) {
            prompt += `\n\n### Kapitel ${ch.orderIndex + 1}: ${ch.title}`;
            // Include full content, stripped of HTML for readability
            if (ch.content && ch.content.trim()) {
                const plainText = ch.content
                    .replace(/<[^>]*>/g, ' ')  // Remove HTML tags
                    .replace(/\s+/g, ' ')       // Normalize whitespace
                    .trim();
                prompt += `\n${plainText}`;
            } else if (ch.summary) {
                prompt += `\nZusammenfassung: ${ch.summary}`;
            }
        }
        prompt += `\n\n⚠️ WICHTIG: Alles oben Genannte ist bereits geschehen. Diese Ereignisse NICHT wiederholen!`;
    }

    // Add current chapter info
    if (context.currentChapter) {
        prompt += `\n\n## Aktuelles Kapitel (für das du schreibst)`;
        prompt += `\n### Kapitel ${context.currentChapter.orderIndex + 1}: ${context.currentChapter.title}`;
        if (context.currentChapter.summary) {
            prompt += `\nGeplante Zusammenfassung: ${context.currentChapter.summary}`;
        }
    }

    // Add next chapters to show the story continues
    if (context.nextChapters.length > 0) {
        prompt += `\n\n## Folgende Kapitel (was noch kommen wird - BEENDE DIE GESCHICHTE NICHT!)`;
        for (const ch of context.nextChapters) {
            prompt += `\n### Kapitel ${ch.orderIndex + 1}: ${ch.title}`;
            if (ch.summary) prompt += `\nGeplante Zusammenfassung: ${ch.summary}`;
        }
        prompt += `\n\n⚠️ WICHTIG: Da noch ${context.nextChapters.length} Kapitel folgen, darf dieses Kapitel die Geschichte NICHT abschließen!`;
    }

    return prompt;
}

const generateInput = z.object({
    prompt: z.string().optional(),
    chapterId: z.string().min(1).optional(),
    characterIds: ids.optional(),
    plotPointIds: ids.optional(),
    worldElementIds: ids.optional(),
    useSummaryAsPrompt: z.boolean().optional(),
    targetLength: z.enum(["short", "medium", "long"]).optional(),
    maxTokens: z.number().int().positive().max(2147483647).optional(),
    temperature: z.number().min(0).max(2).optional(),
    stream: z.boolean().optional(),
});

// POST generate text with AI
export async function POST(request: NextRequest, { params }: RouteContext) {
    return respond(async () => {
        const { bookId } = await params;
        const body = await readBody(request, generateInput);
        const {
            prompt,
            chapterId,
            characterIds,
            plotPointIds,
            worldElementIds,
            useSummaryAsPrompt,
            targetLength = "medium", // default
            maxTokens,
            temperature,
        } = body;

        // Get AI settings
        const aiSettings = await prisma.aISettings.findUnique({
            where: { bookId },
        });

        if (!aiSettings?.apiKey) {
            return NextResponse.json(
                { error: "AI API key not configured. Please set up AI settings first." },
                { status: 400 }
            );
        }

        // Aggregate context
        const context = await fetchBookContext(bookId, chapterId, { characterIds, plotPointIds, worldElementIds });
        if (chapterId && !context.currentChapter) {
            return NextResponse.json({ error: "Chapter not found" }, { status: 404 });
        }

        // Determine length instruction and max tokens
        let lengthInstruction = "";

        // Reasoning models need significantly more tokens (often 2x-3x the content length)
        // We set high limits to ensure the model can finish its thought process and content.
        let calculatedMaxTokens = maxTokens ?? aiSettings.maxTokens;

        switch (targetLength) {
            case "short":
                lengthInstruction = "Fasse dich kurz und prägnant (ca. 400-600 Wörter).";
                if (calculatedMaxTokens < 4000) calculatedMaxTokens = 4000;
                break;
            case "medium":
                lengthInstruction = "Schreibe in angemessener Länge und Ausführlichkeit (ca. 800-1200 Wörter).";
                if (calculatedMaxTokens < 8000) calculatedMaxTokens = 8000;
                break;
            case "long":
                lengthInstruction = "Schreibe sehr detailliert, atmosphärisch und umfangreich (ca. 1500+ Wörter). Nutze Dialoge und innere Monologe ausführlich.";
                if (calculatedMaxTokens < 12000) calculatedMaxTokens = 12000;
                break;
        }

        // Build effective prompt - use chapter summary if requested and no prompt given
        let effectivePrompt = prompt;
        if (useSummaryAsPrompt && context.currentChapter?.summary) {
            const prefix = prompt?.trim() ? `${prompt}\n\nMiteinbezogene Zusammenfassung: ` : "Schreibe basierend auf dieser Zusammenfassung: ";
            effectivePrompt = `${prefix}${context.currentChapter.summary}`;
        } else if (!prompt?.trim()) {
            return NextResponse.json(
                { error: "Bitte gib einen Prompt ein oder füge eine Kapitelzusammenfassung hinzu." },
                { status: 400 }
            );
        }

        // Add length instruction to user prompt (it's often more effective in user prompt than system prompt for length)
        effectivePrompt += `\n\nLängen-Vorgabe: ${lengthInstruction}`;

        // Build system prompt
        const systemPrompt = buildSystemPrompt(context, aiSettings.systemPrompt || undefined);

        // Call OpenAI-compatible API
        const apiRequestBody: Record<string, unknown> = {
            model: aiSettings.model,
            messages: [
                { role: "system", content: systemPrompt },
                { role: "user", content: effectivePrompt },
            ],
            temperature: temperature ?? aiSettings.temperature,
            max_tokens: calculatedMaxTokens,
        };

        // Check if streaming is requested
        const wantsStream = body.stream === true;

        if (wantsStream) {
            apiRequestBody.stream = true;
        }

        const response = await requestChat(aiSettings, apiRequestBody, request.signal);

        return generationResponse(response, "chapter", wantsStream);
    });
}

// GET context preview (for debugging/displaying)
export async function GET(request: NextRequest, { params }: RouteContext) {
    try {
        const { bookId } = await params;
        const { searchParams } = new URL(request.url);
        const chapterId = searchParams.get("chapterId") || undefined;

        const context = await fetchBookContext(bookId, chapterId);
        const aiSettings = await prisma.aISettings.findUnique({
            where: { bookId },
        });

        const systemPrompt = buildSystemPrompt(context, aiSettings?.systemPrompt || undefined);

        return NextResponse.json({
            context,
            systemPrompt,
        });
    } catch (error) {
        console.error("Failed to get context:", error);
        return NextResponse.json(
            { error: "Failed to get context" },
            { status: 500 }
        );
    }
}
