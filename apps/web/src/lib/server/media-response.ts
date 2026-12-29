import { MEDIA_STREAM, type RecordingProgress } from "../ai/media";
import { ApiError, readBody, respond } from "./api";
import { generateAsset, mediaInput } from "./media";

// Normal clients keep the JSON API. Long narrations can request a stream of
// small progress messages. No raw audio, credentials or script in the updates.
export function mediaResponse(request: Request, bookId: string | null) {
  return respond(async () => {
    const input = await readBody(request, mediaInput);
    if (input.kind !== "speech" || request.headers.get("accept") !== MEDIA_STREAM)
      return generateAsset(bookId, input, request.signal);

    const readerGone = new AbortController();
    const signal = AbortSignal.any([request.signal, readerGone.signal]);
    const encoder = new TextEncoder();
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        function send(message?: unknown) {
          if (!signal.aborted)
            controller.enqueue(encoder.encode((message ? JSON.stringify(message) : "") + "\n"));
        }
        const heartbeat = setInterval(send, 15000);
        const progress = (step: RecordingProgress) => send(step);
        void generateAsset(bookId, input, signal, progress)
          .then((asset) => send({ asset }))
          .catch((cause) => send({ status: cause instanceof ApiError ? cause.status : 500 }))
          .finally(() => {
            clearInterval(heartbeat);
            if (!readerGone.signal.aborted) controller.close();
          });
      },
      cancel() {
        readerGone.abort();
      },
    });
    return new Response(stream, {
      headers: {
        "Content-Type": MEDIA_STREAM + "; charset=utf-8",
        "Cache-Control": "no-store, no-transform",
        "X-Accel-Buffering": "no",
      },
    });
  }, 201);
}
