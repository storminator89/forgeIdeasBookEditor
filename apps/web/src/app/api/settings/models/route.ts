import prisma from "@bucherstellung/db";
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
        const settings = bookId
            ? await prisma.aISettings.findUnique({ where: { bookId } })
            : await prisma.globalSettings.findUnique({ where: { id: "default" } });
        const baseUrl = normalizeProviderEndpoint(settings?.apiEndpoint);
        const apiKey = settings?.apiKey ? decryptIfNeeded(settings.apiKey) : null;
        if (!baseUrl || !apiKey) {
            return NextResponse.json({ error: "Save valid provider settings first." }, { status: 400 });
        }
        const response = await fetch(`${baseUrl}/models`, {
            headers: { Authorization: `Bearer ${apiKey}` },
            redirect: "error",
            signal: AbortSignal.timeout(10000),
        });
        if (!response.ok) {
            return NextResponse.json({ error: `Provider returned HTTP ${response.status}.` }, { status: 502 });
        }
        const data = await response.json();
        const models = (Array.isArray(data.data) ? data.data : [])
            .flatMap((model: { id?: unknown } | null) => typeof model?.id === "string" ? [model.id] : [])
            .sort();
        return NextResponse.json({ models });
    } catch {
        return NextResponse.json({ error: "Could not fetch models from the saved provider." }, { status: 502 });
    }
}
