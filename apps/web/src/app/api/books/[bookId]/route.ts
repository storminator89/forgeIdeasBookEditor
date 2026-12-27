import { readBody, respond } from "@/lib/server/api";
import { bookInput } from "@/lib/server/book-input";
import { publicSettings } from "@/lib/provider-settings";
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
      aiSettings: book.aiSettings && publicSettings(book.aiSettings),
    };
  });
}

export async function PATCH(request: NextRequest, { params }: RouteContext) {
  return respond(async () => {
    const { bookId } = await params;
    const data = await readBody(request, bookInput.partial());
    return prisma.book.update({ where: { id: bookId }, data });
  });
}

export async function DELETE(_request: NextRequest, { params }: RouteContext) {
  return respond(async () => {
    const { bookId } = await params;
    await prisma.book.delete({ where: { id: bookId } });
    return { success: true };
  });
}
