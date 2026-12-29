import { linkPersonalAssets } from "@/lib/server/media";
import { z } from "zod";
import { createProject, creditOf } from "@/lib/server/draft-journal";
import { publicBookSettings } from "@/lib/server/settings";
import { readBody, respond } from "@/lib/server/api";
import { bookInput } from "@/lib/server/book-input";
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
    const { assetIds, ...input } = await readBody(
      request,
      bookInput.extend({ assetIds: z.array(z.string().max(128)).max(100).optional() }),
    );
    const book = await createProject(creditOf(request), async (tx) => {
      const created = await tx.book.create({
        data: { ...input, aiSettings: { create: {} } },
        include: { aiSettings: true },
      });
      await linkPersonalAssets(tx, created.id, [input.coverUrl], assetIds);
      return created;
    });
    return {
      ...book,
      aiSettings: await publicBookSettings(book.id, book.aiSettings),
    };
  }, 201);
}