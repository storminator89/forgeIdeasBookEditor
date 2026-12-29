const { test } = require("node:test");
const assert = require("node:assert/strict");
const { sentenceRhythm } = require("../src/lib/sentence-rhythm.ts");
test("rhythm preserves exact paragraph offsets with umlauts, speech marks and titles", () => {
  const text =
    "  »Dr. Kühn sieht die Fähre.« Sie steht eigentlich schon da. 😀 Irgendwie stimmt es nicht.";
  const rows = sentenceRhythm([{ text, from: 32 }], "de");
  assert.equal(rows.length, 3);
  for (const line of rows) assert.equal(text.slice(line.from - 32, line.to - 32), line.text);
  assert.equal(rows[0].words, 5);
  assert.deepEqual(
    rows.flatMap((r) => r.fillers.map((f) => r.text.slice(f.from, f.to))),
    ["eigentlich", "Irgendwie"],
  );
});
test("rhythm distinguishes runs of three repeated beginnings, quoted phrases and links", () => {
  const rows = sentenceRhythm(
    [
      { text: "Sie wartet. Sie hofft.", from: 1 },
      { text: "»Sie kommt nicht.«", from: 40 },
      { text: "Warte. Warte.", from: 65 },
      { text: "An https://example.de/eigentlich und mail@really.de denken.", from: 112 },
    ],
    "de",
  );
  assert.deepEqual(
    rows.map((x) => x.repeat),
    [true, true, true, false, false, false],
  );
  assert.equal(rows.at(-1).words, 3);
  assert.deepEqual(rows.at(-1).fillers, []);
});
test("English titles, hyphens and numeric units do not produce artificial sentence boundaries", () => {
  const rows = sentenceRhythm(
    [{ from: 9, text: "Mr. Wood paid 13.50 for half-price coffee. He actually liked it." }],
    "en",
  );
  assert.deepEqual(
    rows.map((s) => s.words),
    [7, 4],
  );
  assert.equal(rows[1].fillers.length, 1);
  assert.equal(sentenceRhythm([{ text: "...", from: 1 }], "de").length, 0);
});
