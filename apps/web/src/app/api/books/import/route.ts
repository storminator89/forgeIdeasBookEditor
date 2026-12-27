import prisma from "@bucherstellung/db";
import { ApiError, respond } from "@/lib/server/api";
import { importChapters } from "@/lib/server/import-book";

export async function POST(request: Request) {
  return respond(async () => {
    const form = await request.formData().catch(() => null);
    const file = form?.get("file");
    const title = form?.get("title");
    if (!(file instanceof File) || (title && typeof title !== "string")) {
      throw new ApiError(400, "Bitte eine Datei auswählen.");
    }
    const chapters = await importChapters(file);
    const book = await prisma.book.create({
      data: {
        title:
          title?.trim() ||
          file.name
            .replace(/\.[^.]+$/, "")
            .replace(/[_-]/g, " ")
            .trim() ||
          "Importiertes Buch",
        chapters: { create: chapters },
        aiSettings: { create: {} },
      },
      include: { chapters: { orderBy: { orderIndex: "asc" } } },
    });
    return {
      book,
      chaptersImported: chapters.length,
      message: `Erfolgreich ${chapters.length} Kapitel importiert.`,
    };
  });
}
