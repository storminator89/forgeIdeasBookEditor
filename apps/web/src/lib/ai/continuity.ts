import { manuscriptText } from "../text-statistics";

type Chapter = { title: string; orderIndex: number; content: string; summary: string | null };
export type Evidence = { chapter: number; quote: string };

// Distribute a single request's character budget across the selected chapters.
// Short scenes free up space for longer ones. Keep all three scene positions
// separate so a quote can never cross an artificial cut.
export function sampleManuscript(chapters: Chapter[], budget = 48000) {
  const rows = chapters.map((c) => ({
    chapter: c.orderIndex + 1,
    title: c.title.slice(0, 120),
    summary: c.summary?.slice(0, 400),
    text: manuscriptText(c.content).trim(),
  }));
  const widths = new Map<number, number>();
  let available = budget;
  const sorted = [...rows].sort((a, b) => a.text.length - b.text.length);
  for (const [i, row] of sorted.entries()) {
    const width = Math.min(row.text.length, Math.floor(available / (sorted.length - i)));
    widths.set(row.chapter, width);
    available -= width;
  }
  const source = rows.map(({ text, ...row }) => {
    const limit = widths.get(row.chapter) ?? 0;
    const third = Math.floor(limit / 3);
    const middle = Math.floor((text.length - third) / 2);
    const excerpts =
      limit >= text.length
        ? [text]
        : third > 0
          ? [text.slice(0, third), text.slice(middle, middle + third), text.slice(-(limit - 2 * third))]
          : [text.slice(0, limit)];
    return { ...row, excerpts: excerpts.map((e) => e.toWellFormed()).filter(Boolean) };
  });
  const total = rows.reduce((n, r) => n + r.text.length, 0);
  return { source, coverage: { chapters: rows.length, total, sent: budget - available } };
}

function normalized(text: string) {
  return text.normalize("NFC").replace(/\s+/gu, " ").trim();
}
export function verifyEvidence(
  source: ReturnType<typeof sampleManuscript>["source"],
  evidence: Evidence[],
) {
  const verified: Evidence[] = [];
  for (const item of evidence) {
    const quote = normalized(item.quote);
    if (quote.length < 5 || quote.length > 250) continue;
    const ch = source.find((c) => c.chapter === item.chapter);
    if (ch?.excerpts.some((excerpt) => normalized(excerpt).includes(quote))) {
      verified.push({ chapter: item.chapter, quote });
    }
    if (verified.length >= 4) break;
  }
  return verified;
}
