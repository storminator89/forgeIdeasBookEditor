import { manuscriptText } from "../text-statistics";
import type { BookContext } from "./fetch-book-context";
import { retrieve } from "./retrieve";

type Options = {
  query?: string;
  includePreviousChapterContent?: boolean;
  maxPreviousContentChars?: number;
  includeChapters?: boolean;
};

// Use whole short manuscripts, but on a long one preserve the immediate
// handoff and find earlier scenes connected to the author's current request.
function excerpts(ctx: BookContext, query: string, limit: number) {
  if (!limit) return [];
  const passages = ctx.previousChapters
    .map((c) => ({
      title: c.orderIndex + 1 + ". " + c.title.slice(0, 120),
      area: "chapters",
      text: manuscriptText(c.content),
    }))
    .filter((p) => p.text);
  const recent = passages.at(-1);
  if (!recent) return [];
  if (passages.reduce((size, p) => size + p.title.length + p.text.length + 40, 0) <= limit)
    return passages.map(({ title, text }) => ({ title, text }));
  const last = recent.text.slice(-Math.min(limit, 4800));
  const result = [{ title: recent.title, text: last }];
  let remaining = limit - last.length;
  if (!remaining) return result;
  recent.text = recent.text.slice(0, -last.length);
  const focus = [
    query,
    ctx.currentChapter?.title,
    ctx.currentChapter?.summary?.slice(0, 500),
    last.slice(-400),
  ].join(" ");
  for (const candidate of retrieve(
    passages.filter((p) => p.text),
    focus,
    "chapters",
  )) {
    const text = candidate.text.slice(0, remaining);
    if (!text) break;
    result.push({ title: candidate.title, text });
    remaining -= text.length;
  }
  return result;
}

function summaries(chapters: BookContext["nextChapters"], fromEnd: boolean, limit: number) {
  const values = [];
  for (const ch of fromEnd ? [...chapters].reverse() : chapters) {
    const title = ch.title.slice(0, 120);
    const summary = ch.summary?.slice(0, 450);
    values.push({ chapter: ch.orderIndex + 1, title, summary });
    limit -= title.length + (summary?.length ?? 0) + 50;
    if (limit <= 0) break;
  }
  return fromEnd ? values.reverse() : values;
}

function selected<T extends object>(rows: T[], limit: number) {
  const values = [];
  for (const row of rows) {
    const value = Object.fromEntries(
      Object.entries(row)
        .filter(([, v]) => v !== null && v !== "")
        .map(([k, v]) => [k, typeof v === "string" ? v.slice(0, 600) : v]),
    );
    values.push(value);
    limit -= JSON.stringify(value).length;
    if (limit <= 0) break;
  }
  return values;
}

export function formatContextForPrompt(ctx: BookContext, options: Options = {}) {
  const current = ctx.currentChapter;
  const include = options.includeChapters !== false;
  const budget = Math.max(0, Math.min(options.maxPreviousContentChars ?? 14000, 18000));
  return JSON.stringify({
    book: selected([ctx.book], 3500)[0],
    current: current
      ? {
          chapter: current.orderIndex + 1,
          title: current.title.slice(0, 240),
          summary: current.summary?.slice(0, 3000),
        }
      : undefined,
    total: ctx.totalChapterCount,
    characters: selected(ctx.characters, 8400),
    plot: selected(ctx.plotPoints, 5000),
    world: selected(ctx.worldElements, 4400),
    earlierOutline: include ? summaries(ctx.previousChapters, true, 4800) : undefined,
    earlierExcerpts:
      include && options.includePreviousChapterContent !== false
        ? excerpts(ctx, options.query ?? "", budget)
        : undefined,
    laterOutline: include ? summaries(ctx.nextChapters, false, 2900) : undefined,
  });
}
