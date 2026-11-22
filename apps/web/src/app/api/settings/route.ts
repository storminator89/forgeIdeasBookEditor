import prisma from "@bucherstellung/db";
import { NextRequest, NextResponse } from "next/server";
import { encrypt } from "@/lib/crypto";
import { credentialsPatch, publicSettings } from "@/lib/provider-settings";

// GET global settings
export async function GET() {
    try {
        // Get or create the default global settings
        let settings = await prisma.globalSettings.findUnique({
            where: { id: "default" },
        });

        if (!settings) {
            settings = await prisma.globalSettings.create({
                data: { id: "default" },
            });
        }

        return NextResponse.json(publicSettings(settings));
    } catch (error) {
        console.error("Failed to fetch global settings:", error);
        return NextResponse.json(
            { error: "Failed to fetch global settings" },
            { status: 500 }
        );
    }
}

// PATCH update global settings
export async function PATCH(request: NextRequest) {
    try {
        const body = await request.json();
        const {
            apiEndpoint,
            apiKey,
            model,
            temperature,
            maxTokens,
            systemPrompt,
        } = body;

        const identity = { id: "default" };
        const current = await prisma.globalSettings.findUnique({ where: identity });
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
        const settings = current
            ? await prisma.globalSettings.update({
                  where: { ...identity, apiEndpoint: current.apiEndpoint, apiKey: current.apiKey },
                  data,
              })
            : await prisma.globalSettings.create({ data: { ...identity, ...data } });
        return NextResponse.json(publicSettings(settings));
    } catch {
        // Prisma diagnostics can contain credential-bearing query arguments.
        console.error("Failed to update global settings.");
        return NextResponse.json(
            { error: "Failed to update global settings" },
            { status: 500 }
        );
    }
}
