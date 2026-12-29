import prisma from "@bucherstellung/db";
import { z } from "zod";
import { respond, readBody, ApiError } from "@/lib/server/api";
import {
  editBook,
  fileAt,
  initializeJournal,
  referenceLabels,
  restoreDraft,
  restoreEntry,
} from "@/lib/server/draft-journal";
import { exportBundle, unpackRevision } from "@/lib/server/draft-git";
import { traceChapter } from "@/lib/server/chapter-trace";
import { chapterPath, draftOrigins, entryPattern } from "@/lib/draft-history";
type Context = { params: Promise<{ bookId: string }> };
const id = z.string().regex(/^[A-Za-z0-9_-]{1,128}$/);
const action = z.discriminatedUnion("action", [
  z
    .object({
      action: z.literal("restore"),
      chapterId: id.optional(),
      seq: z.number().int().positive(),
      expected: z.number().int().positive(),
    })
    .strict(),
  z
    .object({
      action: z.literal("entry"),
      seq: z.number().int().positive(),
      expected: z.number().int().positive(),
      file: z.string().regex(entryPattern),
      fields: z.array(z.string().max(40)).min(1).max(16),
    })
    .strict(),
  z
    .object({
      action: z.literal("checkpoint"),
      chapterId: id.optional(),
      label: z.string().trim().min(1).max(100),
      expected: z.number().int().positive(),
    })
    .strict(),
]);
const selection = { seq: true, oid: true, createdAt: true, origin: true, paths: true, label: true };

export async function GET(request: Request, { params }: Context) {
  return respond(async () => {
    const { bookId } = await params;
    const args = new URL(request.url).searchParams;
    const chapter = args.get("chapterId");
    if (chapter !== null && !id.safeParse(chapter).success) throw new ApiError(400, "Invalid chapter");
    const item = args.get("item");
    if (item !== null && (chapter !== null || !entryPattern.test(item)))
      throw new ApiError(400, "Invalid entry");
    const ready = await initializeJournal(bookId);
    if (args.get("export") === "bundle") return exportBundle(bookId);
    if (args.has("trace")) {
      const seq = Number(args.get("trace"));
      if (!chapter || !Number.isSafeInteger(seq) || seq < 1)
        throw new ApiError(400, "Invalid chapter or version");
      return traceChapter(bookId, chapter, seq, request.signal);
    }
    const head = await prisma.draftRevision.findFirstOrThrow({
      where: { bookId },
      orderBy: { seq: "desc" },
      select: { seq: true },
    });
    if (args.has("seq")) {
      const seq = Number(args.get("seq"));
      if (!Number.isSafeInteger(seq) || seq < 1) throw new ApiError(400, "Invalid version");
      const row = await prisma.draftRevision.findUniqueOrThrow({
        where: { seq, bookId },
        select: { changes: true, paths: true, label: true },
      });
      const paths: string[] = JSON.parse(row.paths);
      const path = chapter ? chapterPath(chapter) : item || args.get("path") || paths[0];
      if (!paths.includes(path)) throw new ApiError(404, "Unknown file");
      const { files: changes, credits, fileCredits } = unpackRevision(row.changes);
      const labels: Record<string, string> = {};
      let after = null;
      for (const [name, value] of Object.entries(changes)) {
        const fields = value && JSON.parse(value);
        if (name === path) after = fields;
        labels[name] = fields?.title || fields?.name || row.label;
      }
      const compare = args.has("compare") ? Number(args.get("compare")) : head.seq;
      if (!Number.isSafeInteger(compare) || compare < 1) throw new ApiError(400, "Invalid comparison");
      if (compare !== head.seq)
        await prisma.draftRevision.findUniqueOrThrow({
          where: { bookId, seq: compare },
          select: { seq: true },
        });
      const [before, current] = await Promise.all([
        fileAt(bookId, seq - 1, path),
        fileAt(bookId, compare, path),
      ]);
      const [priorNames, names, latestNames] = await Promise.all([
        referenceLabels(bookId, seq - 1, before),
        referenceLabels(bookId, seq, after),
        referenceLabels(bookId, compare, current),
      ]);
      return {
        path,
        before,
        after,
        current,
        labels,
        credits: fileCredits?.[path] ?? credits,
        head: head.seq,
        references: { before: priorNames, after: names, current: latestNames },
      };
    }
    const filter = z
      .enum(draftOrigins)
      .optional()
      .safeParse(args.get("origin") ?? undefined);
    if (!filter.success) throw new ApiError(400, "Unknown author");
    const cursor = args.has("cursor") ? Number(args.get("cursor")) : undefined;
    if (cursor !== undefined && (!Number.isSafeInteger(cursor) || cursor < 1))
      throw new ApiError(400, "Invalid cursor");
    const query = args.get("q")?.trim();
    if (query && query.length > 160) throw new ApiError(400, "Search too long");
    const limit = args.get("latest") === "1" ? 1 : 60;
    const rows = await prisma.draftRevision.findMany({
      where: {
        bookId,
        origin: filter.data,
        // Search all versions before applying pagination. Never decompress
        // manuscript files to look up a named checkpoint or a commit id.
        ...(query && {
          OR: [
            { label: { contains: query } },
            ...(/^[a-f0-9]{4,40}$/i.test(query) ? [{ oid: { startsWith: query.toLowerCase() } }] : []),
          ],
        }),
        seq: { lt: cursor },
        ...(chapter && { paths: { contains: JSON.stringify(chapterPath(chapter)) } }),
        ...(item && { paths: { contains: JSON.stringify(item) } }),
      },
      orderBy: { seq: "desc" },
      take: limit + 1,
      select: selection,
    });
    return {
      ready,
      head: head.seq,
      more: rows.length > limit,
      entries: rows.slice(0, limit).map((row) => ({ ...row, paths: JSON.parse(row.paths) })),
    };
  });
}

export async function POST(request: Request, { params }: Context) {
  return respond(async () => {
    const { bookId } = await params;
    const data = await readBody(request, action);
    if (data.action === "checkpoint") {
      await editBook(bookId, async () => {}, {
        origin: "checkpoint",
        expected: data.expected,
        chapterId: data.chapterId,
        label: data.label,
      });
      return { success: true };
    }
    if (data.action === "entry")
      return restoreEntry(bookId, data.seq, data.expected, data.file, data.fields);
    return restoreDraft(bookId, data.seq, data.expected, data.chapterId);
  });
}
