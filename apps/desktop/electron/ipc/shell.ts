import { app, shell } from "electron";
import { getPaths } from "./paths.js";

export function openUserDataDir(): Promise<string> {
  return shell.openPath(getPaths().userDataDir);
}

export function openLogsDir(): Promise<string> {
  return shell.openPath(getPaths().logsDir);
}

export function openExternalUrl(url: string): Promise<void> {
  if (!URL.canParse(url)) return Promise.resolve();
  const target = new URL(url);
  if (!["http:", "https:"].includes(target.protocol)) return Promise.resolve();
  return shell.openExternal(target.href);
}

export function getAppInfo(): { name: string; version: string; electron: string; node: string } {
  return {
    name: app.getName(),
    version: app.getVersion(),
    electron: process.versions.electron ?? "unknown",
    node: process.versions.node,
  };
}
