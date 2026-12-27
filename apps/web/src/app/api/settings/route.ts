import { getSettings, updateSettings } from "@/lib/server/settings";

export function GET() {
  return getSettings();
}

export function PATCH(request: Request) {
  return updateSettings(request);
}
