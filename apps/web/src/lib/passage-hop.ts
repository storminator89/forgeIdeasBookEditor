// Transient, client-only navigation. Manuscript text stays out of URLs,
// browsing history and browser storage.
let jump: { chapter: string; phrase: string; at: number } | undefined;

export function rememberPassage(chapter: string, phrase: string) {
  jump = { chapter, phrase, at: Date.now() };
}

export function takePassage(chapter: string) {
  const request = jump;
  jump = undefined;
  if (request?.chapter === chapter && Date.now() - request.at < 30000) return request.phrase;
}
