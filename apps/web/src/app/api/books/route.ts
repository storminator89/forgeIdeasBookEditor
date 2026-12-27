import { readBody, respond } from "@/lib/server/api";
import { bookInput } from "@/lib/server/book-input";
import { publicSettings } from "@/lib/provider-settings";
import prisma from "@bucherstellung/db";
import type { NextRequest } from "next/server";

// GET all books
export async function GET() {
  return respond(async () => {
    return prisma.book.findMany({
      orderBy: { updatedAt: "desc" },
      include: {
        // Keep chapter text, notes and provider data out of the library.
        chapters: {
          select: {
            id: true,
            title: true,
            orderIndex: true,
            status: true,
            wordCount: true,
          },
          orderBy: { orderIndex: "asc" },
        },
        _count: {
          select: {
            chapters: true,
            characters: true,
          },
        },
      },
    });
  });
}

export async function POST(request: NextRequest) {
  return respond(async () => {
    const input = await readBody(request, bookInput);
    const book = await prisma.book.create({
      data: { ...input, aiSettings: { create: {} } },
      include: { aiSettings: true },
    });
    return {
      ...book,
      aiSettings: book.aiSettings && publicSettings(book.aiSettings),
    };
  }, 201);
}
