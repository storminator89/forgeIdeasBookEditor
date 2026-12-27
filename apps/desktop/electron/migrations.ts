import { constants } from "node:fs";
import { copyFile } from "node:fs/promises";
import { getPaths } from "./ipc/paths.js";

export async function initializeDatabase(): Promise<void> {
  const { seed, dbPath } = getPaths();
  try {
    await copyFile(seed, dbPath, constants.COPYFILE_EXCL);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error;
  }
}

/**
 * Triggers the image-URL migration endpoint inside the running Next.js
 * server. Should be called after `startNextServer`. Failures are
 * non-fatal because the upload route already returns the new URL format
 * going forward.
 */
export async function migrateImageUrls(serverUrl: string): Promise<void> {
  const url = `${serverUrl.replace(/\/$/, "")}/api/migrations/image-urls`;
  try {
    const res = await fetch(url, { method: "POST", headers: { Origin: new URL(serverUrl).origin } });
    if (!res.ok) {
      console.warn(`[desktop] Image-URL-Migration: HTTP ${res.status} ${res.statusText}`);
      return;
    }
    const body = (await res.json()) as { migrated: number };
    if (body.migrated > 0) {
      console.log(`[desktop] Image-URL-Migration: ${body.migrated} Eintraege aktualisiert`);
    }
  } catch (err) {
    console.warn(`[desktop] Image-URL-Migration fehlgeschlagen: ${String(err)}`);
  }
}
