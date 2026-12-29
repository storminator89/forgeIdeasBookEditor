import prisma from "@bucherstellung/db";

// Desktop installs keep the SQLite file across app upgrades. Only add the
// new tables, never replace an existing database or run a CLI in Electron.
async function installStudioTables() {
  await prisma.$executeRaw`CREATE TABLE IF NOT EXISTS "draft_revisions" (
    "seq" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "bookId" TEXT NOT NULL, "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "origin" TEXT NOT NULL, "label" TEXT NOT NULL, "paths" TEXT NOT NULL,
    "changes" BLOB NOT NULL, "oid" TEXT,
    CONSTRAINT "draft_revisions_bookId_fkey" FOREIGN KEY ("bookId") REFERENCES "books" ("id") ON DELETE CASCADE ON UPDATE CASCADE
  )`;
  await prisma.$executeRaw`CREATE INDEX IF NOT EXISTS "draft_revisions_bookId_seq_idx" ON "draft_revisions" ("bookId", "seq")`;
  await prisma.$executeRaw`CREATE TABLE IF NOT EXISTS "character_voices" (
    "characterId" TEXT NOT NULL PRIMARY KEY, "voice" TEXT NOT NULL,
    "speed" REAL NOT NULL, "instructions" TEXT NOT NULL,
    CONSTRAINT "character_voices_characterId_fkey" FOREIGN KEY ("characterId") REFERENCES "characters" ("id") ON DELETE CASCADE ON UPDATE CASCADE
  )`;
  await prisma.$executeRaw`CREATE TABLE IF NOT EXISTS "book_terms" (
    "bookId" TEXT NOT NULL, "term" TEXT NOT NULL, "spoken" TEXT NOT NULL DEFAULT '',
    "target" TEXT NOT NULL DEFAULT '', PRIMARY KEY ("bookId","term"),
    CONSTRAINT "book_terms_bookId_fkey" FOREIGN KEY ("bookId") REFERENCES "books" ("id") ON DELETE CASCADE ON UPDATE CASCADE
  )`;
  await prisma.$executeRaw`CREATE TABLE IF NOT EXISTS "studio_assets" (
    "id" TEXT NOT NULL PRIMARY KEY, "bookId" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, "kind" TEXT NOT NULL,
    "model" TEXT NOT NULL, "title" TEXT NOT NULL, "url" TEXT NOT NULL, "voice" TEXT, "source" TEXT,
    CONSTRAINT "studio_assets_bookId_fkey" FOREIGN KEY ("bookId") REFERENCES "books" ("id") ON DELETE CASCADE ON UPDATE CASCADE
  )`;
  await prisma.$executeRaw`CREATE INDEX IF NOT EXISTS "studio_assets_bookId_createdAt_idx" ON "studio_assets" ("bookId", "createdAt")`;
}

let installing: Promise<void> | undefined;
export function ensureStudioTables() {
  return (installing ??= installStudioTables().catch((error) => {
    installing = undefined;
    throw error;
  }));
}

export const voiceFields = { select: { voice: true, speed: true, instructions: true } } as const;

export const termFields = {
  select: { term: true, spoken: true, target: true },
  orderBy: { term: "asc" },
} as const;
