import { groupModels } from "@/lib/ai/model-catalog";
import { resolveProvider } from "@/lib/server/settings";
import { NextRequest, NextResponse } from "next/server";
import { decryptIfNeeded } from "@/lib/crypto";
import { normalizeProviderEndpoint } from "@/lib/provider-settings";

export async function GET(request: NextRequest) {
    try {
        const params = request.nextUrl.searchParams;
        if ([...params.keys()].some((key) => key !== "bookId") || params.getAll("bookId").length > 1) {
            return NextResponse.json({ error: "Only saved provider settings may be used." }, { status: 400 });
        }
        const bookId = params.get("bookId");
        const settings = await resolveProvider(bookId || undefined);
        const baseUrl = normalizeProviderEndpoint(settings?.apiEndpoint);
        const apiKey = settings?.apiKey ? decryptIfNeeded(settings.apiKey) : null;
        if (!baseUrl || !apiKey) {
            return NextResponse.json({ error: "Save valid provider settings first." }, { status: 400 });
        }
        const response = await fetch(`${baseUrl}/models`, {
            headers: { Authorization: `Bearer ${apiKey}` },
            redirect: "error",
            cache: "no-store",
            signal: AbortSignal.timeout(10000),
        });
        if (!response.ok) {
            return NextResponse.json(
                { error: `Provider returned HTTP ${response.status}.` },
                { status: 502 },
            );
        }
        const data = await response.json();
        return NextResponse.json(groupModels(data.data), { headers: { "Cache-Control": "no-store" } });
    } catch {
        return NextResponse.json(
            { error: "Could not fetch models from the saved provider." },
            { status: 502 },
        );
    }
}