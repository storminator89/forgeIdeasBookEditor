import { createProject } from "@/lib/server/draft-journal";
import { linkPersonalAssets } from "@/lib/server/media";
import { z } from "zod";
import { readBody, respond } from "@/lib/server/api";
import { bookInput, characterInput, plotInput, worldInput } from "@/lib/server/book-input";

const artwork = z
  .string()
  .regex(/^\/api\/uploads\/[a-f0-9-]{36}\.(?:png|webp|jpg)$/)
  .nullish();
const outline = z.object({
  book: bookInput.omit({ hideCoverText: true }).extend({ coverUrl: artwork }),
  assetIds: z.array(z.string().max(128)).max(100).optional(),
  characters: z.array(characterInput.omit({ relations: true }).extend({ imageUrl: artwork })).max(100),
  worldElements: z.array(worldInput.extend({ imageUrl: artwork })).max(100),
  plotPoints: z.array(plotInput.omit({ characterIds: true })).max(200),
  chapterOutline: z
    .array(z.object({ title: z.string().trim().min(1), summary: z.string().nullish() }))
    .min(1)
    .max(200),
});

export async function POST(request: Request) {
  return respond(async () => {
    const draft = await readBody(request, outline);
    // Prisma wraps the nested write in one transaction. Invalid drafts must
    // never leave an incomplete project behind in the library.
    return createProject("mixed", async (tx) => {
      const result = await tx.book.create({
        data: {
          ...draft.book,
          aiSettings: { create: {} },
          characters: {
            create: draft.characters.map(({ voiceProfile, ...fields }) => ({
              ...fields,
              voiceProfile: voiceProfile ? { create: voiceProfile } : undefined,
            })),
          },
          worldElements: { create: draft.worldElements },
          plotPoints: {
            create: draft.plotPoints.map((point, orderIndex) => ({ ...point, orderIndex })),
          },
          chapters: {
            create: draft.chapterOutline.map((chapter, orderIndex) => ({ ...chapter, orderIndex })),
          },
        },
        select: { id: true },
      });
      await linkPersonalAssets(
        tx,
        result.id,
        [
          draft.book.coverUrl,
          ...draft.characters.map((row) => row.imageUrl),
          ...draft.worldElements.map((row) => row.imageUrl),
        ],
        draft.assetIds,
      );
      return result;
    });
  }, 201);
}
