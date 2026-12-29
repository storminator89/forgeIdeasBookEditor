import { respond } from "@/lib/server/api";
import { importProject } from "@/lib/server/project-archive";

export function POST(request: Request) {
  return respond(() => importProject(request), 201);
}
