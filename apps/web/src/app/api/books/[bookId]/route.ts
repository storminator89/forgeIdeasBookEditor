import { editBook, originOf } from "@/lib/server/draft-journal";
import { forgetRepository } from "@/lib/server/draft-git";
import { publicBookSettings } from "@/lib/server/settings";
import { readBody, respond } from "@/lib/server/api";
import { bookInput } from "@/lib/server/book-input";
import prisma from "@bucherstellung/db";
import type { NextRequest } from "next/server";

type RouteContext = {
  params: Promise<{ bookId: string }>;
};

// GET single book with all details
export async function GET(_request: NextRequest, { params }: RouteContext) {
  return respond(async () => {
    const { bookId } = await params;

    const book = await prisma.book.findUniqueOrThrow({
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
            description: true,
            imageUrl: true,
          },
        },
        plotPoints: {
          orderBy: { orderIndex: "asc" },
          select: {
            id: true,
            title: true,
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
          },
        },
        aiSettings: true,
        _count: {
          select: {
            chapters: true,
            characters: true,
            plotPoints: true,
            worldElements: true,
          },
        },
      },
    });

    return {
      ...book,
      aiSettings: await publicBookSettings(book.id, book.aiSettings),
    };
  });
}

export async function PATCH(request: NextRequest, { params }: RouteContext) {
  return respond(async () => {
    const { bookId } = await params;
    const data = await readBody(request, bookInput.partial());
    return editBook(bookId, (tx) => tx.book.update({ where: { id: bookId }, data }), {
      origin: originOf(request),
    });
  });
}

export async function DELETE(_request: NextRequest, { params }: RouteContext) {
  return respond(async () => {
    const { bookId } = await params;
    await prisma.book.delete({ where: { id: bookId } });
    await forgetRepository(bookId);
    return { success: true };
  });
}