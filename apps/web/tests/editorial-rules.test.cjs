const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const ts = require("typescript");

const source = fs.readFileSync(
  path.join(__dirname, "../src/lib/editorial-rules.ts"),
  "utf8",
);
const { outputText } = ts.transpileModule(source, {
  compilerOptions: {
    module: ts.ModuleKind.CommonJS,
    target: ts.ScriptTarget.ES2022,
  },
});
const rules = {};
vm.runInNewContext(outputText, { exports: rules });
const find = (text) => Array.from(rules.editorialFindings(text));
const edits = (text) =>
  find(text).map(({ from, to, replacement }) => [from, to, replacement]);

test("detects repeated words with UTF-16 offsets and bilingual explanations", () => {
  const text = "😀 Sie ging ging zum Café.";
  assert.deepEqual(edits(text), [[11, 16, ""]]);
  const [finding] = find(text);
  for (const field of [
    finding.title.de,
    finding.title.en,
    finding.reason.de,
    finding.reason.en,
  ]) {
    assert.ok(field.length > 0);
  }
  assert.deepEqual(edits("She walked walked home."), [[10, 17, ""]]);
});

test("handles Unicode words and canonical equivalence without matching substrings", () => {
  assert.equal(find("Café Cafe\u0301 war offen.").length, 1);
  assert.equal(find("ging gingartig und ging2 ging2").length, 0);
  assert.equal(find("überall überall").length, 1);
});

test("offers precise, ordered and non-overlapping edits", () => {
  const text = "Sie ging  ging zum  Tor , dann...";
  const findings = find(text);
  let end = 0;
  let result = "";
  for (const finding of findings) {
    assert.ok(finding.from >= end && finding.to > finding.from);
    result += text.slice(end, finding.from) + finding.replacement;
    end = finding.to;
  }
  assert.equal(result + text.slice(end), "Sie ging zum Tor, dann…");
  assert.equal(findings.length, 4);
});

test("leaves grammatical repetitions, indentation, numbers and links alone", () => {
  for (const text of [
    "Die die das das und sehr sehr gut.",
    "I know that that is true; it had had a name.",
    "  Ein Satz.  ",
    "3.14  12:30  1,000  1...2  ....",
    "https://example.com/a...b?q=1,2 www.example.org/a...b user@example.com",
    "foo.foo foo@example.com",
    "first\nfirst",
  ])
    assert.equal(find(text).length, 0, text);
});

test("suggests punctuation and spacing without changing existing ellipses", () => {
  assert.deepEqual(edits("Hallo  Welt ! …"), [
    [5, 7, " "],
    [11, 12, ""],
  ]);
  assert.deepEqual(edits("Wait... now."), [[4, 7, "…"]]);
  assert.deepEqual(edits("Stille ..."), [[7, 10, "…"]]);
  assert.deepEqual(edits("Hallo ."), [[5, 6, ""]]);
});
