const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const ts = require("typescript");

// Transpile only the local modules under test, as in library.test.cjs.
function loadEditorial() {
  const cache = new Map();
  function load(name) {
    if (cache.has(name)) return cache.get(name);
    const source = fs.readFileSync(
      path.join(__dirname, `../src/lib/${name}.ts`),
      "utf8",
    );
    const { outputText } = ts.transpileModule(source, {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2022,
      },
    });
    const exports = {};
    cache.set(name, exports);
    new Function("exports", "require", outputText)(exports, (specifier) => {
      if (!/^\.\/editorial-(diff|rules|review)$/.test(specifier)) {
        throw new Error(`Unexpected dependency: ${specifier}`);
      }
      return load(specifier.slice(2));
    });
    return exports;
  }
  return {
    ...load("editorial-review"),
    ...load("editorial-diff"),
    ...load("editorial-rules"),
  };
}

const {
  compareDocuments,
  applyDecisions,
  suggestions,
  changeIndex,
  changedRanges,
  withSpacing,
  textDifferences,
  editorialFindings,
} = loadEditorial();
const text = (value, marks) => ({
  type: "text",
  text: value,
  ...(marks ? { marks } : {}),
});
const paragraph = (value) => ({
  type: "paragraph",
  ...(value ? { content: [text(value)] } : {}),
});
const doc = (...content) => ({ type: "doc", content });
const acceptAll = (changes) =>
  new Map(changes.map((_, i) => [i, { accepted: true }]));

function replay(earlier, current) {
  const savedEarlier = structuredClone(earlier);
  const savedCurrent = structuredClone(current);
  const changes = compareDocuments(earlier, current);
  assert.deepEqual(
    applyDecisions(current, changes, acceptAll(changes)),
    earlier,
  );
  assert.deepEqual(earlier, savedEarlier);
  assert.deepEqual(current, savedCurrent);
  return changes;
}

test("marked text replays exactly with separate word changes and selective decisions", () => {
  const marks = [{ type: "bold" }, { type: "italic" }];
  const earlier = doc({
    type: "paragraph",
    content: [text("Der kleine Hund sieht den roten Mond.", marks)],
  });
  const current = doc({
    type: "paragraph",
    content: [text("Der große Hund sieht den blauen Mond.", marks)],
  });
  const changes = replay(earlier, current);
  assert.equal(changes.length, 2);
  assert.ok(changes.every((c) => c.kind === "text" && changeIndex(c) === 0));
  const partial = applyDecisions(
    current,
    changes,
    new Map([
      [0, { accepted: true }],
      [1, { accepted: false }],
    ]),
  );
  assert.equal(
    partial.content[0].content[0].text,
    "Der kleine Hund sieht den blauen Mond.",
  );
  assert.deepEqual(partial.content[0].content[0].marks, marks);
  assert.deepEqual(applyDecisions(current, changes, new Map()), current);
});

test("replays inserted and removed blocks including empty and repeated paragraphs", () => {
  const a = paragraph("Anfang");
  const repeated = paragraph("Wiederholt");
  const empty = paragraph("");
  const end = paragraph("Ende");
  for (const [earlier, current] of [
    [doc(a, repeated, empty, repeated, end), doc(a, end)],
    [doc(a, end), doc(a, repeated, empty, repeated, end)],
    [doc(a, empty, repeated, repeated, end), doc(a, repeated, empty, end)],
    [doc(empty, empty, end), doc(repeated, empty, end, empty)],
  ])
    replay(earlier, current);
});

test("replays rich links, images, lists and mark changes as intact blocks", () => {
  const link = (href) => ({
    type: "paragraph",
    content: [text("Quelle", [{ type: "link", attrs: { href } }])],
  });
  const image = (src) => ({ type: "image", attrs: { src, alt: "Bild" } });
  const list = (value) => ({
    type: "bulletList",
    content: [{ type: "listItem", content: [paragraph(value)] }],
  });
  const earlier = doc(
    link("https://example.org/a"),
    image("/a.png"),
    list("Alt"),
    { type: "paragraph", content: [text("Wort", [{ type: "bold" }])] },
  );
  const current = doc(
    link("https://example.org/b"),
    image("/b.png"),
    list("Neu"),
    paragraph("Wort"),
  );
  const changes = replay(earlier, current);
  assert.equal(changes.length, 4);
  assert.ok(changes.every((c) => c.kind === "block"));
});

test("Unicode changes use UTF-16 offsets and preserve combining marks", () => {
  const earlier = doc(paragraph("😀 Café e\u0301 und 東京 gehen 🐈 heim."));
  const current = doc(paragraph("😀 Café e\u0301 und 京都 gehen 🐕 heim."));
  const changes = replay(earlier, current);
  for (const c of changes) {
    assert.equal(c.kind, "text");
    assert.equal(c.source, current.content[0].content[0].text);
    assert.ok(c.from >= 0 && c.to <= c.source.length);
  }
});

test("identical inputs remain unchanged and produce no changes", () => {
  const input = doc(paragraph("Gleich"), paragraph(""));
  assert.deepEqual(replay(input, structuredClone(input)), []);
  assert.deepEqual(textDifferences("gleich", "gleich"), []);
  assert.deepEqual(changedRanges(["a"], ["a"]), []);
});

test("custom wording preserves word boundaries without adding spaces to punctuation", () => {
  const [word] = compareDocuments(
    doc(paragraph("Am Abend ging sie.")),
    doc(paragraph("Am Morgen ging sie.")),
  );
  assert.equal(withSpacing(word, "Mittag"), "Mittag ");
  assert.equal(withSpacing(word, "Mittag "), "Mittag ");
  const [duplicate, punctuation] = suggestions(
    doc(paragraph("Mara ging ging ...")),
  );
  assert.equal(withSpacing(duplicate, "allein"), " allein");
  assert.equal(withSpacing(duplicate, ""), "");
  assert.equal(withSpacing(punctuation, "!"), "!");
});

test("replays distinct empty paragraph representations exactly", () => {
  // Both forms are valid JSON representations of an empty paragraph.
  replay(doc({ type: "paragraph", content: [] }), doc(paragraph("")));
  replay(doc(paragraph("")), doc({ type: "paragraph", content: [] }));
});

test("suggestions apply rule replacements or a user override without mutating the document", () => {
  const input = doc(paragraph("Sie ging ging zum  Tor , dann..."));
  const saved = structuredClone(input);
  const changes = suggestions(input);
  assert.equal(changes.length, 4);
  assert.ok(
    changes.every(
      (c) => c.kind === "text" && c.rule.title.de && c.rule.reason.en,
    ),
  );
  assert.equal(
    applyDecisions(input, changes, acceptAll(changes)).content[0].content[0]
      .text,
    "Sie ging zum Tor, dann…",
  );
  const custom = new Map([[0, { accepted: true, custom: " blieb" }]]);
  assert.equal(
    applyDecisions(input, changes, custom).content[0].content[0].text,
    "Sie ging blieb zum  Tor , dann...",
  );
  assert.deepEqual(input, saved);
});

test("suggestions skip code and link marks, code blocks and plain URL/email tokens", () => {
  const input = doc(
    { type: "codeBlock", content: [text("Wort Wort...")] },
    {
      type: "paragraph",
      content: [
        text("Wort Wort...", [{ type: "code" }]),
        text("Wort Wort...", [
          { type: "link", attrs: { href: "https://example.org" } },
        ]),
      ],
    },
    paragraph(
      "https://example.org/a...b user@example.com www.example.org/a...b",
    ),
    paragraph("Wort Wort"),
  );
  const changes = suggestions(input);
  assert.equal(changes.length, 1);
  assert.deepEqual(changes[0].path, [3, 0]);
  assert.deepEqual(editorialFindings("that that had had"), []);
});

test("rejects stale text or block decisions", () => {
  const earlier = doc(paragraph("Alt"));
  const current = doc(paragraph("Neu"));
  const changes = compareDocuments(earlier, current);
  assert.throws(
    () => applyDecisions(doc(paragraph("XYZ")), changes, acceptAll(changes)),
    /Changed text/,
  );
  const blocks = compareDocuments(
    doc({ type: "image", attrs: { src: "/a" } }),
    doc({ type: "image", attrs: { src: "/b" } }),
  );
  assert.throws(
    () =>
      applyDecisions(
        doc({ type: "image", attrs: { src: "/c" } }),
        blocks,
        acceptAll(blocks),
      ),
    /Changed block/,
  );
});

test("rejects stale text even for a zero-width insertion", () => {
  const changes = compareDocuments(
    doc(paragraph("Hallo Welt")),
    doc(paragraph("Welt")),
  );
  assert.equal(changes.length, 1);
  assert.equal(changes[0].from, changes[0].to);
  assert.throws(
    () => applyDecisions(doc(paragraph("Fremd")), changes, acceptAll(changes)),
    /Changed text/,
  );
});

test("large unrelated comparisons terminate within a bounded subprocess", () => {
  // Isolate synchronous work so a regression cannot hang the test runner.
  const script = `const path = require('node:path');
    const fs = require('node:fs');
    const ts = require('typescript');
    const source = fs.readFileSync(path.join(${JSON.stringify(__dirname)}, '../src/lib/editorial-diff.ts'), 'utf8');
    const js = ts.transpileModule(source, {compilerOptions: {module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022}}).outputText;
    const exports = {}; new Function('exports', js)(exports);
    const a = Array.from({length: 12000}, (_, i) => 'old' + i);
    const b = Array.from({length: 12000}, (_, i) => 'new' + i);
    const ranges = exports.changedRanges(a, b);
    if (ranges.length !== 1 || ranges[0].oldTo !== a.length || ranges[0].to !== b.length) process.exit(1);`;
  const result = spawnSync(process.execPath, ["-e", script], {
    cwd: __dirname,
    timeout: 10000,
    encoding: "utf8",
  });
  assert.ifError(result.error);
  assert.equal(result.status, 0, result.stderr);
});
