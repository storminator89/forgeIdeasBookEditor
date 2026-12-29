import { originOf } from "@/lib/server/draft-journal";
import { readBody, respond } from "@/lib/server/api";
import { chapterInput } from "@/lib/server/book-input";
import { deleteOrdered, saveChapter } from "@/lib/server/book-writes";
import prisma from "@bucherstellung/db";
import type { NextRequest } from "next/server";

type RouteContext = {
  params: Promise<{ bookId: string; chapterId: string }>;
};

// GET single chapter with full content
export async function GET(_request: NextRequest, { params }: RouteContext) {
  return respond(async () => {
    const { bookId, chapterId } = await params;

    return prisma.chapter.findUniqueOrThrow({
      where: { id: chapterId, bookId },
      include: {
        imagePlaceholders: {
          orderBy: { position: "asc" },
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
                description: true,
              },
            },
          },
        },
      },
    });
  });
}

export async function PATCH(request: NextRequest, { params }: RouteContext) {
  return respond(async () => {
    const { bookId, chapterId } = await params;
    const input = await readBody(request, chapterInput);
    return saveChapter(
      bookId,
      input,
      chapterId,
      request.headers.get("X-Chapter-Version"),
      originOf(request),
    );
  });
}

export async function DELETE(_request: NextRequest, { params }: RouteContext) {
  return respond(async () => {
    const { bookId, chapterId } = await params;
    return deleteOrdered(bookId, "chapter", chapterId);
  });
}
