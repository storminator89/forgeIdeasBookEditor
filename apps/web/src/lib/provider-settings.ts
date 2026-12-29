// Only used to initialize a new connection. Existing choices never change
// automatically, including when a provider discontinues a model.
export const DEFAULT_OPENAI_MODEL = "gpt-6-luna";
export const DEFAULT_PROVIDER_ENDPOINT = "https://api.openai.com/v1";

export function normalizeProviderEndpoint(value: unknown): string | null {
    if (typeof value !== "string" || value.length > 2048) return null;
    try {
        const url = new URL(value.trim());
        if (url.username || url.password || url.search || url.hash) return null;
        const loopback = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
        if (url.protocol !== "https:" && !(url.protocol === "http:" && loopback)) return null;
        return url.href.replace(/\/+$/, "");
    } catch {
        return null;
    }
}

export function publicSettings<T extends { apiKey: string | null }>(settings: T) {
    const { apiKey, ...rest } = settings;
    return { ...rest, apiKey: apiKey ? "********" : null, hasApiKey: Boolean(apiKey) };
}

export function credentialsPatch(
    current: { apiEndpoint: string; apiKey: string | null } | null,
    endpoint: unknown,
    key: unknown,
    encrypt: (value: string) => string,
): { ok: true; data: { apiEndpoint?: string; apiKey?: string | null } } | { ok: false; error: string } {
    const previous = normalizeProviderEndpoint(current?.apiEndpoint ?? DEFAULT_PROVIDER_ENDPOINT);
    const next = endpoint === undefined ? previous : normalizeProviderEndpoint(endpoint);
    if (!next && (endpoint !== undefined || key !== undefined)) {
        return { ok: false, error: "Use an HTTPS provider URL or a local loopback HTTP provider." };
    }
    if (
        key !== undefined &&
        (typeof key !== "string" || !key.trim() || key.length > 4096 || key === "********")
    ) {
        return { ok: false, error: "Invalid provider API key." };
    }
    return {
        ok: true,
        data: {
            ...(endpoint !== undefined && next && { apiEndpoint: next }),
            ...(typeof key === "string"
                ? { apiKey: encrypt(key.trim()) }
                : endpoint !== undefined && next !== previous
                  ? { apiKey: null }
                  : {}),
        },
    };
}

// Apply the same URL policy to stored settings written before the current validation.
export function providerChatUrl(value: unknown): string {
    const endpoint = normalizeProviderEndpoint(value);
    if (!endpoint) throw new Error("Configure a valid provider URL in Settings.");
    return `${endpoint}/chat/completions`;
}

// OpenAI reasoning families use completion budgets and may reject sampling
// controls. Keep the compatible-provider payload unchanged on other endpoints.
export function chatPayload(endpoint: string, body: Record<string, unknown>) {
    if (
        new URL(endpoint).hostname !== "api.openai.com" ||
        typeof body.model !== "string" ||
        !/^(?:gpt-5|o[134])(?:[-.]|$)/i.test(body.model)
    )
        return body;
    const { temperature, max_tokens, ...rest } = body;
    return { ...rest, max_completion_tokens: max_tokens };
}

// Direct OpenAI models can require the Responses API. Other services
// advertising OpenAI compatibility may only implement Chat Completions.
export function usesResponses(endpoint: string, model: string) {
    if (!isDirectOpenAI(endpoint) || /-chat(?:-|$)/i.test(model)) return false;
    return /^(?:gpt-(?:[5-9]|[1-9]\d+)(?:[.-]|$)|o[13]-pro(?:-|$))/i.test(model);
}

function isDirectOpenAI(endpoint: string) {
    try {
        return new URL(endpoint).hostname === "api.openai.com";
    } catch {
        return false;
    }
}

export function textRequest(endpoint: string, body: Record<string, unknown>) {
    const base = normalizeProviderEndpoint(endpoint);
    if (!base) throw new Error("Configure a valid provider URL in Settings.");
    const model = String(body.model);
    if (!usesResponses(base, model)) {
        const payload = chatPayload(base, body);
        return {
            url: providerChatUrl(base),
            body: isDirectOpenAI(base) ? { ...payload, store: false } : payload,
        };
    }

    const format = body.response_format as
        { type: string; json_schema?: Record<string, unknown> } | undefined;
    const pro = /-pro(?:-|$)/i.test(model);
    const input = Array.isArray(body.messages)
        ? body.messages.map(({ role, content }) => ({
              role: role === "system" ? "developer" : role,
              content,
          }))
        : [];
    // Pro models may not support streaming or low reasoning effort. Returning
    // JSON in this case still goes through the same review/acceptance flow.
    return {
        url: base + "/responses",
        body: {
            model,
            input,
            store: false,
            stream: !pro && body.stream === true,
            max_output_tokens: body.max_tokens,
            ...(!pro && /^gpt-[56](?:[-.]|$)/i.test(model) && { reasoning: { effort: "low" } }),
            ...(format?.type === "json_schema" &&
                format.json_schema && {
                    text: { format: { type: "json_schema", ...format.json_schema } },
                }),
        },
    };
}
