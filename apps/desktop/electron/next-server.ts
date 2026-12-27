import { spawn, type ChildProcess } from "node:child_process";
import { createWriteStream } from "node:fs";
import { createServer } from "node:net";
import path from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { getPaths } from "./ipc/paths.js";

let server: ChildProcess | undefined;
const host = "127.0.0.1";

// Prefer a stable origin so browser drafts remain available across launches.
// Never treat a different program already on this port as the editor.
async function checkPort(port: number) {
  await new Promise<void>((resolve, reject) => {
    const probe = createServer();
    probe.once("error", reject);
    probe.listen(port, host, () => probe.close(() => resolve()));
  });
}

export async function startNextServer(env: NodeJS.ProcessEnv) {
  const { nextServerEntry, logsDir } = getPaths();
  const port = Number(env.PORT || 3000);
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error("Invalid PORT");
  await checkPort(port);
  const url = `http://${host}:${port}`;
  const child = spawn(process.execPath, [nextServerEntry], {
    cwd: path.dirname(nextServerEntry),
    env: { ...env, PORT: String(port), HOSTNAME: host, ELECTRON_RUN_AS_NODE: "1" },
    stdio: ["ignore", "pipe", "pipe"],
  });
  server = child;
  const log = createWriteStream(path.join(logsDir, "next-server.log"), { flags: "a" });
  log.on("error", (error) => console.error("Next.js log unavailable", error));
  child.stdout.pipe(log, { end: false });
  child.stderr.pipe(log, { end: false });
  let failure: Error | undefined;
  child.once("error", (error) => {
    failure = error;
  });
  child.once("close", (code) => {
    log.end();
    if (server === child) server = undefined;
    failure ??= new Error(`Next.js exited with code ${code}`);
  });

  const deadline = Date.now() + 30_000;
  while (Date.now() < deadline && !failure) {
    try {
      const response = await fetch(`${url}/api/health`, { signal: AbortSignal.timeout(1500) });
      if (response.ok && ((await response.json()) as { ready?: boolean }).ready === true && !failure)
        return { url };
    } catch {
      // The server may not yet be listening.
    }
    await delay(200);
  }
  await stopNextServer();
  throw failure ?? new Error("Next.js startup timed out");
}

export async function stopNextServer(): Promise<void> {
  const child = server;
  server = undefined;
  if (!child || child.exitCode !== null || child.signalCode !== null) return;
  await new Promise<void>((resolve) => {
    const timeout = setTimeout(() => child.kill("SIGKILL"), 3000);
    child.once("close", () => {
      clearTimeout(timeout);
      resolve();
    });
    child.kill("SIGTERM");
  });
}
