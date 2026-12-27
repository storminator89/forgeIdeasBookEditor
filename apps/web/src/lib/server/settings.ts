import prisma from "@bucherstellung/db";
import { z } from "zod";
import { encrypt } from "../crypto";
import { credentialsPatch, publicSettings } from "../provider-settings";
import { ApiError, readBody, respond } from "./api";

const settingsInput = z.object({
  apiEndpoint: z.string().optional(),
  apiKey: z.string().optional(),
  model: z.string().trim().min(1).optional(),
  temperature: z.number().min(0).max(2).optional(),
  maxTokens: z.number().int().positive().max(2147483647).optional(),
  systemPrompt: z.string().nullish(),
});

const globalId = { id: "default" };

export function getSettings(bookId?: string) {
  return respond(async () => {
    const settings = bookId
      ? await prisma.aISettings.upsert({ where: { bookId }, update: {}, create: { bookId } })
      : await prisma.globalSettings.upsert({ where: globalId, update: {}, create: globalId });
    return publicSettings(settings);
  });
}

export function updateSettings(request: Request, bookId?: string) {
  return respond(async () => {
    const { apiEndpoint, apiKey, ...fields } = await readBody(request, settingsInput);
    const current = bookId
      ? await prisma.aISettings.findUnique({ where: { bookId } })
      : await prisma.globalSettings.findUnique({ where: globalId });
    const credentials = credentialsPatch(current, apiEndpoint, apiKey, encrypt);
    if (!credentials.ok) throw new ApiError(400, credentials.error);
    const data = { ...fields, ...credentials.data };

    // Match the original endpoint AND key atomically. Concurrent endpoint
    // changes must never transfer a new secret to a different provider.
    if (!current) {
      const created = bookId
        ? await prisma.aISettings.create({ data: { bookId, ...data } })
        : await prisma.globalSettings.create({ data: { ...globalId, ...data } });
      return publicSettings(created);
    }
    const where = { id: current.id, apiEndpoint: current.apiEndpoint, apiKey: current.apiKey };
    try {
      const saved = bookId
        ? await prisma.aISettings.update({ where: { ...where, bookId }, data })
        : await prisma.globalSettings.update({ where, data });
      return publicSettings(saved);
    } catch (error) {
      if (error instanceof Error && "code" in error && error.code === "P2025") {
        throw new ApiError(409, "Settings changed. Reload and retry.");
      }
      throw error;
    }
  });
}
