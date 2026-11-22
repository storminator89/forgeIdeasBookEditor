import prisma from "@bucherstellung/db";
import { NextRequest, NextResponse } from "next/server";
import { encrypt } from "@/lib/crypto";
import { credentialsPatch, publicSettings } from "@/lib/provider-settings";

type RouteContext = {
    params: Promise<{ bookId: string }>;
};

// GET AI settings for a book
export async function GET(request: NextRequest, { params }: RouteContext) {
    try {
        const { bookId } = await params;

        let aiSettings = await prisma.aISettings.findUnique({
            where: { bookId },
        });

        // Create default settings if not exist
        if (!aiSettings) {
            aiSettings = await prisma.aISettings.create({
                data: { bookId },
            });
        }

        return NextResponse.json(publicSettings(aiSettings));
    } catch (error) {
        console.error("Failed to fetch AI settings:", error);
        return NextResponse.json(
            { error: "Failed to fetch AI settings" },
            { status: 500 }
        );
    }
}

// PATCH update AI settings
export async function PATCH(request: NextRequest, { params }: RouteContext) {
    try {
        const { bookId } = await params;
        const body = await request.json();
        const {
            apiEndpoint,
            apiKey,
            model,
            temperature,
            maxTokens,
            systemPrompt,
        } = body;

        const identity = { bookId: bookId };
        const current = await prisma.aISettings.findUnique({ where: identity });
        const credentials = credentialsPatch(current, apiEndpoint, apiKey, encrypt);
        if (!credentials.ok) return NextResponse.json({ error: credentials.error }, { status: 400 });
        const data = {
            ...credentials.data,
            ...(model !== undefined && { model }),
            ...(temperature !== undefined && { temperature }),
            ...(maxTokens !== undefined && { maxTokens }),
            ...(systemPrompt !== undefined && { systemPrompt }),
        };
        // Compare the original pair atomically: concurrent PATCH requests cannot
        // transplant a key from a newer settings revision onto this destination.
        const aiSettings = current
            ? await prisma.aISettings.update({
                  where: { ...identity, apiEndpoint: current.apiEndpoint, apiKey: current.apiKey },
                  data,
              })
            : await prisma.aISettings.create({ data: { ...identity, ...data } });
        return NextResponse.json(publicSettings(aiSettings));
    } catch {
        // Prisma diagnostics can contain credential-bearing query arguments.
        console.error("Failed to update AI settings.");
        return NextResponse.json(
            { error: "Failed to update AI settings" },
            { status: 500 }
        );
    }
}
