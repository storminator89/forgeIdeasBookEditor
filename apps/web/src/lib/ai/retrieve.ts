export type Passage = { title: string; text: string; area: string };

// Rank passages, not whole chapters. This keeps late scenes in long manuscripts
// discoverable and limits how much writing leaves the device on each turn.
export function retrieve(passages: Passage[], query: string, area: string) {
  const tokens = (s: string) =>
    s
      .normalize("NFC")
      .toLowerCase()
      .match(/[\p{L}\p{N}]+/gu) ?? [];
  const terms = new Set(
    tokens(query)
      .filter((t) => t.length >= 3 || /^\d+$/.test(t))
      .slice(0, 100),
  );
  const chunks = passages.flatMap(({ title, text, area }) => {
    const parts: Passage[] = [];
    for (let i = 0; i < Math.max(1, text.length); i += 1320) {
      parts.push({ title: title.slice(0, 120), area, text: text.slice(i, i + 1500) });
      if (i + 1500 >= text.length) break;
    }
    return parts;
  });
  const frequency = new Map<string, number>();
  const scored = chunks
    .map((chunk) => {
      const hits = new Set(tokens(chunk.title + " " + chunk.text).filter((t) => terms.has(t)));
      hits.forEach((t) => frequency.set(t, (frequency.get(t) ?? 0) + 1));
      return { chunk, hits };
    })
    .map(({ chunk, hits }) => {
      let score = chunk.area === area ? 2 : 0;
      for (const term of hits) score += 1 + Math.log((1 + chunks.length) / (1 + frequency.get(term)!));
      return { chunk, score };
    })
    .sort((a, b) => b.score - a.score);
  const counts = new Map<string, number>();
  return scored
    .filter(({ chunk }) => {
      const key = chunk.area + ":" + chunk.title;
      const count = counts.get(key) ?? 0;
      counts.set(key, count + 1);
      return count < 3;
    })
    .slice(0, 9)
    .map(({ chunk }, i) => ({ id: i + 1, ...chunk }));
}
