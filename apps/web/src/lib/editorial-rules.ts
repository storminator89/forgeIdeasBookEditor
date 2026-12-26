export type EditorialFinding = {
  from: number;
  to: number;
  replacement: string;
  title: { de: string; en: string };
  reason: { de: string; en: string };
};

const descriptions = {
  duplicate: {
    title: { de: "Doppeltes Wort", en: "Repeated word" },
    reason: {
      de: "Das Wort steht unmittelbar zweimal.",
      en: "This word appears twice in a row.",
    },
  },
  spacing: {
    title: { de: "Mehrfaches Leerzeichen", en: "Extra spaces" },
    reason: {
      de: "Zwischen Wörtern genügt ein Leerzeichen.",
      en: "A single space usually separates words.",
    },
  },
  punctuation: {
    title: {
      de: "Leerzeichen vor Satzzeichen",
      en: "Space before punctuation",
    },
    reason: {
      de: "Vor diesem Satzzeichen steht üblicherweise kein Leerzeichen.",
      en: "This punctuation normally follows the preceding text directly.",
    },
  },
  ellipsis: {
    title: { de: "Auslassungszeichen", en: "Ellipsis" },
    reason: {
      de: "Drei Punkte können als Auslassungszeichen gesetzt werden.",
      en: "Three periods can be set as a single ellipsis character.",
    },
  },
};

// Repetition is often grammatical with relative clauses, auxiliaries, pronouns
// or emphasis. Prefer missing a duplicate to suggesting its removal.
const ambiguousRepeats = new Set(
  (
    "die der das den dem des ein eine einer eines einem einen er sie es ich du wir ihr " +
    "sie und oder dass daß wenn als so sehr ja nein noch immer nur hat hatte ist war waren " +
    "the a an that had has have is are was were be been do does did " +
    "can could will would should may might must I you he she it we they " +
    "and or so very really no not never more much just well in to for on of up bye"
  )
    .toLowerCase()
    .split(/\s+/),
);

/** Check one plain-text paragraph. Offsets index the original UTF-16 string. */
export function editorialFindings(text: string): EditorialFinding[] {
  // Protect links and email addresses, including their punctuation and numbers.
  const protectedRanges: Array<[number, number]> = [];
  for (const match of text.matchAll(/\S+/gu)) {
    if (
      /(?:https?:\/\/|www\.|@)/iu.test(match[0]) ||
      /[\p{L}\p{N}-]\.[\p{L}]{2,}(?:[/:?#.,!;)]|$)/u.test(match[0])
    ) {
      protectedRanges.push([match.index, match.index + match[0].length]);
    }
  }
  const candidates: EditorialFinding[] = [];
  function add(
    from: number,
    to: number,
    replacement: string,
    rule: keyof typeof descriptions,
  ) {
    let low = 0;
    let high = protectedRanges.length;
    while (low < high) {
      const mid = (low + high) >>> 1;
      if (protectedRanges[mid][1] <= from) low = mid + 1;
      else high = mid;
    }
    if (low < protectedRanges.length && protectedRanges[low][0] < to) return;
    candidates.push({ from, to, replacement, ...descriptions[rule] });
  }

  const words = /[\p{L}\p{M}\p{N}_]+(?:['’][\p{L}\p{M}\p{N}_]+)*/gu;
  let previous: RegExpMatchArray | undefined;
  for (const word of text.matchAll(words)) {
    if (previous) {
      const gapStart = previous.index! + previous[0].length;
      const gap = text.slice(gapStart, word.index);
      const normalized = word[0].normalize("NFC").toLowerCase();
      if (
        /^ +$/.test(gap) &&
        /^\p{L}[\p{L}\p{M}]{2,}$/u.test(word[0]) &&
        previous[0].normalize("NFC").toLowerCase() === normalized &&
        !ambiguousRepeats.has(normalized)
      ) {
        add(gapStart, word.index! + word[0].length, "", "duplicate");
      }
    }
    previous = word;
  }

  for (const match of text.matchAll(/ +(?=[.,;:!?])/g)) {
    // A standalone ellipsis can follow a space at the end of a phrase.
    if (text.startsWith("...", match.index + match[0].length)) continue;
    // Avoid numeric notation and deliberate spacing at the line start.
    if (match.index > 0 && !/[\s\d]/u.test(text[match.index - 1])) {
      add(match.index, match.index + match[0].length, "", "punctuation");
    }
  }
  for (const match of text.matchAll(/(?<![.\d])\.{3}(?![.\d])/gu)) {
    add(match.index, match.index + 3, "…", "ellipsis");
  }
  for (const match of text.matchAll(
    /(?<=[\p{L}\p{M}]) {2,}(?=[\p{L}\p{M}])/gu,
  )) {
    const end = match.index + match[0].length;
    add(match.index, end, " ", "spacing");
  }

  // Prefer the earlier, more specific duplicate finding over its internal space.
  candidates.sort((a, b) => a.from - b.from || b.to - a.to);
  const findings: EditorialFinding[] = [];
  for (const candidate of candidates) {
    if (
      !findings.length ||
      candidate.from >= findings[findings.length - 1].to
    ) {
      findings.push(candidate);
    }
  }
  return findings;
}
