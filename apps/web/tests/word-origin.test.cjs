const assert = require("node:assert/strict");
const { test } = require("node:test");
require("tsx/cjs");
const { wordHistory } = require("../src/lib/word-origin.ts");

async function trace(...edits) {
  async function* states() {
    for (let i = edits.length - 1; i >= 0; i--) {
      if (edits[i] === null) {
        yield null;
        return;
      }
      const [origin, text] = edits[i];
      yield { text, source: { origin, seq: i + 1, oid: null, createdAt: "2026-01-01T00:00:00Z" } };
    }
  }
  const result = await wordHistory(states());
  const full = edits.at(-1)?.[1];
  if (full) assert.equal(result.parts.map((p) => p.text).join(""), full);
  return result;
}

test("word attribution preserves punctuation, umlauts and untouched phrases through a rewrite", async () => {
  const { parts, sources } = await trace(
    ["manual", "»Siehst du das Boot?«"],
    ["ai", "»Siehst du das rote Boot dort?«"],
    ["manual", "»Hörst du das rote Boot dort?«"],
    ["manual", "»Hörst du das rote Boot dort?«\n\n"],
  );
  assert.deepEqual(
    parts.map((p) => [p.text.trim(), p.source, p.words]),
    [
      ["»Hörst", 3, 1],
      ["du das", 1, 2],
      ["rote", 2, 1],
      ["Boot", 1, 1],
      ["dort?«", 2, 1],
    ],
  );
  assert.equal(sources[2].origin, "ai");
  assert.equal(sources[4], undefined);
});

test("deleted and missing versions do not create an author for unknown words", async () => {
  assert.deepEqual((await trace(["manual", "Mara"], ["ai", ""])).parts, []);
  const recent = await trace(null, ["sample", "Mara"], ["ai", "Mara bleibt."]);
  assert.deepEqual(
    recent.parts.map((p) => p.source),
    [null, 3],
  );
  assert.equal(recent.limited, true);
  const known = await trace(null, ["sample", "Mara"], ["ai", "Inez bleibt."]);
  assert.equal(known.limited, false);
  assert.deepEqual(
    known.parts.map((p) => p.source),
    [3],
  );
});

test("a long chapter retains the intervening attribution after two distant changes", async () => {
  const bridge = Array.from({ length: 4000 }, (_, i) => "Wort" + i).join(" ");
  const { parts } = await trace(
    ["ai", "Komm " + bridge + " her"],
    ["manual", "Geh " + bridge + " fort"],
  );
  assert.deepEqual(
    parts.map((p) => [p.words, p.source]),
    [
      [1, 2],
      [4000, 1],
      [1, 2],
    ],
  );
  const uncertain = await trace(
    ["ai", "Eins " + "Welle ".repeat(1200) + "zwei"],
    ["manual", "Drei " + "Welle ".repeat(1200) + "vier"],
  );
  assert.equal(uncertain.parts[0].source, null);
});

test("word attribution is stable across a deterministic mix of insertions and deletions", async () => {
  const words = [],
    owners = [],
    edits = [];
  for (let i = 0; i < 60; i++) {
    const offset = (i * 17) % (words.length + 1),
      remove = i % 4 === 0 ? 2 : 0;
    words.splice(offset, remove, "Edit" + i);
    owners.splice(offset, remove, i + 1);
    edits.push([i % 3 === 0 ? "ai" : "manual", words.join(" ")]);
  }
  const result = await trace(...edits);
  assert.deepEqual(
    result.parts.flatMap((p) => Array(p.words).fill(p.source)),
    owners,
  );
});
