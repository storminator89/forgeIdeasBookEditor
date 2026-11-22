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
    if (key !== undefined && (typeof key !== "string" || !key.trim() || key.length > 4096 || key === "********")) {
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
