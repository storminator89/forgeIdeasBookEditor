import { app } from "electron";
import path from "node:path";
import fs from "node:fs/promises";

export function getPaths() {
  const userDataDir = app.getPath("userData");
  const webRoot = app.isPackaged
    ? path.join(process.resourcesPath, "web")
    : path.resolve(__dirname, "../../build/web");
  return {
    userDataDir,
    dbPath: path.join(userDataDir, "dev.db"),
    uploadsDir: path.join(userDataDir, "uploads"),
    envFile: path.join(userDataDir, ".env"),
    logsDir: path.join(userDataDir, "logs"),
    seed: path.join(webRoot, "empty.db"),
    nextServerEntry: path.join(webRoot, "apps/web/server.js"),
  };
}

export async function ensureUserDataDirs(): Promise<void> {
  const { uploadsDir, logsDir } = getPaths();
  await Promise.all([uploadsDir, logsDir].map((dir) => fs.mkdir(dir, { recursive: true })));
}
