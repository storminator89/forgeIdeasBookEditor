import type { z } from "zod";
import { outputFormat } from "../ai/structured";
import { ApiError } from "./api";
import { extractAIContent } from "../ai/extract-content";
import { decryptIfNeeded } from "../crypto";
import { textRequest } from "../provider-settings";

export type Provider = {
  apiEndpoint: string;
  apiKey: string | null;
  maxTokens?: number;
  temperature?: number;
};

export async function requestChat(
  settings: Provider,
  body: Record<string, unknown>,
  signal?: AbortSignal,
) {
  const apiKey = decryptIfNeeded(settings.apiKey);
  if (!apiKey) throw new Error("Missing provider credentials");
  const budget =
    settings.maxTokens && typeof body.max_tokens === "number"
      ? { ...body, max_tokens: Math.min(settings.maxTokens, body.max_tokens) }
      : body;
  const request = textRequest(settings.apiEndpoint, budget);
  return fetch(request.url, {
    method: "POST",
    redirect: "error",
    signal: AbortSignal.any([...(signal ? [signal] : []), AbortSignal.timeout(240000)]),
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
    body: JSON.stringify(request.body),
  });
}

export async function completeChat(
  settings: Provider & { model: string },
  systemPrompt: string,
  userPrompt: string,
  maxTokens: number,
  options?: { schema: z.ZodObject; name: string; signal?: AbortSignal },
) {
  const response = await requestChat(
    settings,
    {
      model: settings.model,
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: userPrompt },
      ],
      temperature: settings.temperature ?? 0.8,
      max_tokens: maxTokens,
      ...(options && outputFormat(settings.apiEndpoint, settings.model, options.name, options.schema)),
    },
    options?.signal,
  );
  if (!response.ok) {
    await response.body?.cancel();
    throw new ApiError(
      [400, 401, 403, 429].includes(response.status) ? response.status : 502,
      "KI-Anfrage fehlgeschlagen.",
    );
  }
  const data = await response.json().catch(() => null);
  const answer = extractAIContent(data);
  const reason = data?.choices?.[0]?.finish_reason;
  if (!answer || data?.error || ["length", "content_filter", "error"].includes(reason))
    throw new ApiError(502, "Die Antwort war unvollständig. Prüfe Modell und Tokenlimit.");
  return answer;
}
