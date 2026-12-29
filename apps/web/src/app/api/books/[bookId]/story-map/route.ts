import prisma from "@bucherstellung/db";
import { z } from "zod";
import { storyIndex, termKey, type StoryEntity, type StoryMap } from "@/lib/story-index";
import { manuscriptText } from "@/lib/text-statistics";
import { respond, readBody, ApiError } from "@/lib/server/api";
import { editBook, replaceTerms } from "@/lib/server/draft-journal";
import { ensureStudioTables, termFields } from "@/lib/server/studio-schema";

type Context = { params: Promise<{ bookId: string }> };
const word = z
  .string()
  .trim()
  .min(1)
  .max(80)
  .regex(/^[^\n\r\u0000]+$/u);
const term = z
  .object({
    term: word.regex(/[\p{L}\p{N}]/u),
    spoken: z.union([z.literal(""), word]),
    target: z.union([z.literal(""), z.string().regex(/^(?:character|world)-[\w-]{1,128}$/)]),
  })
  .strict()
  .refine((value) => !!(value.spoken || value.target));
const terms = z
  .array(term)
  .max(200)
  .refine((rows) => new Set(rows.map((r) => termKey(r.term))).size === rows.length);
const change = z.discriminatedUnion("action", [
  z.object({ action: z.literal("terms"), before: terms, terms }).strict(),
  z
    .object({
      action: z.literal("link"),
      chapterId: z.string().regex(/^[\w-]{1,128}$/),
      version: z.iso.datetime(),
      id: z.string().regex(/^(?:character|plot)-[\w-]{1,128}$/),
      linked: z.boolean(),
    })
    .strict(),
]);

async function entities(bookId: string) {
  const options = {
    orderBy: { name: "asc" },
    select: { id: true, name: true, imageUrl: true },
  } as const;
  const book = await prisma.book.findUniqueOrThrow({
    where: { id: bookId },
    select: {
      terms: termFields,
      characters: options,
      worldElements: options,
      plotPoints: { orderBy: { orderIndex: "asc" }, select: { id: true, title: true } },
    },
  });
  const targets: StoryEntity[] = [
    ...book.characters.map((row) => ({
      id: "character-" + row.id,
      label: row.name,
      kind: "character" as const,
      imageUrl: row.imageUrl,
    })),
    ...book.worldElements.map((row) => ({
      id: "world-" + row.id,
      label: row.name,
      kind: "world" as const,
      imageUrl: row.imageUrl,
    })),
    ...book.plotPoints.map((row) => ({ id: "plot-" + row.id, label: row.title, kind: "plot" as const })),
  ];
  return { entities: targets, terms: book.terms };
}

export async function GET(request: Request, { params }: Context) {
  return respond(async () => {
    await ensureStudioTables();
    const { bookId } = await params;
    const project = await entities(bookId);
    if (new URL(request.url).searchParams.get("view") === "terms") return project;
    const scan = storyIndex(project.entities, project.terms);
    const chapters = await prisma.chapter.findMany({
      where: { bookId },
      orderBy: { orderIndex: "asc" },
      select: {
        id: true,
        title: true,
        summary: true,
        status: true,
        wordCount: true,
        updatedAt: true,
        content: true,
        chapterCharacters: { select: { characterId: true } },
        chapterPlotPoints: { select: { plotPointId: true } },
      },
    });
    const output: StoryMap = {
      entities: project.entities,
      chapters: chapters.map(({ chapterCharacters, chapterPlotPoints, updatedAt, content, ...row }) => ({
        ...row,
        version: updatedAt.toISOString(),
        links: [
          ...chapterCharacters.map((link) => "character-" + link.characterId),
          ...chapterPlotPoints.map((link) => "plot-" + link.plotPointId),
        ],
        hits: scan(manuscriptText(content || "")),
      })),
    };
    return output;
  });
}

export async function PATCH(request: Request, { params }: Context) {
  return respond(async () => {
    const { bookId } = await params;
    const input = await readBody(request, change);
    if (input.action === "terms") {
      return editBook(
        bookId,
        async (tx) => {
          const current = await tx.bookTerm.findMany({ where: { bookId }, ...termFields });
          if (JSON.stringify(current) !== JSON.stringify(input.before))
            throw new ApiError(409, "Dictionary changed");
          // Preserve unresolved links when a profile was deleted. Never create
          // new pointers into another project or allow an arbitrary file name.
          const known = new Set(current.map((entry) => entry.target));
          const needed = [
            ...new Set(input.terms.map((entry) => entry.target).filter((id) => id && !known.has(id))),
          ];
          if (needed.length) {
            const ids = (prefix: string) =>
              needed.filter((id) => id.startsWith(prefix)).map((id) => id.slice(prefix.length));
            const people = await tx.character.count({
              where: { bookId, id: { in: ids("character-") } },
            });
            const places = await tx.worldElement.count({ where: { bookId, id: { in: ids("world-") } } });
            if (people + places !== needed.length) throw new ApiError(400, "Unknown alias target");
          }
          await replaceTerms(tx, bookId, input.terms);
          return tx.bookTerm.findMany({ where: { bookId }, ...termFields });
        },
        { origin: "manual", label: "Namen & Aussprache" },
      );
    }
    const { chapterId, id, linked, version } = input;
    const ref = id.slice(id.indexOf("-") + 1);
    return editBook(
      bookId,
      async (tx) => {
        const where = { bookId, id: chapterId };
        const current = await tx.chapter.findUniqueOrThrow({ where, select: { updatedAt: true } });
        if (version !== current.updatedAt.toISOString()) throw new ApiError(409, "Chapter changed");
        if (id.startsWith("character-")) {
          await tx.character.findUniqueOrThrow({ where: { id: ref, bookId }, select: { id: true } });
          const key = { chapterId, characterId: ref };
          if (linked)
            await tx.chapterCharacter.upsert({
              where: { chapterId_characterId: key },
              update: {},
              create: key,
            });
          else await tx.chapterCharacter.deleteMany({ where: key });
        } else {
          await tx.plotPoint.findUniqueOrThrow({ where: { id: ref, bookId }, select: { id: true } });
          const key = { chapterId, plotPointId: ref };
          if (linked)
            await tx.chapterPlotPoint.upsert({
              where: { chapterId_plotPointId: key },
              update: {},
              create: key,
            });
          else await tx.chapterPlotPoint.deleteMany({ where: key });
        }
        const updatedAt = new Date(Math.max(Date.now(), current.updatedAt.getTime() + 1));
        await tx.chapter.update({ where, data: { updatedAt }, select: { id: true } });
        return { version: updatedAt.toISOString() };
      },
      { origin: "manual", chapterId },
    );
  });
}
