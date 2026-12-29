import { execFileSync } from "node:child_process";
import { chmodSync, cpSync, existsSync, rmSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const desktop = fileURLToPath(new URL("../", import.meta.url));
const web = path.resolve(desktop, "../web");
const output = path.join(desktop, "build/web");
const bundled = path.join(output, "apps/web");
const standalone = path.join(web, ".next/standalone");

if (!existsSync(path.join(standalone, "apps/web/server.js"))) {
  throw new Error("Run pnpm --filter web build before assembly");
}

// Keep Next's traced dependency graph intact, including relative pnpm
// symlinks. Never copy the developer's credentials, database or uploads.
rmSync(output, { recursive: true, force: true });
cpSync(standalone, output, {
  recursive: true,
  verbatimSymlinks: true,
  filter: (source) => !/^\.env(?:\.|$)|\.(?:db|sqlite)(?:-.+)?$|\.studio$|^\.forge-studio$|\.bundle$/i.test(path.basename(source)),
});
cpSync(path.join(web, ".next/static"), path.join(bundled, ".next/static"), { recursive: true });
const publicDir = path.join(web, "public");
if (existsSync(publicDir)) {
  cpSync(publicDir, path.join(bundled, "public"), {
    recursive: true,
    filter: (source) => source !== path.join(publicDir, "uploads"),
  });
}

// Build an empty database from this revision's schema. End users need
// neither the Prisma CLI nor an external Node.js installation.
execFileSync(process.execPath, ["scripts/push.mjs"], {
  cwd: path.resolve(desktop, "../../packages/db"),
  env: { ...process.env, DATABASE_URL: `file:${path.join(output, "empty.db")}` },
  stdio: "inherit",
});

// Linux package managers install the icon as root. Normalize the copy
// without changing the original checkout's permissions.
const icon = path.join(desktop, "build/linux-icon.png");
cpSync(path.join(desktop, "resources/icon.png"), icon);
chmodSync(icon, 0o644);
