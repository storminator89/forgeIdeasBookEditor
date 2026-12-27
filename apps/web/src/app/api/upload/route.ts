import { randomUUID } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { ApiError, respond } from "@/lib/server/api";
import { images, imageExtension, uploadsDir } from "@/lib/server/uploads";

export async function POST(request: Request) {
  return respond(async () => {
    const form = await request.formData().catch(() => null);
    const file = form?.get("file");
    if (!(file instanceof File)) throw new ApiError(400, "No file provided");
    const bytes = Buffer.from(await file.arrayBuffer());
    const ext = imageExtension(bytes);
    if (!ext || images[ext] !== file.type)
      throw new ApiError(400, "Invalid image type");
    const dir = uploadsDir();
    const filename = randomUUID() + ext;
    await mkdir(/* turbopackIgnore: true */ dir, { recursive: true });
    await writeFile(
      /* turbopackIgnore: true */ path.join(dir, filename),
      bytes,
      { flag: "wx" },
    );
    return { url: `/api/uploads/${filename}`, filename };
  });
}
