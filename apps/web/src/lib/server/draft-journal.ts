import { gzipSync } from "node:zlib";
import prisma, { type Transaction } from "@bucherstellung/db";
import {
  entryFields,
  creditableFields,
  chapterPath,
  type FieldCredits,
  type DraftOrigin,
} from "../draft-history";
import { ApiError } from "./api";
import { termFields, voiceFields, ensureStudioTables } from "./studio-schema";
import { publishDrafts, unpack, type DraftFiles } from "./draft-git";

// Whitelist manuscript data explicitly. No settings, keys or provider chats.
async function chapters(tx: Transaction, bookId: string, chapterId?: string) {
  return tx.chapter.findMany({
    where: { bookId, id: chapterId },
    select: {
      id: true,
      title: true,
      content: true,
      summary: true,
      notes: true,
      status: true,
      wordCount: true,
      orderIndex: true,
      createdAt: true,
      chapterCharacters: {
        select: { characterId: true, prominence: true },
        orderBy: { characterId: "asc" },
      },
      chapterPlotPoints: { select: { plotPointId: true }, orderBy: { plotPointId: "asc" } },
      imagePlaceholders: {
        select: {
          id: true,
          position: true,
          promptDescription: true,
          generatedUrl: true,
          status: true,
          createdAt: true,
        },
        orderBy: { id: "asc" },
      },
    },
  });
}
async function project(tx: Transaction, bookId: string) {
  return tx.book.findUniqueOrThrow({
    where: { id: bookId },
    select: {
      title: true,
      author: true,
      description: true,
      genre: true,
      targetAudience: true,
      writingStyle: true,
      language: true,
      coverUrl: true,
      hideCoverText: true,
      terms: termFields,
      characters: {
        select: {
          id: true,
          name: true,
          role: true,
          description: true,
          backstory: true,
          personality: true,
          appearance: true,
          motivation: true,
          arc: true,
          notes: true,
          imageUrl: true,
          createdAt: true,
          voiceProfile: voiceFields,
          relationsFrom: {
            select: {
              relatedCharacterId: true,
              relationType: true,
              description: true,
              createdAt: true,
            },
            orderBy: { relatedCharacterId: "asc" },
          },
        },
      },
      plotPoints: {
        select: {
          id: true,
          title: true,
          description: true,
          type: true,
          orderIndex: true,
          createdAt: true,
          characters: { select: { characterId: true, role: true }, orderBy: { characterId: "asc" } },
        },
      },
      worldElements: {
        select: {
          id: true,
          name: true,
          type: true,
          description: true,
          imageUrl: true,
          createdAt: true,
        },
      },
    },
  });
}
type Project = Awaited<ReturnType<typeof project>>;
type Chapter = Awaited<ReturnType<typeof chapters>>[number];

const serialize = (value: unknown) => JSON.stringify(value, null, 2) + "\n";
async function snapshot(tx: Transaction, bookId: string, chapterId?: string) {
  const files: DraftFiles = {};
  for (const chapter of await chapters(tx, bookId, chapterId))
    files[chapterPath(chapter.id)] = serialize(chapter);
  if (!chapterId) {
    const { characters, plotPoints, worldElements, ...book } = await project(tx, bookId);
    files["book.json"] = serialize(book);
    for (const row of characters) files["character-" + row.id + ".json"] = serialize(row);
    for (const row of plotPoints) files["plot-" + row.id + ".json"] = serialize(row);
    for (const row of worldElements) files["world-" + row.id + ".json"] = serialize(row);
  }
  return files;
}
function makeLabel(file: string | null | undefined) {
  if (!file) return "Draft";
  const data = JSON.parse(file);
  return data.title || data.name || "Draft";
}
export type Credit = { origin: DraftOrigin; credits?: FieldCredits };
type Mode = {
  origin?: DraftOrigin;
  credits?: FieldCredits;
  fileCredits?: Record<string, FieldCredits>;
  chapterId?: string;
  label?: string;
  expected?: number;
  restoredFrom?: number;
};
async function record(
  tx: Transaction,
  bookId: string,
  before: DraftFiles,
  after: DraftFiles,
  mode: Mode,
) {
  const changes: DraftFiles = {};
  for (const key of new Set([...Object.keys(before), ...Object.keys(after)])) {
    if (before[key] !== after[key]) changes[key] = after[key] ?? null;
  }
  if (mode.origin === "checkpoint") {
    const name = mode.chapterId ? chapterPath(mode.chapterId) : "book.json";
    if (!after[name]) throw new ApiError(404, "Unknown chapter");
    // A named project checkpoint is browsable down to every chapter and
    // character. Git reuses unchanged blob objects from the previous tree.
    Object.assign(changes, after);
  }
  const paths = Object.keys(changes);
  if (!paths.length) return;
  const name = paths.includes("book.json") ? "book.json" : paths[0];
  const label = (mode.label || makeLabel(after[name] ?? before[name]))
    .replace(/[\r\n\0]/g, " ")
    .slice(0, 160);
  let origin = mode.origin ?? "manual";
  let credits: FieldCredits | undefined;
  if (mode.credits && paths.length === 1 && after[name]) {
    // Ignore unchanged suggestions and fields that never reached the database.
    const old = JSON.parse(before[name] || "{}");
    const next = JSON.parse(after[name]);
    const fields = creditableFields.filter(
      (key) => JSON.stringify(old[key] ?? null) !== JSON.stringify(next[key] ?? null),
    );
    credits = Object.fromEntries(fields.map((key) => [key, mode.credits?.[key] ?? "manual"]));
    const actors = new Set(Object.values(credits));
    origin = actors.size > 1 ? "mixed" : (Object.values(credits)[0] ?? "manual");
  }
  // Bulk reviews can credit each accepted file independently in the same commit.
  const fileCredits =
    mode.fileCredits &&
    Object.fromEntries(
      paths.filter((path) => mode.fileCredits?.[path]).map((path) => [path, mode.fileCredits![path]]),
    );
  const packed =
    credits || fileCredits || mode.restoredFrom
      ? { files: changes, credits, fileCredits, restoredFrom: mode.restoredFrom }
      : changes;
  await tx.draftRevision.create({
    data: {
      bookId,
      origin,
      label,
      paths: JSON.stringify(paths),
      changes: new Uint8Array(gzipSync(JSON.stringify(packed), { level: 3 })),
    },
  });
}

export function originOf(request: Request): DraftOrigin {
  const origin = request.headers.get("X-Draft-Origin");
  return origin === "ai" || origin === "mixed" || origin === "restore" ? origin : "manual";
}

export function creditOf(request: Request): Credit {
  const origin = originOf(request);
  const raw = request.headers.get("X-Draft-Fields");
  if (!raw || origin !== "mixed") return { origin };
  if (raw.length > 1024) throw new ApiError(400, "Invalid field origins");
  let credits: FieldCredits;
  try {
    credits = JSON.parse(raw);
  } catch {
    throw new ApiError(400, "Invalid field origins");
  }
  if (
    !credits ||
    typeof credits !== "object" ||
    Array.isArray(credits) ||
    Object.entries(credits).some(
      ([field, actor]) => !creditableFields.includes(field) || (actor !== "ai" && actor !== "mixed"),
    )
  )
    throw new ApiError(400, "Invalid field origins");
  return { origin, credits };
}

// A new project and its first version must succeed or fail together.
export async function createProject<T extends { id: string }>(
  credit: DraftOrigin | Credit,
  write: (tx: Transaction) => Promise<T>,
) {
  await ensureStudioTables();
  const book = await prisma.$transaction(
    async (tx) => {
      const result = await write(tx);
      await record(
        tx,
        result.id,
        {},
        await snapshot(tx, result.id),
        typeof credit === "string" ? { origin: credit } : credit,
      );
      return result;
    },
    { timeout: 30000 },
  );
  await publishDrafts(book.id);
  return book;
}

export async function initializeJournal(bookId: string, origin: DraftOrigin = "baseline") {
  await ensureStudioTables();
  if (!(await prisma.draftRevision.findFirst({ where: { bookId }, select: { seq: true } }))) {
    await prisma.$transaction(async (tx) => {
      // Acquire a write lock without changing the project's visible date.
      await tx.$executeRaw`UPDATE "books" SET "updatedAt"="updatedAt" WHERE "id"=${bookId}`;
      if (!(await tx.draftRevision.findFirst({ where: { bookId }, select: { seq: true } }))) {
        await record(tx, bookId, {}, await snapshot(tx, bookId), { origin });
      }
    });
  }
  return publishDrafts(bookId);
}

// The version check, manuscript mutation and compressed journal entry are one
// SQLite transaction. A concurrent failed save can never leave a phantom commit.
export async function editBook<T>(
  bookId: string,
  write: (tx: Transaction) => Promise<T>,
  mode: Mode = {},
) {
  await ensureStudioTables();
  const result = await prisma.$transaction(
    async (tx) => {
      await tx.book.update({
        where: { id: bookId },
        data: { updatedAt: new Date() },
        select: { id: true },
      });
      const head = await tx.draftRevision.findFirst({
        where: { bookId },
        orderBy: { seq: "desc" },
        select: { seq: true },
      });
      if (mode.expected !== undefined && mode.expected !== head?.seq)
        throw new ApiError(409, "Book has changed");
      if (!head) await record(tx, bookId, {}, await snapshot(tx, bookId), { origin: "baseline" });
      const before = await snapshot(tx, bookId, mode.chapterId);
      const result = await write(tx);
      await record(tx, bookId, before, await snapshot(tx, bookId, mode.chapterId), mode);
      return result;
    },
    { timeout: 15000 },
  );
  await publishDrafts(bookId);
  return result;
}

export async function fileAt(bookId: string, seq: number, path: string) {
  const row = await prisma.draftRevision.findFirst({
    where: { bookId, seq: { lte: seq }, paths: { contains: JSON.stringify(path) } },
    orderBy: { seq: "desc" },
    select: { changes: true },
  });
  const value = row && unpack(row.changes)[path];
  return value ? JSON.parse(value) : null;
}
// Find the newest revision containing each path first. A restore after
// thousands of autosaves must not decompress every old manuscript.
async function filesAt(bookId: string, seq: number, paths?: Set<string>) {
  const result: DraftFiles = {};
  const positions = new Map<string, number>();
  let cursor = seq;
  for (;;) {
    const entries = await prisma.draftRevision.findMany({
      where: { bookId, seq: { lte: cursor } },
      orderBy: { seq: "desc" },
      take: 256,
      select: { seq: true, paths: true },
    });
    for (const entry of entries) {
      for (const key of JSON.parse(entry.paths)) {
        if ((!paths || paths.has(key)) && !positions.has(key)) positions.set(key, entry.seq);
      }
      cursor = entry.seq - 1;
    }
    if (entries.length < 256 || positions.size === paths?.size) break;
  }
  const versions = [...new Set(positions.values())];
  for (let i = 0; i < versions.length; i += 40) {
    const rows = await prisma.draftRevision.findMany({
      where: { bookId, seq: { in: versions.slice(i, i + 40) } },
      select: { seq: true, changes: true },
    });
    for (const row of rows) {
      const files = unpack(row.changes);
      for (const [key, value] of Object.entries(files))
        if (positions.get(key) === row.seq) result[key] = value;
    }
  }
  return result;
}

export async function referenceLabels(
  bookId: string,
  seq: number,
  doc: Record<string, unknown> | null,
) {
  const paths = new Set<string>();
  if (doc)
    for (const key of [
      "characters",
      "relationsFrom",
      "chapterCharacters",
      "chapterPlotPoints",
      "terms",
    ]) {
      const links = doc[key];
      if (!Array.isArray(links)) continue;
      for (const link of links) {
        if (key === "terms" && /^(?:character|world)-[\w-]+$/.test(link.target))
          paths.add(link.target + ".json");
        if (link.plotPointId) paths.add("plot-" + link.plotPointId + ".json");
        if (link.characterId || link.relatedCharacterId)
          paths.add("character-" + (link.characterId || link.relatedCharacterId) + ".json");
      }
    }
  const labels: Record<string, string> = {};
  if (!paths.size) return labels;
  for (const file of Object.values(await filesAt(bookId, seq, paths))) {
    if (!file) continue;
    const data = JSON.parse(file);
    labels[data.id] = data.title || data.name;
  }
  return labels;
}

async function createChapter(tx: Transaction, bookId: string, chapter: Chapter, version: Date) {
  const { chapterCharacters, chapterPlotPoints, imagePlaceholders, ...fields } = chapter;
  await tx.chapter.create({
    data: {
      ...fields,
      bookId,
      updatedAt: version,
      chapterCharacters: { create: chapterCharacters },
      chapterPlotPoints: { create: chapterPlotPoints },
      imagePlaceholders: { create: imagePlaceholders },
    },
  });
}
export async function restoreDraft(bookId: string, seq: number, expected: number, chapterId?: string) {
  const selected = await prisma.draftRevision.findUniqueOrThrow({
    where: { seq, bookId },
    select: { label: true, oid: true },
  });
  const label = (selected.oid?.slice(0, 7) ?? "#" + seq) + " · " + selected.label;
  if (chapterId) {
    const chapter: Chapter | null = await fileAt(bookId, seq, chapterPath(chapterId));
    if (!chapter || chapter.id !== chapterId) throw new ApiError(404, "Missing chapter");
    return editBook(
      bookId,
      async (tx) => {
        const current = await tx.chapter.findUnique({
          where: { id: chapterId, bookId },
          select: { orderIndex: true, updatedAt: true },
        });
        const orderIndex = current?.orderIndex ?? (await tx.chapter.count({ where: { bookId } }));
        if (current) await tx.chapter.delete({ where: { id: chapterId, bookId } });
        const version = new Date(Math.max(Date.now(), (current?.updatedAt.getTime() ?? 0) + 1));
        // Restoring one chapter must not resurrect removed cast members or
        // events. A whole-book restore can rebuild the complete relation graph.
        const characters = new Set(
          (
            await tx.character.findMany({
              where: { bookId, id: { in: chapter.chapterCharacters.map((link) => link.characterId) } },
              select: { id: true },
            })
          ).map((row) => row.id),
        );
        const plot = new Set(
          (
            await tx.plotPoint.findMany({
              where: { bookId, id: { in: chapter.chapterPlotPoints.map((link) => link.plotPointId) } },
              select: { id: true },
            })
          ).map((row) => row.id),
        );
        await createChapter(
          tx,
          bookId,
          {
            ...chapter,
            orderIndex,
            chapterCharacters: chapter.chapterCharacters.filter((link) =>
              characters.has(link.characterId),
            ),
            chapterPlotPoints: chapter.chapterPlotPoints.filter((link) => plot.has(link.plotPointId)),
          },
          version,
        );
        return { success: true };
      },
      { origin: "restore", chapterId, label, expected, restoredFrom: seq },
    );
  }
  const files = await filesAt(bookId, seq);
  return editBook(
    bookId,
    (tx) => applyProjectFiles(tx, bookId, files),
    { origin: "restore", label, expected, restoredFrom: seq },
  );
}

// Only call with journal data or files validated and re-keyed by the transfer reader.
export async function applyProjectFiles(tx: Transaction, bookId: string, files: DraftFiles) {
  if (!files["book.json"]) throw new ApiError(409, "Incomplete version");
  const book: Omit<Project, "characters" | "plotPoints" | "worldElements"> = JSON.parse(
    files["book.json"],
  );
  const rows = <T>(kind: string): T[] =>
    Object.entries(files).flatMap(([key, data]) =>
      data && key.startsWith(kind + "-") ? [JSON.parse(data)] : [],
    );
  const characters = rows<Project["characters"][number]>("character");
  const plot = rows<Project["plotPoints"][number]>("plot");
  const worlds = rows<Project["worldElements"][number]>("world");
  const restored = rows<Chapter>("chapter");
  // Rebuild only this book's linked manuscript rows. IDs are retained and
  // every chapter gets a fresh write version so a stale tab cannot overwrite it.
  const last = await tx.chapter.aggregate({ where: { bookId }, _max: { updatedAt: true } });
  const version = new Date(Math.max(Date.now(), (last._max.updatedAt?.getTime() ?? 0) + 1));
  await tx.chapter.deleteMany({ where: { bookId } });
  await tx.plotPoint.deleteMany({ where: { bookId } });
  await tx.character.deleteMany({ where: { bookId } });
  await tx.worldElement.deleteMany({ where: { bookId } });
  const { terms = [], ...metadata } = book;
  await tx.book.update({ where: { id: bookId }, data: metadata });
  await replaceTerms(tx, bookId, terms);
  if (characters.length)
    await tx.character.createMany({
      data: characters.map(({ relationsFrom, voiceProfile, ...fields }) => ({ ...fields, bookId })),
    });
  const voices = characters.flatMap((c) =>
    c.voiceProfile ? [{ ...c.voiceProfile, characterId: c.id }] : [],
  );
  if (voices.length) await tx.characterVoice.createMany({ data: voices });
  const links = characters.flatMap((c) =>
    c.relationsFrom.map((link) => ({ ...link, characterId: c.id })),
  );
  if (links.length) await tx.characterRelation.createMany({ data: links });
  if (worlds.length)
    await tx.worldElement.createMany({ data: worlds.map((row) => ({ ...row, bookId })) });
  for (const { characters, ...fields } of plot)
    await tx.plotPoint.create({ data: { ...fields, bookId, characters: { create: characters } } });
  for (const chapter of restored) await createChapter(tx, bookId, chapter, version);
  return { success: true };
}

export async function nameImportedCopy(tx: Transaction, bookId: string, title: string) {
  const before = await snapshot(tx, bookId);
  await tx.book.update({ where: { id: bookId }, data: { title } });
  await record(tx, bookId, before, await snapshot(tx, bookId), { origin: "import" });
}

// Apply selected properties from one journal blob. Neither the file contents
// nor any value to be written is accepted from the client. A deleted entry
// can only be recreated in full and with its original id.
export async function restoreEntry(
  bookId: string,
  seq: number,
  expected: number,
  file: string,
  fields: string[],
) {
  const valid = entryFields(file);
  const keys = new Set(fields);
  if (!valid.length || !keys.size || fields.some((key) => !valid.includes(key)))
    throw new ApiError(400, "Invalid property selection");
  const source = await prisma.draftRevision.findUniqueOrThrow({
    where: { bookId, seq },
    select: { oid: true, changes: true },
  });
  const raw = unpack(source.changes)[file];
  if (!raw) throw new ApiError(404, "Missing entry");
  const value = JSON.parse(raw);
  if (fields.some((key) => !Object.hasOwn(value, key)))
    throw new ApiError(400, "Unknown property in version");
  const all = keys.size === valid.length;
  const label = (source.oid?.slice(0, 7) ?? "#" + seq) + " · " + makeLabel(raw);
  function chosen<T extends object>(row: T): Partial<T> {
    return Object.fromEntries(Object.entries(row).filter(([key]) => keys.has(key))) as Partial<T>;
  }
  return editBook(
    bookId,
    async (tx) => {
      if (file === "book.json") {
        const row: Omit<Project, "plotPoints" | "worldElements" | "characters"> = value;
        const { terms, ...metadata } = chosen(row);
        if (terms) await replaceTerms(tx, bookId, terms);
        if (Object.keys(metadata).length)
          await tx.book.update({ where: { id: bookId }, data: metadata });
        return { success: true };
      }
      const id = file.slice(file.indexOf("-") + 1, -5);
      if (id !== value.id) throw new ApiError(409, "Inconsistent entry");
      const where = { id, bookId };
      const byId = { where, select: { id: true } };
      const existing = file.startsWith("character-")
        ? await tx.character.findUnique(byId)
        : file.startsWith("plot-")
          ? await tx.plotPoint.findUnique(byId)
          : await tx.worldElement.findUnique(byId);
      if (!existing && !all) throw new ApiError(409, "Deleted entries require all fields");

      // Keep unrelated links and chapter positions. A single restore may not
      // recreate cast members which have since been removed from the book.
      async function availableCharacters(ids: string[]) {
        const rows = await tx.character.findMany({
          where: { bookId, id: { in: ids } },
          select: { id: true },
        });
        return new Set(rows.map((item) => item.id));
      }
      if (file.startsWith("character-")) {
        const { relationsFrom, voiceProfile, ...row }: Project["characters"][number] = value;
        if (existing) await tx.character.update({ where, data: chosen(row) });
        else await tx.character.create({ data: { ...row, bookId } });
        if (keys.has("voiceProfile")) {
          await tx.characterVoice.deleteMany({ where: { characterId: id } });
          if (voiceProfile)
            await tx.characterVoice.create({ data: { ...voiceProfile, characterId: id } });
        }
        if (keys.has("relationsFrom")) {
          const available = await availableCharacters(relationsFrom.map((v) => v.relatedCharacterId));
          const links = relationsFrom.filter(
            (v) => available.has(v.relatedCharacterId) && v.relatedCharacterId !== id,
          );
          await tx.characterRelation.deleteMany({ where: { characterId: id } });
          if (links.length)
            await tx.characterRelation.createMany({
              data: links.map((v) => ({ ...v, characterId: id })),
            });
        }
      } else if (file.startsWith("plot-")) {
        const { characters, ...row }: Project["plotPoints"][number] = value;
        if (existing) await tx.plotPoint.update({ where, data: chosen(row) });
        else {
          const last = await tx.plotPoint.aggregate({ where: { bookId }, _max: { orderIndex: true } });
          await tx.plotPoint.create({
            data: { ...row, bookId, orderIndex: (last._max.orderIndex ?? -1) + 1 },
          });
        }
        if (keys.has("characters")) {
          const available = await availableCharacters(characters.map((v) => v.characterId));
          const links = characters.filter((v) => available.has(v.characterId));
          await tx.plotCharacter.deleteMany({ where: { plotPointId: id } });
          if (links.length)
            await tx.plotCharacter.createMany({ data: links.map((v) => ({ ...v, plotPointId: id })) });
        }
      } else {
        const row: Project["worldElements"][number] = value;
        if (existing) await tx.worldElement.update({ where, data: chosen(row) });
        else await tx.worldElement.create({ data: { ...row, bookId } });
      }
      return { success: true };
    },
    { origin: "restore", label, expected, restoredFrom: seq },
  );
}

export async function replaceTerms(tx: Transaction, bookId: string, terms: Project["terms"]) {
  await tx.bookTerm.deleteMany({ where: { bookId } });
  if (terms.length)
    await tx.bookTerm.createMany({
      data: terms.map(({ term, spoken, target }) => ({ term, spoken, target, bookId })),
    });
}
