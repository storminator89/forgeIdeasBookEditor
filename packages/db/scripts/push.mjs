import { spawnSync } from "node:child_process";
import { closeSync, mkdirSync, openSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";

dotenv.config({ path: "../../apps/web/.env", quiet: true });
const url = process.env.DATABASE_URL;
// The Prisma SQLite engine expects the file to exist on first push.
// Append mode creates it without truncating an existing manuscript.
if (url?.startsWith("file:") && !url.startsWith("file::memory:")) {
  const file = url.startsWith("file://") ? fileURLToPath(url) : url.slice(5).split("?")[0];
  mkdirSync(path.dirname(file), { recursive: true });
  closeSync(openSync(file, "a", 0o600));
}

const prisma = createRequire(import.meta.url).resolve("prisma/build/index.js");
const result = spawnSync(process.execPath, [prisma, "db", "push", ...process.argv.slice(2)], {
  stdio: "inherit",
});
if (result.error) throw result.error;
process.exitCode = result.status ?? 1;
