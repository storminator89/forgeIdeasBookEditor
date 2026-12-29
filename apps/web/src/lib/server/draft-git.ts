import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { gunzipSync } from "node:zlib";
import {
  init,
  packObjects,
  readCommit,
  readTree,
  writeBlob,
  writeCommit,
  writeRef,
  writeTree,
  type TreeEntry,
} from "isomorphic-git";
import prisma from "@bucherstellung/db";
import type { DraftOrigin, FieldCredits } from "../draft-history";
import { manuscriptText } from "../text-statistics";
import { ApiError } from "./api";

export type DraftFiles = Record<string, string | null>;
export function unpackRevision(data: Uint8Array): {
  files: DraftFiles;
  credits?: FieldCredits;
  fileCredits?: Record<string, FieldCredits>;
  restoredFrom?: number;
} {
  const entry = JSON.parse(gunzipSync(data).toString("utf8"));
  return entry.files ? entry : { files: entry };
}
export const unpack = (data: Uint8Array) => unpackRevision(data).files;

function repository(bookId: string) {
  if (!/^[a-zA-Z0-9_-]+$/.test(bookId)) throw new ApiError(400, "Invalid book");
  const url = process.env.DATABASE_URL ?? "";
  const db = url.startsWith("file://") ? fileURLToPath(url) : url.slice(5).split("?")[0];
  const base = db && url.startsWith("file:") ? db + ".studio" : ".forge-studio";
  return { fs, gitdir: path.resolve(base, bookId + ".git") };
}

const authors: Record<DraftOrigin, string> = {
  manual: "Author",
  ai: "Forge AI",
  mixed: "Author + Forge AI",
  checkpoint: "Author",
  restore: "Author",
  baseline: "Forge Studio",
  import: "Import",
  sample: "Forge Studio",
};

// The database journal is authoritative. Git is deterministic and rebuildable,
// including after moving a standalone database to another device. No shell,
// hooks, global Git config, user identity or network services are required.
async function publish(bookId: string) {
  const repo = repository(bookId);
  await fs.promises.mkdir(/* turbopackIgnore: true */ repo.gitdir, { recursive: true, mode: 0o700 });
  await init({ ...repo, bare: true, defaultBranch: "main", noHooks: true });
  let head = await prisma.draftRevision.findFirst({
    where: { bookId, oid: { not: null } },
    orderBy: { seq: "desc" },
    select: { seq: true, oid: true },
  });
  let tree: TreeEntry[] = [];
  if (head?.oid) {
    try {
      tree = (await readTree({ ...repo, oid: head.oid })).tree;
    } catch {
      head = null;
    }
  }
  let parent = head?.oid ?? "";
  let cursor = head?.seq ?? 0;
  const index = new Map(tree.map((entry) => [entry.path, entry]));
  while (true) {
    const rows = await prisma.draftRevision.findMany({
      where: { bookId, seq: { gt: cursor } },
      orderBy: { seq: "asc" },
      take: 24,
    });
    for (const row of rows) {
      const { files, credits, fileCredits, restoredFrom } = unpackRevision(row.changes);
      const trailers =
        (restoredFrom ? "Forge-Restored-From: " + restoredFrom + "\n" : "") +
        Object.entries(credits ?? {})
          .map(([field, origin]) => "Forge-Field: " + field + " " + origin + "\n")
          .join("") +
        Object.entries(fileCredits ?? {})
          .flatMap(([file, entries]) =>
            Object.entries(entries).map(
              ([field, origin]) => "Forge-File-Field: " + file + " " + field + " " + origin + "\n",
            ),
          )
          .join("");
      // Keep a readable companion for line-based Git diffs. The exact editor
      // document, formatting and references are authoritative in the JSON file.
      for (const [name, value] of Object.entries(files)) {
        if (!name.startsWith("chapter-") || !name.endsWith(".json")) continue;
        const chapter = value ? JSON.parse(value) : null;
        files[name.replace(/\.json$/, ".txt")] = chapter
          ? [chapter.title, "", manuscriptText(chapter.content), ""].join("\n")
          : null;
      }
      for (const [name, contents] of Object.entries(files)) {
        if (contents === null) {
          index.delete(name);
          continue;
        }
        const oid = await writeBlob({ ...repo, blob: Buffer.from(contents) });
        index.set(name, { path: name, mode: "100644", type: "blob", oid });
      }
      const tree = await writeTree({ ...repo, tree: [...index.values()] });
      const author = {
        name: authors[row.origin as DraftOrigin] ?? "Author",
        email: row.origin + "@forge.local",
        timestamp: Math.floor(row.createdAt.getTime() / 1000),
        timezoneOffset: 0,
      };
      const oid = await writeCommit({
        ...repo,
        commit: {
          tree,
          parent: parent ? [parent] : [],
          author,
          committer: author,
          message:
            "[" + row.origin + "] " + row.label + "\n\nForge-Revision: " + row.seq + "\n" + trailers,
        },
      });
      if (!row.oid)
        await prisma.draftRevision.update({ where: { seq: row.seq, bookId }, data: { oid } });
      else if (oid !== row.oid) throw new Error("Cannot replay draft history");
      parent = oid;
      cursor = row.seq;
    }
    if (rows.length < 24) break;
  }
  if (parent) await writeRef({ ...repo, ref: "refs/heads/main", value: parent, force: true });
  return parent;
}

const shared = globalThis as typeof globalThis & { draftLocks?: Map<string, Promise<unknown>> };
const locks = (shared.draftLocks ??= new Map());
async function serialized<T>(bookId: string, run: () => Promise<T>) {
  const pending = (locks.get(bookId) ?? Promise.resolve()).catch(() => {}).then(run);
  locks.set(bookId, pending);
  try {
    return await pending;
  } finally {
    if (locks.get(bookId) === pending) locks.delete(bookId);
  }
}

export async function publishDrafts(bookId: string) {
  try {
    await serialized(bookId, () => publish(bookId));
    return true;
  } catch (error) {
    // A locked drive must not turn a committed manuscript write into a failed
    // save. Opening history or the next change retries the same journal rows.
    console.warn("Local Git sync pending", error instanceof Error ? error.name : "Unknown");
    return false;
  }
}

export function forgetRepository(bookId: string) {
  return serialized(bookId, async () => {
    const { gitdir } = repository(bookId);
    await fs.promises.rm(/* turbopackIgnore: true */ gitdir, { recursive: true, force: true });
  });
}

export function exportBundle(bookId: string) {
  return serialized(bookId, async () => {
    const repo = repository(bookId);
    const head = await publish(bookId);
    if (!head) throw new ApiError(404, "No history");
    const objects = new Set<string>();
    let cursor: string | undefined = head;
    // Export only the ancestors of main, never loose or unrelated objects.
    while (cursor && !objects.has(cursor)) {
      objects.add(cursor);
      const { commit } = await readCommit({ ...repo, oid: cursor });
      if (!objects.has(commit.tree)) {
        objects.add(commit.tree);
        const { tree } = await readTree({ ...repo, oid: commit.tree });
        for (const entry of tree) objects.add(entry.oid);
      }
      cursor = commit.parent[0];
    }
    const { packfile } = await packObjects({ ...repo, oids: [...objects] });
    if (!packfile) throw new ApiError(500, "Bundle unavailable");
    const header = "# v2 git bundle\n" + head + " refs/heads/main\n" + head + " HEAD\n\n";
    return new Response(Buffer.concat([Buffer.from(header), packfile]), {
      headers: {
        "Content-Type": "application/octet-stream",
        "Content-Disposition": 'attachment; filename="forge-' + bookId + '.bundle"',
        "Cache-Control": "no-store",
      },
    });
  });
}
