// Match only speech-capable GA Realtime families. Translation, transcription
// and preview protocols are different APIs even when the IDs look similar.
export function isRealtimeSpeech(id: string) {
  return /^gpt-realtime(?:-\d+(?:\.\d+)?)?(?:-mini)?(?:-\d{4}-\d{2}-\d{2})?$/i.test(id);
}

export function isChatAudio(id: string) {
  return /^(?:gpt-audio(?:-(?:mini|\d+(?:\.\d+)?))?|gpt-4o(?:-mini)?-audio-preview)(?:-\d{4}-\d{2}-\d{2})?$/i.test(
    id,
  );
}
export function modelKind(id: string) {
  if (/^(?:gpt-image(?:-|$)|chatgpt-image-|dall-e-[23](?:-|$))/i.test(id)) return "image";
  if (/^(?:o[13]|gpt-[56](?:\.\d+)?)-pro(?:-\d{4}-\d{2}-\d{2})?$/i.test(id)) return "text";
  if (isRealtimeSpeech(id) || isChatAudio(id) || /(?:^|-)tts(?:-|$)/i.test(id)) return "speech";
  if (
    /(?:^|[-_])(?:realtime|audio|transcribe|whisper|moderation|embedding|similarity|search|sora|codex|diarize|computer-use|deep-research|live|pro|babbage|davinci|image|translate)(?:[-_.]|$)/i.test(
      id,
    )
  )
    return "other";
  return "text";
}

export function groupModels(input: unknown) {
  const groups = {
    text: [] as string[],
    image: [] as string[],
    speech: [] as string[],
    other: [] as string[],
  };
  const entries = new Map<string, number>();
  for (const item of Array.isArray(input) ? input : []) {
    if (typeof item?.id !== "string" || !item.id.trim() || item.id.length > 200) continue;
    entries.set(item.id, Number.isFinite(item.created) ? item.created : 0);
  }
  const models = [...entries.keys()].sort(
    (a, b) => entries.get(b)! - entries.get(a)! || b.localeCompare(a, "en", { numeric: true }),
  );
  for (const id of models) groups[modelKind(id)].push(id);
  return { models, ...groups };
}
export type ModelCatalog = ReturnType<typeof groupModels>;
const classic = ["alloy", "ash", "coral", "echo", "fable", "onyx", "nova", "sage", "shimmer"];
export function speechVoices(model: string) {
  if (isRealtimeSpeech(model))
    return ["marin", "cedar", "alloy", "ash", "ballad", "coral", "echo", "sage", "shimmer", "verse"];
  if (isChatAudio(model)) return [...classic, "ballad", "marin", "cedar"];
  return model.startsWith("tts-1") ? classic : ["marin", "cedar", ...classic, "ballad", "verse"];
}
