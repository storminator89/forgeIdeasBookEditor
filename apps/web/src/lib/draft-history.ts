export const draftOrigins = [
  "manual",
  "ai",
  "mixed",
  "restore",
  "checkpoint",
  "baseline",
  "import",
  "sample",
] as const;
export type DraftOrigin = (typeof draftOrigins)[number];
export type DraftEntry = {
  seq: number;
  createdAt: string;
  origin: DraftOrigin;
  label: string;
  paths: string[];
  oid: string | null;
};
export type DraftDetails = {
  before: Record<string, unknown> | null;
  after: Record<string, unknown> | null;
  current: Record<string, unknown> | null;
  path: string;
  labels: Record<string, string>;
  credits?: FieldCredits;
  references: {
    before: Record<string, string>;
    after: Record<string, string>;
    current: Record<string, string>;
  };
};
export function chapterPath(id: string) {
  return "chapter-" + id + ".json";
}

export type FieldOrigin = "manual" | "ai" | "mixed";
export type FieldCredits = Record<string, FieldOrigin>;
export const creditableFields = [
  "name",
  "role",
  "description",
  "backstory",
  "motivation",
  "personality",
  "appearance",
  "arc",
  "notes",
  "imageUrl",
  "voiceProfile",
  "title",
  "type",
  "genre",
  "author",
  "language",
  "targetAudience",
  "writingStyle",
  "coverUrl",
  "hideCoverText",
];

// Transmit field names and origin codes only. The accepted suggestion itself
// stays in the form until the author actually saves the draft.
export function draftHeaders(proposed: object, submitted: object) {
  const values = Object.fromEntries(Object.entries(submitted));
  const fields: FieldCredits = {};
  for (const [key, value] of Object.entries(proposed)) {
    if (!creditableFields.includes(key) || value == null || !(key in values)) continue;
    // A manually replaced picture is a separate asset, not a text revision.
    if (values[key] !== value && ["coverUrl", "imageUrl"].includes(key)) continue;
    fields[key] = values[key] === value ? "ai" : "mixed";
  }
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    "X-Draft-Origin": "manual",
  };
  if (Object.keys(fields).length) {
    headers["X-Draft-Origin"] = "mixed";
    headers["X-Draft-Fields"] = JSON.stringify(fields);
  }
  return headers;
}

// A partial restore may write only manuscript fields. Identities, ownership,
// ordering, provider credentials and file names are never supplied as values.
export const entryPattern = /^(?:book|(?:character|plot|world)-[a-zA-Z0-9_-]{1,128})\.json$/;
export function entryFields(file: string): string[] {
  if (!entryPattern.test(file)) return [];
  if (file === "book.json")
    return [
      "title",
      "author",
      "genre",
      "description",
      "language",
      "targetAudience",
      "writingStyle",
      "coverUrl",
      "hideCoverText",
      "terms",
    ];
  if (file.startsWith("character-"))
    return [
      "name",
      "role",
      "imageUrl",
      "voiceProfile",
      "description",
      "appearance",
      "personality",
      "motivation",
      "backstory",
      "arc",
      "notes",
      "relationsFrom",
    ];
  if (file.startsWith("plot-")) return ["title", "description", "type", "characters"];
  return ["name", "description", "type", "imageUrl"];
}
