import { changedRanges } from "../editorial-diff";

export type SpeechReview = {
  checked: number;
  total: number;
  differences: number;
  samples: { part: number; voice: string; expected: string; spoken: string }[];
};

function words(text: string) {
  return text.normalize("NFC").match(/[\p{L}\p{M}\p{N}]+/gu) ?? [];
}

// Compare against the provider's own transcript as a convenience, never
// claim that this independently verifies the actual waveform or delivery.
export function reviewSpeech(
  review: SpeechReview,
  part: number,
  voice: string,
  script: string,
  transcript?: string,
) {
  if (!transcript?.trim() || transcript.length > 24000) return;
  const before = words(script);
  const after = words(transcript);
  if (!after.length || !before.length) return;
  review.checked++;
  const changes = changedRanges(
    before.map((w) => w.toLowerCase()),
    after.map((w) => w.toLowerCase()),
  );
  review.differences += changes.length;
  for (const change of changes) {
    if (review.samples.length >= 12) break;
    review.samples.push({
      part,
      voice,
      expected: before.slice(change.oldFrom, change.oldTo).join(" ").slice(0, 200),
      spoken: after.slice(change.from, change.to).join(" ").slice(0, 200),
    });
  }
}
