import prisma from "@bucherstellung/db";
import { gunzipSync } from "node:zlib";
import { ApiError, respond } from "@/lib/server/api";
import { initializeJournal } from "@/lib/server/draft-journal";
import {
  HISTORY_LIMIT,
  JOURNAL_LIMIT,
  MAX_RESOURCES,
  MAX_VERSIONS,
  mediaPath,
  REVISION_LIMIT,
} from "@/lib/project-files";

// Collect only local image references used as images, not arbitrary paths
// mentioned in the prose. This includes images in now-deleted chapters.
function collectMedia(draft: string, media: Set<string>) {
  const packed = JSON.parse(draft);
  for (const [file, raw] of Object.entries(packed.files ?? packed)) {
    if (typeof raw !== "string") continue;
    const row = JSON.parse(raw);
    function include(url?: string) {
      if (url && mediaPath.test(url)) media.add(url);
    }
    include(row.coverUrl);
    include(row.imageUrl);
    if (!file.startsWith("chapter-")) continue;
    for (const img of row.imagePlaceholders ?? []) include(img.generatedUrl);
    for (const match of row.content.matchAll(/<img\b[^>]*?\ssrc=["']([^"']+)["']/gi)) include(match[1]);
  }
}

export async function GET(request: Request, { params }: { params: Promise<{ bookId: string }> }) {
  return respond(async () => {
    const { bookId } = await params;
    const query = new URL(request.url).searchParams;
    const scope = query.get("scope") === "text" ? "text" : "full";
    await initializeJournal(bookId);
    // Take one consistent cut. Subsequent requests fetch only immutable files.
    const { book, assets, rows } = await prisma.$transaction(
      async (tx) => {
        const book = await tx.book.findUniqueOrThrow({
          where: { id: bookId },
          select: { title: true },
        });
        const assets =
          scope === "text"
            ? []
            : await tx.studioAsset.findMany({
                where: { bookId },
                select: {
                  kind: true,
                  title: true,
                  model: true,
                  source: true,
                  url: true,
                  voice: true,
                  createdAt: true,
                },
                orderBy: { createdAt: "asc" },
                take: MAX_RESOURCES + 1,
              });
        const rows = [];
        let size = 0,
          cursor = 0;
        for (;;) {
          const batch = await tx.draftRevision.findMany({
            where: { bookId, seq: { gt: cursor } },
            orderBy: { seq: "asc" },
            take: 64,
            select: { seq: true, createdAt: true, label: true, origin: true, changes: true },
          });
          for (const { changes, ...entry } of batch) {
            const body = Buffer.from(changes).toString("base64");
            size += body.length;
            if (size > JOURNAL_LIMIT || rows.length >= MAX_VERSIONS)
              throw new ApiError(413, "Project history exceeds the transfer limit");
            cursor = entry.seq;
            rows.push({ ...entry, body });
          }
          if (batch.length < 64) break;
        }
        return { book, assets, rows };
      },
      { timeout: 30000 },
    );
    if (query.has("expected") && Number(query.get("expected")) !== rows.at(-1)?.seq)
      throw new ApiError(409, "Book has changed");
    const media = new Set(assets.map((asset) => asset.url));
    let bytes = 0;
    for (const entry of rows) {
      const inflated = gunzipSync(Buffer.from(entry.body, "base64"), {
        maxOutputLength: REVISION_LIMIT,
      }).toString("utf8");
      bytes += Buffer.byteLength(inflated);
      if (bytes > HISTORY_LIMIT) throw new ApiError(413, "Project history exceeds the transfer limit");
      if (scope === "full") collectMedia(inflated, media);
    }
    if (media.size > MAX_RESOURCES || assets.length > MAX_RESOURCES)
      throw new ApiError(413, "Too many media files");
    const manifest = JSON.stringify({
      format: "Forge Studio",
      version: 1,
      scope,
      title: book.title,
      revisions: rows,
      assets,
      media: [...media],
    });
    if (Buffer.byteLength(manifest) > JOURNAL_LIMIT)
      throw new ApiError(413, "Project exceeds the transfer limit");
    return new Response(manifest, {
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  });
}
