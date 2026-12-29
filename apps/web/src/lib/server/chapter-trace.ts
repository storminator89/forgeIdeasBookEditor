import prisma from "@bucherstellung/db";
import { chapterPath, type DraftOrigin } from "../draft-history";
import { manuscriptText } from "../text-statistics";
import { wordHistory } from "../word-origin";
import { ApiError } from "./api";
import { unpackRevision } from "./draft-git";

// Traverse only records touching the chapter. Following a restore redirects
// the read to the original branch, including when a whole book was restored.
export async function traceChapter(bookId: string, chapter: string, seq: number, signal: AbortSignal) {
  const name = chapterPath(chapter);
  const scope = { bookId, paths: { contains: JSON.stringify(name) } };
  await prisma.draftRevision.findFirstOrThrow({ where: { ...scope, seq }, select: { seq: true } });

  async function* states() {
    let cursor = seq;
    let budget = 32_000_000;
    let inspected = 0;
    while (cursor > 0) {
      signal.throwIfAborted();
      const page = await prisma.draftRevision.findMany({
        where: { ...scope, seq: { lte: cursor }, origin: { not: "checkpoint" } },
        select: { seq: true, oid: true, createdAt: true, origin: true, changes: true },
        orderBy: { seq: "desc" },
        take: 12,
      });
      if (!page.length) break;
      for (const row of page) {
        signal.throwIfAborted();
        if (row.seq > cursor) continue;
        cursor = row.seq - 1;
        const { files, restoredFrom } = unpackRevision(row.changes);
        if (row.origin === "restore" && restoredFrom && restoredFrom < row.seq) {
          cursor = restoredFrom;
          continue;
        }
        const json = files[name];
        if (!json) return;
        const text = manuscriptText(JSON.parse(json).content || "");
        if (text.length > 1_000_000 && !inspected) throw new ApiError(413, "Chapter too long");
        if (++inspected > 640 || (budget -= text.length) < 0 || text.length > 1_000_000) {
          yield null;
          return;
        }
        yield {
          text,
          source: {
            seq: row.seq,
            oid: row.oid,
            createdAt: row.createdAt.toISOString(),
            origin: row.origin as DraftOrigin,
          },
        };
        if (!text) return;
      }
    }
  }
  return wordHistory(states());
}
