export type ProseRun = { text: string; from: number };
type Span = { from: number; to: number };
export type RhythmSentence = Span & {
  index: number;
  text: string;
  words: number;
  fillers: Span[];
  opening: string;
  repeat: boolean;
};

const filler = new Set([
  "eigentlich",
  "irgendwie",
  "sozusagen",
  "gewissermaßen",
  "gewissermassen",
  "quasi",
  "letztendlich",
  "praktisch",
  "schlichtweg",
  "buchstäblich",
  "vielleicht",
  "offenbar",
  "actually",
  "basically",
  "literally",
  "somehow",
  "perhaps",
  "rather",
  "virtually",
  "somewhat",
  "probably",
  "really",
]);
const word = /[\p{L}\p{M}]+(?:['’\p{Pd}][\p{L}\p{M}]+)*|\p{N}+(?:[.,]\p{N}+)*/gu;
const protect = /(?:https?:\/\/|www\.)\S+|\S+@\S+\.\S+/giu;
const titles =
  /(?:^|[\s(»«„“‘"‹›])(?:dr|prof|hr|fr|nr|st|sog|ca|bzw|vgl|mr|mrs|ms|rev|dept|fig|z\.\s?b|d\.\s?h|e\.\s?g|i\.\s?e)\.$/iu;

/** Preserve ProseMirror's UTF-16 offsets. Every range stays inside one
 * continuous text run. Editor marks may vary, but a link, image or inline
 * code interrupts the run so "open in Muse" cannot replace protected text. */
export function sentenceRhythm(runs: ProseRun[], locale: string) {
  const segmenter = new Intl.Segmenter(locale, { granularity: "sentence" });
  const list: RhythmSentence[] = [];
  for (const { text, from: base } of runs) {
    const masked = text.replace(protect, (v) => " ".repeat(v.length));
    let start = 0;
    function add(to: number) {
      const raw = masked.slice(start, to);
      const trim = raw.trim();
      const left = start + raw.length - raw.trimStart().length;
      const right = left + trim.length;
      start = to;
      if (!trim) return;
      const hits: Span[] = [];
      let words = 0,
        opening = "";
      for (const part of trim.matchAll(word)) {
        words++;
        const key = part[0].normalize("NFC").toLowerCase();
        if (words === 1) opening = key;
        if (filler.has(key)) hits.push({ from: part.index, to: part.index + part[0].length });
      }
      if (!words) return;
      const index = list.length;
      const repeat =
        index >= 2 &&
        list[index - 1].opening === opening &&
        list[index - 2].opening === opening &&
        /\p{L}/u.test(opening);
      if (repeat) {
        list[index - 1].repeat = true;
        list[index - 2].repeat = true;
      }
      list.push({
        text: text.slice(left, right),
        from: base + left,
        to: base + right,
        index,
        words,
        opening,
        repeat,
        fillers: hits,
      });
    }
    for (const part of segmenter.segment(masked)) {
      const end = part.index + part.segment.length;
      if (end < text.length && titles.test(part.segment.trimEnd())) continue;
      add(end);
    }
    if (start < text.length) add(text.length);
  }
  return list;
}
