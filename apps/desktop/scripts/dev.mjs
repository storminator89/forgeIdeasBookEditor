import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import { setTimeout as delay } from "node:timers/promises";
import { fileURLToPath } from "node:url";

const desktop = fileURLToPath(new URL("../", import.meta.url));
const web = new URL("../../web/", import.meta.url);
const nextBin = createRequire(new URL("package.json", web)).resolve("next/dist/bin/next");
const electronBin = createRequire(import.meta.url)("electron");
const url = "http://127.0.0.1:3001";
const next = spawn(process.execPath, [nextBin, "dev", "--hostname", "127.0.0.1", "--port", "3001"], {
  cwd: web,
  stdio: "inherit",
});

async function waitForWeb() {
  const deadline = Date.now() + 60_000;
  while (Date.now() < deadline && next.exitCode === null && !next.signalCode) {
    try {
      const response = await fetch(url + "/api/health", { signal: AbortSignal.timeout(5000) });
      if (response.ok && (await response.json()).ready) return;
    } catch {
      // The initial compilation may still be running.
    }
    await delay(500);
  }
  throw new Error("Next.js konnte nicht gestartet werden. Prüfe Port 3001 und pnpm db:push.");
}

try {
  await waitForWeb();
  const electron = spawn(electronBin, ["."], {
    cwd: desktop,
    stdio: "inherit",
    env: { ...process.env, NODE_ENV: "development", NEXT_DEV_URL: url },
  });
  next.once("exit", () => electron.kill());
  process.exitCode = await new Promise((resolve, reject) => {
    electron.once("error", reject);
    electron.once("exit", (code) => resolve(code ?? 1));
  });
} finally {
  next.kill();
}
