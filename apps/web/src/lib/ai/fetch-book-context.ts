import prisma from "@bucherstellung/db";

export interface BookContext {
    book: {
        title: string;
        description: string | null;
        genre: string | null;
        writingStyle: string | null;
        targetAudience: string | null;
        language: string;
    };
    characters: Array<{
        name: string;
        role: string;
        description: string | null;
        personality: string | null;
        appearance: string | null;
        motivation: string | null;
        arc: string | null;
        backstory: string | null;
    }>;
    plotPoints: Array<{
        title: string;
        description: string | null;
        type: string;
    }>;
    worldElements: Array<{
        name: string;
        type: string;
        description: string | null;
    }>;
    previousChapters: Array<{
        title: string;
        content: string;
        summary: string | null;
        orderIndex: number;
    }>;
    currentChapter: {
        title: string;
        content: string;
        summary: string | null;
        orderIndex: number;
    } | null;
    nextChapters: Array<{
        title: string;
        summary: string | null;
        orderIndex: number;
    }>;
    totalChapterCount: number;
}

/**
 * Fetches the full book context for AI generation.
 * All AI routes should use this to ensure consistent, complete context.
 */
export async function fetchBookContext(
    bookId: string,
    chapterId?: string,
    filters: {
        characterIds?: string[];
        plotPointIds?: string[];
        worldElementIds?: string[];
        includeChapters?: boolean;
    } = {},
): Promise<BookContext> {
    const book = await prisma.book.findUnique({
        where: { id: bookId },
        select: {
            title: true,
            description: true,
            genre: true,
            writingStyle: true,
            targetAudience: true,
            language: true,
        },
    });

    if (!book) {
        throw new Error("Book not found");
    }

    const selected = (ids?: string[]) => (ids !== undefined ? { bookId, id: { in: ids } } : { bookId });
    // Fetch all context in parallel
    const [characters, plotPoints, worldElements, totalChapterCount] = await Promise.all([
        prisma.character.findMany({
            where: selected(filters.characterIds),
            select: {
                name: true,
                role: true,
                description: true,
                personality: true,
                appearance: true,
                motivation: true,
                arc: true,
                backstory: true,
            },
        }),
        prisma.plotPoint.findMany({
            where: selected(filters.plotPointIds),
            orderBy: { orderIndex: "asc" },
            select: { title: true, description: true, type: true },
        }),
        prisma.worldElement.findMany({
            where: selected(filters.worldElementIds),
            select: { name: true, type: true, description: true },
        }),
        prisma.chapter.count({ where: { bookId } }),
    ]);

    let previousChapters: BookContext["previousChapters"] = [];
    let currentChapter: BookContext["currentChapter"] = null;
    let nextChapters: BookContext["nextChapters"] = [];

    if (!chapterId && filters.includeChapters !== false) {
        // No specific chapter - load ALL chapters as context (for what-if, etc.)
        previousChapters = await prisma.chapter.findMany({
            where: { bookId },
            orderBy: { orderIndex: "asc" },
            select: { title: true, content: true, summary: true, orderIndex: true },
        });
    } else if (chapterId) {
        const chapter = await prisma.chapter.findUnique({
            where: { id: chapterId, bookId },
            select: { title: true, content: true, summary: true, orderIndex: true },
        });

        if (chapter) {
            currentChapter = chapter;

            if (filters.includeChapters !== false)
                previousChapters = await prisma.chapter.findMany({
                    where: { bookId, orderIndex: { lt: chapter.orderIndex } },
                    orderBy: { orderIndex: "asc" },
                    select: { title: true, content: true, summary: true, orderIndex: true },
                });

            if (filters.includeChapters !== false)
                nextChapters = await prisma.chapter.findMany({
                    where: { bookId, orderIndex: { gt: chapter.orderIndex } },
                    orderBy: { orderIndex: "asc" },
                    select: { title: true, summary: true, orderIndex: true },
                });
        }
    }

    return {
        book,
        characters,
        plotPoints,
        worldElements,
        previousChapters,
        currentChapter,
        nextChapters,
        totalChapterCount,
    };
}

export { formatContextForPrompt } from "./manuscript-context";
