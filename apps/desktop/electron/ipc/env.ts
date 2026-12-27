import { appendFile, readFile } from "node:fs/promises";
import { randomBytes } from "node:crypto";
import { parseEnv } from "node:util";
import { getPaths } from "./paths.js";
import type { EnvStatus } from "../preload.js";

let status: EnvStatus | undefined;

export async function ensureEnvFile() {
  const { envFile, dbPath, uploadsDir } = getPaths();
  const raw = await readFile(envFile, "utf8").catch((error: NodeJS.ErrnoException) => {
    if (error.code === "ENOENT") return "";
    throw error;
  });
  const existing = parseEnv(raw).ENCRYPTION_KEY;
  if (existing && !/^[a-f0-9]{64}$/i.test(existing)) {
    throw new Error(`Ungültiger ENCRYPTION_KEY in ${envFile}`);
  }
  const key = existing || randomBytes(32).toString("hex");
  if (!existing) {
    await appendFile(envFile, `\nENCRYPTION_KEY=${key}\n`, { mode: 0o600 });
  }

  const databaseUrl = `file:${dbPath}`;
  status = { hasEncryptionKey: true, encryptionKeyGenerated: !existing, databaseUrl, envFile };
  return {
    ...process.env,
    DATABASE_URL: databaseUrl,
    UPLOAD_DIR: uploadsDir,
    ENCRYPTION_KEY: key,
    NODE_ENV: "production",
    HOSTNAME: "127.0.0.1",
  };
}

export function getEnvStatus() {
  if (!status) throw new Error("Desktop environment is not ready");
  return status;
}
