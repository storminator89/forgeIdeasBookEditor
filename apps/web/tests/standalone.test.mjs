import assert from "node:assert/strict";
import { once } from "node:events";
import { test } from "node:test";
import { Document, HeadingLevel, Packer, Paragraph } from "docx";
import { api, book, create, origin } from "./studio.mjs";

test("book mutations require a matching origin and valid JSON fields", async () => {
  const denied = await fetch(origin + "/api/books", { method: "POST", body: "{}" });
  assert.equal(denied.status, 403);
  await api("/books", "POST", { title: "   " }, 400);
  const url = await book("Morgen");
  await api(url, "PATCH", { title: { set: "X" } }, 400);
  assert.equal((await api(url)).title, "Morgen");
  await api(url, "DELETE");
  await api(url, "DELETE", undefined, 404);
});

test("chapter changes are atomic, scoped and reject stale edits", async () => {
  const url = await book("Reise");
  const other = await book("Andere");
  const a = await create(url + "/characters", { name: "Ada" });
  const b = await create(other + "/characters", { name: "Bo" });
  const plot = await create(url + "/plot", { title: "Ankunft", characterIds: [a.id] });
  const chapter = await create(url + "/chapters", {
    content: "<p>Ein <em>Wort</em></p><p>Mehr</p>",
    characterIds: [a.id],
    plotPointIds: [plot.id],
  });
  assert.equal(chapter.wordCount, 3);
  const path = url + "/chapters/" + chapter.id;
  const version = { "X-Chapter-Version": chapter.updatedAt };
  const saved = await api(
    path,
    "PATCH",
    { content: "<p>Wol<strong>ken</strong> &amp; Meer</p>" },
    200,
    version,
  );
  await api(path, "PATCH", { content: "alt" }, 409, version);
  await api(path, "PATCH", { content: "falsch", characterIds: [b.id] }, 400);
  await api(path, "PATCH", { characterIds: [a.id, a.id] }, 400);
  await api(path, "PATCH", { characterIds: null }, 400);
  await api(other + "/chapters/" + chapter.id, "PATCH", { title: "falsch" }, 404);
  const unchanged = await api(path);
  assert.equal(unchanged.content, saved.content);
  assert.equal(unchanged.chapterCharacters[0].character.id, a.id);
  assert.equal(unchanged.chapterPlotPoints[0].plotPoint.id, plot.id);
  const result = await api(url + "/search", "POST", { query: "wolken & meer" });
  assert.equal(result.results[0].id, chapter.id);
  const preview = await api(other + "/ai/generate?chapterId=" + chapter.id);
  assert.equal(preview.context.currentChapter, null);
  await api(path, "PATCH", { characterIds: [], plotPointIds: [] });
  assert.deepEqual((await api(path)).chapterCharacters, []);
  assert.deepEqual((await api(path)).chapterPlotPoints, []);
});

test("character relations and plot references cannot cross books", async () => {
  const url = await book("A");
  const other = await book("B");
  const a = await create(url + "/characters", { name: "Anne" });
  const b = await create(url + "/characters", { name: "Bert" });
  const c = await create(other + "/characters", { name: "Carl" });
  const path = url + "/characters/" + a.id;
  const link = (id) => ({ relations: [{ relatedCharacterId: id, relationType: "friend" }] });
  await api(path, "PATCH", link(b.id));
  await api(path, "PATCH", link(c.id), 400);
  await api(path, "PATCH", link(a.id), 400);
  assert.equal((await api(path)).relationsFrom[0].relatedCharacter.id, b.id);
  await api(url + "/plot", "POST", { title: "X", characterIds: [c.id] }, 400);
  const plot = await create(url + "/plot", { title: "A", characterIds: [a.id] });
  await api(url + "/plot/" + plot.id, "PATCH", { title: "B", characterIds: [c.id] }, 400);
  assert.equal((await api(url + "/plot/" + plot.id)).title, "A");
});

for (const [resource, field] of [
  ["chapters", "chapterIds"],
  ["plot", "plotPointIds"],
]) {
  test(resource + " reordering requires a complete permutation", async () => {
    const url = (await book(resource)) + "/" + resource;
    const a = await create(url, { title: "A" });
    const b = await create(url, { title: "B" });
    await api(url, "PATCH", { [field]: [b.id] }, 409);
    await api(url, "PATCH", { [field]: [b.id, b.id] }, 400);
    await api(url, "PATCH", { [field]: [b.id, "unknown"] }, 409);
    assert.deepEqual(
      (await api(url)).map((v) => v.title),
      ["A", "B"],
    );
    await api(url, "PATCH", { [field]: [b.id, a.id] });
    assert.deepEqual(
      (await api(url)).map((v) => v.title),
      ["B", "A"],
    );
    await api(url + "/" + b.id, "DELETE");
    const [remaining] = await api(url);
    assert.equal(remaining.orderIndex, 0);
    assert.equal(remaining.updatedAt, a.updatedAt);
    const added = await create(url, { title: "C" });
    assert.equal(added.orderIndex, 1);
  });
}

function upload(name, content, type) {
  const data = new FormData();
  data.set("file", new Blob([content], { type }), name);
  return data;
}

test("import retains short chapters, prefaces, formatting, line breaks and literal markup", async () => {
  const doc = await api(
    "/books/import",
    "POST",
    upload("Test.md", "Vorwort\r\n\r\n# Eins & Zwei\r\n**Kurz.**\r\n## Ende\r\nZwei Worte", "text/markdown"),
  );
  assert.deepEqual(
    doc.book.chapters.map((c) => c.title),
    ["Einleitung", "Eins & Zwei", "Ende"],
  );
  assert.deepEqual(
    doc.book.chapters.map((c) => c.wordCount),
    [1, 1, 2],
  );
  assert.match(doc.book.chapters[1].content, /<strong>Kurz\.<\/strong>/);
  const plain = await api(
    "/books/import",
    "POST",
    upload("Test.txt", "Intro\r\nKapitel 1\r\n<b>Test</b>\r\nKapitel 2\r\nEnde", "text/plain"),
  );
  assert.equal(plain.chaptersImported, 3);
  assert.match(plain.book.chapters[1].content, /&lt;b&gt;Test/);
  await api("/books/import", "POST", upload("Leer.txt", "  ", "text/plain"), 400);
});

test("DOCX imports and malformed file errors work in the production bundle", async () => {
  const docx = await Packer.toBuffer(
    new Document({
      sections: [
        {
          children: [
            new Paragraph({ heading: HeadingLevel.HEADING_1, text: "Anfang" }),
            new Paragraph("Ein Satz."),
            new Paragraph({ heading: HeadingLevel.HEADING_1, text: "Ende" }),
            new Paragraph("Aus."),
          ],
        },
      ],
    }),
  );
  const result = await api("/books/import", "POST", upload("test.docx", docx, "application/octet-stream"));
  assert.deepEqual(
    result.book.chapters.map((c) => c.title),
    ["Anfang", "Ende"],
  );
  await api("/books/import", "POST", upload("bad.docx", "invalid", "text/plain"), 400);
});

test("image upload chooses the extension from the content and streams it back", async () => {
  const png = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFgAI/ScL1WQAAAABJRU5ErkJggg==",
    "base64",
  );
  await api("/upload", "POST", upload("bad.png", "not an image", "image/png"), 400);
  const { url } = await api("/upload", "POST", upload("cover.any", png, "image/png"));
  assert.match(url, /\.png$/);
  const response = await fetch(origin + url);
  assert.equal(response.headers.get("content-type"), "image/png");
  assert.deepEqual(Buffer.from(await response.arrayBuffer()), png);
  await api("/uploads/unknown.png", "GET", undefined, 404);
});

test("provider secrets stay masked and endpoint changes clear the stored key", async () => {
  for (const path of ["/settings", (await book("KI")) + "/ai-settings"]) {
    const saved = await api(path, "PATCH", { apiEndpoint: "https://one.example/v1", apiKey: "test-key" });
    assert.equal(saved.apiKey, "********");
    assert.equal((await api(path)).hasApiKey, true);
    const changed = await api(path, "PATCH", { apiEndpoint: "https://two.example/v1" });
    assert.equal(changed.hasApiKey, false);
  }
});

test("generation uses only the saved provider and supports streaming and JSON responses", async () => {
  const { createServer } = await import("node:http");
  const calls = [];
  let ignoreStream = false;
  const provider = createServer(async (req, res) => {
    let payload = "";
    for await (const chunk of req) payload += chunk;
    const body = JSON.parse(payload);
    calls.push({ path: req.url, auth: req.headers.authorization, body });
    if (body.stream && !ignoreStream) {
      res.writeHead(200, { "Content-Type": "text/event-stream" });
      res.write('data: {"choices":[{"delta":{"content":"Ein "}}]}\r\n\r\n');
      res.end('data: {"choices":[{"delta":{"content":"Märchen."}}]}\n\ndata: [DONE]\n\n');
    } else {
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ choices: [{ message: { content: "Eine Geschichte." } }] }));
    }
  });
  provider.listen(0, "127.0.0.1");
  await once(provider, "listening");
  try {
    const url = await book("Geschichte");
    const chapter = await create(url + "/chapters", { content: "<p>Ein Anfang.</p>" });
    const settings = {
      apiEndpoint: `http://127.0.0.1:${provider.address().port}/v1`,
      apiKey: "fixture-secret",
      temperature: 0,
    };
    await api(url + "/ai-settings", "PATCH", settings);
    const input = { prompt: "weiter", chapterId: chapter.id };
    const generated = await api(url + "/ai/generate", "POST", input);
    assert.equal(generated.text, "<p>Eine Geschichte.</p>");
    for (const [action, data] of [
      ["generate", { ...input, stream: true }],
      ["inline", { action: "continue", text: "Test" }],
    ]) {
      const response = await fetch(origin + "/api" + url + "/ai/" + action, {
        method: "POST",
        headers: { origin, "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
      const events = await response.text();
      assert.equal(response.status, 200);
      assert.match(events, /event: token/);
      assert.match(events, /event: done/);
      assert.match(events, /Ein Märchen\./);
    }
    ignoreStream = true;
    for (const [action, inputData, expected] of [
      ["generate", { ...input, stream: true }, "<p>Eine Geschichte.</p>"],
      ["inline", { action: "rewrite", text: "Test" }, "Eine Geschichte."],
    ]) {
      const result = await fetch(origin + "/api" + url + "/ai/" + action, {
        method: "POST",
        headers: { origin, "Content-Type": "application/json" },
        body: JSON.stringify(inputData),
      });
      assert.equal(result.status, 200);
      assert.match(result.headers.get("content-type"), /text\/event-stream/);
      assert.equal(await result.text(), `event: done\ndata: ${JSON.stringify({ text: expected })}\n\n`);
    }
    await api(url + "/ai/generate", "POST", { prompt: 123 }, 400);
    await api(url + "/ai/inline", "POST", { action: "rewrite", text: "   " }, 400);
    assert.equal(calls.length, 5);
    for (const call of calls) {
      assert.equal(call.path, "/v1/chat/completions");
      assert.equal(call.auth, "Bearer fixture-secret");
      assert.equal(call.body.temperature, 0);
    }
  } finally {
    provider.closeAllConnections();
    await new Promise((resolve) => provider.close(resolve));
  }
});
