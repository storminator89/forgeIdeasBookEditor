import { open } from "node:fs/promises";
import path from "node:path";
import { images, uploadsDir } from "@/lib/server/uploads";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ filename: string }> },
) {
  const { filename } = await params;
  const ext = path.extname(filename).toLowerCase();
  if (
    /[\\/\0]/.test(filename) ||
    filename.includes("..") ||
    !Object.hasOwn(images, ext)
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
    return new Response(
      file.readableWebStream({ autoClose: true }) as ReadableStream,
      {
        headers: {
          "Content-Type": images[ext as keyof typeof images],
          "Content-Length": String(stat.size),
          "X-Content-Type-Options": "nosniff",
          "Cache-Control": "public, max-age=31536000, immutable",
        },
      },
    );
  } catch (error) {
    await file.close();
    throw error;
  }
}
