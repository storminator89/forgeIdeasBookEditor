const assert = require("node:assert/strict");
const { test } = require("node:test");
const { storyIndex, pronunciation } = require("../src/lib/story-index.ts");
const cast = [
  { id: "m", kind: "character", label: "Mara Lind" },
  { id: "a", kind: "character", label: "Mara Kolb" },
  { id: "b", kind: "character", label: "Inez Bell" },
  { id: "c", kind: "world", label: "Der Nordturm" },
  { id: "x", kind: "plot", label: "Beim Nordturm" },
];
test("mentions use unambiguous short names, approved aliases and literal text excerpts", () => {
  const index = storyIndex(cast, [{ term: "Mäuschen", target: "m", spoken: "" }]);
  const hits = index(
    "Mara mag Inez. Mara Lind erreicht den Nordturm. »Mäuschen!«, ruft INEZ BELL. Marauder.",
  );
  assert.deepEqual(Object.keys(hits).sort(), ["b", "c", "m"]);
  assert.equal(hits.m.count, 2);
  assert.equal(hits.b.count, 2);
  assert.equal(hits.c.match, "Nordturm");
  assert.equal(hits.m.match, "Mara Lind");
  assert.match(hits.m.before, /Inez/);
  assert.equal(index("Mara.").m, undefined);
  assert.equal(index("Inez-Variante")["b"], undefined);
  assert.equal(index("Mara\nLind.").m, undefined);
});
test("pronunciation is a single non-recursive pass preserving punctuation, accents and original spelling", () => {
  const script = "»Inéz?« \nIne\u0301z Bell, Inez und Inezberg.";
  const terms = [
    { term: "Inéz Bell", spoken: "I-nes Bell", target: "" },
    { term: "inéz", spoken: "Inez", target: "" },
    { term: "Inez", spoken: "Inés", target: "" },
  ];
  const result = pronunciation(script, terms);
  assert.equal(result.text, "»Inez?« \nI-nes Bell, Inés und Inezberg.");
  assert.deepEqual(
    result.hits.map((hit) => script.slice(hit.start, hit.end)),
    ["Inéz", "Ine\u0301z Bell", "Inez"],
  );
  assert.equal(pronunciation(script, []).text, script);
});
test("aliases cannot resurrect deleted characters or take a substring out of a longer name", () => {
  const index = storyIndex(cast, [
    { term: "Mäuschen", target: "deleted", spoken: "" },
    { term: "I.", target: "b", spoken: "" },
  ]);
  assert.equal(index("Das Mäuschen schaut zu.").deleted, undefined);
  assert.equal(index("II. Teil").b, undefined);
  assert.equal(index("I. Teil").b.count, 1);
});
