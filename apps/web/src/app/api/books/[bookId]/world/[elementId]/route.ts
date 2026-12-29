import { creditOf } from "@/lib/server/draft-journal";
import { readBody, respond } from "@/lib/server/api";
import { worldInput } from "@/lib/server/book-input";
import { editBook } from "@/lib/server/book-writes";
import prisma from "@bucherstellung/db";
import type { NextRequest } from "next/server";

type RouteContext = {
  params: Promise<{ bookId: string; elementId: string }>;
};

// GET single world element
export async function GET(_request: NextRequest, { params }: RouteContext) {
  return respond(async () => {
    const { bookId, elementId } = await params;

    return prisma.worldElement.findUniqueOrThrow({
      where: { id: elementId, bookId },
    });
  });
}

export async function PATCH(request: NextRequest, { params }: RouteContext) {
  return respond(async () => {
    const { bookId, elementId } = await params;
    const input = await readBody(request, worldInput.partial());
    return editBook(
      bookId,
      (tx) => tx.worldElement.update({ where: { id: elementId, bookId }, data: input }),
      creditOf(request),
    );
  });
}

export async function DELETE(_request: NextRequest, { params }: RouteContext) {
  return respond(async () => {
    const { bookId, elementId } = await params;
    await editBook(bookId, (tx) =>
      tx.worldElement.delete({ where: { id: elementId, bookId } }),
    );
    return { success: true };
  });
}
