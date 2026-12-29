const assert = require("node:assert/strict");
const { test } = require("node:test");
require("tsx/cjs");
const { readGeneration } = require("../src/lib/ai/events.ts");
const { extractAIContent } = require("../src/lib/ai/extract-content.ts");
const { generationStream, formatGeneration } = require("../src/lib/server/generation.ts");

const chunk = (delta) => "data:" + JSON.stringify({ choices: [{ delta }] });
function response(lines, mode = "chapter") {
  const bytes = new TextEncoder().encode(lines.join("\r\n\r\n"));
  let index = 0;
  const body = new ReadableStream({
    pull(controller) {
      if (index < bytes.length) controller.enqueue(bytes.slice(index, ++index));
      else controller.close();
    },
  });
  return generationStream(body, mode);
}

test("stream handles UTF-8 boundaries, CRLF, ignored fields and a final line without newline", async () => {
  const streamed = [];
  const text = await readGeneration(
    response([
      ": ping",
      chunk({ reasoning_content: "private" }),
      chunk({ content: "Grüße " }),
      chunk({ content: "🌊" }),
    ]),
    (token) => streamed.push(token),
  );
  assert.deepEqual(streamed, ["Grüße ", "🌊"]);
  assert.equal(text, "<p>Grüße 🌊</p>");
});

test("inline completions finish at DONE and discard markup outside the editor schema", async () => {
  const result = await readGeneration(
    response(
      [
        chunk({ content: "<strong>Hallo</strong><script>ignored</script>" }),
        "data: [DONE]",
        chunk({ content: "ignored" }),
      ],
      "inline",
    ),
    () => {},
  );
  assert.equal(result, "<strong>Hallo</strong>");
  assert.equal(formatGeneration("Eins\n\nZwei", "chapter"), "<p>Eins</p><p>Zwei</p>");
});

test("empty, malformed and interrupted provider streams never report success", async () => {
  for (const lines of [
    ["data: [DONE]"],
    [chunk({ content: "Teil" }), "data: not-json"],
    [chunk({ content: "Teil" }), 'data: {"choices":[{"finish_reason":"length"}]}', "data: [DONE]"],
    [chunk({ content: "Teil" }), 'data: {"error":"unavailable"}'],
  ])
    await assert.rejects(readGeneration(response(lines), () => {}));
});

test("reasoning fields are never used as manuscript text", () => {
  assert.equal(extractAIContent({ choices: [{ message: { reasoning: "not prose" } }] }), null);
  assert.equal(
    extractAIContent({ choices: [{ message: { content: "<thinking>plan</thinking>Text" } }] }),
    "Text",
  );
  assert.equal(extractAIContent({ choices: [{ text: "legacy" }] }), "legacy");
});

test("live previews never receive hidden reasoning split across token boundaries", async () => {
  const tokens = [];
  const parts = [
    "<",
    "tH",
    "ink",
    "ing>do not forward",
    "<think>private</think>",
    "</thin",
    "king>Ein <",
    "em>Wort</",
    "em>",
    "<think>unclosed",
  ];
  const result = await readGeneration(
    response(parts.map((content) => chunk({ content }))),
    (token) => tokens.push(token),
  );
  assert.equal(tokens.join(""), "Ein <em>Wort</em>");
  assert.equal(result, "<p>Ein <em>Wort</em></p>");
});
