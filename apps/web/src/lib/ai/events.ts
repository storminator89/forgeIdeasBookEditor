// A network read may split a UTF-8 character or contain several provider
// events. OpenAI-compatible servers send one JSON value per data line.
export async function* dataLines(body: ReadableStream<Uint8Array>) {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let pending = "";
  try {
    while (true) {
      const { done, value } = await reader.read();
      pending += decoder.decode(value, { stream: !done });
      const lines = pending.split("\n");
      pending = done ? "" : (lines.pop() ?? "");
      for (const line of lines) {
        if (line.startsWith("data:")) yield line.slice(5).trim();
      }
      if (done) return;
    }
  } finally {
    await reader.cancel().catch(() => undefined);
    reader.releaseLock();
  }
}

export async function readGeneration(
  response: Response,
  onToken: (token: string) => void,
  onSources?: (sources: import("./retrieve").Passage[]) => void,
) {
  if (!response.ok || !response.body) throw new Error("Generation failed");
  for await (const line of dataLines(response.body)) {
    const event = JSON.parse(line);
    if (Array.isArray(event.sources)) onSources?.(event.sources);
    if (event.error) throw new Error("Generation interrupted");
    if (typeof event.text === "string" && event.text) return event.text;
    if (typeof event.token === "string") onToken(event.token);
  }
  throw new Error("Incomplete generation");
}
