import prisma from "@bucherstellung/db";
import { respond } from "@/lib/server/api";
import { voiceFields, ensureStudioTables } from "@/lib/server/studio-schema";
import { mediaResponse } from "@/lib/server/media-response";
type Context = { params: Promise<{ bookId: string }> };

export async function GET(request: Request, { params }: Context) {
  return respond(async () => {
    const { bookId } = await params;
    await ensureStudioTables();
    if (new URL(request.url).searchParams.get("cast") === "1") {
      return prisma.character.findMany({
        where: { bookId },
        orderBy: { name: "asc" },
        select: { id: true, name: true, voiceProfile: voiceFields, appearance: true, imageUrl: true },
      });
    }
    const recordings = new URL(request.url).searchParams.get("recordings") === "1";
    return prisma.studioAsset.findMany({
      where: {
        bookId,
        ...(recordings && { kind: { in: ["speech", "ambience"] }, source: { not: null } }),
      },
      orderBy: { createdAt: "desc" },
    });
  });
}
export async function POST(request: Request, { params }: Context) {
  return mediaResponse(request, (await params).bookId);
}
