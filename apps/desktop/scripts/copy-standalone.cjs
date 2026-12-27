const { execFileSync } = require("node:child_process");
const { cp, access } = require("node:fs/promises");
const path = require("node:path");

module.exports = async function copyStandalone({ appOutDir, electronPlatformName, packager }) {
  const resources =
    electronPlatformName === "darwin"
      ? path.join(appOutDir, packager.appInfo.productFilename + ".app", "Contents/Resources")
      : path.join(appOutDir, "resources");
  const target = path.join(resources, "web");
  const windows = electronPlatformName === "win32";
  await cp(path.resolve(__dirname, "../build/web"), target, {
    recursive: true,
    dereference: windows,
    verbatimSymlinks: !windows,
  });
  await Promise.all(
    ["empty.db", "apps/web/server.js", "apps/web/node_modules/next/package.json"].map((file) =>
      access(path.join(target, file)),
    ),
  );

  if (electronPlatformName === "linux" && process.platform !== "win32") {
    // A restrictive build umask otherwise leaves root-owned .deb payloads
    // unreadable to the desktop user. The bundle contains only public assets.
    execFileSync("chmod", ["-R", "a+rX,go-w", appOutDir]);
    // electron-builder creates the launcher after this hook in its own process.
    process.umask(0o022);
  }
};
