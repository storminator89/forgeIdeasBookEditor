export type BookTerm = {
  term: string;
  spoken: string;
  target: string;
};
export type StoryEntity = {
  id: string;
  label: string;
  kind: "character" | "world" | "plot";
  imageUrl?: string | null;
};
export type Mention = { count: number; before: string; match: string; after: string };
export type ChapterTrack = {
  id: string;
  title: string;
  summary: string | null;
  status: string;
  wordCount: number;
  version: string;
  links: string[];
  hits: Record<string, Mention>;
};
export type StoryMap = { entities: StoryEntity[]; chapters: ChapterTrack[] };

const tokenPattern = /[\p{L}\p{M}\p{N}]+(?:['’\p{Pd}][\p{L}\p{M}\p{N}]+)*|\S/gu;
export const termKey = (text: string) =>
  text.normalize("NFC").toLowerCase().trim().replace(/\s+/gu, " ");
type Node = { next: Map<string, Node>; value?: string; rank?: number };
type Hit = { start: number; end: number; value: string };

// A literal word index. More specific, longer matches take precedence.
// Never build regular expressions from user data or match only half a name.
function phraseIndex() {
  const root: Node = { next: new Map() };
  function add(text: string, value: string, rank: number) {
    let node = root;
    for (const [part] of termKey(text).matchAll(tokenPattern)) {
      let next = node.next.get(part);
      if (!next) {
        next = { next: new Map() };
        node.next.set(part, next);
      }
      node = next;
    }
    if (!node.rank || rank > node.rank) {
      node.value = value;
      node.rank = rank;
    } else if (rank === node.rank && node.value !== value) node.value = undefined;
  }
  function* find(text: string): Generator<Hit> {
    if (!root.next.size) return;
    const tokens = text.matchAll(tokenPattern);
    let lookahead: { start: number; end: number; key: string }[] = [];
    for (;;) {
      let node = root;
      let hit: Hit | undefined;
      let used = 0;
      for (let index = 0; ; index++) {
        if (index === lookahead.length) {
          const token = tokens.next();
          if (token.done) break;
          const part = token.value;
          lookahead.push({
            start: part.index,
            end: part.index + part[0].length,
            key: termKey(part[0]),
          });
        }
        const token = lookahead[index];
        if (index > 0 && /[\n\r]/.test(text.slice(lookahead[index - 1].end, token.start))) break;
        const child = node.next.get(token.key);
        if (!child) break;
        node = child;
        if (node.value) {
          hit = { start: lookahead[0].start, end: token.end, value: node.value };
          used = index + 1;
        }
        if (!node.next.size) break;
      }
      if (!lookahead.length) return;
      if (hit) yield hit;
      lookahead = lookahead.slice(used || 1);
    }
  }
  return { add, find };
}

export function mentionsName(text: string, name: string) {
  const phrases = phraseIndex();
  phrases.add(name, "match", 1);
  return !phrases.find(text).next().done;
}

export function pronunciation(text: string, terms: BookTerm[]) {
  const dictionary = phraseIndex();
  for (const entry of terms) if (entry.spoken.trim()) dictionary.add(entry.term, entry.spoken, 1);
  const hits = [...dictionary.find(text)];
  let original = 0;
  let output = "";
  for (const part of hits) {
    output += text.slice(original, part.start) + part.value;
    original = part.end;
  }
  return { text: output + text.slice(original), hits };
}

// Only unambiguous short forms are inferred. Explicit aliases are a user
// decision. Links supplied by the author remain independent of text matches.
export function storyIndex(entities: StoryEntity[], terms: BookTerm[]) {
  const phrases = phraseIndex();
  const live = new Set<string>();
  for (const entry of entities) {
    if (entry.kind === "plot") continue;
    live.add(entry.id);
    phrases.add(entry.label, entry.id, 3);
    const short =
      entry.kind === "character"
        ? entry.label.trim().split(/\s+/)[0]
        : entry.label.trim().replace(/^(?:das|der|die|the)\s+/iu, "");
    if (short.length >= 3 && short !== entry.label) phrases.add(short, entry.id, 1);
  }
  for (const entry of terms) if (live.has(entry.target)) phrases.add(entry.term, entry.target, 4);
  return (text: string) => {
    const mentions: Record<string, Mention> = Object.create(null);
    for (const hit of phrases.find(text)) {
      if (mentions[hit.value]) {
        mentions[hit.value].count++;
        continue;
      }
      const before = text
        .slice(Math.max(0, hit.start - 95), hit.start)
        .replace(/^[\uDC00-\uDFFF]/u, "");
      const after = text.slice(hit.end, hit.end + 95).replace(/[\uD800-\uDBFF]$/u, "");
      mentions[hit.value] = {
        count: 1,
        before: (hit.start > 95 ? "…" : "") + before,
        match: text.slice(hit.start, hit.end),
        after: after + (hit.end + 95 < text.length ? "…" : ""),
      };
    }
    return mentions;
  };
}
