import { originOf } from "@/lib/server/draft-journal";
import { readBody, respond } from "@/lib/server/api";
import { chapterInput, ids } from "@/lib/server/book-input";
import { z } from "zod";
import { saveChapter, reorder } from "@/lib/server/book-writes";
import prisma from "@bucherstellung/db";
import type { NextRequest } from "next/server";

type RouteContext = {
  params: Promise<{ bookId: string }>;
};

// GET all chapters for a book
export async function GET(request: NextRequest, { params }: RouteContext) {
  return respond(async () => {
    const { bookId } = await params;

    if (request.nextUrl.searchParams.get("view") === "manuscript") {
      return prisma.chapter.findMany({
        where: { bookId },
        orderBy: { orderIndex: "asc" },
        select: { id: true, title: true, content: true, orderIndex: true },
      });
    }
    return prisma.chapter.findMany({
      where: { bookId },
      orderBy: { orderIndex: "asc" },
      include: {
        chapterCharacters: {
          include: {
            character: {
              select: {
                id: true,
                name: true,
                role: true,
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
        _count: {
          select: {
            imagePlaceholders: true,
          },
        },
      },
    });
  });
}

export async function POST(request: NextRequest, { params }: RouteContext) {
  return respond(async () => {
    const { bookId } = await params;
    const input = await readBody(request, chapterInput);
    return saveChapter(bookId, input, undefined, undefined, originOf(request));
  }, 201);
}

export async function PATCH(request: NextRequest, { params }: RouteContext) {
  return respond(async () => {
    const { bookId } = await params;
    const { chapterIds } = await readBody(request, z.object({ chapterIds: ids }));
    return reorder(bookId, "chapter", chapterIds);
  });
}
