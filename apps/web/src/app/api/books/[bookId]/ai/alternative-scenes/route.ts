import { workshop } from "@/lib/server/workshop";

type RouteContext = { params: Promise<{ bookId: string }> };

export async function POST(request: Request, { params }: RouteContext) {
  return workshop(request, (await params).bookId, "alternative-scenes");
}
