import { randomUUID } from "node:crypto";
import { gzipSync, gunzipSync } from "node:zlib";
import { z } from "zod";
import sanitizeHtml from "sanitize-html";
import { creditableFields, draftOrigins } from "../draft-history";
import {
  HISTORY_LIMIT,
  MAX_RESOURCES,
  MAX_VERSIONS,
  mediaPath,
  REVISION_LIMIT,
} from "../project-files";
import { getTextStatistics } from "../text-statistics";
import { ApiError } from "./api";
import { characterInput } from "./book-input";
import type { DraftFiles } from "./draft-git";

// A transfer is untrusted even when made on another installation of Forge.
// Each historic version must be safe to restore into Prisma, including rows
// deleted years before the current version. Never accept nested write objects.
const id = z.string().regex(/^[a-zA-Z0-9_-]{1,128}$/);
const pathPattern = /^(?:book|(?:chapter|character|plot|world)-[a-zA-Z0-9_-]{1,128})\.json$/;
const filePath = z.string().regex(pathPattern);
const text = z.string();
const optional = text.nullable();
const date = z.iso
  .datetime()
  .refine((value) => +new Date(value) >= 0 && +new Date(value) < Date.UTC(2100, 0, 1));
const seq = z.number().int().positive();
const item = { id, createdAt: date };
const orderIndex = z.int32();
const terms = z
  .array(
    z.strictObject({
      term: text,
      spoken: text,
      target: z.string().regex(/^(?:(?:character|world)-[a-zA-Z0-9_-]{1,128})?$/),
    }),
  )
  .max(200);
const book = z.strictObject({
  title: text,
  author: optional,
  description: optional,
  genre: optional,
  targetAudience: optional,
  writingStyle: optional,
  language: text,
  coverUrl: optional,
  hideCoverText: z.boolean(),
  terms: terms.default([]),
});
const character = z.strictObject({
  ...item,
  name: text,
  role: text,
  description: optional,
  backstory: optional,
  personality: optional,
  appearance: optional,
  motivation: optional,
  arc: optional,
  notes: optional,
  imageUrl: optional,
  voiceProfile: characterInput.shape.voiceProfile,
  relationsFrom: z.array(
    z.strictObject({
      relatedCharacterId: id,
      relationType: text,
      description: optional,
      createdAt: date,
    }),
  ),
});
const world = z.strictObject({
  ...item,
  name: text,
  type: text,
  description: optional,
  imageUrl: optional,
});
const plot = z.strictObject({
  ...item,
  title: text,
  type: text,
  description: optional,
  orderIndex,
  characters: z.array(z.strictObject({ characterId: id, role: text })),
});
const chapter = z.strictObject({
  ...item,
  title: text,
  content: text,
  summary: optional,
  notes: optional,
  status: text,
  wordCount: z.int32(),
  orderIndex,
  chapterCharacters: z.array(z.strictObject({ characterId: id, prominence: text })),
  chapterPlotPoints: z.array(z.strictObject({ plotPointId: id })),
  imagePlaceholders: z.array(
    z.strictObject({
      ...item,
      position: z.int32(),
      promptDescription: optional,
      generatedUrl: optional,
      status: text,
    }),
  ),
});
const credits = z.record(
  z.string().refine((field) => creditableFields.includes(field)),
  z.enum(["manual", "mixed", "ai"]),
);
const files = z.record(filePath, text.nullable());
const packed = z.strictObject({
  files,
  credits: credits.optional(),
  fileCredits: z.record(filePath, credits).optional(),
  restoredFrom: seq.optional(),
});
const resource = z.string().regex(mediaPath);
const asset = z.strictObject({
  kind: z.enum(["image", "speech", "ambience"]),
  title: text,
  model: text,
  voice: optional,
  url: resource,
  source: id.nullable(),
  createdAt: date,
});
const manifest = z.strictObject({
  format: z.literal("Forge Studio"),
  version: z.literal(1),
  title: text,
  scope: z.enum(["text", "full"]),
  media: z.array(resource).max(MAX_RESOURCES),
  assets: z.array(asset).max(MAX_RESOURCES),
  revisions: z
    .array(
      z.strictObject({
        seq,
        createdAt: date,
        origin: z.enum(draftOrigins),
        label: z
          .string()
          .max(160)
          .regex(/^[^\0\n\r]*$/),
        body: z.string().min(1),
      }),
    )
    .min(1)
    .max(MAX_VERSIONS),
});
export function invalid(): never {
  throw new ApiError(400, "Invalid project archive");
}

function mediaTarget(url: string) {
  const audio = /\.(wav|mp3)$/.test(url);
  return "/api/uploads/" + (audio ? "narration-" : "") + randomUUID() + url.slice(url.lastIndexOf("."));
}

export function prepareManifest(input: Buffer) {
  try {
    return prepare(manifest.parse(JSON.parse(input.toString("utf8"))));
  } catch (error) {
    if (error instanceof ApiError) throw error;
    invalid();
  }
}

function prepare(source: z.infer<typeof manifest>) {
  const resources = new Map(source.media.map((url) => [url, mediaTarget(url)]));
  if (
    resources.size !== source.media.length ||
    (source.scope === "text" && (source.assets.length || resources.size))
  )
    invalid();
  const ids = new Map<string, string>();
  function mapId(id: string) {
    const known = ids.get(id);
    if (known) return known;
    if (ids.size >= 50000) invalid();
    const assigned = "c" + randomUUID().replaceAll("-", "");
    ids.set(id, assigned);
    return assigned;
  }
  function mapTarget(target: string) {
    if (!target) return "";
    const start = target.indexOf("-") + 1;
    return target.slice(0, start) + mapId(target.slice(start));
  }
  const mapPath = (file: string) =>
    file === "book.json" ? file : mapTarget(file.slice(0, -5)) + ".json";
  const excluded = new Set<string>();
  function image(url: string | null) {
    if (!url) return null;
    const local = resources.get(url);
    if (local && !/\.(mp3|wav)$/.test(local)) return local;
    // Keep self-contained images imported from DOCX. Do not fetch any remote
    // image or trust a local URL pointing to a pre-existing, unrelated file.
    if (
      source.scope === "full" &&
      /^data:image\/(?:png|webp|gif|jpe?g);base64,[a-zA-Z0-9+/=\s]+$/i.test(url)
    )
      return url;
    if (source.scope === "full" && mediaPath.test(url)) invalid();
    excluded.add(url);
    return null;
  }
  function content(value: string) {
    return sanitizeHtml(value, {
      allowedTags: [
        "p",
        "br",
        "blockquote",
        "h1",
        "h2",
        "h3",
        "h4",
        "h5",
        "h6",
        "strong",
        "em",
        "i",
        "b",
        "u",
        "s",
        "del",
        "strike",
        "mark",
        "ul",
        "ol",
        "li",
        "hr",
        "code",
        "pre",
        "a",
        "img",
        "span",
        "div",
        "sub",
        "sup",
        "table",
        "thead",
        "tbody",
        "tfoot",
        "tr",
        "th",
        "td",
      ],
      allowedAttributes: {
        a: ["href", "title"],
        img: ["src", "alt", "title", "class", "width", "height"],
        ol: ["start"],
        th: ["rowspan", "colspan"],
        td: ["rowspan", "colspan"],
      },
      allowedSchemesByTag: { img: ["data"] },
      allowedSchemes: ["http", "https", "mailto"],
      allowProtocolRelative: false,
      allowedClasses: {
        img: [
          "rounded-lg",
          "h-auto",
          "shadow-md",
          "block",
          "mx-auto",
          "my-6",
          "w-full",
          "max-w-full",
          "clear-both",
          "float-right",
          "clear-right",
          "ml-6",
          "mb-4",
          "mt-1",
          "w-[45%]",
          "max-w-[280px]",
          "w-[30%]",
          "max-w-[180px]",
        ],
      },
      transformTags: {
        img: (tagName, attrs) => {
          const src = image(attrs.src);
          if (src) return { tagName, attribs: { ...attrs, src } };
          return { tagName: "span", attribs: {}, text: attrs.alt ?? "" };
        },
      },
    });
  }
  function convert(file: string, data: string) {
    const value: unknown = JSON.parse(data);
    if (file === "book.json") {
      const row = book.parse(value);
      row.coverUrl = image(row.coverUrl);
      for (const term of row.terms) term.target = mapTarget(term.target);
      return row;
    }
    const original = file.slice(file.indexOf("-") + 1, -5);
    function transfer<T extends { id: string }>(parsed: T) {
      if (original !== parsed.id) invalid();
      parsed.id = mapId(parsed.id);
      return parsed;
    }
    if (file.startsWith("character-")) {
      const row = transfer(character.parse(value));
      row.imageUrl = image(row.imageUrl);
      for (const link of row.relationsFrom) link.relatedCharacterId = mapId(link.relatedCharacterId);
      return row;
    }
    if (file.startsWith("world-")) {
      const row = transfer(world.parse(value));
      row.imageUrl = image(row.imageUrl);
      return row;
    }
    if (file.startsWith("plot-")) {
      const row = transfer(plot.parse(value));
      for (const link of row.characters) link.characterId = mapId(link.characterId);
      return row;
    }
    const row = transfer(chapter.parse(value));
    for (const link of row.chapterCharacters) link.characterId = mapId(link.characterId);
    for (const link of row.chapterPlotPoints) link.plotPointId = mapId(link.plotPointId);
    for (const placeholder of row.imagePlaceholders) {
      placeholder.id = mapId(placeholder.id);
      placeholder.generatedUrl = image(placeholder.generatedUrl);
    }
    row.content = content(row.content);
    row.wordCount = getTextStatistics(row.content).wordCount;
    return row;
  }

  const latest: DraftFiles = {};
  let size = 0,
    previous = 0;
  const seen = new Set<number>();
  const revisions = source.revisions.map(({ body, ...entry }) => {
    if (entry.seq <= previous) invalid();
    previous = entry.seq;
    const raw = gunzipSync(Buffer.from(body, "base64"), { maxOutputLength: REVISION_LIMIT });
    size += raw.byteLength;
    if (size > HISTORY_LIMIT) throw new ApiError(413, "Project history exceeds the transfer limit");
    const data = JSON.parse(raw.toString("utf8"));
    const record = packed.parse(data.files ? data : { files: data });
    if (record.restoredFrom && (entry.origin !== "restore" || !seen.has(record.restoredFrom)))
      invalid();
    seen.add(entry.seq);
    const changes: DraftFiles = {};
    for (const [file, text] of Object.entries(record.files)) {
      const path = mapPath(file);
      const value = text === null ? null : JSON.stringify(convert(file, text), null, 2) + "\n";
      if (value === null) delete latest[path];
      else latest[path] = value;
      changes[path] = value;
    }
    if (!latest["book.json"] || !Object.keys(changes).length) invalid();
    const fileCredits =
      record.fileCredits &&
      Object.fromEntries(
        Object.entries(record.fileCredits).map(([file, actors]) => {
          if (!record.files[file]) invalid();
          return [mapPath(file), actors];
        }),
      );
    const encoded = { files: changes, credits: record.credits, fileCredits };
    // Keep only the current working tree in memory. Rare restores get their
    // target revision number after SQLite allocates the destination sequence.
    const delta = record.restoredFrom ? encoded : undefined;
    const changesZip = delta
      ? undefined
      : new Uint8Array(gzipSync(JSON.stringify(encoded), { level: 3 }));
    return {
      ...entry,
      paths: JSON.stringify(Object.keys(changes)),
      changesZip,
      delta,
      restoredFrom: record.restoredFrom,
    };
  });
  const assets = source.assets.map((asset) => {
    const url = resources.get(asset.url);
    if (!url || (asset.kind === "image") === /\.(mp3|wav)$/.test(url)) invalid();
    return { ...asset, url, source: asset.source ? mapId(asset.source) : null };
  });
  const title: string = JSON.parse(latest["book.json"]!).title;
  if (source.title !== title) invalid();
  return { latest, revisions, assets, resources, title, excluded: excluded.size };
}

export type ImportedProject = ReturnType<typeof prepareManifest>;
