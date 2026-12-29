const assert = require("node:assert/strict");
const { test } = require("node:test");
require("tsx/cjs");
const { linkComments } = require("../src/lib/docx-comments.ts");

test("comment anchors preserve editor offsets through emoji, extra whitespace and paragraph splits", () => {
  const anchors = linkComments(
    [
      { from: 1, text: "🌕  Die  Fähre" },
      { from: 28, text: "legt ab." },
    ],
    [{ quote: "Die Fähre\nlegt" }, { quote: "🌕" }, { quote: "Die  Fähre" }],
  );
  assert.deepEqual(anchors[0], { kind: "exact", from: 5, to: 32 });
  assert.deepEqual(anchors[1], { kind: "exact", from: 1, to: 3 });
  assert.deepEqual(anchors[2], { kind: "exact", from: 5, to: 15 });
});

test("repeated, missing, partial and unanchored feedback never creates a writable selection", () => {
  const rows = [{ from: 2, text: "Das Meer. Das Meer. Die Inselgruppe." }];
  const result = linkComments(
    rows,
    ["Meer", "Die Welle", "Insel", "", "Meer. Die"].map((quote) => ({ quote })),
  );
  assert.deepEqual(
    result.map((r) => r.kind),
    ["ambiguous", "changed", "changed", "point", "exact"],
  );
});

test("deeply repetitive review text remains bounded and never jumps to a partial word", () => {
  const blocks = [{ from: 1, text: "Anfang " + "x".repeat(400500) }];
  const quotes = ["Anfang", "x", "Anfang"].map((quote) => ({ quote }));
  const items = linkComments(blocks, quotes);
  assert.deepEqual(items.map((r) => r.kind), ["exact", "uncertain", "exact"]);
  assert.deepEqual(items[2], items[0]);
});
