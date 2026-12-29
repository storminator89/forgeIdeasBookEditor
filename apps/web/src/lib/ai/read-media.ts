import { MEDIA_STREAM, type RecordingProgress, type StudioAsset } from "./media";

type Result = { asset: StudioAsset } | { status: number };

// A stream closes successfully only with an explicit result, never merely
// because all segments have arrived. The server still has to publish the file.
export async function readMedia(
  response: Response,
  progress: (step: RecordingProgress) => void,
): Promise<Result> {
  if (!response.ok) return { status: response.status };
  if (!response.headers.get("content-type")?.startsWith(MEDIA_STREAM)) {
    const asset = await response.json();
    return asset?.url && asset?.id ? { asset } : { status: 502 };
  }
  if (!response.body) return { status: 502 };
  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = "";
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) return { status: 502 };
      buffer += value;
      const lines = buffer.split("\n");
      buffer = lines.pop()!;
      if (buffer.length > 256000) return { status: 502 };
      for (const line of lines) {
        if (!line.trim()) continue;
        const event = JSON.parse(line);
        if (event.asset?.id && event.asset?.url) return { asset: event.asset };
        if (Number.isInteger(event.status)) return { status: event.status };
        if (Number.isInteger(event.completed) && event.total > 0) progress(event);
      }
    }
  } catch {
    return { status: 502 };
  } finally {
    await reader.cancel().catch(() => {});
  }
}
