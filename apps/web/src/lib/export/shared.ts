import DOMPurify from "dompurify";

export interface Manuscript {
  bookTitle: string;
  author: string;
  language: string;
  coverUrl?: string | null;
  hideCoverText: boolean;
  paper?: "a4" | "a5";
  excerpt?: boolean;
  chapters: { title: string; content: string; number?: number }[];
}

export const slugify = (value: string) => {
  const slug = value
    .trim()
    .replace(/[^a-zA-Z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
  return slug || "book";
};

export type ExportFormat = "pdf" | "epub" | "docx";

export function fileStem(title: string, language: string, excerpt: boolean) {
  return (
    slugify(title).slice(0, 130) +
    (excerpt ? (language.startsWith("de") ? "_Leseprobe" : "_Sample") : "")
  );
}

export function withoutIllustrations(content: string) {
  // Template content remains inert. No image is requested by this operation.
  const source = document.createElement("template");
  source.innerHTML = content;
  for (const image of source.content.querySelectorAll("img,source,picture"))
    image.remove();
  return source.innerHTML;
}

export class MissingArtwork extends Error {}
export class MissingGlyph extends Error {}

export type Artwork = {
  data: Uint8Array<ArrayBuffer>;
  type: "png" | "jpg";
  width: number;
  height: number;
};

// Re-encode on the reader's device. The result has no original EXIF data,
// works in older EPUB readers and Word, and never needs an external URL.
export async function readArtwork(src: string): Promise<Artwork> {
  if (!URL.canParse(src, location.href)) throw new MissingArtwork();
  const local = new URL(src, location.href);
  if (
    !(
      local.origin === location.origin &&
      /^\/(?:api\/uploads|uploads|atelier)\/[\w.-]+$/.test(local.pathname)
    ) &&
    !/^data:image\/(?:png|webp|jpeg|gif);base64,/i.test(src)
  )
    throw new MissingArtwork();
  let url: string | undefined;
  try {
    const response = await fetch(local, {
      redirect: "error",
      signal: AbortSignal.timeout(30000),
    });
    if (!response.ok) throw new MissingArtwork();
    const blob = await response.blob();
    url = URL.createObjectURL(blob);
    const image = new Image();
    image.src = url;
    await image.decode();
    const canvas = document.createElement("canvas");
    const scale = Math.min(
      1,
      3200 / Math.max(image.naturalWidth, image.naturalHeight),
    );
    const width = (canvas.width = Math.max(
      1,
      Math.round(image.naturalWidth * scale),
    ));
    const height = (canvas.height = Math.max(
      1,
      Math.round(image.naturalHeight * scale),
    ));
    const context = canvas.getContext("2d");
    if (!context) throw new MissingArtwork();
    context.drawImage(image, 0, 0, width, height);
    let alpha = false;
    if (blob.type !== "image/jpeg") {
      const pixels = context.getImageData(0, 0, width, height).data;
      for (let i = 3; i < pixels.length; i += 4) {
        if (pixels[i] === 255) continue;
        alpha = true;
        break;
      }
    }
    const encoded = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, alpha ? "image/png" : "image/jpeg", 0.94),
    );
    canvas.width = canvas.height = 0;
    if (!encoded) throw new MissingArtwork();
    return {
      data: new Uint8Array(await encoded.arrayBuffer()),
      type: encoded.type === "image/png" ? "png" : "jpg",
      width,
      height,
    };
  } catch {
    // A missing picture must never turn into a silently incomplete book.
    throw new MissingArtwork();
  } finally {
    if (url) URL.revokeObjectURL(url);
  }
}

// Decode one image at a time and share identical illustrations across pages.
export async function collectArtwork(
  chapters: Manuscript["chapters"],
  coverUrl?: string | null,
) {
  const items = new Map<string, Artwork>();
  const sources = new Set<string>();
  if (coverUrl) sources.add(coverUrl);
  const template = document.createElement("template");
  for (const chapter of chapters) {
    template.innerHTML = chapter.content;
    for (const image of template.content.querySelectorAll("img")) {
      const src = image.getAttribute("src");
      if (!src) throw new MissingArtwork();
      sources.add(src);
    }
  }
  for (const src of sources) items.set(src, await readArtwork(src));
  return items;
}

// Normalize older plain-text chapters and separate inline illustrations
// from surrounding prose before the block-based PDF/DOCX renderers run.
export function prepareChapter(content: string): string {
  const root = document.createElement("div");
  const fragment = DOMPurify.sanitize(content, {
    RETURN_DOM_FRAGMENT: true,
    USE_PROFILES: { html: true },
    FORBID_TAGS: ["style", "form", "input", "button", "video", "audio"],
    FORBID_ATTR: ["style"],
  });
  if (!fragment) throw new Error("Cannot prepare chapter for export");
  root.append(fragment);
  for (const node of Array.from(root.childNodes)) {
    if (node.nodeType === Node.TEXT_NODE && node.textContent?.trim()) {
      const paragraph = document.createElement("p");
      node.replaceWith(paragraph);
      paragraph.append(node);
    }
  }
  for (const block of Array.from(root.children)) {
    if (!block.querySelector("img")) continue;
    const range = document.createRange();
    range.setStart(block, 0);
    for (const image of Array.from(block.querySelectorAll("img"))) {
      range.setEndBefore(image);
      const before = block.cloneNode(false) as Element;
      before.append(range.cloneContents());
      if (before.textContent?.trim()) block.before(before);
      block.before(image.cloneNode(true));
      range.setStartAfter(image);
    }
    range.setEnd(block, block.childNodes.length);
    const rest = range.cloneContents();
    if (rest.textContent?.trim()) block.replaceChildren(rest);
    else block.remove();
  }
  return root.innerHTML;
}
