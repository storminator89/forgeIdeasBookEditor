import { createProject } from "@/lib/server/draft-journal";
import { ApiError, respond } from "@/lib/server/api";
import { readSections, mergeSections, previewSections } from "@/lib/server/import-book";

export async function POST(request: Request) {
  return respond(async () => {
    if (Number(request.headers.get("content-length")) > 16 * 1024 * 1024)
      throw new ApiError(413, "File too large");
    const form = await request.formData().catch(() => null);
    const file = form?.get("file");
    const title = form?.get("title");
    if (!(file instanceof File) || (title && typeof title !== "string")) {
      throw new ApiError(400, "Bitte eine Datei auswählen.");
    }
    const sections = await readSections(file, form?.get("lang") === "en");
    const query = new URL(request.url).searchParams;
    if (query.has("preview"))
      return Response.json(previewSections(sections), {
        headers: { "Cache-Control": "private, no-store" },
      });
    const chapters = mergeSections(sections, form?.get("plan") ?? null);
    const data = {
      title:
        title?.trim() ||
        file.name
          .replace(/\.[^.]+$/, "")
          .replace(/[_-]/g, " ")
          .trim() ||
        "Importiertes Buch",
      chapters: { create: chapters },
      aiSettings: { create: {} },
    };
    const book = await createProject("import", (tx) =>
      query.has("summary")
        ? tx.book.create({ data, select: { id: true } })
        : tx.book.create({ data, include: { chapters: { orderBy: { orderIndex: "asc" } } } }),
    );
    return {
      book,
      chaptersImported: chapters.length,
      message: `Erfolgreich ${chapters.length} Kapitel importiert.`,
    };
  });
}
