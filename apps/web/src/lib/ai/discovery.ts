import { z } from "zod";
import { mentionsName, storyIndex, termKey, type BookTerm, type StoryEntity } from "../story-index";
import { verifyEvidence } from "./continuity";

export const detection = z.object({
  kind: z.enum(["character", "location"]),
  name: z.string(),
  description: z.string(),
  chapter: z.number().int(),
  quote: z.string(),
});
export const detectionSchema = z.object({ entries: z.array(detection) });
export type Detection = z.infer<typeof detection>;
export type DiscoveryPreview = {
  source: { chapter: number; excerpts: string[] }[];
  coverage: { total: number; sent: number; chapters: number };
  version: string;
};

export function existingNames(entities: StoryEntity[], terms: BookTerm[]) {
  const scan = storyIndex(entities, terms);
  const known = new Set(entities.map(({ label }) => termKey(label)));
  return (name: string) =>
    known.has(termKey(name)) ||
    Object.values(scan(name)).some((hit) => termKey(hit.match) === termKey(name));
}

// Evidence must be present in a single excerpt and contain the whole name.
// An invented surname should not be validated by matching just a first name.
export function checkEntries(
  rows: Detection[],
  source: DiscoveryPreview["source"],
  known: (name: string) => boolean,
) {
  const found: Detection[] = [];
  const samples = source.map((row) => ({ ...row, title: "", summary: undefined }));
  const names = new Set<string>();
  for (const row of rows.slice(0, 40)) {
    const name = row.name.normalize("NFC").trim().replace(/\s+/gu, " ");
    const description = row.description.trim();
    if (
      !name ||
      name.length > 100 ||
      !/[\p{L}]/u.test(name) ||
      name.includes("\0") ||
      !description ||
      description.length > 1000 ||
      row.quote.length > 300
    )
      continue;
    const [evidence] = verifyEvidence(samples, [{ chapter: row.chapter, quote: row.quote }]);
    const key = termKey(name);
    if (!evidence || !mentionsName(evidence.quote, name) || known(name) || names.has(key)) continue;
    names.add(key);
    found.push({ kind: row.kind, name, description, ...evidence });
    if (found.length === 12) break;
  }
  return found;
}
