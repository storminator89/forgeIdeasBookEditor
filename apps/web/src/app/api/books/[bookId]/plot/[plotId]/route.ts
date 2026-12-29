import { creditOf } from "@/lib/server/draft-journal";
import { readBody, respond } from "@/lib/server/api";
import { plotInput } from "@/lib/server/book-input";
import { deleteOrdered, savePlot } from "@/lib/server/book-writes";
import prisma from "@bucherstellung/db";
import type { NextRequest } from "next/server";

type RouteContext = {
  params: Promise<{ bookId: string; plotId: string }>;
};

// GET single plot point
export async function GET(_request: NextRequest, { params }: RouteContext) {
  return respond(async () => {
    const { bookId, plotId } = await params;

    return prisma.plotPoint.findUniqueOrThrow({
      where: { id: plotId, bookId },
      include: {
        characters: {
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

export async function PATCH(request: NextRequest, { params }: RouteContext) {
  return respond(async () => {
    const { bookId, plotId } = await params;
    const input = await readBody(request, plotInput.partial());
    return savePlot(bookId, input, plotId, creditOf(request));
  });
}

export async function DELETE(_request: NextRequest, { params }: RouteContext) {
  return respond(async () => {
    const { bookId, plotId } = await params;
    return deleteOrdered(bookId, "plotPoint", plotId);
  });
}
