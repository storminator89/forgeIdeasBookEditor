import sanitizeHtml from "sanitize-html";
import { dataLines } from "../ai/events";
import { extractAIContent } from "../ai/extract-content";
import { ApiError } from "./api";

type GenerationMode = "chapter" | "inline";
const streamHeaders = {
  "Content-Type": "text/event-stream; charset=utf-8",
  "Cache-Control": "no-store",
};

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

// Compatible providers sometimes include private reasoning inside the same
// field as prose. A tag can span multiple SSE events. Hold only a potential
// delimiter and never forward the hidden portion, even to a live preview.
function visibleTokens() {
  let pending = "";
  let depth = 0;
  const tags = ["<think>", "<thinking>", "</think>", "</thinking>"];
  return (value: string) => {
    let source = pending + value;
    let visible = "";
    pending = "";
    while (source) {
      const start = source.indexOf("<");
      if (start < 0) return visible + (depth ? "" : source);
      if (!depth) visible += source.slice(0, start);
      source = source.slice(start);
      const prefix = source.slice(0, 11).toLowerCase();
      const tag = tags.find((entry) => prefix.startsWith(entry));
      if (tag) {
        depth = tag[1] === "/" ? Math.max(0, depth - 1) : depth + 1;
        source = source.slice(tag.length);
      } else if (tags.some((entry) => entry.startsWith(prefix))) {
        pending = source;
        break;
      } else {
        if (!depth) visible += "<";
        source = source.slice(1);
      }
    }
    return visible;
  };
}

export function generationStream(body: ReadableStream<Uint8Array>, mode: GenerationMode) {
  const encoder = new TextEncoder();
  const source = dataLines(body);
  const visible = visibleTokens();
  let text = "";
  let cancelled = false;
  let responses = false;
  const hidden = new Set<string>();
  const stream = new ReadableStream<Uint8Array>({
    async pull(controller) {
      try {
        while (!cancelled) {
          const line = await source.next();
          if (cancelled) return;
          if (line.done || line.value === "[DONE]") {
            // Only a response.completed event makes a Responses stream final.
            if (responses) throw new Error("Response ended prematurely");
            const result = formatGeneration(text, mode);
            if (!result) throw new Error("Empty generation");
            controller.enqueue(encoder.encode(event("done", { text: result })));
            controller.close();
            await source.return();
            return;
          }
          if (!line.value) continue;
          const data = JSON.parse(line.value);
          if (data.error || data.type === "error" || incomplete(data.choices?.[0]?.finish_reason))
            throw new Error("Provider error");
          if (typeof data.type === "string" && data.type.startsWith("response.")) responses = true;
          if (responses) {
            switch (data.type) {
              case "response.failed":
              case "response.incomplete":
              case "response.cancelled":
              case "response.refusal.delta":
              case "response.refusal.done":
                throw new Error("Provider did not complete the response");
              case "response.output_item.added":
                if (data.item?.phase && data.item.phase !== "final_answer") hidden.add(data.item.id);
                continue;
              case "response.completed": {
                const result = formatGeneration(extractAIContent(data.response) ?? "", mode);
                if (!result) throw new Error("Empty generation");
                controller.enqueue(encoder.encode(event("done", { text: result })));
                controller.close();
                await source.return();
                return;
              }
              case "response.output_text.delta":
                if (hidden.has(data.item_id)) continue;
                break;
              default:
                continue;
            }
          }
          const content = responses ? data.delta : data.choices?.[0]?.delta?.content;
          if (typeof content !== "string" || !content) continue;
          const token = visible(content);
          if (!token) continue;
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
