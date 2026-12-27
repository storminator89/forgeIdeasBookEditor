import { z } from "zod";

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

export async function readBody<T>(request: Request, schema: z.ZodType<T>): Promise<T> {
  const result = schema.safeParse(await request.json().catch(() => undefined));
  if (!result.success) throw new ApiError(400, "Invalid request body");
  return result.data;
}

export async function respond(action: () => Promise<unknown>, status = 200) {
  try {
    const result = await action();
    return result instanceof Response ? result : Response.json(result, { status });
  } catch (error) {
    if (error instanceof ApiError) {
      return Response.json({ error: error.message }, { status: error.status });
    }
    if (error instanceof Error && "code" in error) {
      if (error.code === "P2025") return Response.json({ error: "Not found" }, { status: 404 });
      if (error.code === "P2002" || error.code === "P2003") {
        return Response.json({ error: "Conflicting reference" }, { status: 409 });
      }
    }
    // Prisma diagnostics can include manuscript text or provider credentials.
    console.error("Request failed", error instanceof Error ? error.name : "Unknown error");
    return Response.json({ error: "Request failed" }, { status: 500 });
  }
}
