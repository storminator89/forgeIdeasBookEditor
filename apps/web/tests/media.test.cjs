const assert = require("node:assert/strict");
const { test } = require("node:test");
const { modelKind, groupModels, speechVoices } = require("../src/lib/ai/model-catalog.ts");
const { speechSegments } = require("../src/lib/ai/media.ts");
test("model catalog sorts new families, respects account visibility and separates transcription from speech", () => {
  const data = groupModels([
    null,
    "noise",
    { id: "gpt-image-1" },
    { id: "gpt-image-2.6-flare", created: 900 },
    { id: "gpt-image-1" },
    { id: "gpt-4o-mini-tts-2026-03-22" },
    { id: "tts-1-hd" },
    { id: "gpt-4o-transcribe" },
    { id: "gpt-audio" },
    { id: "whisper-1" },
    { id: "gpt-4.1" },
    { id: "text-embedding-3-small" },
  ]);
  assert.deepEqual(data.image, ["gpt-image-2.6-flare", "gpt-image-1"]);
  assert.equal(data.speech.length, 3);
  assert.deepEqual(data.text, ["gpt-4.1"]);
  assert.equal(data.other.length, 3);
  assert.equal(modelKind("gpt-audio-1.5"), "speech");
  assert.equal(modelKind("gpt-audio-mini-2025-12-15"), "speech");
  assert.equal(modelKind("gpt-audio-transcribe"), "other");
  assert.equal(modelKind("gpt-realtime-audio"), "other");
  assert.equal(modelKind("gpt-realtime-2.1-mini"), "speech");
  assert.equal(modelKind("gpt-realtime-2.1"), "speech");
  assert.equal(modelKind("gpt-realtime-3.1-mini-2027-01-21"), "speech");
  assert.equal(modelKind("gpt-realtime-translation"), "other");
  assert.equal(modelKind("gpt-realtime-whisper"), "other");
  assert.equal(modelKind("gpt-realtime-2-transcribe"), "other");
  assert.equal(speechVoices("gpt-realtime-2.1-mini").length, 10);
  assert.equal(speechVoices("gpt-realtime-2.1-mini").includes("onyx"), false);
  assert.equal(modelKind("gpt-4o-audio-preview-2024-12-17"), "speech");
  assert.equal(modelKind("o3"), "text");
  assert.equal(speechVoices("tts-1").includes("marin"), false);
  assert.equal(speechVoices("gpt-4o-mini-tts").length, 13);
});
test("narration preserves paragraph boundaries, spelling, long words and Unicode", () => {
  const input =
    "Eine Flut. ".repeat(170) +
    "\nDer Fang: " +
    "🐟".repeat(1550) +
    "!\nEin letztes Licht. ".repeat(220);
  const parts = speechSegments(input);
  assert.equal(parts.join(""), input);
  assert.ok(parts.every((s) => s.length > 0 && s.length <= 2600 && s.isWellFormed()));
  assert.ok(parts[0].endsWith("\n"));
  assert.deepEqual(speechSegments(""), []);
});

test("casting matches explicit dialogue, leaves ambiguous names alone and preserves the exact script", () => {
  const { scriptLines, castSuggestions, narrationPlan } = require("../src/lib/ai/media.ts");
  const profile = { voice: "alloy", speed: 1, instructions: "" };
  const cast = [
    { id: "a", name: "Inez Bell", voiceProfile: { ...profile, voice: "sage" } },
    { id: "b", name: "Mara Lind", voiceProfile: { ...profile, voice: "marin" } },
  ];
  for (const input of [
    "„Jetzt“, sagte Inez. Mara fragte: »Warum?«",
    '“Now,” said Inez. "Why?" Mara replied.',
  ]) {
    const lines = scriptLines(input);
    assert.deepEqual(castSuggestions(lines, cast).slice(0, 3), ["a", null, "b"]);
    const plan = narrationPlan(input, profile, castSuggestions(lines, cast), cast);
    assert.equal(plan.map((part) => part.text).join(""), input);
    assert.equal(plan[2].profile.voice, "marin");
    assert.equal(
      narrationPlan(
        input,
        profile,
        lines.map(() => null),
        cast,
      ).length,
      1,
    );
  }
  const text = "Am Morgen.\n\nLangsam.\nFrüh.";
  const lines = scriptLines(text);
  assert.equal(lines.length, 3);
  assert.equal(lines.map((line) => line.text).join(""), text);
  assert.equal(narrationPlan(text, profile, ["a", null], cast), null);
  assert.equal(narrationPlan(text, profile, ["unknown", null, "a"], cast), null);
  assert.deepEqual(
    castSuggestions(scriptLines("»Nein«, sagte Mara."), [...cast, { name: "Mara Fox", id: "x" }]),
    [null, null],
  );
});

test("saved field credits exclude proposed text, track edits and count replacement uploads as manual", () => {
  const { draftHeaders } = require("../src/lib/draft-history.ts");
  const headers = draftHeaders(
    { name: "Mara", appearance: "Brille", imageUrl: "generated", unexpected: "Private" },
    { name: "Mara", appearance: "Brille mit Kette", imageUrl: "upload", notes: "Secret" },
  );
  assert.deepEqual(JSON.parse(headers["X-Draft-Fields"]), { name: "ai", appearance: "mixed" });
  assert.doesNotMatch(JSON.stringify(headers), /Mara|Secret|Private|Brille|generated/);
});

test("transcript review ignores punctuation, flags changed words and bounds stored examples", () => {
  require("tsx/cjs");
  const { reviewSpeech } = require("../src/lib/ai/speech-review.ts");
  const result = { checked: 0, total: 4, differences: 0, samples: [] };
  reviewSpeech(result, 1, "sage", "»HÉ!«, sagte sie.", "He\u0301, sagte sie.");
  assert.equal(result.differences, 0);
  reviewSpeech(result, 2, "alloy", "Noch zwei Stunden.", "Noch drei Stunden.");
  assert.deepEqual(result.samples, [{ part: 2, voice: "alloy", expected: "zwei", spoken: "drei" }]);
  reviewSpeech(result, 3, "cedar", "Wellen.", "");
  reviewSpeech(result, 4, "marin", "Die Zeit. ".repeat(120), "Die Flut. ".repeat(120));
  assert.equal(result.checked, 3);
  assert.equal(result.differences, 121);
  assert.equal(result.samples.length, 12);
});

test("an audition is a short prefix and stays on a sentence or word boundary", () => {
  const { auditionText } = require("../src/lib/ai/media.ts");
  const sentence = "»Ich würde den Turm vor Sonnenuntergang verlassen, wenn es mein Schiff wäre.«";
  assert.equal(auditionText(sentence + " " + "Weiter ".repeat(50)), sentence);
  const passage = "Wellen und Wind ".repeat(35);
  const clip = auditionText(passage);
  assert.ok(passage.startsWith(clip) && clip.length <= 200 && passage[clip.length] === " ");
  assert.equal(auditionText("Am Hafen."), "Am Hafen.");
  assert.equal(auditionText("a" + "🚢".repeat(150)).isWellFormed(), true);
});
