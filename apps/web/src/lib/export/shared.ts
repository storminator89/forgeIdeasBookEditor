import DOMPurify from "dompurify";

export interface Manuscript {
  bookId: string;
  bookTitle: string;
  author: string;
  language: string;
  coverUrl?: string | null;
  hideCoverText: boolean;
  chapters: { title: string; content: string }[];
}

export const slugify = (value: string) => {
  const slug = value
    .trim()
    .replace(/[^a-zA-Z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
  return slug || "book";
};

export const resolveUrl = (src: string) => {
  try {
    return new URL(src, window.location.href).toString();
  } catch {
    return src;
  }
};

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
