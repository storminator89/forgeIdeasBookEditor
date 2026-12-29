import { randomUUID } from "node:crypto";
import prisma from "@bucherstellung/db";
import { ensureStudioTables } from "@/lib/server/studio-schema";
import { MAX_REFERENCE_BYTES, UPLOADED_ART } from "@/lib/ai/media";
import { mkdir, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { ApiError, respond } from "@/lib/server/api";
import { images, imageExtension, uploadsDir } from "@/lib/server/uploads";

export async function POST(request: Request) {
  return respond(async () => {
    const form = await request.formData().catch(() => null);
    const file = form?.get("file");
    if (!(file instanceof File)) throw new ApiError(400, "No file provided");
    // Adding to the media library is optional. Regular editor uploads stay
    // unchanged and are never attached to an AI request automatically.
    const addToStudio = form?.get("studio") === "1";
    const bookId = form?.get("bookId") ?? null;
    const title = form?.get("title");
    if (addToStudio) {
      if (file.size > MAX_REFERENCE_BYTES) throw new ApiError(413, "Reference too large");
      if (bookId !== null && typeof bookId !== "string")
        throw new ApiError(400, "Invalid book");
      await ensureStudioTables();
      if (typeof bookId === "string")
        await prisma.book.findUniqueOrThrow({ where: { id: bookId }, select: { id: true } });
    }
    const bytes = Buffer.from(await file.arrayBuffer());
    const ext = imageExtension(bytes);
    if (!ext || images[ext] !== file.type || (addToStudio && ext === ".gif"))
      throw new ApiError(400, "Invalid image type");
    const dir = uploadsDir();
    const filename = randomUUID() + ext;
    await mkdir(/* turbopackIgnore: true */ dir, { recursive: true });
    await writeFile(/* turbopackIgnore: true */ path.join(dir, filename), bytes, {
      flag: "wx",
      mode: 0o600,
    });
    const url = `/api/uploads/${filename}`;
    if (addToStudio) {
      try {
        const asset = await prisma.studioAsset.create({
          data: {
            bookId: typeof bookId === "string" ? bookId : null,
            kind: "image",
            url,
            model: UPLOADED_ART,
            title:
              typeof title === "string" && title.trim() ? title.trim().slice(0, 200) : "Upload",
          },
        });
        return { url, filename, asset };
      } catch (error) {
        await unlink(/* turbopackIgnore: true */ path.join(dir, filename)).catch(() => {});
        throw error;
      }
    }
    return { url, filename };
  });
}
