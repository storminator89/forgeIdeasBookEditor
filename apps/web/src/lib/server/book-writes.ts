import prisma, { type Transaction } from "@bucherstellung/db";
import type { z } from "zod";
import { getTextStatistics } from "@/lib/text-statistics";
import { ApiError } from "./api";
import type { chapterInput, characterInput, plotInput } from "./book-input";

// Take the SQLite write lock before reading order indexes or related records.
// A failed write must also roll back the library's modification timestamp.
export function editBook<T>(bookId: string, write: (tx: Transaction) => Promise<T>) {
  return prisma.$transaction(async (tx) => {
    await tx.book.update({
      where: { id: bookId },
      data: { updatedAt: new Date() },
      select: { id: true },
    });
    return write(tx);
  });
}

async function checkLinks(
  tx: Transaction,
  bookId: string,
  characterIds: string[] = [],
  plotIds: string[] = [],
) {
  if (
    characterIds.length &&
    (await tx.character.count({
      where: { bookId, id: { in: characterIds } },
    })) !== characterIds.length
  ) {
    throw new ApiError(400, "Invalid character selection");
  }
  if (
    plotIds.length &&
    (await tx.plotPoint.count({ where: { bookId, id: { in: plotIds } } })) !== plotIds.length
  ) {
    throw new ApiError(400, "Invalid plot selection");
  }
}

export function saveCharacter(bookId: string, input: Partial<z.infer<typeof characterInput>>, id?: string) {
  return editBook(bookId, async (tx) => {
    const { relations, ...fields } = input;
    const related = relations?.map((r) => r.relatedCharacterId);
    if (id && related?.includes(id)) throw new ApiError(400, "Invalid self-reference");
    await checkLinks(tx, bookId, related);
    const relationsFrom = relations && { create: relations };
    if (id)
      return tx.character.update({
        where: { id, bookId },
        data: {
          ...fields,
          relationsFrom: relationsFrom && { deleteMany: {}, ...relationsFrom },
        },
      });
    if (!fields.name) throw new ApiError(400, "Name required");
    return tx.character.create({
      data: { bookId, ...fields, name: fields.name, relationsFrom },
    });
  });
}

export function savePlot(bookId: string, input: Partial<z.infer<typeof plotInput>>, id?: string) {
  return editBook(bookId, async (tx) => {
    const { characterIds, ...fields } = input;
    await checkLinks(tx, bookId, characterIds);
    const characters = characterIds && {
      create: characterIds.map((characterId) => ({ characterId })),
    };
    if (id)
      return tx.plotPoint.update({
        where: { id, bookId },
        data: {
          ...fields,
          characters: characters && { deleteMany: {}, ...characters },
        },
      });
    if (!fields.title) throw new ApiError(400, "Title required");
    const last = await tx.plotPoint.aggregate({
      where: { bookId },
      _max: { orderIndex: true },
    });
    return tx.plotPoint.create({
      data: {
        ...fields,
        title: fields.title,
        bookId,
        orderIndex: (last._max.orderIndex ?? -1) + 1,
        characters,
      },
      include: {
        characters: {
          include: { character: { select: { id: true, name: true } } },
        },
      },
    });
  });
}

export function saveChapter(
  bookId: string,
  input: z.infer<typeof chapterInput>,
  id?: string,
  version?: string | null,
) {
  return editBook(bookId, async (tx) => {
    const { characterIds, plotPointIds, ...fields } = input;
    await checkLinks(tx, bookId, characterIds, plotPointIds);
    const chapterCharacters = characterIds && {
      create: characterIds.map((characterId) => ({ characterId })),
    };
    const chapterPlotPoints = plotPointIds && {
      create: plotPointIds.map((plotPointId) => ({ plotPointId })),
    };
    const wordCount = fields.content === undefined ? undefined : getTextStatistics(fields.content).wordCount;
    if (id) {
      const current = await tx.chapter.findUniqueOrThrow({
        where: { id, bookId },
        select: { updatedAt: true },
      });
      if (version && current.updatedAt.toISOString() !== version) {
        throw new ApiError(409, "Chapter changed since it was opened");
      }
      return tx.chapter.update({
        where: { id, bookId },
        data: {
          ...fields,
          wordCount,
          updatedAt: new Date(Math.max(Date.now(), current.updatedAt.getTime() + 1)),
          chapterCharacters: chapterCharacters && {
            deleteMany: {},
            ...chapterCharacters,
          },
          chapterPlotPoints: chapterPlotPoints && {
            deleteMany: {},
            ...chapterPlotPoints,
          },
        },
      });
    }
    const last = await tx.chapter.aggregate({
      where: { bookId },
      _max: { orderIndex: true },
    });
    const orderIndex = (last._max.orderIndex ?? -1) + 1;
    return tx.chapter.create({
      data: {
        ...fields,
        bookId,
        orderIndex,
        title: fields.title || `Kapitel ${orderIndex + 1}`,
        wordCount,
        chapterCharacters,
        chapterPlotPoints,
      },
    });
  });
}

type OrderedRecord = "chapter" | "plotPoint";

// Moving an item does not edit its manuscript. Preserve the content version
// so an open chapter can still be saved after a reorder in another tab.
async function updateOrder(tx: Transaction, bookId: string, kind: OrderedRecord, ids?: string[]) {
  const query = {
    where: { bookId },
    orderBy: { orderIndex: "asc" as const },
    select: { id: true, orderIndex: true, updatedAt: true },
  };
  const rows = kind === "chapter" ? await tx.chapter.findMany(query) : await tx.plotPoint.findMany(query);
  const current = new Map(rows.map((row) => [row.id, row]));
  const order = ids ?? rows.map((row) => row.id);
  if (current.size !== order.length) throw new ApiError(409, "List changed. Reload before reordering.");
  for (const [orderIndex, id] of order.entries()) {
    const row = current.get(id);
    if (!row) throw new ApiError(409, "List changed. Reload before reordering.");
    if (row.orderIndex === orderIndex) continue;
    const update = { where: { id, bookId }, data: { orderIndex, updatedAt: row.updatedAt } };
    if (kind === "chapter") await tx.chapter.update(update);
    else await tx.plotPoint.update(update);
  }
  return { success: true };
}

export function reorder(bookId: string, kind: OrderedRecord, ids: string[]) {
  return editBook(bookId, (tx) => updateOrder(tx, bookId, kind, ids));
}

export function deleteOrdered(bookId: string, kind: OrderedRecord, id: string) {
  return editBook(bookId, async (tx) => {
    const where = { id, bookId };
    if (kind === "chapter") await tx.chapter.delete({ where });
    else await tx.plotPoint.delete({ where });
    return updateOrder(tx, bookId, kind);
  });
}
