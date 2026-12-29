import { creditOf } from "@/lib/server/draft-journal";
import { readBody, respond } from "@/lib/server/api";
import { plotInput, ids } from "@/lib/server/book-input";
import { z } from "zod";
import { savePlot, reorder } from "@/lib/server/book-writes";
import prisma from "@bucherstellung/db";
import type { NextRequest } from "next/server";

type RouteContext = {
  params: Promise<{ bookId: string }>;
};

// GET all plot points for a book
export async function GET(_request: NextRequest, { params }: RouteContext) {
  return respond(async () => {
    const { bookId } = await params;

    return prisma.plotPoint.findMany({
      where: { bookId },
      orderBy: { orderIndex: "asc" },
      include: {
        characters: {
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
            chapter: {
              select: {
                id: true,
                title: true,
                orderIndex: true,
              },
            },
          },
        },
      },
    });
  });
}

export async function POST(request: NextRequest, { params }: RouteContext) {
  return respond(async () => {
    const { bookId } = await params;
    const input = await readBody(request, plotInput);
    return savePlot(bookId, input, undefined, creditOf(request));
  }, 201);
}

export async function PATCH(request: NextRequest, { params }: RouteContext) {
  return respond(async () => {
    const { bookId } = await params;
    const { plotPointIds } = await readBody(
      request,
      z.object({ plotPointIds: ids }),
    );
    return reorder(bookId, "plotPoint", plotPointIds);
  });
}
