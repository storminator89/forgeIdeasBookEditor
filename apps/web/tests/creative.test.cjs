const assert = require("node:assert/strict");
const { test } = require("node:test");
require("tsx/cjs");
const { sampleManuscript, verifyEvidence } = require("../src/lib/ai/continuity.ts");
const {
  workshopSchemas,
  outputFormat,
  conceptSchema,
  profileSchema,
  questionsSchema,
  continuitySchema,
  worldSchema,
  plotSchema,
} = require("../src/lib/ai/structured.ts");

test("continuity samples the end, stays in budget and checks quotations against the cited passages", () => {
  const scene = {
    title: "Turm",
    content: "Anfang. " + "Text ".repeat(6000) + "Ende am Kai.",
    orderIndex: 2,
    summary: "Licht",
  };
  const data = sampleManuscript([scene, { ...scene, orderIndex: 5, content: "Nur Wind." }], 900);
  assert.equal(data.coverage.sent, 900);
  assert.equal(data.source[1].excerpts[0], "Nur Wind.");
  assert.equal(data.source[0].excerpts.length, 3);
  const evidence = verifyEvidence(data.source, [
    { chapter: 5, quote: "Nur Wind." },
    { chapter: 6, quote: "Ende am Kai." },
    { chapter: 3, quote: "Anfang.  Text" },
    { chapter: 3, quote: "Ende am Kai." },
  ]);
  assert.deepEqual(evidence, [
    { chapter: 3, quote: "Anfang. Text" },
    { chapter: 3, quote: "Ende am Kai." },
  ]);
});

test("OpenAI strict objects use required fields only for supported direct models", () => {
  const api = "https://api.openai.com/v1";
  function validate(schema) {
    if (schema.type === "object") {
      assert.equal(schema.additionalProperties, false);
      assert.deepEqual(schema.required, Object.keys(schema.properties));
      Object.values(schema.properties).forEach(validate);
    } else if (schema.type === "array") validate(schema.items);
  }
  for (const config of [
    ...Object.values(workshopSchemas),
    conceptSchema,
    profileSchema,
    questionsSchema,
    continuitySchema,
    worldSchema,
    plotSchema,
  ]) {
    const result = outputFormat(api, "gpt-5.4-mini", "fiction", config).response_format;
    assert.equal(result.json_schema.strict, true);
    assert.equal(result.type, "json_schema");
    validate(result.json_schema.schema);
    assert.deepEqual(outputFormat("https://example.com/v1", "gpt-4o", "fiction", config), {});
    assert.deepEqual(outputFormat(api, "gpt-4o-2024-05-13", "fiction", config), {});
  }
});
