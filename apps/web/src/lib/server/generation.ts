import sanitizeHtml from "sanitize-html";
import { dataLines } from "../ai/events";
import { extractAIContent } from "../ai/extract-content";
import { ApiError } from "./api";

type GenerationMode = "chapter" | "inline";
const streamHeaders = { "Content-Type": "text/event-stream; charset=utf-8", "Cache-Control": "no-store" };

function event(name: string, data: Record<string, string>) {
  return `event: ${name}\ndata: ${JSON.stringify(data)}\n\n`;
}

// Some OpenAI-compatible servers ignore stream=true and reply with a
// complete JSON message. Keep the requested wire format for the editor.
export async function generationResponse(response: Response, mode: GenerationMode, stream: boolean) {
  if (!response.ok || !response.body) {
    await response.body?.cancel().catch(() => undefined);
    throw new ApiError(response.status >= 400 ? response.status : 502, "KI-Generierung fehlgeschlagen");
  }
  const type = response.headers.get("content-type")?.split(";", 1)[0].trim().toLowerCase();
  if (stream && type !== "application/json" && !type?.endsWith("+json")) {
    return generationStream(response.body, mode);
  }
  const data = await response.json().catch(() => null);
  const text = formatGeneration(extractAIContent(data) ?? "", mode);
  if (!text || data?.error || incomplete(data?.choices?.[0]?.finish_reason)) {
    throw new ApiError(502, "Keine vollständige KI-Antwort erhalten");
  }
  return stream
    ? new Response(event("done", { text }), { headers: streamHeaders })
    : Response.json({ text, usage: data.usage });
}

function incomplete(reason: unknown) {
  return reason === "length" || reason === "content_filter" || reason === "error";
}

export function formatGeneration(value: string, mode: GenerationMode) {
  const text = value
    .replace(/<think(?:ing)?>[\s\S]*?(?:<\/think(?:ing)?>|$)/gi, "")
    .trim()
    .replace(/^```(?:html)?\s*/i, "")
    .replace(/```\s*$/, "")
    .trim();
  if (!text) return "";
  const html =
    mode === "chapter" && !/<(?:p|h[1-3]|blockquote|ul|ol)\b/i.test(text)
      ? text
          .split(/\r?\n\s*\r?\n/)
          .map((p) => `<p>${p.replace(/\r?\n/g, "<br>")}</p>`)
          .join("")
      : text;
  return sanitizeHtml(html, {
    allowedTags: [
      "p",
      "br",
      "blockquote",
      "h1",
      "h2",
      "h3",
      "strong",
      "em",
      "i",
      "b",
      "u",
      "s",
      "mark",
      "ul",
      "ol",
      "li",
      "hr",
      "code",
      "pre",
    ],
    allowedAttributes: {},
  });
}

export function generationStream(body: ReadableStream<Uint8Array>, mode: GenerationMode) {
  const encoder = new TextEncoder();
  const source = dataLines(body);
  let text = "";
  let cancelled = false;
  const stream = new ReadableStream<Uint8Array>({
    async pull(controller) {
      try {
        while (!cancelled) {
          const line = await source.next();
          if (cancelled) return;
          if (line.done || line.value === "[DONE]") {
            const result = formatGeneration(text, mode);
            if (!result) throw new Error("Empty generation");
            controller.enqueue(encoder.encode(event("done", { text: result })));
            controller.close();
            await source.return();
            return;
          }
          if (!line.value) continue;
          const data = JSON.parse(line.value);
          if (data.error || incomplete(data.choices?.[0]?.finish_reason)) throw new Error("Provider error");
          const token = data.choices?.[0]?.delta?.content;
          if (typeof token !== "string" || !token) continue;
          text += token;
          controller.enqueue(encoder.encode(event("token", { token })));
          return;
        }
      } catch {
        if (!cancelled) {
          controller.enqueue(encoder.encode(event("error", { error: "Generation failed" })));
          controller.close();
        }
        await source.return();
      }
    },
    async cancel() {
      cancelled = true;
      await source.return();
    },
  });
  return new Response(stream, {
    headers: streamHeaders,
  });
}
