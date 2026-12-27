import "dotenv/config";
import { createEnv } from "@t3-oss/env-core";
import { z } from "zod";

export const env = createEnv({
  server: {
    DATABASE_URL: z.string().min(1),
    NODE_ENV: z.enum(["development", "production", "test"]).default("development"),
    ENCRYPTION_KEY: z.string().regex(/^[0-9a-f]{64}$/i).optional(),
  },
  runtimeEnv: process.env,
  emptyStringAsUndefined: true,
});
