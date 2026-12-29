import { creditOf } from "@/lib/server/draft-journal";
import { readBody, respond } from "@/lib/server/api";
import { worldInput } from "@/lib/server/book-input";
import { editBook } from "@/lib/server/book-writes";
import prisma from "@bucherstellung/db";
import type { NextRequest } from "next/server";

type RouteContext = {
  params: Promise<{ bookId: string }>;
};

// GET all world elements for a book
export async function GET(request: NextRequest, { params }: RouteContext) {
  return respond(async () => {
    const { bookId } = await params;
    const { searchParams } = new URL(request.url);
    const type = searchParams.get("type");

    return prisma.worldElement.findMany({
      where: {
        bookId,
        ...(type && { type }),
      },
      orderBy: { name: "asc" },
    });
  });
}

export async function POST(request: NextRequest, { params }: RouteContext) {
  return respond(async () => {
    const { bookId } = await params;
    const input = await readBody(request, worldInput);
    return editBook(
      bookId,
      (tx) => tx.worldElement.create({ data: { bookId, ...input } }),
      creditOf(request),
    );
  }, 201);
}
