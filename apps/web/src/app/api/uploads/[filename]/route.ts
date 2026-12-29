import { Readable } from "node:stream";
import { open } from "node:fs/promises";
import path from "node:path";
import { images, uploadsDir } from "@/lib/server/uploads";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ filename: string }> },
) {
  const { filename } = await params;
  const ext = path.extname(filename).toLowerCase();
  const narration = /^narration-[0-9a-f-]{36}\.(?:mp3|wav)$/.test(filename);
  if (
    /[\\/\0]/.test(filename) ||
    filename.includes("..") ||
    (!narration && !Object.hasOwn(images, ext))
  ) {
    return Response.json({ error: "Invalid filename" }, { status: 400 });
  }
  const file = await open(
    /* turbopackIgnore: true */ path.join(uploadsDir(), filename),
    "r",
  ).catch((error: NodeJS.ErrnoException) => {
    if (error.code === "ENOENT") return null;
    throw error;
  });
  if (!file) return Response.json({ error: "Not found" }, { status: 404 });
  try {
    const stat = await file.stat();
    if (!stat.isFile()) {
      await file.close();
      return Response.json({ error: "Not found" }, { status: 404 });
    }
    if (narration) {
      const range = request.headers.get("range");
      const match = range?.match(/^bytes=(\d*)-(\d*)$/);
      const start = match?.[1]
        ? Number(match[1])
        : match?.[2]
          ? Math.max(0, stat.size - Number(match[2]))
          : 0;
      const end =
        match?.[1] && match[2] ? Math.min(stat.size - 1, Number(match[2])) : stat.size - 1;
      if (range && (!match || (!match[1] && !match[2]) || start > end)) {
        await file.close();
        return new Response(null, {
          status: 416,
          headers: { "Content-Range": "bytes */" + stat.size },
        });
      }
      return new Response(
        Readable.toWeb(
          file.createReadStream({ start, end, autoClose: true }),
        ) as ReadableStream,
        {
          status: range ? 206 : 200,
          headers: {
            "Content-Type": ext === ".wav" ? "audio/wav" : "audio/mpeg",
            "Content-Length": String(end - start + 1),
            "Accept-Ranges": "bytes",
            "Cache-Control": "private, no-store",
            "X-Content-Type-Options": "nosniff",
            ...(range && { "Content-Range": "bytes " + start + "-" + end + "/" + stat.size }),
          },
        },
      );
    }
    return new Response(file.readableWebStream({ autoClose: true }) as ReadableStream, {
      headers: {
        "Content-Type": images[ext as keyof typeof images],
        "Content-Length": String(stat.size),
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "public, max-age=31536000, immutable",
      },
    });
  } catch (error) {
    await file.close();
    throw error;
  }
}
