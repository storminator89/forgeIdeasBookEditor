import prisma from "@bucherstellung/db";
import { z } from "zod";
import { encrypt } from "../crypto";
import { credentialsPatch, publicSettings, DEFAULT_OPENAI_MODEL } from "../provider-settings";
import { ApiError, readBody, respond } from "./api";

const settingsInput = z.object({
  apiEndpoint: z.string().optional(),
  apiKey: z.string().optional(),
  model: z.string().trim().min(1).max(200).optional(),
  temperature: z.number().min(0).max(2).optional(),
  maxTokens: z.number().int().positive().max(2147483647).optional(),
  systemPrompt: z.string().nullish(),
});
const globalId = { id: "default" };
type Project = NonNullable<Awaited<ReturnType<typeof prisma.aISettings.findUnique>>>;

// Never combine a project URL with the central secret. Null means inherited,
// an empty string is a deliberately disconnected custom provider.
export async function effectiveProject(project: Project) {
  const defaults =
    project.apiKey === null ? await prisma.globalSettings.findUnique({ where: globalId }) : null;
  return {
    ...project,
    ...defaults,
    id: project.id,
    bookId: project.bookId,
    inherited: project.apiKey === null,
  };
}

// Render the same provider on the first paint of legacy books which
// predate the optional per-book settings row. Rendering does not write.
export async function publicBookSettings(bookId: string, project: Project | null) {
  if (project) return publicSettings(await effectiveProject(project));
  const shared = await prisma.globalSettings.findUnique({ where: globalId });
  return shared ? publicSettings({ ...shared, bookId, inherited: true }) : null;
}

export async function resolveProvider(bookId?: string) {
  if (!bookId) return prisma.globalSettings.findUnique({ where: globalId });
  const project = await prisma.aISettings.findUnique({ where: { bookId } });
  if (project) return effectiveProject(project);
  // A new or imported book can predate the per-book row. Only inherit if it exists.
  await prisma.book.findUniqueOrThrow({ where: { id: bookId }, select: { id: true } });
  return prisma.globalSettings.findUnique({ where: globalId });
}

export function getSettings(bookId?: string) {
  return respond(async () => {
    if (bookId) {
      const row = await prisma.aISettings.upsert({ where: { bookId }, update: {}, create: { bookId } });
      return publicSettings(await effectiveProject(row));
    }
    return publicSettings(
      await prisma.globalSettings.upsert({
        where: globalId,
        update: {},
        create: { ...globalId, model: DEFAULT_OPENAI_MODEL },
      }),
    );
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
    if (bookId && !apiKey && (!current?.apiKey || credentials.data.apiKey === null)) {
      // Changing a local endpoint clears its key and must not silently enable a different provider.
      data.apiKey = "";
    }
    try {
      if (bookId) {
        const saved = current
          ? await prisma.aISettings.update({
              where: { bookId, apiEndpoint: current.apiEndpoint, apiKey: current.apiKey },
              data,
            })
          : await prisma.aISettings.create({ data: { bookId, ...data } });
        return publicSettings(await effectiveProject(saved));
      }
      const saved = current
        ? await prisma.globalSettings.update({
            where: { ...globalId, apiEndpoint: current.apiEndpoint, apiKey: current.apiKey },
            data,
          })
        : await prisma.globalSettings.create({
            data: { ...globalId, model: DEFAULT_OPENAI_MODEL, ...data },
          });
      return publicSettings(saved);
    } catch (error) {
      if (error instanceof Error && "code" in error && error.code === "P2025")
        throw new ApiError(409, "Settings changed. Reload and retry.");
      throw error;
    }
  });
}

export function clearSettings(bookId?: string) {
  return respond(async () => {
    if (bookId) {
      const row = await prisma.aISettings.update({ where: { bookId }, data: { apiKey: null } });
      return publicSettings(await effectiveProject(row));
    }
    return publicSettings(
      await prisma.globalSettings.update({ where: globalId, data: { apiKey: null } }),
    );
  });
}
