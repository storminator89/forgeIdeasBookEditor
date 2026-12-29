import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { once } from "node:events";
import { copyFile, mkdtemp, rm } from "node:fs/promises";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, before } from "node:test";
import { setTimeout as delay } from "node:timers/promises";
import { fileURLToPath } from "node:url";

const bundle = fileURLToPath(new URL("../../desktop/build/web/", import.meta.url));
let server, origin, directory;

before(async () => {
  directory = await mkdtemp(path.join(tmpdir(), "forge-test-"));
  const file = path.join(directory, "test.db");
  await copyFile(path.join(bundle, "empty.db"), file);
  const probe = createServer();
  probe.listen(0, "127.0.0.1");
  await once(probe, "listening");
  const { port } = probe.address();
  origin = `http://127.0.0.1:${port}`;
  await new Promise((resolve) => probe.close(resolve));
  server = spawn(process.execPath, ["apps/web/server.js"], {
    cwd: bundle,
    stdio: "inherit",
    env: {
      ...process.env,
      HOSTNAME: "127.0.0.1",
      PORT: String(port),
      DATABASE_URL: "file:" + file,
      UPLOAD_DIR: path.join(directory, "uploads"),
      ENCRYPTION_KEY: randomBytes(32).toString("hex"),
    },
  });
  for (let i = 0; i < 100 && server.exitCode === null; i++) {
    const response = await fetch(origin + "/api/health").catch(() => null);
    if (response?.ok && (await response.json()).ready) return;
    await delay(100);
  }
  throw new Error("Standalone server failed to start");
});

after(async () => {
  if (server && server.exitCode === null && !server.signalCode) {
    server.kill();
    await once(server, "exit");
  }
  if (directory) await rm(directory, { recursive: true, force: true });
});

async function api(url, method = "GET", data, status = 200, headers = {}) {
  const form = data instanceof FormData;
  const response = await fetch(origin + "/api" + url, {
    method,
    headers: { origin, ...(form ? {} : { "Content-Type": "application/json" }), ...headers },
    body: form ? data : JSON.stringify(data),
  });
  const result = await response.text();
  assert.equal(response.status, status, `${method} ${url}: ${response.status} ${result.slice(0, 180)}`);
  return JSON.parse(result);
}
const create = (url, data) => api(url, "POST", data, 201);
const book = async (title) => "/books/" + (await create("/books", { title })).id;

export { origin, api, create, book, directory };
