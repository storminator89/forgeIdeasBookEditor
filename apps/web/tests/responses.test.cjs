const assert = require("node:assert/strict");
const { test } = require("node:test");
require("tsx/cjs");
const { textRequest, usesResponses } = require("../src/lib/provider-settings.ts");
const { modelKind } = require("../src/lib/ai/model-catalog.ts");
const { extractAIContent } = require("../src/lib/ai/extract-content.ts");
const { readGeneration } = require("../src/lib/ai/events.ts");
const { outputFormat, profileSchema } = require("../src/lib/ai/structured.ts");
const { requestChat, completeChat } = require("../src/lib/server/chat.ts");
const { generationResponse } = require("../src/lib/server/generation.ts");

const api = "https://api.openai.com/v1";
const other = "https://models.example.com/v1";
const model = "gpt-6.3-astra";
const settings = { apiEndpoint: api, apiKey: "local-test-only", model, maxTokens: 1024 };
const answer = (value) => ({
  status: "completed",
  object: "response",
  output: [
    { type: "reasoning", summary: [{ text: "private" }] },
    {
      type: "message",
      role: "assistant",
      phase: "commentary",
      content: [{ type: "output_text", text: "progress" }],
    },
    {
      type: "message",
      role: "assistant",
      phase: "final_answer",
      status: "completed",
      content: [{ type: "output_text", text: value }],
    },
  ],
});

test("current OpenAI writing models use Responses and protect provider compatibility", () => {
  const request = {
    model,
    stream: true,
    max_tokens: 512,
    temperature: 0.8,
    messages: [
      { role: "system", content: "Rules" },
      { role: "user", content: "Text" },
      { role: "assistant", content: "Reply" },
    ],
  };
  const formatted = textRequest(api, request);
  assert.equal(formatted.url, api + "/responses");
  assert.deepEqual(formatted.body, {
    model,
    input: [{ role: "developer", content: "Rules" }, ...request.messages.slice(1)],
    stream: true,
    max_output_tokens: 512,
    reasoning: { effort: "low" },
    store: false,
  });
  assert.equal(usesResponses(api, "gpt-5.4-mini"), true);
  assert.equal(usesResponses(api, "gpt-5-chat-latest"), false);
  assert.equal(usesResponses(other, model), false);
  assert.equal(usesResponses("not a url", model), false);
  assert.throws(() => textRequest("http://non-local.example", request), /valid provider/);
  assert.deepEqual(textRequest(other, request), { url: other + "/chat/completions", body: request });
  const old = textRequest(api, { ...request, model: "gpt-4o-mini" });
  assert.equal(old.url, api + "/chat/completions");
  assert.equal(old.body.store, false);
  assert.equal(old.body.temperature, 0.8);
  for (const id of ["gpt-5.5-pro", "o3-pro-2025-06-10"]) {
    assert.equal(modelKind(id), "text");
    const { url, body } = textRequest(api, { ...request, model: id });
    assert.equal(url, api + "/responses");
    assert.equal(body.stream, false);
    assert.ok(!body.reasoning);
  }
  assert.equal(modelKind("o3-deep-research"), "other");
});

test("Responses receives the exact strict schema and the configured token budget", async (t) => {
  const format = outputFormat(api, model, "profile", profileSchema);
  assert.ok(format.response_format.json_schema.strict);
  const fixture = t.mock.method(globalThis, "fetch", async (url, options) => {
    assert.equal(url, api + "/responses");
    const body = JSON.parse(options.body);
    assert.equal(body.max_output_tokens, 1024);
    assert.equal(body.store, false);
    assert.equal(body.stream, false);
    assert.equal(body.temperature, undefined);
    assert.equal(body.response_format, undefined);
    assert.deepEqual(body.text.format, { type: "json_schema", ...format.response_format.json_schema });
    assert.equal(options.headers.Authorization, "Bearer local-test-only");
    assert.equal(options.redirect, "error");
    return Response.json(answer('{"name":"Mara"}'));
  });
  assert.equal(
    await completeChat(settings, "Rules", "Mara", 4096, { name: "profile", schema: profileSchema }),
    '{"name":"Mara"}',
  );
  assert.equal(fixture.mock.callCount(), 1);
});

test("a nonstreaming Pro completion is delivered once in the editor review format", async (t) => {
  const fixture = t.mock.method(globalThis, "fetch", async (url, options) => {
    assert.equal(url, api + "/responses");
    assert.equal(JSON.parse(options.body).stream, false);
    return Response.json(answer("Das letzte Licht."));
  });
  const result = await requestChat(settings, {
    model: "gpt-5.5-pro",
    max_tokens: 300,
    stream: true,
    messages: [],
  });
  const stream = await generationResponse(result, "chapter", true);
  assert.equal(
    await readGeneration(stream, () => assert.fail("Unexpected token")),
    "<p>Das letzte Licht.</p>",
  );
  assert.equal(fixture.mock.callCount(), 1);
});

const events = [
  { type: "response.created", response: { status: "in_progress" } },
  { type: "response.reasoning_text.delta", delta: "private" },
  { type: "response.output_item.added", item: { type: "message", id: "a", phase: "commentary" } },
  { type: "response.output_text.delta", item_id: "a", delta: "progress" },
  { type: "response.output_item.added", item: { type: "message", id: "b", phase: "final_answer" } },
  { type: "response.output_text.delta", item_id: "b", delta: "Der " },
  { type: "response.output_text.delta", item_id: "b", delta: "Nordturm." },
  { type: "response.output_text.done", text: "Der Nordturm." },
];
function streamEvents(end) {
  const values = end ? [...events, end] : events;
  const source = values
    .map((e) => "event: " + e.type + "\ndata: " + JSON.stringify(e) + "\n\n")
    .join("");
  return generationResponse(
    new Response(source, { headers: { "content-type": "text/event-stream" } }),
    "inline",
    true,
  );
}
test("a Responses stream only accepts final prose and requires response.completed", async () => {
  const chunks = [];
  const data = await streamEvents({ type: "response.completed", response: answer("Der Nordturm.") });
  assert.equal(await readGeneration(data, (token) => chunks.push(token)), "Der Nordturm.");
  assert.deepEqual(chunks, ["Der ", "Nordturm."]);
  for (const value of [
    null,
    { type: "response.failed" },
    { type: "response.incomplete" },
    { type: "response.refusal.delta", delta: "refused" },
    { type: "response.completed", response: { ...answer("x"), status: "incomplete" } },
  ])
    await assert.rejects(readGeneration(await streamEvents(value), () => {}));
});
test("reasoning, intermediate comments, refusals and incomplete outputs never become a manuscript", async () => {
  const data = answer("Die See.");
  assert.equal(extractAIContent(data), "Die See.");
  assert.equal(extractAIContent({ ...data, status: "failed" }), null);
  assert.equal(extractAIContent({ ...data, output: data.output.slice(0, 2) }), null);
  data.output.at(-1).content.push({ type: "refusal", refusal: "refused" });
  assert.equal(extractAIContent(data), null);
  await assert.rejects(generationResponse(Response.json(data), "chapter", false));
});
