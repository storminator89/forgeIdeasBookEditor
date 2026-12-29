// Forge transfers use ZIP STORE. Revision bodies are individually gzipped already.
// Media are separate entries that can also be opened in an ordinary ZIP reader.
export const PROJECT_LIMIT = 96 * 1024 * 1024;
export const JOURNAL_LIMIT = 12 * 1024 * 1024;
export const REVISION_LIMIT = 12 * 1024 * 1024;
export const HISTORY_LIMIT = 256 * 1024 * 1024;
export const MAX_VERSIONS = 5000;
export const MAX_RESOURCES = 1000;
export const mediaPath =
  /^\/(?:api\/uploads\/(?:[a-f0-9-]{36}\.(?:webp|png|jpg|gif)|narration-[a-f0-9-]{36}\.(?:mp3|wav))|atelier\/(?:(?:inez|mara|jonas|logbook)\.webp|harbour\.mp3))$/;
export function resourceName(url: string) {
  if (!mediaPath.test(url)) throw new Error("Unrecognized media path");
  return "media/" + url.split("/").at(-1);
}

export type TransferMode = "full" | "text";
export type ProjectSummary = {
  title: string;
  scope: TransferMode;
  revisions: unknown[];
  media: string[];
};
