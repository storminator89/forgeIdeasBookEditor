import { ensureStudioTables, voiceFields } from "@/lib/server/studio-schema";
import { publicBookSettings } from "@/lib/server/settings";
import { notFound } from "next/navigation";
import prisma from "@bucherstellung/db";

import BookEditorLayout from "@/components/editor/BookEditorLayout";

type PageProps = {
    params: Promise<{ bookId: string }>;
    searchParams: Promise<{ tab?: string | string[] }>;
};

export default async function BookEditorPage({ params, searchParams }: PageProps) {
    const [{ bookId }, { tab }] = await Promise.all([params, searchParams]);
    await ensureStudioTables();

    const book = await prisma.book.findUnique({
        where: { id: bookId },
        include: {
            chapters: {
                orderBy: { orderIndex: "asc" },
                select: {
                    id: true,
                    title: true,
                    orderIndex: true,
                    status: true,
                    wordCount: true,
                    summary: true,
                },
            },
            characters: {
                orderBy: { name: "asc" },
                select: {
                    id: true,
                    name: true,
                    role: true,
                    voiceProfile: voiceFields,
                    relationsFrom: {
                        select: {
                            id: true,
                            relationType: true,
                            description: true,
                            relatedCharacter: {
                                select: { id: true, name: true, role: true, imageUrl: true },
                            },
                        },
                    },
                    description: true,
                    personality: true,
                    backstory: true,
                    appearance: true,
                    motivation: true,
                    arc: true,
                    notes: true,
                    imageUrl: true,
                },
            },
            plotPoints: {
                orderBy: { orderIndex: "asc" },
                select: {
                    id: true,
                    title: true,
                    description: true,
                    type: true,
                    orderIndex: true,
                },
            },
            worldElements: {
                orderBy: { name: "asc" },
                select: {
                    id: true,
                    name: true,
                    type: true,
                    description: true,
                    imageUrl: true,
                },
            },
            aiSettings: true,
        },
    });

    if (!book) {
        notFound();
    }

    return (
        <BookEditorLayout
            key={book.id}
            initialTab={Array.isArray(tab) ? tab[0] : tab}
            book={{
                ...book,
                aiSettings: await publicBookSettings(book.id, book.aiSettings),
            }}
        />
    );
}