import type { DraftEntry } from "./draft-history";
import { changedRanges } from "./editorial-diff";

export type WordSource = Pick<DraftEntry, "seq" | "oid" | "origin" | "createdAt">;
export type WordHistory = {
  parts: { text: string; words: number; source: number | null }[];
  sources: Record<number, WordSource>;
  limited: boolean;
};
type State = { text: string; source: WordSource };

// Track words independently from whitespace, typography, and paragraph breaks.
const word = /[\p{L}\p{M}\p{N}]+(?:['’\p{Pd}][\p{L}\p{M}\p{N}]+)*/gu;

// When two distant edits exceed the LCS limit, preserve the intervening
// text by splitting at a phrase that appears once in each version.
function anchors(words: string[]) {
  const positions = new Map<string, number>();
  for (let i = 0; i + 6 <= words.length; i++) {
    const key = words.slice(i, i + 6).join(" ");
    positions.set(key, positions.has(key) ? -1 : i);
  }
  return positions;
}
function differences(older: string[], newer: string[], depth = 0): ReturnType<typeof changedRanges> {
  const ranges = changedRanges(older, newer);
  const gap = ranges[0];
  if (!gap?.coarse || depth >= 6) return ranges;
  const left = anchors(older.slice(gap.oldFrom, gap.oldTo));
  const right = anchors(newer.slice(gap.from, gap.to));
  let pivot: [number, number] | undefined;
  const center = (gap.to - gap.from) / 2;
  for (const [phrase, j] of right) {
    const i = left.get(phrase);
    if (i === undefined || i < 0 || j < 0) continue;
    if (!pivot || Math.abs(j - center) < Math.abs(pivot[1] - center)) pivot = [i, j];
  }
  if (!pivot) return ranges;
  const i = gap.oldFrom + pivot[0];
  const j = gap.from + pivot[1];
  return [
    ...differences(older.slice(0, i), newer.slice(0, j), depth + 1),
    ...differences(older.slice(i + 6), newer.slice(j + 6), depth + 1).map((r) => ({
      ...r,
      oldFrom: r.oldFrom + i + 6,
      oldTo: r.oldTo + i + 6,
      from: r.from + j + 6,
      to: r.to + j + 6,
    })),
  ];
}

// Walk newest to oldest. A word gets its last editing revision when it
// disappears while rewinding. Only retain one previous alignment, never a
// copy of the entire chapter history. null marks an incomplete scan.
export async function wordHistory(states: AsyncIterable<State | null>): Promise<WordHistory> {
  const sources: WordHistory["sources"] = {};
  const parts: WordHistory["parts"] = [];
  const offsets: number[] = [];
  const assigned: (number | null)[] = [];
  let previous: State | undefined;
  let text = "";
  let tokens: string[] = [];
  let positions = new Int32Array();
  let open = 0;
  let limited = false;

  function assign(index: number, source?: WordSource) {
    if (index < 0) return;
    assigned[index] = source?.seq ?? null;
    if (source) sources[source.seq] = source;
    open--;
  }

  for await (const state of states) {
    if (!state) {
      limited = true;
      break;
    }
    if (!previous) {
      text = state.text;
      for (const match of text.matchAll(word)) {
        tokens.push(match[0]);
        offsets.push(match.index);
      }
      open = tokens.length;
      positions = Int32Array.from(tokens, (_, i) => i);
      previous = state;
      if (!open) break;
      continue;
    }
    if (previous.text === state.text) {
      previous = state;
      continue;
    }

    const older = state.text.match(word) ?? [];
    const next = new Int32Array(older.length).fill(-1);
    let cursor = 0;
    let start = 0;
    for (const change of differences(older, tokens)) {
      next.set(positions.subarray(start, change.from), cursor);
      for (let j = change.from; j < change.to; j++)
        assign(positions[j], change.coarse ? undefined : previous.source);
      cursor = change.oldTo;
      start = change.to;
    }
    if (!open) break;
    next.set(positions.subarray(start), cursor);
    tokens = older;
    positions = next;
    previous = state;
  }
  if (open) for (const index of positions) assign(index, limited ? undefined : previous?.source);
  let start = 0;
  for (let i = 0; i < offsets.length; i++) {
    if (assigned[i] === assigned[i + 1]) continue;
    parts.push({
      text: text.slice(start === 0 ? 0 : offsets[start], offsets[i + 1]),
      words: i - start + 1,
      source: assigned[i],
    });
    start = i + 1;
  }
  return { parts, sources, limited };
}
