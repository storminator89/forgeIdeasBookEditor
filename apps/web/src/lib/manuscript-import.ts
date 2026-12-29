export const MAX_MANUSCRIPT_BYTES = 12 * 1024 * 1024;
export const MAX_SECTIONS = 1500;
export type ImportSection = {
  title: string;
  level: number;
  excerpt: string;
  wordCount: number;
  headingWords: number;
};
export type ImportPreview = { fingerprint: string; sections: ImportSection[] };
export type ImportBoundary = { start: boolean; title: string };
