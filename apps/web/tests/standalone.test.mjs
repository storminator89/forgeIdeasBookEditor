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
    upload(
      "Test.md",
      "Vorwort\r\n\r\n# Eins & Zwei\r\n**Kurz.**\r\n## Ende\r\nZwei Worte",
      "text/markdown",
    ),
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
  const result = await api(
    "/books/import",
    "POST",
    upload("test.docx", docx, "application/octet-stream"),
  );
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
    const saved = await api(path, "PATCH", {
      apiEndpoint: "https://one.example/v1",
      apiKey: "test-key",
    });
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
    await create(url + "/chapters", {
      content: "<p>Geheime Szene</p>",
      summary: "Geheimer Plan",
    });
    const chapter = await create(url + "/chapters", { content: "<p>Ein Anfang.</p>" });
    const settings = {
      apiEndpoint: `http://127.0.0.1:${provider.address().port}/v1`,
      apiKey: "fixture-secret",
      temperature: 0,
      maxTokens: 768,
    };
    await api(url + "/ai-settings", "PATCH", settings);
    const input = {
      prompt: "weiter",
      chapterId: chapter.id,
      includeChapters: false,
      targetLength: "long",
      maxTokens: 9000,
    };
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
    assert.doesNotMatch(JSON.stringify(calls[0].body.messages), /Geheime Szene|Geheimer Plan/);
    for (const call of calls) {
      assert.equal(call.path, "/v1/chat/completions");
      assert.equal(call.auth, "Bearer fixture-secret");
      assert.equal(call.body.temperature, 0);
      assert.equal(call.body.max_tokens, 768);
    }
  } finally {
    provider.closeAllConnections();
    await new Promise((resolve) => provider.close(resolve));
  }
});

test("Muse inherits the central key, isolates excerpts and honors context opt-out", async () => {
  const { createServer } = await import("node:http");
  const calls = [];
  const provider = createServer(async (req, res) => {
    let body = "";
    for await (const part of req) body += part;
    calls.push({ url: req.url, auth: req.headers.authorization, body: JSON.parse(body) });
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ choices: [{ message: { content: "Im Turm [1]." } }] }));
  });
  provider.listen(0, "127.0.0.1");
  await once(provider, "listening");
  try {
    const path = await book("Tagebuch");
    const bookId = path.split("/").at(-1);
    const input = {
      bookId,
      question: "Wo ist Marta?",
      useBook: true,
      area: "editor",
      locale: "de",
      history: [],
    };
    await api("/ai/muse", "POST", input, 409);
    await api("/ai/muse", "POST", { ...input, apiEndpoint: "https://other.example" }, 400);
    const apiEndpoint = "http://127.0.0.1:" + provider.address().port + "/v1";
    await api("/settings", "PATCH", {
      apiEndpoint,
      model: "test-muse",
      apiKey: "muse-fixture",
      temperature: 0,
    });
    const copied = await api(path + "/ai-settings");
    await api("/ai/muse", "POST", { ...input, providerVersion: "stale" }, 409);
    assert.equal(calls.length, 0);
    assert.equal(copied.inherited, true);
    assert.equal(copied.apiKey, "********");
    assert.equal(copied.apiEndpoint, apiEndpoint);
    await create(path + "/characters", {
      name: "Marta",
      motivation: "Sucht den Schlüssel",
      notes: "Private Randnotiz",
    });
    await create(path + "/chapters", {
      content: '<p>Turm am Meer.</p><img src="data:image/png;base64,PRIVAT">',
    });
    await create((await book("Nebenprojekt")) + "/chapters", { content: "Anderes Manuskript" });
    for (const useBook of [true, false]) {
      const res = await fetch(origin + "/api/ai/muse", {
        method: "POST",
        headers: { origin, "Content-Type": "application/json" },
        body: JSON.stringify({
          ...input,
          useBook,
          selection: "Satz",
          history: [{ question: "Eins", answer: "Zwei" }],
        }),
      });
      assert.equal(res.status, 200);
      const events = await res.text();
      assert.match(events, /event: done/);
      const call = calls.at(-1);
      assert.equal(call.url, "/v1/chat/completions");
      assert.equal(call.auth, "Bearer muse-fixture");
      assert.equal(call.body.model, "test-muse");
      assert.equal(call.body.temperature, 0);
      assert.equal(call.body.messages.at(-2).content, "Zwei");
      const payload = JSON.stringify(call.body);
      assert.doesNotMatch(events + payload, /Private Randnotiz|PRIVAT|Anderes Manuskript|muse-fixture/);
      for (const value of [events, payload]) {
        assert.equal(value.includes("Sucht den Schlüssel"), useBook);
        assert.equal(value.includes("Turm am Meer"), useBook);
      }
    }
  } finally {
    provider.closeAllConnections();
    await new Promise((resolve) => provider.close(resolve));
  }
});

test("wizard handles plain JSON questions, saves one complete outline and verifies the provider", async () => {
  const { createServer } = await import("node:http");
  const calls = [];
  const provider = createServer(async (req, res) => {
    let body = "";
    for await (const part of req) body += part;
    calls.push(JSON.parse(body));
    const content =
      calls.length === 1
        ? "OK"
        : JSON.stringify([
            { id: "where", type: "text", question: "An welchem Ort?" },
            { id: "when", type: "text", question: "Wann?" },
          ]);
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ choices: [{ message: { content } }] }));
  });
  provider.listen(0, "127.0.0.1");
  await once(provider, "listening");
  try {
    await api("/settings", "PATCH", {
      apiEndpoint: "http://127.0.0.1:" + provider.address().port + "/v1",
      model: "fixture",
      apiKey: "example",
    });
    await api("/settings/check", "POST", { prompt: "ignore me" }, 400);
    const check = await api("/settings/check", "POST", {});
    assert.ok(check.duration >= 0);
    assert.deepEqual(calls[0].messages, [{ role: "user", content: "Reply with OK only." }]);
    const { questions } = await api("/ai/story-wizard", "POST", {
      action: "questions",
      storyIdea: "Nacht am Meer",
    });
    assert.equal(questions[0].id, "where");
    const outline = {
      book: { title: "Schattenspiel" },
      characters: [{ name: "Lena" }],
      plotPoints: [{ title: "Beginn" }, { title: "Ende" }],
      worldElements: [{ name: "Markt" }],
      chapterOutline: [{ title: "Prolog", summary: "Erster Akt" }, { title: "Epilog" }],
    };
    await api("/books/from-outline", "POST", { ...outline, worldElements: [{ name: "" }] }, 400);
    assert.ok(!(await api("/books")).some((b) => b.title === "Schattenspiel"));
    const { id } = await create("/books/from-outline", outline);
    const path = "/books/" + id;
    const project = await api(path);
    assert.deepEqual(
      project.chapters.map((c) => c.orderIndex),
      [0, 1],
    );
    assert.equal(project.characters[0].name, "Lena");
    assert.equal(project.plotPoints[1].title, "Ende");
    assert.equal(project.worldElements[0].name, "Markt");
    assert.equal((await api(path + "/ai-settings")).apiKey, "********");
    const preview = await api("/ai/muse", "POST", {
      area: "world",
      question: "Markt",
      bookId: id,
      history: [],
      locale: "de",
      useBook: true,
      preview: true,
    });
    assert.equal(preview.sources[0].title, "Markt");
    assert.equal(calls.length, 2);
    const res = await fetch(origin + "/api/ai/muse", {
      method: "POST",
      headers: { origin, "Content-Type": "application/json" },
      body: JSON.stringify({
        area: "world",
        question: "Wo?",
        bookId: id,
        history: [],
        locale: "de",
        useBook: true,
        excerpts: [preview.sources[0]],
      }),
    });
    assert.equal(res.status, 200);
    await res.text();
    const sent = JSON.parse(calls.at(-1).messages[1].content);
    assert.equal(sent.sources.length, 1);
    assert.equal(sent.sources[0].title, "Markt");
    assert.doesNotMatch(JSON.stringify(sent), /Lena/);
  } finally {
    provider.closeAllConnections();
    await new Promise((resolve) => provider.close(resolve));
  }
});

test("one saved key powers model discovery, images, references, speech, seeking and long chapters", async () => {
  const { createServer } = await import("node:http");
  const calls = [];
  const png =
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIW2P4//8/AwAI/AL+KDvKAAAAAElFTkSuQmCC";
  const mock = createServer(async (req, res) => {
    const bytes = [];
    for await (const chunk of req) bytes.push(chunk);
    const body = Buffer.concat(bytes).toString();
    calls.push({ url: req.url, body, key: req.headers.authorization });
    if (req.url.endsWith("/models")) {
      res.end(
        JSON.stringify({
          data: ["gpt-image-2", "gpt-4o-mini-tts", "gpt-4o", "whisper-1", "gpt-audio-1.5"].map(
            (id) => ({
              id,
            }),
          ),
        }),
      );
    } else if (req.url.includes("chat/completions")) {
      const data = Buffer.from("ID3-chat-fixture").toString("base64");
      res.end(
        JSON.stringify({
          choices: [
            {
              finish_reason: body.includes("partial") ? "length" : "stop",
              message: { audio: { data } },
            },
          ],
        }),
      );
    } else if (req.url.includes("images")) {
      res.end(
        JSON.stringify({
          data: [{ b64_json: body.includes("broken") ? "not an image" : png }],
        }),
      );
    } else {
      const { response_format } = JSON.parse(body);
      res.writeHead(200, { "Content-Type": "audio/" + response_format });
      res.end(response_format === "pcm" ? Buffer.alloc(500) : Buffer.from("ID3-short-fixture"));
    }
  });
  mock.listen(0, "127.0.0.1");
  await once(mock, "listening");
  try {
    const a = await book("Altes Buch");
    const endpoint = "http://127.0.0.1:" + mock.address().port + "/v1";
    const saved = await api("/settings", "PATCH", {
      apiEndpoint: endpoint,
      apiKey: "central-test",
      model: "gpt-4o",
    });
    const b = await book("Neues Buch");
    for (const path of [a, b]) {
      const config = await api(path + "/ai-settings");
      assert.equal(config.inherited, true);
      assert.equal(config.apiEndpoint, endpoint);
      assert.equal(config.updatedAt, saved.updatedAt);
      assert.equal(config.apiKey, "********");
      assert.equal((await api(path)).aiSettings.model, "gpt-4o");
    }
    const models = await api("/settings/models?bookId=" + a.split("/").at(-1));
    assert.deepEqual(models.text, ["gpt-4o"]);
    assert.deepEqual(models.image, ["gpt-image-2"]);
    assert.deepEqual(models.speech.sort(), ["gpt-4o-mini-tts", "gpt-audio-1.5"]);
    await api("/settings/models?url=https://elsewhere.example", "GET", undefined, 400);
    const common = { title: "Mara", providerVersion: saved.updatedAt };
    const image = {
      ...common,
      kind: "image",
      model: models.image[0],
      prompt: "Mara am Kai",
      size: "1024x1536",
      quality: "low",
    };
    await api(a + "/media", "POST", { ...image, model: models.text[0] }, 400);
    await api(a + "/media", "POST", { ...image, apiEndpoint: endpoint }, 400);
    await api(a + "/media", "POST", { ...image, providerVersion: "stale" }, 409);
    assert.equal(calls.length, 1);
    const created = await create(a + "/media", image);
    assert.equal(calls.at(-1).url, "/v1/images/generations");
    assert.equal(JSON.parse(calls.at(-1).body).prompt, image.prompt);
    const bytes = Buffer.from(await (await fetch(origin + created.url)).arrayBuffer());
    assert.equal(bytes.toString("base64"), png);
    await api(b + "/media", "POST", { ...image, reference: created.id }, 404);
    await api("/media", "POST", { ...image, reference: created.id }, 404);
    await create(a + "/media", { ...image, reference: created.id });
    assert.equal(calls.at(-1).url, "/v1/images/edits");
    assert.match(calls.at(-1).body, /name="image"/);
    await api(a + "/media", "POST", { ...image, prompt: "broken" }, 502);
    const count = calls.length;
    const form = new FormData();
    form.append("studio", "1");
    form.append("bookId", a.split("/").at(-1));
    form.append("title", "Mara");
    form.append("file", new Blob([Buffer.from(png, "base64")], { type: "image/png" }), "island.png");
    const upload = await api("/upload", "POST", form);
    assert.equal(upload.asset.model, "local-upload");
    assert.equal(upload.asset.title, "Mara");
    await api(b + "/media", "POST", { ...image, references: [upload.asset.id] }, 404);
    await api(a + "/media", "POST", { ...image, references: [upload.asset.id, upload.asset.id] }, 400);
    await api(
      a + "/media",
      "POST",
      { ...image, references: [created.id], reference: upload.asset.id },
      400,
    );
    await api(
      a + "/media",
      "POST",
      { ...image, references: [created.id, upload.asset.id, "missing"] },
      404,
    );
    assert.equal(calls.length, count);
    await create(a + "/media", { ...image, references: [created.id, upload.asset.id] });
    const multipart = calls.at(-1);
    assert.equal(multipart.url, "/v1/images/edits");
    assert.equal(multipart.body.split('name="image[]"').length, 3);
    assert.ok(
      multipart.body.indexOf(created.url.split("/").at(-1)) < multipart.body.indexOf(upload.filename),
    );
    const speech = {
      ...common,
      kind: "speech",
      model: models.speech[0],
      input: "Wolken über dem Turm.",
      voice: "marin",
      instructions: "Ruhig",
      speed: 1.05,
    };
    const short = await create(a + "/media", speech);
    assert.equal(calls.at(-1).url, "/v1/audio/speech");
    assert.equal(JSON.parse(calls.at(-1).body).input, speech.input);
    const partial = await fetch(origin + short.url, { headers: { Range: "bytes=0-2" } });
    assert.equal(partial.status, 206);
    assert.equal(await partial.text(), "ID3");
    assert.equal((await fetch(origin + short.url, { headers: { Range: "bytes=9999-" } })).status, 416);
    const start = calls.length;
    const input = "Eine dunkle Nacht. ".repeat(320).trimEnd();
    const long = await create(a + "/media", { ...speech, input });
    assert.ok(calls.length - start >= 3);
    assert.equal(
      calls
        .slice(start)
        .map((c) => JSON.parse(c.body).input)
        .join(""),
      input,
    );
    const wav = Buffer.from(await (await fetch(origin + long.url)).arrayBuffer());
    assert.equal(wav.toString("ascii", 0, 4), "RIFF");
    assert.equal(wav.readUInt32LE(40), 500 * (calls.length - start));
    assert.equal(wav.length, wav.readUInt32LE(40) + 44);
    const line = { ...speech, model: "gpt-audio-1.5", voice: "alloy", speed: 1 };
    await api(a + "/media", "POST", { ...line, input }, 400);
    await api(a + "/media", "POST", { ...line, input: "partial" }, 502);
    const preview = await create(a + "/media", line);
    assert.equal(calls.at(-1).url, "/v1/chat/completions");
    const chat = JSON.parse(calls.at(-1).body);
    assert.deepEqual(chat.modalities, ["text", "audio"]);
    assert.deepEqual(chat.audio, { voice: "alloy", format: "mp3" });
    assert.equal(chat.store, false);
    assert.equal(chat.messages[1].content, line.input);
    assert.equal(await (await fetch(origin + preview.url)).text(), "ID3-chat-fixture");
    const role = await create(a + "/characters", {
      name: "Inez",
      voiceProfile: { voice: "sage", speed: 0.9, instructions: "Heiser." },
    });
    const other = await create(b + "/characters", {
      name: "Ada",
      voiceProfile: { voice: "nova", speed: 1, instructions: "Leise." },
    });
    const script = {
      ...speech,
      input: "»Zwei Stunden«, sagte Inez. »Es wird knapp.«",
      roles: [role.id, null, role.id],
    };
    const before = calls.length;
    await api(a + "/media", "POST", { ...script, roles: [role.id, null, other.id] }, 400);
    await api(a + "/media", "POST", { ...script, roles: [role.id] }, 400);
    await api(a + "/media", "POST", { ...script, model: "gpt-audio-1.5", speed: 1 }, 400);
    await api("/media", "POST", script, 400);
    assert.equal(calls.length, before);
    const full = await create(a + "/media", script);
    assert.match(full.url, /\.wav$/);
    const segments = calls.slice(before).map((c) => JSON.parse(c.body));
    assert.deepEqual(
      segments.map((s) => s.voice),
      ["sage", "marin", "sage"],
    );
    assert.deepEqual(
      segments.map((s) => s.speed),
      [0.9, 1.05, 0.9],
    );
    assert.deepEqual(
      segments.map((s) => s.instructions),
      ["Heiser.", "Ruhig", "Heiser."],
    );
    assert.equal(segments.map((s) => s.input).join(""), script.input);
    assert.equal((await api(a + "/media")).length, 8);
    assert.deepEqual(await api(b + "/media"), []);
    assert.ok(calls.every((c) => c.key === "Bearer central-test"));
    await api(a + "/ai-settings", "PATCH", {
      apiEndpoint: endpoint,
      apiKey: "book-secret",
      model: "other",
    });
    assert.equal((await api(a + "/ai-settings")).inherited, false);
    await api("/settings/models?bookId=" + a.split("/").at(-1));
    assert.equal(calls.at(-1).key, "Bearer book-secret");
    await api("/settings", "PATCH", { apiKey: "changed" });
    const back = await api(a + "/ai-settings", "DELETE");
    assert.equal(back.inherited, true);
    await api("/settings/models?bookId=" + a.split("/").at(-1));
    assert.equal(calls.at(-1).key, "Bearer changed");
    await api("/settings", "DELETE");
    assert.equal((await api(a + "/ai-settings")).hasApiKey, false);
    assert.equal((await api(b + "/ai-settings")).hasApiKey, false);
  } finally {
    mock.closeAllConnections();
    await new Promise((r) => mock.close(r));
  }
});

test("Git records exact draft origins, restores chapters and projects, and exports a portable history", async () => {
  const { execFileSync } = await import("node:child_process");
  const { writeFile, rm, readFile } = await import("node:fs/promises");
  const { join } = await import("node:path");
  const { directory } = await import("./studio.mjs");
  const path = await book("Ein Git-Buch");
  const id = path.split("/").at(-1);
  const first = await create(path + "/characters", { name: "Mara", appearance: "Mantel" });
  const second = await create(path + "/characters", {
    name: "Jonas",
    relations: [{ relatedCharacterId: first.id, relationType: "family" }],
  });
  const world = await create(path + "/world", { name: "Insel Skye" });
  const plot = await create(path + "/plot", { title: "Das Licht", characterIds: [first.id] });
  const chapter = await create(path + "/chapters", {
    title: "Bei Ebbe",
    content: "<p>Satz 1.</p>",
    notes: "Private Notizen",
    characterIds: [first.id, second.id],
    plotPointIds: [plot.id],
  });
  const url = path + "/chapters/" + chapter.id;
  const log = path + "/history";
  const read = () => api(log + "?chapterId=" + chapter.id);
  const original = await read();
  assert.equal(original.entries.length, 1);
  assert.equal(original.ready, true);
  const initial = original.head;
  await api(log, "POST", {
    action: "checkpoint",
    expected: initial,
    label: "Vor der Überarbeitung",
    chapterId: chapter.id,
  });
  const ai = await api(url, "PATCH", { content: "<p>KI ergänzt.</p>" }, 200, {
    "X-Chapter-Version": chapter.updatedAt,
    "X-Draft-Origin": "ai",
  });
  const manual = await api(url, "PATCH", { content: "<p>Meine Fassung.</p>" }, 200, {
    "X-Chapter-Version": ai.updatedAt,
  });
  await api(url, "PATCH", { content: "<p>Veraltet.</p>" }, 409, {
    "X-Chapter-Version": ai.updatedAt,
  });
  const recent = await read();
  assert.deepEqual(
    recent.entries.map((row) => row.origin),
    ["manual", "ai", "checkpoint", "manual"],
  );
  assert.ok(recent.entries.every((entry) => /^[a-f0-9]{40}$/.test(entry.oid)));
  const mark = await api(log + "?q=" + encodeURIComponent("Überarbeitung"));
  assert.deepEqual(
    mark.entries.map((e) => e.seq),
    [recent.entries[2].seq],
  );
  const byID = await api(log + "?q=" + recent.entries[1].oid.slice(0, 8).toUpperCase() + "&origin=ai");
  assert.deepEqual(
    byID.entries.map((e) => e.seq),
    [recent.entries[1].seq],
  );
  assert.deepEqual((await api(log + "?q=Private%20Notizen")).entries, []);
  await api(log + "?q=" + "a".repeat(161), "GET", undefined, 400);
  const trace = (seq) => api(log + "?trace=" + seq + "&chapterId=" + chapter.id);
  const proposed = await trace(recent.entries[1].seq);
  assert.deepEqual(proposed.parts, [{ text: "KI ergänzt.", words: 2, source: recent.entries[1].seq }]);
  assert.equal(proposed.sources[recent.entries[1].seq].origin, "ai");
  assert.doesNotMatch(JSON.stringify(proposed), /Private Notizen/);
  assert.equal((await trace(recent.entries[2].seq)).parts[0].source, initial);
  await api(log + "?trace=0&chapterId=" + chapter.id, "GET", undefined, 400);
  await api(log + "?trace=" + initial, "GET", undefined, 400);
  await api(log + "?trace=" + initial + "&chapterId=other", "GET", undefined, 404);
  const diff = await api(log + "?seq=" + recent.entries[1].seq);
  assert.equal(diff.before.content, chapter.content);
  assert.equal(diff.after.content, ai.content);
  assert.equal(diff.references.after[first.id], "Mara");
  assert.equal(diff.references.after[plot.id], "Das Licht");
  assert.equal(
    (await api(log + "?seq=" + recent.entries[1].seq + "&compare=" + initial)).current.content,
    chapter.content,
  );
  assert.equal(diff.labels["chapter-" + chapter.id + ".json"], "Bei Ebbe");
  assert.deepEqual(
    (await api(log + "?origin=ai")).entries.map((c) => c.seq),
    [recent.entries[1].seq],
  );
  await api(log + "?origin=unrecognized", "GET", undefined, 400);
  assert.equal(diff.current.content, manual.content);
  const foreign = await book("Nebenbuch");
  await api(foreign + "/history?seq=" + recent.head, "GET", undefined, 404);
  await api(
    foreign + "/history?trace=" + recent.head + "&chapterId=" + chapter.id,
    "GET",
    undefined,
    404,
  );
  await api(
    log + "?seq=" + initial + "&compare=" + (await api(foreign + "/history")).head,
    "GET",
    undefined,
    404,
  );
  await api(
    foreign + "/history",
    "POST",
    { action: "restore", seq: initial, expected: recent.head },
    404,
  );
  await api(
    log,
    "POST",
    { action: "restore", seq: initial, expected: initial, chapterId: chapter.id },
    409,
  );
  await api(log, "POST", {
    action: "restore",
    seq: initial,
    expected: recent.head,
    chapterId: chapter.id,
  });
  const restored = await api(url);
  assert.equal(restored.content, chapter.content);
  assert.equal(restored.chapterCharacters.length, 2);
  assert.equal(restored.chapterPlotPoints.length, 1);
  assert.equal((await read()).entries[0].origin, "restore");
  const restoredTrace = await trace((await read()).head);
  assert.equal(restoredTrace.parts[0].source, initial);
  assert.equal(restoredTrace.sources[initial].origin, "manual");
  await api(url, "PATCH", { content: "old" }, 409, { "X-Chapter-Version": manual.updatedAt });
  await api(url, "DELETE");
  await api(path + "/characters/" + first.id, "DELETE");
  await api(path + "/world/" + world.id, "DELETE");
  await api(path + "/plot/" + plot.id, "DELETE");
  await api(log, "POST", {
    action: "restore",
    seq: initial,
    expected: (await api(log)).head,
    chapterId: chapter.id,
  });
  const partial = await api(url);
  assert.equal(partial.content, chapter.content);
  assert.deepEqual(
    partial.chapterCharacters.map((link) => link.characterId),
    [second.id],
  );
  assert.equal(partial.chapterPlotPoints.length, 0);
  await api(path, "PATCH", { title: "Später" });
  await api(path + "/ai-settings", "PATCH", {
    apiKey: "redacted-secret",
    systemPrompt: "private instructions",
  });
  await api(log, "POST", { action: "restore", seq: initial, expected: (await api(log)).head });
  const project = await api(path);
  assert.equal(project.title, "Ein Git-Buch");
  assert.equal(project.aiSettings.hasApiKey, true);
  assert.equal(project.worldElements.length, 1);
  assert.equal((await api(path + "/characters/" + second.id)).relationsFrom.length, 1);
  assert.equal((await api(url)).notes, "Private Notizen");
  assert.equal((await api(url)).chapterPlotPoints.length, 1);
  assert.equal((await api(url)).chapterCharacters.length, 2);
  const cref = path + "/characters/" + first.id;
  const credit = {
    "X-Draft-Origin": "mixed",
    "X-Draft-Fields": JSON.stringify({ appearance: "ai", backstory: "mixed", role: "ai" }),
  };
  await api(cref, "PATCH", { notes: "Keep" }, 400, {
    ...credit,
    "X-Draft-Fields": JSON.stringify({ unexpected: "ai" }),
  });
  await api(
    cref,
    "PATCH",
    { backstory: "Vom Leuchtturm", notes: "Meine Notiz", appearance: "Gelber Mantel" },
    200,
    credit,
  );
  const mixed = (await api(log)).entries[0];
  assert.equal(mixed.origin, "mixed");
  assert.deepEqual((await api(log + "?seq=" + mixed.seq)).credits, {
    appearance: "ai",
    notes: "manual",
    backstory: "mixed",
  });
  await api(log, "POST", { action: "checkpoint", expected: mixed.seq, label: "Gesamtes Buch" });
  const state = await read();
  assert.equal(state.entries[0].origin, "checkpoint");
  assert.ok(state.entries[0].paths.includes("character-" + first.id + ".json"));
  const repo = join(directory, "test.db.studio", id + ".git");
  const git = (...args) =>
    execFileSync("git", args, {
      cwd: directory,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
    }).trim();
  assert.equal(git("--git-dir=" + repo, "rev-parse", "HEAD"), state.entries[0].oid);
  await rm(repo, { recursive: true });
  assert.equal((await read()).ready, true);
  assert.equal(git("--git-dir=" + repo, "rev-parse", "HEAD"), state.entries[0].oid);
  const download = await fetch(origin + "/api" + log + "?export=bundle");
  assert.equal(download.status, 200);
  await writeFile(join(directory, "novel.bundle"), Buffer.from(await download.arrayBuffer()));
  git("clone", "novel.bundle", "clone");
  git("-C", "clone", "fsck", "--strict");
  const names = git("-C", "clone", "log", "--format=%an");
  assert.match(names, /Forge AI/);
  assert.match(names, /Author/);
  assert.match(git("-C", "clone", "log", "--format=%B"), /Forge-Field: appearance ai/);
  assert.match(
    git("-C", "clone", "log", "--format=%B"),
    new RegExp("Forge-Restored-From: " + initial + "\\b"),
  );
  assert.doesNotMatch(
    git("-C", "clone", "log", "-p"),
    /private instructions|redacted-secret|apiEndpoint|apiKey/,
  );
  assert.equal(
    await readFile(join(directory, "clone", "chapter-" + chapter.id + ".txt"), "utf8"),
    "Bei Ebbe\n\nSatz 1.\n",
  );
  assert.equal(
    JSON.parse(await readFile(join(directory, "clone", "chapter-" + chapter.id + ".json"), "utf8"))
      .content,
    chapter.content,
  );
  await api(path, "DELETE");
  await assert.rejects(readFile(join(repo, "HEAD")), { code: "ENOENT" });
});

test("character voice casting stays inside the book and is included in Git restores", async () => {
  const path = await book("Drei Stimmen");
  const other = await book("Anderer Band");
  const voiceProfile = { voice: "marin", speed: 0.85, instructions: "Klar und ruhig." };
  const c = await create(path + "/characters", {
    name: "Mara",
    voiceProfile,
    notes: "Vertrauliche Notizen",
  });
  const original = await api(path + "/history");
  const cast = await api(path + "/media?cast=1");
  assert.deepEqual(cast[0].voiceProfile, voiceProfile);
  assert.equal(JSON.stringify(cast).includes("Vertrauliche"), false);
  assert.deepEqual(await api(other + "/media?cast=1"), []);
  const url = path + "/characters/" + c.id;
  await api(url, "PATCH", { voiceProfile: { ...voiceProfile, voice: "fake-voice" } }, 400);
  await api(url, "PATCH", { voiceProfile: { ...voiceProfile, speed: 5 } }, 400);
  await api(url, "PATCH", { voiceProfile: { ...voiceProfile, voice: "onyx" } });
  await api(url, "PATCH", { description: "Bekannt" });
  assert.equal((await api(url)).voiceProfile.voice, "onyx");
  await api(url, "PATCH", { voiceProfile: null });
  assert.equal((await api(url)).voiceProfile, null);
  const { head } = await api(path + "/history");
  await api(path + "/history", "POST", {
    action: "restore",
    seq: original.head,
    expected: head,
  });
  assert.deepEqual((await api(url)).voiceProfile, voiceProfile);
});

test("structured suggestions omit private fields and continuity only cites real selected excerpts", async () => {
  const { createServer } = await import("node:http");
  const calls = [];
  let result,
    reason = "stop";
  const provider = createServer(async (req, res) => {
    let raw = "";
    for await (const bytes of req) raw += bytes;
    calls.push(raw);
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(
      JSON.stringify({
        choices: [{ message: { content: JSON.stringify(result) }, finish_reason: reason }],
      }),
    );
  });
  provider.listen(0, "127.0.0.1");
  await once(provider, "listening");
  try {
    const path = await book("Das letzte Leuchtfeuer");
    await api(path + "/ai-settings", "PATCH", {
      apiEndpoint: "http://127.0.0.1:" + provider.address().port + "/v1",
      apiKey: "fixture-secret",
      maxTokens: 1234,
    });
    const person = {
      name: "Mara",
      description: "Fischerin",
      personality: "Ruhig",
      motivation: "Fliehen",
      arc: "Freiheit",
      appearance: "Roter Schal",
      role: "protagonist",
      backstory: "Am Hafen geboren.",
    };
    const c = await create(path + "/characters", { ...person, notes: "NOTIZ-PRIVAT" });
    const p = await create(path + "/plot", {
      title: "Das Geheimnis",
      type: "hook",
      description: "Ein Brief.",
    });
    const w = await create(path + "/world", {
      name: "Station",
      description: "Im Turm",
      type: "location",
    });
    const a = await create(path + "/chapters", {
      title: "Ankunft",
      content: "<p>Am Ufer stand ein alter Turm.</p>",
      notes: "KAPITEL-PRIVAT",
    });
    const b = await create(path + "/chapters", {
      title: "KEIN KONTEXT",
      content: "<p>Nicht übermitteln.</p>",
    });
    const workingCopy = { ...person, appearance: "Goldener Ring" };
    result = {
      ...person,
      appearance: "Gelber Schal",
      notes: "Nicht übernehmen",
      imageUrl: "example.org",
    };
    const action = { action: "enhance", prompt: "Mehr Farbe", workingCopy, characterId: c.id };
    const change = await api(path + "/characters/ai", "POST", action);
    assert.equal(change.character.appearance, "Gelber Schal");
    assert.equal(change.character.notes, undefined);
    assert.equal(change.character.imageUrl, undefined);
    assert.equal((await api(path + "/characters/" + c.id)).notes, "NOTIZ-PRIVAT");
    assert.match(calls[0], /Goldener Ring/);
    assert.equal(JSON.parse(calls[0]).max_tokens, 1234);
    await api(
      path + "/characters/ai",
      "POST",
      { ...action, workingCopy: { ...workingCopy, notes: "SECRET" } },
      400,
    );
    await api(path + "/characters/ai", "POST", { ...action, characterId: "unavailable" }, 404);
    result = { title: "Entscheidung", description: "Sie muss wählen.", type: "climax" };
    const plot = await api(path + "/plot/ai", "POST", {
      action: "enhance",
      plotPointId: p.id,
      prompt: "Zuspitzung",
    });
    assert.equal(plot.plotPoint.title, result.title);
    result = { name: "Altes Lager", type: "location", description: "Dunkel und feucht." };
    const world = await api(path + "/world/ai", "POST", {
      action: "enhance",
      worldElementId: w.id,
      prompt: "Atmosphäre",
    });
    assert.equal(world.worldElement.name, result.name);
    reason = "length";
    await api(path + "/world/ai", "POST", { action: "generate", prompt: "Atmosphäre" }, 502);
    reason = "stop";
    const check = path + "/ai/consistency-check";
    await api(check, "POST", { chapterIds: [a.id] }, 502);
    result = {
      summary: "Ein Hinweis.",
      issues: [
        {
          severity: "warning",
          type: "location",
          title: "Turm",
          description: "Prüfe die Lage.",
          chapters: [1, 2],
          suggestion: "Verorten",
          evidence: [
            { chapter: 1, quote: "Am Ufer stand ein alter Turm." },
            { chapter: 1, quote: "Erfunden." },
            { chapter: 2, quote: "Nicht übermitteln." },
          ],
        },
      ],
    };
    const review = await api(check, "POST", { chapterIds: [a.id] });
    assert.deepEqual(review.issues[0].evidence, [result.issues[0].evidence[0]]);
    assert.deepEqual(review.issues[0].chapters, [1]);
    assert.equal(review.coverage.chapters, 1);
    await api(check, "POST", { chapterIds: [a.id, b.id, "wrong"] }, 400);
    assert.doesNotMatch(
      calls.join(""),
      /NOTIZ-PRIVAT|KAPITEL-PRIVAT|Nicht übermitteln|KEIN KONTEXT|fixture-secret|SECRET/,
    );
  } finally {
    provider.closeAllConnections();
    await new Promise((r) => provider.close(r));
  }
});

test("scene tools reject malformed arrays, stale endpoints and chapters from other books", async () => {
  const { createServer } = await import("node:http");
  const calls = [];
  let result;
  const provider = createServer(async (req, res) => {
    let raw = "";
    for await (const bytes of req) raw += bytes;
    calls.push(raw);
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(
      JSON.stringify({
        choices: [{ message: { content: JSON.stringify(result) }, finish_reason: "stop" }],
      }),
    );
  });
  provider.listen(0, "127.0.0.1");
  await once(provider, "listening");
  try {
    const path = await book("Das letzte Leuchtfeuer");
    const settings = await api(path + "/ai-settings", "PATCH", {
      apiEndpoint: "http://127.0.0.1:" + provider.address().port + "/v1",
      apiKey: "fiction-actions-key",
    });
    const a = await create(path + "/chapters", {
      title: "Das Licht",
      content: "Am Kai",
      notes: "Geheim",
    });
    const b = await create((await book("Fremdes Projekt")) + "/chapters", {
      title: "Keine Referenz",
    });
    const input = {
      chapterId: a.id,
      providerVersion: settings.updatedAt,
      currentContent: '<p>Am alten Kai.</p><img src="data:image/png;base64,PRIVAT">',
    };
    const brief = {
      kind: "audition",
      text: "Mara mit Schal",
      direction: "Ruhig",
      instruction: "Sie wartet am Hafen",
      locale: "de",
      bookId: path.split("/").at(-1),
      providerVersion: settings.updatedAt,
    };
    await api("/ai/media-brief", "POST", { ...brief, providerVersion: "old" }, 409);
    await api("/ai/media-brief", "POST", { ...brief, notes: "Geheim" }, 400);
    const scenes = path + "/ai/scene-planning";
    await api(scenes, "POST", { ...input, sceneCount: 100 }, 400);
    await api(scenes, "POST", { ...input, providerVersion: "stale" }, 409);
    await api(scenes, "POST", { ...input, chapterId: b.id }, 404);
    assert.equal(calls.length, 0);
    result = {
      chapterArc: "Tide",
      tensionCurve: "wave",
      scenes: [
        {
          title: "Zwei Stunden",
          type: "opening",
          description: "Das Boot fehlt.",
          emotion: "Sorge",
          goal: "Den Turm erreichen",
          characters: ["Mara"],
          estimatedLength: "short",
        },
      ],
    };
    assert.deepEqual(await api(scenes, "POST", input), result);
    assert.match(calls[0], /Am alten Kai/);
    assert.doesNotMatch(calls[0], /Geheim|PRIVAT|Keine Referenz|fiction-actions-key/);
    result = { text: "<p>Was hat Jonas gesehen?</p>", notes: "Private data" };
    assert.deepEqual(await api("/ai/media-brief", "POST", brief), {
      text: "Was hat Jonas gesehen?",
    });
    assert.doesNotMatch(calls.at(-1), /Am alten Kai|Geheim|PRIVAT|fiction-actions-key/);
    assert.match(calls.at(-1), /Mara mit Schal/);
    result = { text: "x".repeat(4001) };
    await api("/ai/media-brief", "POST", { ...brief, kind: "image" }, 502);
    result = { chapterArc: "Tide", tensionCurve: "wave", scenes: [{ characters: "Mara" }] };
    await api(scenes, "POST", input, 502);
    result = {
      cliffhangers: [
        {
          title: "Brief",
          text: "Ein Schatten.",
          hook: "Woher?",
          setup: "Ein Schatten am Turm",
          intensity: "high",
          style: "suspense",
        },
      ],
    };
    assert.deepEqual(await api(path + "/ai/cliffhanger", "POST", input), result);
    result = {
      variants: [
        {
          title: "Ebbe",
          approach: "Mystery",
          content: "Das Boot war fort.",
          tone: "Ruhig",
          consequences: "Flucht",
          pros: [],
          cons: [],
        },
      ],
    };
    assert.deepEqual(
      await api(path + "/ai/alternative-scenes", "POST", {
        ...input,
        sceneDescription: "Am Hafen",
      }),
      result,
    );
    result = {
      scenario: "Kein Boot",
      immediateEffects: [],
      characterImpact: [],
      plotConsequences: [],
      newConflicts: [],
      storyDirection: "Flucht",
      scenarioText: "Die Flut kam gestern.",
      recommendation: "Versuchen.",
    };
    assert.deepEqual(
      await api(path + "/ai/what-if", "POST", { ...input, scenario: "Kein Boot" }),
      result,
    );
  } finally {
    provider.closeAllConnections();
    await new Promise((r) => provider.close(r));
  }
});

test("Realtime voices use isolated server sessions, preserve roles and only publish completed WAV recordings", async () => {
  const { createServer } = await import("node:http");
  const { attachRealtime } = await import("./realtime.mjs");
  const mock = createServer((req, res) => {
    if (req.url !== "/v1/models") res.writeHead(404);
    res.end(
      JSON.stringify({
        data: [
          { id: "gpt-realtime-2.1-mini" },
          { id: "gpt-realtime-translation" },
          { id: "gpt-realtime-whisper" },
        ],
      }),
    );
  });
  const realtime = attachRealtime(mock);
  mock.listen(0, "127.0.0.1");
  await once(mock, "listening");
  try {
    const path = await book("Lesung");
    const apiEndpoint = "http://127.0.0.1:" + mock.address().port + "/v1";
    const saved = await api("/settings", "PATCH", { apiEndpoint, apiKey: "rt-local-only" });
    const catalog = await api("/settings/models");
    assert.deepEqual(catalog.speech, ["gpt-realtime-2.1-mini"]);
    assert.deepEqual(catalog.text, []);
    const speech = {
      kind: "speech",
      title: "Am Kai",
      model: catalog.speech[0],
      voice: "marin",
      speed: 1.05,
      input: "Das Licht.",
      instructions: "Nur leise lesen.",
      providerVersion: saved.updatedAt,
    };
    const target = path + "/media";
    await api(target, "POST", { ...speech, voice: "onyx" }, 400);
    await api(target, "POST", { ...speech, speed: 1.75 }, 400);
    await api(target, "POST", { ...speech, model: "gpt-realtime-translation" }, 400);
    assert.equal(realtime.calls.length, 0);
    const first = await create(target, speech);
    assert.equal(realtime.calls.length, 1);
    assert.equal(first.model, speech.model);
    assert.deepEqual(first.review, { checked: 1, total: 1, samples: [], differences: 0 });
    assert.match(first.url, /\.wav$/);
    const wave = Buffer.from(await (await fetch(origin + first.url)).arrayBuffer());
    assert.equal(wave.toString("ascii", 0, 4), "RIFF");
    assert.equal(wave.readUInt32LE(24), 24000);
    assert.equal(wave.readUInt32LE(40), 20);
    assert.deepEqual(wave.subarray(44), Buffer.concat([Buffer.alloc(10, 1), Buffer.alloc(10, 2)]));
    const { auth, url, events } = realtime.calls[0];
    assert.equal(auth, "Bearer rt-local-only");
    assert.equal(url, "/v1/realtime?model=gpt-realtime-2.1-mini");
    assert.deepEqual(
      events.map((e) => e.type),
      ["session.update", "response.create"],
    );
    const output = events[0].session.audio.output;
    assert.equal(output.voice, "marin");
    assert.equal(output.speed, 1.05);
    assert.deepEqual(output.format, { type: "audio/pcm", rate: 24000 });
    assert.equal(events[1].response.input[0].content[0].text, speech.input);
    assert.equal(events[1].response.conversation, "none");
    assert.match(events[1].response.instructions, /Nur leise lesen/);
    assert.doesNotMatch(JSON.stringify(events), /rt-local-only/);
    const member = await create(path + "/characters", {
      name: "Mara",
      voiceProfile: { voice: "sage", speed: 0.9, instructions: "Bestimmt." },
    });
    const duo = await create(target, {
      ...speech,
      input: "Der Hafen.\nJa.",
      roles: [null, member.id],
    });
    assert.equal(duo.voice, "marin · sage");
    assert.equal(realtime.calls.length, 3);
    const roles = realtime.calls.slice(1).map((call) => call.events);
    assert.deepEqual(
      roles.map((pair) => pair[0].session.audio.output.voice),
      ["marin", "sage"],
    );
    assert.deepEqual(
      roles.map((pair) => pair[0].session.audio.output.speed),
      [1.05, 0.9],
    );
    assert.match(roles[1][1].response.instructions, /Bestimmt/);
    const deviation = await create(target, { ...speech, input: "Zwei Stunden." });
    assert.equal(deviation.review.differences, 1);
    assert.deepEqual(deviation.review.samples, [
      { part: 1, voice: "marin", expected: "Zwei", spoken: "Drei" },
    ]);
    const stream = (input, signal) =>
      fetch(origin + "/api" + target, {
        method: "POST",
        headers: { origin, "Content-Type": "application/json", Accept: "application/x-ndjson" },
        body: JSON.stringify({ ...speech, input: "Am Kai.\n" + input, roles: [null, member.id] }),
        signal: AbortSignal.any([...(signal ? [signal] : []), AbortSignal.timeout(15000)]),
      });
    const read = async (input) => {
      const response = await stream(input);
      assert.match(response.headers.get("content-type"), /x-ndjson/);
      const events = (await response.text())
        .split("\n")
        .filter(Boolean)
        .map((line) => JSON.parse(line));
      assert.doesNotMatch(JSON.stringify(events), /rt-local-only|Am Kai\.|^Ja!$/);
      return events;
    };
    const streamed = await read("Ja!");
    assert.deepEqual(streamed.slice(0, 3), [
      { completed: 0, total: 2, voice: "marin" },
      { completed: 1, total: 2, voice: "sage" },
      { completed: 2, total: 2 },
    ]);
    assert.ok(streamed[3].asset.url.endsWith(".wav"));
    const failed = await read("error");
    assert.equal(failed.at(-1).status, 429);
    assert.equal(
      failed.some((row) => !!row.asset),
      false,
    );
    const cancel = new AbortController();
    const waiting = await stream("unsent", cancel.signal);
    const reader = waiting.body.pipeThrough(new TextDecoderStream()).getReader();
    let pending = "";
    while (!pending.includes('"voice":"sage"')) {
      const { done, value } = await reader.read();
      assert.equal(done, false);
      pending += value;
    }
    cancel.abort();
    await reader.cancel().catch(() => {});
    const { setTimeout: delay } = await import("node:timers/promises");
    for (let i = 0; i < 60 && realtime.active(); i++) await delay(50);
    assert.equal(realtime.active(), 0, "closed reader terminates the provider session");
    const cache = await api(target);
    assert.ok(cache.every((item) => !("review" in item)));
    for (const input of ["partial", "odd", "disconnect", "empty", "error"])
      await api(target, "POST", { ...speech, input }, input === "error" ? 429 : 502);
    assert.deepEqual(await api(target), cache);
  } finally {
    realtime.close();
    mock.closeAllConnections();
    await new Promise((resolve) => mock.close(resolve));
  }
});

test("entry history restores only selected fields, keeps incoming links, and rejects stale or foreign sources", async () => {
  const b = await book("Erstes Licht");
  const history = b + "/history";
  const head = async () => (await api(history)).head;
  const remote = await book("Ein anderer Roman");
  const voice = { voice: "marin", speed: 0.9, instructions: "Langsam" };
  const a = await create(b + "/characters", {
    name: "Mara",
    voiceProfile: voice,
    imageUrl: "/atelier/mara.webp",
  });
  const cpath = b + "/characters/" + a.id;
  const file = "character-" + a.id + ".json";
  const other = await create(b + "/characters", {
    name: "Inez",
    relations: [{ relatedCharacterId: a.id, relationType: "friend" }],
  });
  await api(cpath, "PATCH", { relations: [{ relatedCharacterId: other.id, relationType: "mentor" }] });
  const p = await create(b + "/plot", { title: "Das alte Logbuch", characterIds: [other.id, a.id] });
  const w = await create(b + "/world", { name: "Turm", description: "Am Wasser" });
  const ch = await create(b + "/chapters", {
    title: "Bei Ebbe",
    characterIds: [a.id],
    plotPointIds: [p.id],
  });
  const url = b + "/chapters/" + ch.id;
  const plot = b + "/plot/" + p.id;
  const world = b + "/world/" + w.id;
  await api(history, "POST", { action: "checkpoint", expected: await head(), label: "Erste Fassung" });
  const seq = await head();
  await api(cpath, "PATCH", { name: "Mara Lind", voiceProfile: null, imageUrl: null, relations: [] });
  await api(world, "PATCH", { name: "Nordturm", description: "Im Gebirge" });
  await api(plot, "PATCH", { title: "Der Brief", characterIds: [] });
  await api(b, "PATCH", { title: "Zweites Licht", author: "Clara" });
  await api(url, "PATCH", { content: "<p>Text vom Folgetag</p>" });
  const latest = await api(url);
  const versions = await api(history + "?item=" + file);
  assert.equal(versions.entries.length, 4);
  assert.ok(versions.entries.every((v) => v.paths.includes(file)));
  const args = {
    action: "entry",
    seq,
    file,
    fields: ["voiceProfile", "imageUrl"],
    expected: versions.head,
  };
  await api(history, "POST", { ...args, expected: seq }, 409);
  await api(remote + "/history", "POST", args, 404);
  await api(history, "POST", { ...args, fields: ["bookId"] }, 400);
  await api(history, "POST", { ...args, file: "../book.json" }, 400);
  await api(history, "POST", { ...args, file: "chapter-" + ch.id + ".json" }, 400);
  await api(history, "POST", { ...args, fields: ["voiceProfile"], voiceProfile: voice }, 400);
  await api(history, "POST", args);
  const fresh = await api(cpath);
  assert.equal(fresh.name, "Mara Lind");
  assert.deepEqual(fresh.voiceProfile, voice);
  assert.equal(fresh.imageUrl, "/atelier/mara.webp");
  assert.equal(fresh.relationsTo.length, 1);
  assert.equal(fresh.relationsFrom.length, 0);
  assert.equal(fresh.chapterCharacters.length, 1);
  const only = async (file, fields, status = 200) =>
    api(history, "POST", { ...args, file, fields, expected: await head() }, status);
  await only(file, ["relationsFrom"]);
  assert.equal((await api(cpath)).relationsFrom.length, 1);
  await only("book.json", ["title"]);
  assert.equal((await api(b)).title, "Erstes Licht");
  assert.equal((await api(b)).author, "Clara");
  const wf = "world-" + w.id + ".json";
  await only(wf, ["description"]);
  assert.equal((await api(world)).description, "Am Wasser");
  assert.equal((await api(world)).name, "Nordturm");
  await api(world, "DELETE");
  await only(wf, ["description"], 409);
  await only(wf, ["name", "type", "description", "imageUrl"]);
  assert.equal((await api(world)).name, "Turm");
  await api(b + "/characters/" + other.id, "DELETE");
  await only("plot-" + p.id + ".json", ["characters"]);
  const changed = await api(plot);
  assert.equal(changed.title, "Der Brief");
  assert.deepEqual(
    changed.characters.map((c) => c.characterId),
    [a.id],
  );
  assert.equal(changed.chapterPlotPoints.length, 1);
  assert.equal((await api(history)).entries[0].origin, "restore");
  const untouched = await api(url);
  assert.equal(untouched.updatedAt, latest.updatedAt);
  assert.equal(untouched.content, latest.content);
});

test("the chapter map distinguishes planned links from aliases and versions the pronunciation dictionary", async () => {
  const b = await book("Verbindungen");
  const person = await create(b + "/characters", { name: "Inez Bell", notes: "PRIVATE_NOTES" });
  const world = await create(b + "/world", { name: "Der Nordturm" });
  const beat = await create(b + "/plot", { title: "Das Licht" });
  const other = await book("Andere Geschichte");
  const foreign = await create(other + "/characters", { name: "Fremd" });
  const chap = await create(b + "/chapters", {
    content: "<p>Sternchen rief Inez. Am <em>Nordturm</em>.</p>",
    notes: "PRIVATE_NOTES",
  });
  const path = b + "/story-map";
  const read = async () => api(path + "?view=terms");
  const history = b + "/history";
  const id = "character-" + person.id;
  const alias = { term: "Sternchen", target: id, spoken: "Schternchen" };
  const initial = await api(path);
  assert.doesNotMatch(JSON.stringify(initial), /PRIVATE_NOTES/);
  assert.equal(initial.chapters[0].hits[id].count, 1);
  assert.equal(initial.chapters[0].hits["world-" + world.id].match, "Nordturm");
  const update = (terms, expected = [], status = 200) =>
    api(path, "PATCH", { action: "terms", terms, before: expected }, status);
  await update([alias, { ...alias, term: "sternchen" }], [], 400);
  await update([{ ...alias, target: "character-" + foreign.id }], [], 400);
  await update([alias]);
  await update([], [], 409);
  assert.deepEqual((await read()).terms, [alias]);
  const checkpoint = (await api(history)).head;
  const snapshot = await api(path);
  assert.equal(snapshot.chapters[0].hits[id].count, 2);
  assert.equal(snapshot.chapters[0].links.length, 0);
  const change = (version, id, linked = true, status = 200) =>
    api(path, "PATCH", { action: "link", version, id, linked, chapterId: chap.id }, status);
  const version = snapshot.chapters[0].version;
  await change(version, "character-" + foreign.id, true, 404);
  const linked = await change(version, id);
  await change(version, id, false, 409);
  await change(linked.version, "plot-" + beat.id);
  const map = await api(path);
  assert.deepEqual(map.chapters[0].links, [id, "plot-" + beat.id]);
  await change(map.chapters[0].version, id, false);
  assert.equal((await api(path)).chapters[0].hits[id].count, 2);
  await update([], [alias]);
  await api(history, "POST", {
    action: "entry",
    file: "book.json",
    fields: ["terms"],
    seq: checkpoint,
    expected: (await api(history)).head,
  });
  assert.deepEqual((await read()).terms, [alias]);
  assert.deepEqual((await api(path)).chapters[0].links, ["plot-" + beat.id]);
  await api(history, "POST", {
    action: "restore",
    seq: checkpoint,
    expected: (await api(history)).head,
  });
  assert.deepEqual((await read()).terms, [alias]);
  assert.deepEqual((await api(path)).chapters[0].links, []);
});

test("discovery confirms excerpts, excludes invented names and credits only selected new profiles", async (t) => {
  const { createServer } = await import("node:http");
  const calls = [];
  const person = {
    kind: "character",
    name: "Nele Sommer",
    description: "Im Hafen zeichnet sie die Karte.",
    chapter: 1,
    quote: "Nele Sommer zeichnet am Hafen eine Karte.",
  };
  const place = {
    kind: "location",
    name: "Seebrück",
    description: "Am Wasser steht der Turm.",
    chapter: 1,
    quote: "In Seebrück liegt die Fähre am Turm.",
  };
  const guest = {
    ...person,
    name: "Ulrike",
    description: "Sie ist auf der Fähre.",
    quote: "Ulrike wartet an Bord.",
  };
  const entries = [
    { ...person, name: "Nele Sommerstein" },
    person,
    place,
    guest,
    { ...guest, name: "Uli", quote: "Uli wartet an Bord." },
    { ...person, name: "Li", quote: "Ulrike wartet an Bord." },
    { ...place, chapter: 2 },
    { ...place, name: "Haus", quote: "Das Haus steht im Dorf." },
    person,
  ];
  const mock = createServer(async (req, res) => {
    let raw = "";
    for await (const chunk of req) raw += chunk;
    calls.push({ body: JSON.parse(raw), auth: req.headers.authorization });
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ choices: [{ message: { content: JSON.stringify({ entries }) } }] }));
  });
  mock.listen(0, "127.0.0.1");
  await once(mock, "listening");
  t.after(() => mock.close());
  const path = await book("Privater Titel");
  const history = path + "/history";
  const c = await create(path + "/chapters", {
    title: "Eigene Kapitelüberschrift",
    content:
      "<p><b>Nele Sommer</b> zeichnet am Hafen eine Karte. In Seebrück liegt die Fähre am Turm. Ulrike wartet an Bord. Uli wartet an Bord.</p>",
    notes: "Geheime Randnotiz",
    summary: "Private Inhaltsangabe",
  });
  const notSelected = await create(path + "/chapters", {
    title: "Ungesendetes Kapitel",
    content: "<p>Abel steht im Haus.</p>",
  });
  const existing = await create(path + "/characters", { name: "Inez Bell" });
  await api(path + "/story-map", "PATCH", {
    action: "terms",
    terms: [{ term: "Uli", spoken: "", target: "character-" + existing.id }],
    before: [],
  });
  const base = { chapterIds: [c.id] };
  const url = path + "/ai/discover";
  const request = (body, status = 200) => api(url, "POST", { ...base, ...body }, status);
  const initial = (await api(history)).head;
  const preview = await request({ action: "preview" });
  assert.deepEqual(Object.keys(preview.source[0]).sort(), ["chapter", "excerpts"]);
  assert.ok(preview.coverage.sent > 0);
  const settings = await api(path + "/ai-settings", "PATCH", {
    apiKey: "discovery-local-test",
    apiEndpoint: "http://127.0.0.1:" + mock.address().port + "/v1",
    model: "guest",
  });
  const suggest = { action: "suggest", version: preview.version, providerVersion: settings.updatedAt };
  await request({ ...suggest, providerVersion: "2022-01-01T04:00:00.000Z" }, 409);
  await request({ ...suggest, chapterIds: [notSelected.id] }, 409);
  await request({ action: "preview", chapterIds: [c.id, c.id] }, 400);
  const foreign = await create((await book("Different")) + "/chapters", { title: "Fremd" });
  await request({ action: "preview", chapterIds: [foreign.id] }, 400);
  assert.equal(calls.length, 0);
  const result = await request(suggest);
  assert.deepEqual(result.entries, [person, place, guest]);
  assert.equal(result.excluded, entries.length - 3);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].auth, "Bearer discovery-local-test");
  assert.deepEqual(JSON.parse(calls[0].body.messages.at(-1).content), { chapters: preview.source });
  assert.doesNotMatch(
    JSON.stringify(calls[0].body),
    /Private|Titel|Kapitelüberschrift|Ungesendetes|Inez Bell|Abel|Geheime|<b>|discovery-local-test/,
  );
  assert.equal(initial, (await api(history)).head);
  const save = (rows, status = 200) =>
    request({ action: "apply", entries: rows, version: preview.version }, status);
  const selected = result.entries.map((before) => ({
    before,
    name: before.name,
    description: before.description,
  }));
  selected[0].description = "Kartografin am Hafen.";
  await save([selected[0], { ...selected[1], name: "Inez Bell" }], 409);
  await save([{ ...selected[0], before: { ...person, quote: "Nele Sommer löst den Fall." } }], 409);
  assert.equal(initial, (await api(history)).head);
  assert.equal((await api(path + "/characters")).length, 1);
  const added = await save(selected.slice(0, 2));
  assert.equal(added.characters.length, 1);
  assert.equal(added.worldElements.length, 1);
  assert.equal(added.characters[0].description, "Kartografin am Hafen.");
  const last = (await api(history)).entries[0];
  assert.equal(last.origin, "mixed");
  assert.equal(last.paths.length, 2);
  const detail = (prefix) =>
    api(history + "?seq=" + last.seq + "&path=" + last.paths.find((path) => path.startsWith(prefix)));
  assert.deepEqual((await detail("character")).credits, { name: "ai", description: "mixed" });
  assert.deepEqual((await detail("world")).credits, { name: "ai", description: "ai" });
  await save(selected.slice(0, 2), 409);
  await api(path + "/chapters/" + c.id, "PATCH", { content: "<p>Neuer Text.</p>" });
  await save([selected[2]], 409);
  await request(suggest, 409);
  assert.equal((await api(path + "/characters")).length, 2);
  assert.equal(calls.length, 1);
});

test("project transfer rekeys every history entry, link and media file and never copies provider data", async () => {
  const { default: JSZip } = await import("jszip");
  const { gzipSync, gunzipSync } = await import("node:zlib");
  const { createHash } = await import("node:crypto");
  const { readdir } = await import("node:fs/promises");
  const { directory } = await import("./studio.mjs");
  const initial = "/books/" + (await create("/books/example", { locale: "de" })).id;
  const source = await api(initial);
  const old = source.chapters[0].id;
  const chapter = initial + "/chapters/" + old;
  const url = initial + "/history";
  await api(initial + "/ai-settings", "PATCH", {
    apiKey: "SOURCE_ONLY_SECRET",
    apiEndpoint: "https://source.example/v1",
    systemPrompt: "DO_NOT_TRANSFER",
  });
  const image = new FormData();
  const img = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFgAI/ScL1WQAAAABJRU5ErkJggg==",
    "base64",
  );
  image.set("file", new File([img], "test.png", { type: "image/png" }));
  const { url: picture } = await api("/upload", "POST", image);
  const content =
    '<p>Die <b>Angst</b> bleibt.</p><img src="' + picture + '" alt="Bild" class="w-[30%]">';
  await api(chapter, "PATCH", { content, notes: "private editor note" }, 200, {
    "X-Draft-Origin": "ai",
  });
  const memory = (await api(url)).head;
  await api(chapter, "PATCH", { content: "<p>Am Kai warten drei Schiffe.</p>" });
  await api(url, "POST", {
    action: "restore",
    seq: memory,
    expected: (await api(url)).head,
    chapterId: old,
  });
  await api(initial + "/archive?expected=" + memory, "GET", undefined, 409);
  const manifest = await api(initial + "/archive");
  assert.equal(manifest.media.length, 6);
  assert.equal(manifest.revisions.length, 4);
  function revision(row) {
    return JSON.parse(gunzipSync(Buffer.from(row.body, "base64")).toString());
  }
  for (const entry of [manifest, ...manifest.revisions.map(revision)])
    assert.doesNotMatch(
      JSON.stringify(entry),
      /SOURCE_ONLY_SECRET|DO_NOT_TRANSFER|source\.example|apiEndpoint|apiKey/,
    );
  const files = new Map();
  for (const path of manifest.media) {
    const res = await fetch(origin + path);
    assert.ok(res.ok, path);
    files.set(path, Buffer.from(await res.arrayBuffer()));
  }
  async function pack(value = manifest, fault = "") {
    const zip = new JSZip();
    let expected = "";
    function append(name, data) {
      zip.file(name, data, { createFolders: false });
      expected += createHash("sha256").update(data).digest("hex") + "  " + name + "\n";
    }
    append("project.json", JSON.stringify(value));
    for (const [index, path] of value.media.entries()) {
      if (fault === "missing" && index === 0) continue;
      const name = "media/" + path.split("/").at(-1);
      append(
        fault === "traversal" && index === 0 ? "../x.png" : name,
        fault === "wrongType" && index === 2 ? Buffer.from("bad type") : files.get(path),
      );
    }
    zip.file("SHA256SUMS", expected + (fault === "checksum" ? "x" : ""));
    return zip.generateAsync({
      type: "nodebuffer",
      compression: fault === "compression" ? "DEFLATE" : "STORE",
    });
  }
  async function send(body, status = 201) {
    const res = await fetch(origin + "/api/books/import-project", {
      method: "POST",
      headers: { origin, "Content-Type": "application/zip" },
      body,
    });
    const result = await res.text();
    assert.equal(res.status, status, result.slice(0, 200));
    return JSON.parse(result);
  }
  const bytes = await pack();
  const originalCount = (await api("/books")).length;
  const originalFiles = await readdir(directory + "/uploads");
  for (const failure of ["missing", "traversal", "wrongType", "checksum", "compression"])
    await send(await pack(manifest, failure), 400);
  await send(bytes.subarray(0, -2), 400);
  const bad = structuredClone(manifest);
  const past = revision(bad.revisions[0]);
  const metadata = JSON.parse(past["book.json"]);
  past["book.json"] = JSON.stringify({ ...metadata, aiSettings: { create: { apiKey: "never" } } });
  bad.revisions[0].body = gzipSync(JSON.stringify(past)).toString("base64");
  await send(await pack(bad), 400);
  assert.equal((await api("/books")).length, originalCount);
  assert.deepEqual(await readdir(directory + "/uploads"), originalFiles);

  const imported = await send(bytes);
  const dest = "/books/" + imported.book.id;
  assert.notEqual(dest, initial);
  assert.equal(imported.chaptersImported, 5);
  assert.equal(imported.versionsImported, 4);
  assert.equal(imported.mediaImported, 6);
  const copy = await api(dest);
  assert.equal(copy.title, source.title + " (Kopie)");
  assert.equal((await api(dest + "/ai-settings")).inherited, true);
  const id = copy.chapters[0].id;
  assert.notEqual(id, old);
  const current = await api(dest + "/chapters/" + id);
  assert.equal(current.notes, "private editor note");
  assert.match(current.content, /w-\[30%\]/);
  assert.ok(!current.content.includes(picture));
  assert.deepEqual(
    Buffer.from(await (await fetch(origin + current.content.match(/src="([^"]+)"/)[1])).arrayBuffer()),
    img,
  );
  assert.equal(current.chapterPlotPoints[0].plotPoint.id, copy.plotPoints[0].id);
  for (const { character } of current.chapterCharacters)
    assert.ok(copy.characters.some((c) => c.id === character.id));
  const cast = await api(dest + "/characters");
  const mara = cast.find((c) => c.name === "Mara Lind");
  assert.ok(mara.voiceProfile.voice);
  assert.equal(mara.relationsFrom.length, 2);
  assert.ok(mara.relationsFrom.every((link) => cast.some((c) => c.id === link.relatedCharacter.id)));
  const aliases = (await api(dest + "/story-map?view=terms")).terms;
  assert.equal(aliases.length, 3);
  assert.ok(aliases.some((t) => t.target === "character-" + mara.id));
  const assets = await api(dest + "/media");
  assert.equal(assets.length, 5);
  const ambience = assets.find((a) => a.kind === "ambience");
  assert.equal(ambience.source, id);
  assert.deepEqual(
    Buffer.from(await (await fetch(origin + ambience.url)).arrayBuffer()),
    files.get("/atelier/harbour.mp3"),
  );
  assert.equal(assets.find((a) => a.source === mara.id).url, mara.imageUrl);
  const history = await api(dest + "/history");
  assert.deepEqual(
    history.entries.map((e) => e.origin),
    ["import", "restore", "manual", "ai", "sample"],
  );
  assert.ok(history.entries.every((e) => /^[0-9a-f]{40}$/.test(e.oid)));
  const trace = await api(dest + "/history?chapterId=" + id + "&trace=" + history.entries[1].seq);
  assert.ok(JSON.stringify(trace).includes('"ai"'));
  await api(dest + "/history", "POST", {
    action: "restore",
    expected: history.head,
    seq: history.entries[4].seq,
  });
  assert.match((await api(dest + "/chapters/" + id)).content, /Mara/);
  assert.equal((await api(chapter)).content, content);
  const text = await api(initial + "/archive?scope=text");
  assert.deepEqual(text.media, []);
  const bookOnly = await send(await pack(text));
  const empty = "/books/" + bookOnly.book.id;
  assert.equal(bookOnly.mediaImported, 0);
  assert.ok(bookOnly.excluded > 0);
  assert.equal((await api(empty + "/media")).length, 0);
  assert.doesNotMatch(
    (await api(empty + "/chapters/" + (await api(empty)).chapters[0].id)).content,
    /<img|api\/uploads/,
  );
  assert.equal((await api(initial + "/ai-settings")).hasApiKey, true);
});

test("import preview is read only and verified section merges preserve headings and manuscript markup", async () => {
  const before = (await api("/books")).length;
  const target = "/books/import";
  const content =
    "Allen Inseln gewidmet.\n\n# Nord\n\n**Licht** über See.\n\n## Sturm\n\nDie Wellen steigen.\n\n# Süd\n\nDas Wasser läuft ab.";
  const fixture = (text = content) => upload("Nord.md", text, "text/markdown");
  const report = await api(target + "?preview=1", "POST", fixture());
  assert.deepEqual(
    report.sections.map((row) => row.level),
    [0, 1, 2, 1],
  );
  assert.match(report.sections[1].excerpt, /Licht über See/);
  const boundaries = report.sections.map((row) => ({ title: row.title, start: row.level !== 2 }));
  boundaries[1].title = "Der Norden";
  boundaries[2].title = "Sturm & <wind>";
  function file(values = boundaries, text = content) {
    const body = fixture(text);
    body.set("plan", JSON.stringify({ fingerprint: report.fingerprint, boundaries: values }));
    return body;
  }
  await api(target, "POST", file(boundaries, content + " Ergänzung."), 409);
  await api(target, "POST", file(boundaries.slice(0, 2)), 409);
  await api(
    target,
    "POST",
    file([...boundaries, { start: false, title: "X", chapterId: "elsewhere" }]),
    400,
  );
  assert.equal((await api("/books")).length, before);
  const { book } = await api(target, "POST", file());
  assert.deepEqual(
    book.chapters.map((c) => c.title),
    ["Einleitung", "Der Norden", "Süd"],
  );
  assert.match(book.chapters[1].content, /<strong>Licht<\/strong>/);
  assert.match(book.chapters[1].content, /<h2>Sturm &amp; &lt;wind&gt;<\/h2>/);
  const all = book.chapters.map((c) => c.content).join("");
  for (const phrase of ["Allen Inseln", "Licht", "Sturm", "Die Wellen", "Wasser läuft"])
    assert.equal(all.split(phrase).length, 2);
  assert.equal((await api("/books/" + book.id + "/history")).entries[0].origin, "import");
});

test("Muse can bound knowledge at the cursor and reject obsolete previews before any model call", async () => {
  const { createServer } = await import("node:http");
  const calls = [];
  const provider = createServer(async (req, res) => {
    let body = "";
    for await (const part of req) body += part;
    calls.push(JSON.parse(body));
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ choices: [{ message: { content: "Im Hafen [1]." } }] }));
  });
  provider.listen(0, "127.0.0.1");
  await once(provider, "listening");
  try {
    const path = await book("SPÄTER im Titel");
    const bookId = path.split("/").at(-1);
    await api(path + "/ai-settings", "PATCH", {
      apiKey: "example",
      model: "fixture",
      apiEndpoint: "http://127.0.0.1:" + provider.address().port + "/v1",
      systemPrompt: "SPÄTER auflösen",
    });
    const old = await create(path + "/chapters", {
      title: "SPÄTER im Titel",
      content: "<p>Am Hafen wartet Nele.</p>",
      summary: "SPÄTER in Zusammenfassung",
      notes: "SPÄTER in Notizen",
    });
    const current = await create(path + "/chapters", {
      title: "SPÄTER",
      content: "<p>SPÄTER im aktuellen Kapitel.</p>",
    });
    await create(path + "/chapters", { title: "Epilog", content: "<p>SPÄTER im Epilog.</p>" });
    await create(path + "/characters", { name: "Nele", arc: "SPÄTER gesteht sie." });
    await create(path + "/world", { name: "Hafen", description: "SPÄTER verlassen." });
    await create(path + "/plot", { title: "SPÄTER im Plot" });
    const input = {
      locale: "de",
      area: "editor",
      bookId,
      chapterId: current.id,
      useBook: true,
      cursorOnly: true,
      history: [{ question: "SPÄTER im Chat", answer: "SPÄTER." }],
      question: "Was weiß Nele?",
      selection: "Sie schwieg.",
      before: "Das Boot fehlt.",
      after: "SPÄTER verrät sie es.",
    };
    const inspect = (fields) => api("/ai/muse", "POST", { ...input, preview: true, ...fields });
    const preview = await inspect({});
    assert.equal(preview.sources.length, 1);
    assert.deepEqual(preview.book, {});
    assert.equal(preview.sources[0].title, "Kapitel 1");
    assert.match(preview.sources[0].text, /Hafen/);
    assert.doesNotMatch(JSON.stringify(preview), /SPÄTER/);
    assert.equal((await inspect({ chapterId: old.id })).sources.length, 0);
    await api("/ai/muse", "POST", { ...input, chapterId: "missing", preview: true }, 404);
    await api(
      "/ai/muse",
      "POST",
      { ...input, excerpts: [{ ...preview.sources[0], text: "SPÄTER" }] },
      412,
    );
    assert.equal(calls.length, 0);
    const approved = { ...input, contextVersion: preview.contextVersion, excerpts: preview.sources };
    const reply = await fetch(origin + "/api/ai/muse", {
      method: "POST",
      headers: { origin, "Content-Type": "application/json" },
      body: JSON.stringify(approved),
    });
    assert.equal(reply.status, 200);
    assert.match(await reply.text(), /Hafen/);
    assert.equal(calls.length, 1);
    const exposed = JSON.stringify(calls[0]);
    assert.doesNotMatch(exposed, /SPÄTER/);
    for (const word of ["Hafen", "Sie schwieg", "Boot fehlt"]) assert.ok(exposed.includes(word));
    await api(path + "/chapters/" + old.id, "PATCH", { content: "<p>Die Kaimauer ist leer.</p>" });
    await api("/ai/muse", "POST", approved, 412);
    assert.equal(calls.length, 1);
  } finally {
    provider.closeAllConnections();
    await new Promise((resolve) => provider.close(resolve));
  }
});
