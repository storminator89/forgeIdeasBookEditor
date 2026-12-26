const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const ts = require("typescript");

const source = fs.readFileSync(
  path.join(__dirname, "../src/lib/library.ts"),
  "utf8",
);
const { outputText } = ts.transpileModule(source, {
  compilerOptions: {
    module: ts.ModuleKind.CommonJS,
    target: ts.ScriptTarget.ES2022,
  },
});
const library = {};
const localStorage = {};
vm.runInNewContext(outputText, { exports: library, localStorage });

const books = [
  {
    id: "a",
    title: "Band 10",
    genre: "Krimi",
    createdAt: "2025-01-01",
    updatedAt: "2025-02-25",
    author: "Ilse Märk",
  },
  {
    id: "b",
    title: "Band 2",
    genre: "Abenteuer",
    createdAt: "2025-02-01",
    updatedAt: "2025-02-02",
    description: "Im Gebirge",
  },
  {
    id: "c",
    title: "Allein",
    genre: null,
    createdAt: "2025-01-15",
    updatedAt: "2025-01-16",
  },
];
function select(changes) {
  return library
    .collectBooks(books, {
      locale: "de-DE",
      query: "",
      genre: "",
      sort: "updated",
      shelf: "all",
      favorites: new Set(["b"]),
      visits: new Map([
        ["a", { openedAt: 12 }],
        ["c", { openedAt: 20 }],
      ]),
      ...changes,
    })
    .map((book) => book.id)
    .join("");
}

test("library search handles missing metadata, accents, case and combined filters", () => {
  assert.equal(select({ query: " MÄRK " }), "a");
  assert.equal(select({ query: "gebirg", genre: "Abenteuer" }), "b");
  assert.equal(select({ query: "gebirg", genre: "Krimi" }), "");
  assert.equal(select({ query: "Band", shelf: "favorites" }), "b");
});

test("recent shelf excludes unvisited projects and sorts by last opened", () => {
  assert.equal(select({ shelf: "recent", sort: "opened" }), "ca");
  assert.equal(select({ shelf: "recent", sort: "updated" }), "ac");
});

test("numeric titles and creation dates sort without mutating API results", () => {
  assert.equal(select({ sort: "title" }), "cba");
  assert.equal(select({ sort: "newest" }), "bca");
  assert.equal(books.map((b) => b.id).join(""), "abc");
});

test("chapter resume prioritizes exact visits, then active, unfinished and completed chapters", () => {
  const chapters = ["completed", "draft", "in_progress"].map((status, i) => ({
    id: String(i),
    status,
    wordCount: i,
  }));
  assert.equal(library.chapterToResume(chapters, "0").id, "0");
  assert.equal(library.chapterToResume(chapters, "deleted").id, "2");
  assert.equal(library.chapterToResume(chapters.slice(0, 2)).id, "1");
  assert.equal(library.chapterToResume(chapters.slice(0, 1)).id, "0");
  assert.equal(library.chapterToResume([]), undefined);
  assert.equal(library.projectWords({ chapters }), 3);
});

test("invalid or denied storage never blocks access to a book", () => {
  for (const raw of ["{", "null", '{"id":"1","openedAt":"yesterday"}']) {
    localStorage.getItem = () => raw;
    assert.equal(library.readVisit("a"), undefined);
  }
  localStorage.getItem = () => {
    throw new Error("disabled");
  };
  assert.equal(library.readVisit("a"), undefined);
  localStorage.getItem = (key) =>
    key === "forge-last-chapter:a" ? '{"id":"1","openedAt":23}' : null;
  assert.equal(library.readVisit("a").openedAt, 23);
});

test("starter art is consistent across languages", () => {
  library.genres.forEach(({ de, en }, index) => {
    assert.equal(library.coverEdition("Buch", de), index);
    assert.equal(library.coverEdition("Book", en), index);
  });
});
