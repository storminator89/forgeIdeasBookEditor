const assert = require("node:assert/strict");
const { test } = require("node:test");
require("tsx/cjs");
const { retrieve } = require("../src/lib/ai/retrieve.ts");

test("Muse retrieves rare names late in a long book and bounds excerpts", () => {
  const sources = Array.from({ length: 40 }, (_, i) => ({
    title: "Kapitel " + i,
    area: "chapters",
    text: "Der Wind ".repeat(1000),
  }));
  sources.at(-1).text += "Am Ende erschien Élodie.";
  const selected = retrieve(sources, "Wann erschien Élodie?", "plot");
  assert.match(selected[0].text, /Élodie/);
  assert.equal(selected.length, 9);
  assert.ok(selected.every((s, i) => s.id === i + 1 && s.text.length <= 1500));
  assert.equal(selected.filter((s) => s.title === "Kapitel 0").length, 3);
});

test("Muse favors the current writing task and supports empty books", () => {
  assert.deepEqual(retrieve([], "Frage", "plot"), []);
  const sources = ["plot", "characters", "world"].map((area) => ({ area, title: "Skye", text: "" }));
  assert.equal(retrieve(sources, "Skye", "world")[0].area, "world");
});

const { formatContextForPrompt } = require("../src/lib/ai/manuscript-context.ts");
test("long manuscripts preserve the last scene and retrieve relevant earlier evidence inside a fixed budget", () => {
  const chapter = (n, content) => ({
    orderIndex: n,
    title: "Kapitel " + (n + 1),
    summary: "Kapitelplan " + (n + 1),
    content,
  });
  const data = {
    book: { title: "Rückkehr", genre: "Krimi", language: "de" },
    characters: [{ name: "Inez", appearance: "Ein roter Mantel", motivation: "Im Hafen umkehren." }],
    plotPoints: [],
    worldElements: [],
    previousChapters: [
      chapter(
        0,
        "<p>" + "Gras und Wolken. ".repeat(5000) + 'Eichenring im Brunnen.</p><img src="GEHEIM">',
      ),
      chapter(1, "Stille. ".repeat(8000) + "Die Fähre legt an."),
    ],
    currentChapter: chapter(2, "Nur am Cursor"),
    nextChapters: [chapter(3, "Vertraulich")],
    totalChapterCount: 4,
  };
  const value = formatContextForPrompt(data, { query: "Eichenring" });
  const ctx = JSON.parse(value);
  assert.match(value, /Eichenring im Brunnen/);
  assert.match(value, /Die Fähre legt an/);
  assert.match(value, /Ein roter Mantel/);
  assert.doesNotMatch(value, /GEHEIM|Nur am Cursor|Vertraulich/);
  assert.ok(ctx.earlierExcerpts.reduce((n, row) => n + row.text.length, 0) <= 14000);
  const noChapters = formatContextForPrompt(data, { includeChapters: false });
  assert.doesNotMatch(noChapters, /Fähre|Brunnen|Kapitelplan [124]/);
  assert.match(noChapters, /Kapitelplan 3/);
});
