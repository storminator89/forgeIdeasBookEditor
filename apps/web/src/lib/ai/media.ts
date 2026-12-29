export type VoiceProfile = { voice: string; speed: number; instructions: string };
export type CastMember = {
  id: string;
  name: string;
  voiceProfile: VoiceProfile | null;
  appearance: string | null;
  imageUrl: string | null;
};
export type StudioAsset = {
  id: string;
  createdAt: string;
  model: string;
  title: string;
  url: string;
  kind: "image" | "speech" | "ambience";
  voice?: string | null;
  source?: string | null;
  review?: import("./speech-review").SpeechReview;
};
export const MAX_CHAT_AUDIO = 1500;
export const MAX_SPEECH = 60000;
export const UPLOADED_ART = "local-upload";
export const MAX_REFERENCE_BYTES = 12 * 1024 * 1024;
export const MAX_REFERENCES = 4;
export const MAX_IMAGE_PROMPT = 4000;
export const imageFormats = ["1024x1024", "1024x1536", "1536x1024"] as const;

// Keep the exact punctuation and whitespace. Bound the text for each Speech
// API call and prefer whole paragraphs or sentences over splitting a word.
export function speechSegments(text: string) {
  const parts: string[] = [];
  const limit = 2600;
  for (let start = 0; start < text.length;) {
    const rest = text.slice(start, start + limit);
    if (start + limit >= text.length) {
      parts.push(rest);
      break;
    }
    const boundary = Math.floor(limit * 0.5);
    const lastSentence = rest.search(/[.!?…][“”»"’]?\s[^.!?…]*$/u);
    let end = [
      rest.lastIndexOf("\n"),
      lastSentence >= 0 ? lastSentence : -1,
      rest.lastIndexOf(" "),
    ].find((i) => i >= boundary);
    if (end === undefined) end = limit;
    else if (end === lastSentence) end += rest.slice(end).match(/^[.!?…][“”»"’]?\s/u)?.[0].length ?? 1;
    else end++;
    if (/[\uD800-\uDBFF]/.test(rest[end - 1])) end--;
    parts.push(rest.slice(0, end));
    start += end;
  }
  return parts;
}

export const MAX_SPEECH_LINES = 80;
export const MAX_SPEECH_REQUESTS = 32;

// Split spoken lines locally, without sending the manuscript to a second
// model. Punctuation, dialogue tags, paragraph breaks and whitespace stay in
// their original order. Unquoted prose can be cast paragraph by paragraph.
export function scriptLines(script: string) {
  const lines: { text: string; dialogue: boolean }[] = [];
  const pattern = /„[^“”\n]+[“”]|“[^”\n]+”|»[^«\n]+«|«[^»\n]+»|"[^"\n]+"/gu;
  function add(text: string, dialogue: boolean) {
    if (!text) return;
    if (!/[\p{L}\p{N}]/u.test(text) && lines.length) lines[lines.length - 1].text += text;
    else lines.push({ text, dialogue });
  }
  let offset = 0;
  for (const match of script.matchAll(pattern)) {
    add(script.slice(offset, match.index), false);
    add(match[0], true);
    offset = match.index + match[0].length;
  }
  if (offset) add(script.slice(offset), false);
  else for (const paragraph of script.split(/(?<=\n)/u)) add(paragraph, false);
  return lines;
}

// Only use a unique first name next to a speech verb. Ambiguous names,
// pronouns and lines without attribution stay with the base voice.
export function castSuggestions(
  lines: ReturnType<typeof scriptLines>,
  cast: Pick<CastMember, "id" | "name">[],
) {
  const speakers = new Map<string, string | null>();
  for (const member of cast) {
    const first = member.name.trim().toLowerCase().split(/\s+/)[0];
    speakers.set(first, speakers.has(first) ? null : member.id);
  }
  const verb =
    "(?:sagte|fragte|rief|antwortete|flüsterte|murmelte|erwiderte|schrie|said|asked|called|answered|whispered|murmured|replied|shouted)";
  const name = "([\\p{L}\\p{M}’'-]+)";
  const afterVerb = new RegExp("^" + verb + "\\s+" + name, "iu");
  const beforeVerb = new RegExp("^" + name + "\\s+" + verb + "(?:$|[^\\p{L}])", "iu");
  const introduction = new RegExp(
    "(?:" + verb + "\\s+" + name + "|" + name + "\\s+" + verb + "|(?:^|\\n)" + name + ")\\s*:\\s*$",
    "iu",
  );
  return lines.map((line, i) => {
    if (!line.dialogue) return null;
    const after = lines[i + 1]?.text.slice(0, 100).replace(/^[\s,.:;—-]+/, "") || "";
    const before = lines[i - 1]?.text.slice(-100) || "";
    const next = after.match(afterVerb)?.[1] ?? after.match(beforeVerb)?.[1];
    const previous = before.match(introduction)?.slice(1).find(Boolean);
    const who = (next ?? previous)?.toLowerCase();
    return who ? (speakers.get(who) ?? null) : null;
  });
}

type Performer = Pick<CastMember, "id" | "voiceProfile">;
export function narrationPlan(
  script: string,
  base: VoiceProfile,
  roles: (string | null)[] | undefined,
  performers: Performer[],
) {
  const parts: { text: string; profile: VoiceProfile }[] = [];
  if (!roles)
    return speechSegments(script)
      .filter((text) => text.trim())
      .map((text) => ({ text, profile: base }));
  const lines = scriptLines(script);
  if (lines.length !== roles.length || lines.length > MAX_SPEECH_LINES) return null;
  const cast = new Map(performers.map((actor) => [actor.id, actor.voiceProfile]));
  for (const [index, line] of lines.entries()) {
    const role = roles[index];
    const profile = role === null ? base : cast.get(role);
    if (!profile) return null;
    const last = parts.at(-1);
    // Consecutive lines by the same actor need only one paid request.
    if (last && last.profile === profile) last.text += line.text;
    else parts.push({ text: line.text, profile });
  }
  return parts.flatMap((part) =>
    speechSegments(part.text)
      .filter((text) => text.trim())
      .map((text) => ({ text, profile: part.profile })),
  );
}

export type RecordingProgress = { completed: number; total: number; voice?: string };
export const MEDIA_STREAM = "application/x-ndjson";

// The exact excerpt is displayed before a single paid request. Prefer a
// complete sentence to a mid-word cut, even with quoted German dialogue.
export function auditionText(script: string) {
  const clean = script.trim();
  if (clean.length <= 200) return clean;
  const prefix = clean.slice(0, 200);
  const end = [...prefix.matchAll(/[.?!…]+[”’“»«"]?(?=\s)/gu)].find(
    (part) => part.index + part[0].length >= 60,
  );
  if (end) return prefix.slice(0, end.index + end[0].length);
  const boundary = prefix.search(/\s\S*$/u);
  return (boundary >= 60 ? prefix.slice(0, boundary) : prefix.replace(/[\uD800-\uDBFF]$/, "")).trimEnd();
}
