import { extractAIContent } from "../ai/extract-content";
import { decryptIfNeeded } from "../crypto";
import { providerChatUrl } from "../provider-settings";

type Provider = { apiEndpoint: string; apiKey: string | null };

export async function requestChat(settings: Provider, body: Record<string, unknown>, signal?: AbortSignal) {
  const apiKey = decryptIfNeeded(settings.apiKey);
  if (!apiKey) throw new Error("Missing provider credentials");
  return fetch(providerChatUrl(settings.apiEndpoint), {
    method: "POST",
    redirect: "error",
    signal,
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
    body: JSON.stringify(body),
  });
}

export async function completeChat(
  settings: Provider & { model: string },
  systemPrompt: string,
  userPrompt: string,
  maxTokens: number,
) {
  const response = await requestChat(settings, {
    model: settings.model,
    messages: [
      { role: "system", content: systemPrompt },
      { role: "user", content: userPrompt },
    ],
    temperature: 0.8,
    max_tokens: maxTokens,
  });
  if (!response.ok) throw new Error(`KI-API Fehler (${response.status})`);
  const answer = extractAIContent(await response.json());
  if (!answer) throw new Error("Leere Antwort von der KI-API");
  return answer;
}
