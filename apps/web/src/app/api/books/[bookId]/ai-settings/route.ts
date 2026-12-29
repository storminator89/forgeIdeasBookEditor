import { getSettings, updateSettings, clearSettings } from "@/lib/server/settings";

type RouteContext = { params: Promise<{ bookId: string }> };

export async function GET(_request: Request, { params }: RouteContext) {
  return getSettings((await params).bookId);
}

export async function PATCH(request: Request, { params }: RouteContext) {
  return updateSettings(request, (await params).bookId);
}

export async function DELETE(_request: Request, { params }: RouteContext) {
  return clearSettings((await params).bookId);
}
