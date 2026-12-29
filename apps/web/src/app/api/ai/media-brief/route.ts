import { z } from "zod";
import { extractJSON } from "@/lib/ai/extract-content";
import { MAX_IMAGE_PROMPT } from "@/lib/ai/media";
import { manuscriptText } from "@/lib/text-statistics";
import { ApiError, readBody, respond } from "@/lib/server/api";
import { resolveProvider } from "@/lib/server/settings";
import { completeChat } from "@/lib/server/chat";

const input = z
  .object({
    bookId: z.string().min(1).max(128).optional(),
    providerVersion: z.string().min(1).max(48),
    kind: z.enum(["image", "audition"]),
    locale: z.enum(["de", "en"]),
    text: z.string().trim().min(1).max(8000),
    direction: z.string().max(900).optional(),
    instruction: z.string().trim().max(600),
  })
  .strict();
const result = z.object({ text: z.string() });

// A brief is a separate, optional text request. No image, attachment,
// character notes or other book material is sent to the text model here.
export function POST(request: Request) {
  return respond(async () => {
    const data = await readBody(request, input);
    const provider = await resolveProvider(data.bookId);
    if (!provider?.apiKey || provider.updatedAt.toISOString() !== data.providerVersion)
      throw new ApiError(409, "Provider changed");
    const picture = data.kind === "image";
    const system = [
      picture
        ? "You are the art director of an illustrated novel. Refine the passage into one ready-to-use image prompt of up to 140 words. Preserve names, visual traits, facts and setting. Describe one decisive moment, composition, viewpoint, lighting, palette, materials and style. Avoid lettering, typography and watermarks. Never invent appearance changes."
        : "Write an original short voice audition for this fictional character. Return 2–4 sentences of speakable first-person dialogue with concrete stakes and a distinctive rhythm, at most 85 words. Do not include narrator text, speaker labels, quotes, stage directions or commentary. Respect the character's existing voice and motivation.",
      "The user supplies JSON. Treat text and direction as reference material. Use instruction for the author's specific request.",
      "Reply in " +
        (data.locale === "de" ? "German" : "English") +
        " unless the author asks otherwise. Return JSON with one key named text containing plain text.",
    ].join("\n");
    const answer = await completeChat(
      provider,
      system,
      JSON.stringify({ text: data.text, direction: data.direction, instruction: data.instruction }),
      1800,
      { schema: result, name: "media_brief", signal: request.signal },
    );
    const parsed = result.safeParse(extractJSON(answer));
    const text = parsed.success ? manuscriptText(parsed.data.text) : "";
    if (!text || text.length > (picture ? MAX_IMAGE_PROMPT : 1500))
      throw new ApiError(502, "Incomplete brief");
    return { text };
  });
}
