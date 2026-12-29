import { creativeDraft } from "@/lib/server/creative-draft";

type RouteContext = { params: Promise<{ bookId: string }> };

export async function POST(request: Request, { params }: RouteContext) {
  const { bookId } = await params;
  return creativeDraft(request, bookId, "worldElement");
}
