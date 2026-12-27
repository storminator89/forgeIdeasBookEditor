import prisma from "@bucherstellung/db";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    await prisma.book.findFirst({ select: { id: true } });
    return Response.json({ ready: true });
  } catch {
    return Response.json({ ready: false }, { status: 503 });
  }
}
