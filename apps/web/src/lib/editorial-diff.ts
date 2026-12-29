// Ranges are half-open in both sequences. Shared prefix/suffix are free;
// bound the LCS matrix for unrelated or unusually long manuscripts.
type Range = { oldFrom: number; oldTo: number; from: number; to: number; coarse?: boolean };

export function changedRanges(older: string[], current: string[]): Range[] {
  let start = 0;
  let a = older.length;
  let b = current.length;
  while (start < a && start < b && older[start] === current[start]) start++;
  while (a > start && b > start && older[a - 1] === current[b - 1]) {
    a--;
    b--;
  }
  if (a === start && b === start) return [];
  const width = b - start + 1;
  const cells = (a - start + 1) * width;
  if (a === start || b === start || cells > 500_000) {
    return [{ oldFrom: start, oldTo: a, from: start, to: b, ...(a > start && b > start && { coarse: true }) }];
  }

  const lengths = new Uint32Array(cells);
  for (let i = a - 1; i >= start; i--) {
    for (let j = b - 1; j >= start; j--) {
      const index = (i - start) * width + j - start;
      lengths[index] =
        older[i] === current[j]
          ? lengths[index + width + 1] + 1
          : Math.max(lengths[index + 1], lengths[index + width]);
    }
  }

  const result: Range[] = [];
  let i = start;
  let j = start;
  while (i < a || j < b) {
    if (i < a && j < b && older[i] === current[j]) {
      i++;
      j++;
      continue;
    }
    const change = { oldFrom: i, oldTo: i, from: j, to: j };
    while (i < a || j < b) {
      if (i < a && j < b && older[i] === current[j]) break;
      const index = (i - start) * width + j - start;
      if (i < a && (j === b || lengths[index + width] >= lengths[index + 1]))
        i++;
      else j++;
    }
    result.push({ ...change, oldTo: i, to: j });
  }
  return result;
}

export function textDifferences(older: string, current: string) {
  // Prefer an exact append/delete boundary over matching the final full stop
  // of two similar sentences. Preserve the word grouping for partial edits.
  if (older === current) return [];
  if (current.startsWith(older) && /\s/u.test(current[older.length]))
    return [{ from: older.length, to: current.length, replacement: "" }];
  if (older.startsWith(current) && /\s/u.test(older[current.length]))
    return [
      { from: current.length, to: current.length, replacement: older.slice(current.length) },
    ];
  // Keep a word, its combining marks and trailing whitespace together.
  const tokenize = (text: string) =>
    text.match(/[\p{L}\p{M}\p{N}_]+[ \t]*|\s+|[^\p{L}\p{M}\p{N}_\s]+[ \t]*/gu) ?? [];
  const left = tokenize(older);
  const right = tokenize(current);
  const offsets = [0];
  for (const token of right) offsets.push(offsets[offsets.length - 1] + token.length);
  return changedRanges(left, right).map(({ oldFrom, oldTo, from, to }) => ({
    from: offsets[from],
    to: offsets[to],
    replacement: left.slice(oldFrom, oldTo).join(""),
  }));
}
