import { unzipSync } from "fflate";

export type ReaderComment = { author: string; message: string; quote: string };
export type CommentFile = {
  name: string;
  items: ReaderComment[];
  index: number;
};
export type ReviewBlock = { text: string; from: number };
export type CommentAnchor =
  | { kind: "exact"; from: number; to: number }
  | { kind: "point" | "uncertain" | "ambiguous" | "changed" };
const parts = ["word/document.xml", "word/comments.xml"];
const dialects = [
  "http://schemas.openxmlformats.org/wordprocessingml/2006/main",
  "http://purl.oclc.org/ooxml/wordprocessingml/main",
];
export const REVIEW_LIMIT = 16 * 1024 * 1024;

function xml(data: Uint8Array, root: string) {
  const source = new TextDecoder(
    data[0] === 0xff && data[1] === 0xfe ? "utf-16le" : "utf-8",
    {
      fatal: true,
    },
  ).decode(data);
  if (/<!(?:DOCTYPE|ENTITY)/i.test(source)) throw new Error("Unsupported XML");
  const document = new DOMParser().parseFromString(source, "application/xml");
  const element = document.documentElement;
  if (
    element.localName !== root ||
    !dialects.includes(element.namespaceURI ?? "") ||
    document.getElementsByTagName("parsererror").length
  )
    throw new Error("Invalid Word document");
  return element;
}

type Span = { start?: number; end?: number; invalid?: boolean };
function readText(root: Element, ranges?: Map<string, Span>) {
  const doc = root.ownerDocument;
  const ns = root.namespaceURI;
  const nodes = doc.createTreeWalker(root, NodeFilter.SHOW_ELEMENT, {
    acceptNode(node) {
      const element = node as Element;
      if (element.namespaceURI !== ns) return NodeFilter.FILTER_SKIP;
      return ["del", "moveFrom", "instrText"].includes(element.localName)
        ? NodeFilter.FILTER_REJECT
        : NodeFilter.FILTER_ACCEPT;
    },
  });
  const result: string[] = [];
  let length = 0;
  let count = 0;
  function add(text: string) {
    result.push(text);
    length += text.length;
    if (length > (ranges ? 8 * 1024 * 1024 : 24000))
      throw new Error("Too much text");
  }
  for (let n = nodes.nextNode(); n; n = nodes.nextNode()) {
    if (++count > 350000) throw new Error("Document too complex");
    const el = n as Element;
    if (el.localName === "comment" && !ranges)
      throw new Error("Nested comment");
    switch (el.localName) {
      case "t":
        if (el.firstElementChild) throw new Error("Nested Word text");
        add(el.textContent ?? "");
        break;
      case "tab":
        add("\t");
        break;
      case "br":
      case "cr":
        add("\n");
        break;
      case "p":
        if (length) add("\n");
        break;
      case "noBreakHyphen":
        add("‑");
        break;
      case "commentRangeStart":
      case "commentRangeEnd": {
        const id = el.getAttributeNS(ns, "id");
        if (!ranges || id === null) break;
        const span = ranges.get(id) ?? {};
        const key = el.localName === "commentRangeStart" ? "start" : "end";
        if (span[key] !== undefined) span.invalid = true;
        span[key] = length;
        ranges.set(id, span);
        break;
      }
    }
  }
  return result.join("");
}

// Extract only the two WordprocessingML parts needed for review. Relationships,
// external resources and executable content are never opened or rendered.
export async function readComments(file: File): Promise<ReaderComment[]> {
  if (!/\.docx$/i.test(file.name) || file.size > REVIEW_LIMIT || file.size < 22)
    throw new Error("Invalid document");
  let count = 0;
  const requested = new Set<string>();
  const entries = unzipSync(new Uint8Array(await file.arrayBuffer()), {
    filter: (entry) => {
      if (++count > 5000) throw new Error("Too many parts");
      if (!parts.includes(entry.name)) return false;
      if (
        requested.has(entry.name) ||
        entry.size > REVIEW_LIMIT ||
        entry.originalSize > 8 * 1024 * 1024 ||
        entry.originalSize < 1
      )
        throw new Error("Invalid XML size");
      requested.add(entry.name);
      return true;
    },
  });
  if (!entries[parts[0]]) throw new Error("Missing Word document");
  if (!entries[parts[1]]) return [];
  const doc = xml(entries[parts[0]], "document");
  const notes = xml(entries[parts[1]], "comments");
  const ranges = new Map<string, Span>();
  const body = readText(doc, ranges);
  const items: ReaderComment[] = [];
  for (const comment of Array.from(
    notes.getElementsByTagNameNS(notes.namespaceURI, "comment"),
  )) {
    const id = comment.getAttributeNS(notes.namespaceURI, "id");
    const span = id === null ? undefined : ranges.get(id);
    const quote =
      span &&
      !span.invalid &&
      span.start !== undefined &&
      span.end !== undefined &&
      span.end > span.start
        ? body.slice(span.start, span.end).trim()
        : "";
    const author =
      comment.getAttributeNS(notes.namespaceURI, "author")?.trim() ?? "";
    const message = readText(comment).trim();
    if (!message) continue;
    if (
      items.length >= 500 ||
      message.length > 24000 ||
      quote.length > 32000 ||
      author.length > 512
    )
      throw new Error("Comment limit exceeded");
    items.push({ author, message, quote });
  }
  return items;
}

export function linkComments(
  blocks: ReviewBlock[],
  items: ReaderComment[],
): CommentAnchor[] {
  // Collapse whitespace while keeping a map to UTF-16 ProseMirror positions.
  // Never apply approximate matches or choose arbitrarily among duplicates.
  const positions = new Int32Array(
    blocks.reduce((n, block) => n + block.text.length + 1, 0),
  );
  let text = "";
  let space = false;
  for (const block of blocks) {
    space = true;
    for (const word of block.text.matchAll(/\S+/gu)) {
      if (text && (space || word.index > 0)) text += " ";
      const start = block.from + word.index;
      for (let j = 0; j < word[0].length; j++)
        positions[text.length + j] = start + j;
      text += word[0];
      space = false;
    }
  }
  const joins = (a: string, b: string) =>
    /[\p{L}\p{M}\p{N}]$/u.test(a) && /^[\p{L}\p{M}\p{N}]/u.test(b);
  // Many comments can point to the same excerpt. Compute the result once
  // and stop at an uncertain match for a pathologically repetitive input.
  const resolved = new Map<string, CommentAnchor>();
  let checks = 0;
  function locate(term: string): CommentAnchor {
    if (!term) return { kind: "point" };
    let start = -1;
    for (let i = text.indexOf(term); i !== -1; i = text.indexOf(term, i + 1)) {
      if (++checks > 400000) return { kind: "uncertain" };
      const end = i + term.length;
      if (
        joins(text.slice(Math.max(0, i - 2), i), term) ||
        joins(term, text.slice(end, end + 2))
      )
        continue;
      if (start !== -1) return { kind: "ambiguous" };
      start = i;
    }
    return start === -1
      ? { kind: "changed" }
      : {
          kind: "exact",
          from: positions[start],
          to: positions[start + term.length - 1] + 1,
        };
  }
  return items.map(({ quote }) => {
    const term = quote.replace(/\s+/gu, " ").trim();
    const known = resolved.get(term);
    if (known) return known;
    const value = locate(term);
    resolved.set(term, value);
    return value;
  });
}
