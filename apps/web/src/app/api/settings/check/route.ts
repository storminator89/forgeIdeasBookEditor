import { resolveProvider } from "@/lib/server/settings";
import { z } from "zod";
import { readBody, respond, ApiError } from "@/lib/server/api";
import { usesResponses } from "@/lib/provider-settings";
import { requestChat } from "@/lib/server/chat";
import { extractAIContent } from "@/lib/ai/extract-content";

export async function POST(request: Request) {
  return respond(async () => {
    const { bookId } = await readBody(
      request,
      z.object({ bookId: z.string().min(1).optional() }).strict(),
    );
    const settings = await resolveProvider(bookId || undefined);
    if (!settings?.apiKey) throw new ApiError(409, "Save settings first");
    const start = Date.now();
    const response = await requestChat(
      settings,
      {
        model: settings.model,
        max_tokens: usesResponses(settings.apiEndpoint, settings.model) ? 1024 : 256,
        stream: false,
        messages: [{ role: "user", content: "Reply with OK only." }],
      },
      AbortSignal.any([request.signal, AbortSignal.timeout(25000)]),
    );
    if (!response.ok) {
      await response.body?.cancel();
      throw new ApiError(response.status, "Provider check failed");
    }
    const result = await response.json().catch(() => null);
    if (!extractAIContent(result)) throw new ApiError(502, "Empty reply");
    return { duration: Date.now() - start };
  });
}
