import { manuscriptText } from "@/lib/text-statistics";
import { publicBookSettings } from "@/lib/server/settings";
import { notFound } from "next/navigation";
import prisma from "@bucherstellung/db";

import ChapterEditorView from "@/components/editor/ChapterEditorView";

type PageProps = {
    params: Promise<{ bookId: string; chapterId: string }>;
};

export default async function ChapterEditorPage({ params }: PageProps) {
    const { bookId, chapterId } = await params;

    const chapter = await prisma.chapter.findUnique({
        where: { id: chapterId, bookId },
        include: {
            book: {
                select: {
                    id: true,
                    title: true,
                    genre: true,
                    writingStyle: true,
                    targetAudience: true,
                    language: true,
                    aiSettings: true,
                },
            },
            chapterCharacters: {
                include: {
                    character: {
                        select: {
                            id: true,
                            name: true,
                            role: true,
                            description: true,
                            personality: true,
                        },
                    },
                },
            },
            chapterPlotPoints: {
                include: {
                    plotPoint: {
                        select: {
                            id: true,
                            title: true,
                            type: true,
                        },
                    },
                },
            },
        },
    });

    if (!chapter) {
        notFound();
    }

    // Get all characters, plot points, world elements for selection
    const [allCharacters, allPlotPoints, allWorldElements, chapters, earlier] = await Promise.all([
        prisma.character.findMany({
            where: { bookId },
            orderBy: { name: "asc" },
            select: {
                id: true,
                name: true,
                role: true,
                description: true,
                personality: true,
                backstory: true,
                appearance: true,
                motivation: true,
                imageUrl: true
            },
        }),
        prisma.plotPoint.findMany({
            where: { bookId },
            orderBy: { orderIndex: "asc" },
            select: {
                id: true,
                title: true,
                type: true,
                description: true
            },
        }),
        prisma.worldElement.findMany({
            where: { bookId },
            orderBy: { name: "asc" },
            select: {
                id: true,
                name: true,
                type: true,
                description: true,
                imageUrl: true
            },
        }),
        prisma.chapter.findMany({
            where: { bookId },
            orderBy: { orderIndex: "asc" },
            select: { id: true, title: true, orderIndex: true },
        }),
        !chapter.wordCount && chapter.orderIndex > 0
            ? prisma.chapter.findFirst({
                where: { bookId, orderIndex: { lt: chapter.orderIndex }, wordCount: { gt: 0 } },
                orderBy: { orderIndex: "desc" },
                select: { title: true, orderIndex: true, content: true },
            })
            : null,
    ]);

    // Only the visible closing lines reach a new sheet. Do not copy the
    // preceding chapter into this draft, the journal or the user's notes.
    const ending = earlier ? manuscriptText(earlier.content).replace(/\s+/gu, " ") : "";
    const leadIn = earlier && ending ? {
        title: earlier.title,
        number: earlier.orderIndex + 1,
        text: ending.length <= 310 ? ending : "… " + ending.slice(-310).replace(/^\S{0,80}\s+/u, "").replace(/^[\uDC00-\uDFFF]/, ""),
    } : undefined;

    return (
        <ChapterEditorView
            key={chapter.id}
            chapter={{
                ...chapter,
                leadIn,
                book: {
                    ...chapter.book,
                    aiSettings: await publicBookSettings(bookId, chapter.book.aiSettings),
                },
            }}
            allCharacters={allCharacters}
            allPlotPoints={allPlotPoints}
            allWorldElements={allWorldElements}
            chapters={chapters}
        />
    );
}
