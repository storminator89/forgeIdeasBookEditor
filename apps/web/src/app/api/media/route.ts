import prisma from "@bucherstellung/db";
import { respond } from "@/lib/server/api";
import { ensureStudioTables } from "@/lib/server/studio-schema";
import { mediaResponse } from "@/lib/server/media-response";
export function GET() {
  return respond(async () => {
    await ensureStudioTables();
    return prisma.studioAsset.findMany({ where: { bookId: null }, orderBy: { createdAt: "desc" } });
  });
}
export function POST(request: Request) {
  return mediaResponse(request, null);
}
