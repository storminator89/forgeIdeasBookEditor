import { ensureStudioTables, voiceFields } from "@/lib/server/studio-schema";
import { creditOf } from "@/lib/server/draft-journal";
import { readBody, respond } from "@/lib/server/api";
import { characterInput } from "@/lib/server/book-input";
import { saveCharacter } from "@/lib/server/book-writes";
import prisma from "@bucherstellung/db";
import type { NextRequest } from "next/server";

type RouteContext = {
  params: Promise<{ bookId: string }>;
};

// GET all characters for a book
export async function GET(_request: NextRequest, { params }: RouteContext) {
  return respond(async () => {
    const { bookId } = await params;
    await ensureStudioTables();

    return prisma.character.findMany({
      where: { bookId },
      orderBy: { name: "asc" },
      include: {
        voiceProfile: voiceFields,
        relationsFrom: {
          include: {
            relatedCharacter: {
              select: {
                id: true,
                name: true,
                role: true,
              },
            },
          },
        },
        relationsTo: {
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
        _count: {
          select: {
            chapterCharacters: true,
          },
        },
      },
    });
  });
}

export async function POST(request: NextRequest, { params }: RouteContext) {
  return respond(async () => {
    const { bookId } = await params;
    const input = await readBody(request, characterInput);
    return saveCharacter(bookId, input, undefined, creditOf(request));
  }, 201);
}