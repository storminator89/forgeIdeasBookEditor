import { ensureStudioTables, voiceFields } from "@/lib/server/studio-schema";
import { creditOf } from "@/lib/server/draft-journal";
import { readBody, respond } from "@/lib/server/api";
import { characterInput } from "@/lib/server/book-input";
import { editBook, saveCharacter } from "@/lib/server/book-writes";
import prisma from "@bucherstellung/db";
import type { NextRequest } from "next/server";

type RouteContext = {
  params: Promise<{ bookId: string; characterId: string }>;
};

// GET single character with full details
export async function GET(_request: NextRequest, { params }: RouteContext) {
  return respond(async () => {
    const { bookId, characterId } = await params;
    await ensureStudioTables();

    return prisma.character.findUniqueOrThrow({
      where: { id: characterId, bookId },
      include: {
        voiceProfile: voiceFields,
        relationsFrom: {
          include: {
            relatedCharacter: {
              select: {
                id: true,
                name: true,
                role: true,
                imageUrl: true,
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
                imageUrl: true,
              },
            },
          },
        },
        chapterCharacters: {
          include: {
            chapter: {
              select: {
                id: true,
                title: true,
                orderIndex: true,
              },
            },
          },
        },
        plotInvolvements: {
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
  });
}

export async function PATCH(request: NextRequest, { params }: RouteContext) {
  return respond(async () => {
    const { bookId, characterId } = await params;
    const input = await readBody(request, characterInput.partial());
    return saveCharacter(bookId, input, characterId, creditOf(request));
  });
}

export async function DELETE(_request: NextRequest, { params }: RouteContext) {
  return respond(async () => {
    const { bookId, characterId } = await params;
    await editBook(bookId, (tx) => tx.character.delete({ where: { id: characterId, bookId } }));
    return { success: true };
  });
}