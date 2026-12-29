import { createHash } from "node:crypto";
import { mkdir, open, unlink } from "node:fs/promises";
import path from "node:path";
import { gzipSync } from "node:zlib";
import { Unzip } from "fflate";
import prisma from "@bucherstellung/db";
import { JOURNAL_LIMIT, MAX_RESOURCES, PROJECT_LIMIT, resourceName } from "../project-files";
import { ApiError } from "./api";
import { publishDrafts } from "./draft-git";
import { applyProjectFiles, nameImportedCopy } from "./draft-journal";
import { prepareManifest, invalid, type ImportedProject } from "./project-manifest";
import { ensureStudioTables } from "./studio-schema";
import { imageExtension, uploadsDir } from "./uploads";

function recognize(name: string, header: Buffer) {
  if (name.endsWith(".mp3"))
    return header.toString("ascii", 0, 3) === "ID3" || (header[0] === 255 && (header[1] & 224) === 224);
  if (name.endsWith(".wav"))
    return header.toString("ascii", 0, 4) === "RIFF" && header.toString("ascii", 8, 12) === "WAVE";
  return imageExtension(header) === path.extname(name);
}

async function unpackArchive(request: Request, stored: string[]) {
  const size = Number(request.headers.get("content-length"));
  if (size > PROJECT_LIMIT) throw new ApiError(413, "Project exceeds the transfer limit");
  if (!request.body) invalid();
  const reader = request.body.getReader();
  const pending: { name: string; bytes: Uint8Array; final: boolean }[] = [];
  // STORE entries have a known size. No general extractor, disk paths from
  // the ZIP, compressed ZIP streams, symlinks or nested archives are allowed.
  let count = 0,
    total = 0;
  const unzip = new Unzip((file) => {
    const limit =
      file.name === "project.json"
        ? JOURNAL_LIMIT
        : file.name === "SHA256SUMS"
          ? 180000
          : PROJECT_LIMIT;
    if (
      file.compression !== 0 ||
      !file.size ||
      file.size !== file.originalSize ||
      file.size > limit ||
      file.name.length > 100 ||
      ++count > MAX_RESOURCES + 2
    )
      invalid();
    file.ondata = (err, bytes, final) => {
      if (err) invalid();
      pending.push({ name: file.name, bytes, final });
    };
    file.start();
  });
  let project: ImportedProject | undefined;
  const wanted = new Map<string, string>();
  let file: Awaited<ReturnType<typeof open>> | undefined;
  let header = Buffer.alloc(0);
  let hash = createHash("sha256");
  let sums = "";
  let done = false;
  let tail = Buffer.alloc(0);
  const fragments: Buffer[] = [];
  try {
    for (;;) {
      const packet = await reader.read();
      if (packet.done) break;
      total += packet.value.byteLength;
      if (total > PROJECT_LIMIT) throw new ApiError(413, "Project exceeds the transfer limit");
      tail = Buffer.concat([tail, packet.value.subarray(-22)]).subarray(-22);
      for (let offset = 0; offset < packet.value.length; offset += 65536) {
        unzip.push(packet.value.subarray(offset, offset + 65536));
        for (const { name, bytes, final } of pending) {
          if (done || (!project && name !== "project.json")) invalid();
          if (name === "project.json" || name === "SHA256SUMS") {
            if (name === "project.json" && project) invalid();
            fragments.push(Buffer.from(bytes));
            if (final) {
              const data = Buffer.concat(fragments.splice(0));
              if (name === "SHA256SUMS") {
                if (wanted.size || !sums || data.toString("utf8") !== sums) invalid();
                done = true;
                continue;
              }
              project = prepareManifest(data);
              for (const [url, fresh] of project.resources) wanted.set(resourceName(url), fresh);
              if (wanted.size !== project.resources.size) invalid();
              if (wanted.size)
                await mkdir(/* turbopackIgnore: true */ uploadsDir(), { recursive: true });
            }
          } else {
            const dest = wanted.get(name);
            if (!dest) invalid();
            if (!file) {
              // Only server-generated UUIDs can reach the filesystem.
              const target = path.join(uploadsDir(), path.basename(dest));
              file = await open(/* turbopackIgnore: true */ target, "wx", 0o600);
              stored.push(target);
              header = Buffer.alloc(0);
            }
            if (header.length < 16)
              header = Buffer.concat([header, bytes.subarray(0, 16 - header.length)]);
            await file.writeFile(bytes);
            if (final) {
              if (!recognize(name, header)) invalid();
              await file.close();
              file = undefined;
              wanted.delete(name);
            }
          }
          if (name !== "SHA256SUMS") {
            hash.update(bytes);
            if (final) {
              sums += hash.digest("hex") + "  " + name + "\n";
              hash = createHash("sha256");
            }
          }
        }
        pending.length = 0;
      }
    }
    unzip.push(new Uint8Array(), true);
    if (
      !project ||
      !done ||
      file ||
      tail.length !== 22 ||
      tail.readUInt32LE(0) !== 0x06054b50 ||
      tail.readUInt16LE(10) !== count ||
      tail.readUInt32LE(12) + tail.readUInt32LE(16) !== total - 22
    )
      invalid();
    return project;
  } catch (error) {
    await reader.cancel().catch(() => {});
    if (
      error instanceof ApiError ||
      (error instanceof Error && "code" in error && typeof error.code === "string")
    )
      throw error;
    invalid();
  } finally {
    await file?.close().catch(() => {});
    reader.releaseLock();
  }
}

export async function importProject(request: Request) {
  const stored: string[] = [];
  const en = new URL(request.url).searchParams.get("lang") === "en";
  try {
    const project = await unpackArchive(request, stored);
    await ensureStudioTables();
    const result = await prisma.$transaction(
      async (tx) => {
        const book = await tx.book.create({
          data: { title: project.title, aiSettings: { create: {} } },
          select: { id: true },
        });
        const bookId = book.id;
        const versions = new Map<number, number>();
        for (const row of project.revisions) {
          const changes =
            row.changesZip ??
            new Uint8Array(
              gzipSync(
                JSON.stringify({
                  ...row.delta,
                  restoredFrom: versions.get(row.restoredFrom!),
                }),
                { level: 3 },
              ),
            );
          const restored = await tx.draftRevision.create({
            data: {
              bookId,
              origin: row.origin,
              label: row.label,
              createdAt: row.createdAt,
              paths: row.paths,
              changes,
            },
            select: { seq: true },
          });
          versions.set(row.seq, restored.seq);
        }
        await applyProjectFiles(tx, bookId, project.latest);
        if (project.assets.length)
          await tx.studioAsset.createMany({
            data: project.assets.map((asset) => ({ ...asset, bookId })),
          });
        await nameImportedCopy(tx, bookId, project.title + (en ? " (copy)" : " (Kopie)"));
        if (request.signal.aborted) throw new ApiError(408, "Import interrupted");
        return {
          book,
          chaptersImported: await tx.chapter.count({ where: { bookId } }),
          versionsImported: versions.size,
          mediaImported: stored.length,
          excluded: project.excluded,
        };
      },
      { timeout: 60000 },
    );
    await publishDrafts(result.book.id);
    return result;
  } catch (error) {
    for (const target of stored) await unlink(/* turbopackIgnore: true */ target).catch(() => {});
    throw error;
  }
}
