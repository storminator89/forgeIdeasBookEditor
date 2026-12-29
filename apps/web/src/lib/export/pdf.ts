import {
  type Manuscript,
  collectArtwork,
  fileStem,
  MissingGlyph,
} from "./shared";
import { jsPDF } from "jspdf";

const cuts = [
  ["Regular", "normal"],
  ["Semibold", "bold"],
  ["It", "italic"],
  ["SemiboldIt", "bolditalic"],
] as const;
type Style = (typeof cuts)[number][1];

async function loadType(pdf: jsPDF) {
  await Promise.all(
    cuts.map(async ([name, style]) => {
      const file = "SourceSerif4-" + name + ".ttf";
      const response = await fetch("/atelier/" + file);
      if (!response.ok) throw Error("Print font unavailable");
      const bytes = new Uint8Array(await response.arrayBuffer());
      let data = "";
      for (let i = 0; i < bytes.length; i += 16384) {
        data += String.fromCharCode(...bytes.subarray(i, i + 16384));
      }
      pdf.addFileToVFS(file, btoa(data));
      pdf.addFont(file, "Source", style, undefined, "Identity-H");
    }),
  );
}

const clean = (text: string) =>
  text
    .normalize("NFC")
    .replace(/[\u200b\u00ad\uFEFF]/g, "")
    .replace(/[\t\r\u202f\u2007\u2009\u00a0]/g, " ");

export async function exportBook({
  bookTitle: title,
  author: byline,
  language,
  coverUrl,
  hideCoverText,
  paper = "a4",
  excerpt = false,
  chapters: chapterEntries,
}: Manuscript) {
  const german = language.startsWith("de");
  const chapterName = german ? "Kapitel" : "Chapter";
  const sampleName = german ? "Leseprobe" : "Sample";
  const bookTitle = clean(title);
  const author = clean(byline);
  const pdf = new jsPDF({
    orientation: "portrait",
    unit: "mm",
    format: paper,
    compress: true,
    putOnlyUsedFonts: true,
  });
  const [, art] = await Promise.all([
    loadType(pdf),
    collectArtwork(chapterEntries, coverUrl),
  ]);
  pdf.setProperties({ title: bookTitle, author, creator: "Forge Studio" });
  const { width: W, height: H } = pdf.internal.pageSize;
  const compact = paper === "a5";
  const left = compact ? 17 : 27;
  const right = W - left;
  const top = compact ? 20 : 26;
  const bottom = H - top + 1;
  const column = right - left;
  const center = W / 2;
  const ink = "#16283C",
    gold = "#855922",
    grey = "#4B5968";
  const bodySize = compact ? 10.9 : 11.6;
  const leading = compact ? 5.2 : 5.8;
  const chapterContents = chapterEntries.map(
    ({ title, content, number }, i) => ({
      title: clean(title),
      html: content,
      number: number ?? i + 1,
    }),
  );

  const font = (size: number, style: Style = "normal", color = ink) => {
    pdf.setFont("Source", style);
    pdf.setFontSize(size);
    pdf.setTextColor(color);
  };
  // jsPDF otherwise drops the rest of a line after the first missing glyph.
  // Stop before downloading a damaged manuscript. The UI offers EPUB or Word.
  const verified = new Map<string, Set<string>>();
  const print = (
    text: string,
    x: number,
    y: number,
    align: "center" | "left" | "right" = "left",
  ) => {
    if (!text) return;
    const face = pdf.getFont();
    let seen = verified.get(face.fontStyle);
    if (!seen) verified.set(face.fontStyle, (seen = new Set()));
    for (const char of text) {
      if (seen.has(char)) continue;
      if (
        char.length > 1 ||
        !face.metadata.characterToGlyph(char.charCodeAt(0))
      )
        throw new MissingGlyph(char);
      seen.add(char);
    }
    pdf.text(text, x, y, { align });
  };
  const measure = (str: string) => pdf.getTextWidth(str);
  const short = (str: string, width: number) => {
    if (measure(str) <= width) return str;
    const line: string = pdf.splitTextToSize(str, width - measure("…"))[0];
    return line.trimEnd() + "…";
  };
  const rule = (y: number) => {
    pdf.setDrawColor(gold);
    pdf.setLineWidth(0.23);
    pdf.line(center - 14, y, center - 2.8, y);
    pdf.line(center + 2.8, y, center + 14, y);
    pdf.setFillColor(gold);
    pdf.triangle(center, y - 1, center + 1, y, center, y + 1, "F");
    pdf.triangle(center, y - 1, center - 1, y, center, y + 1, "F");
  };

  // HTML parser elements
  type TextRunType = { text: string; bold?: boolean; italic?: boolean };
  type Block =
    | { type: "h1" | "h2" | "h3"; runs: TextRunType[] }
    | { type: "p"; runs: TextRunType[] }
    | { type: "quote"; runs: TextRunType[] }
    | { type: "li"; runs: TextRunType[]; ordered?: boolean; index?: number }
    | { type: "hr" }
    | { type: "img"; src: string };

  const parseRuns = (node: Node): TextRunType[] => {
    const runs: TextRunType[] = [];
    if (node.nodeType === Node.TEXT_NODE) {
      const t = clean(node.textContent || "");
      if (t) runs.push({ text: t });
      return runs;
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return runs;
    const el = node as HTMLElement;
    const tag = el.tagName.toLowerCase();
    const childRuns = Array.from(el.childNodes).flatMap(parseRuns);

    if (tag === "strong" || tag === "b")
      return childRuns.map((r) => ({ ...r, bold: true }));
    if (tag === "em" || tag === "i")
      return childRuns.map((r) => ({ ...r, italic: true }));
    if (tag === "br") return [{ text: "\n" }];
    return childRuns;
  };

  const parseHtml = (html: string): Block[] => {
    if (!html.trim()) return [];
    const tmp = document.createElement("div");
    tmp.innerHTML = html;
    const blocks: Block[] = [];

    for (const child of Array.from(tmp.children)) {
      const tag = child.tagName.toLowerCase();
      const runs = parseRuns(child);

      // Check if this element or any of its descendants is an image
      const imgEl = tag === "img" ? child : child.querySelector("img");
      if (imgEl) {
        const src = imgEl.getAttribute("src") || "";
        if (src) {
          blocks.push({ type: "img", src });
          continue;
        }
      }

      if (tag === "h1") blocks.push({ type: "h1", runs });
      else if (tag === "h2") blocks.push({ type: "h2", runs });
      else if (tag === "h3") blocks.push({ type: "h3", runs });
      else if (tag === "blockquote") blocks.push({ type: "quote", runs });
      else if (tag === "ul") {
        Array.from(child.querySelectorAll("li")).forEach((li) => {
          blocks.push({ type: "li", runs: parseRuns(li) });
        });
      } else if (tag === "ol") {
        Array.from(child.querySelectorAll("li")).forEach((li, i) => {
          blocks.push({
            type: "li",
            runs: parseRuns(li),
            ordered: true,
            index: i + 1,
          });
        });
      } else if (tag === "hr") blocks.push({ type: "hr" });
      else if (tag === "p" || tag === "div") blocks.push({ type: "p", runs });
      else {
        if (runs.length) blocks.push({ type: "p", runs });
      }
    }
    return blocks;
  };

  const mergeRuns = (runs: TextRunType[]): TextRunType[] => {
    const merged: TextRunType[] = [];
    for (const r of runs) {
      const last = merged[merged.length - 1];
      if (last && last.bold === r.bold && last.italic === r.italic) {
        last.text += r.text;
      } else {
        merged.push({ ...r });
      }
    }
    return merged;
  };

  // Plan each paragraph before drawing, so the first or last line need not
  // be stranded at a page break. A word can contain bold and regular runs.
  type Segment = { text: string; width: number; style: Style };
  const linesFor = (runs: TextRunType[], size: number, width: number) => {
    const lines: Segment[][] = [];
    let line: Segment[] = [],
      word: Segment[] = [];
    let used = 0,
      pending = 0;
    let gap: Segment | undefined;
    function put(part: Segment) {
      const last = line.at(-1);
      if (last && last.style === part.style) {
        last.text += part.text;
        last.width += part.width;
      } else line.push({ ...part });
      used += part.width;
    }
    function finishLine() {
      lines.push(line);
      line = [];
      used = 0;
      gap = undefined;
    }
    function finishWord() {
      if (!word.length) return;
      if (line.length && used + (gap?.width ?? 0) + pending > width)
        finishLine();
      if (line.length && gap) put(gap);
      for (const part of word) {
        if (pending <= width) put(part);
        else {
          font(size, part.style);
          for (const char of part.text) {
            const w = measure(char);
            if (used && used + w > width) finishLine();
            put({ style: part.style, text: char, width: w });
          }
        }
      }
      pending = 0;
      word = [];
      gap = undefined;
    }
    for (const run of mergeRuns(runs)) {
      const style = run.bold
        ? run.italic
          ? "bolditalic"
          : "bold"
        : run.italic
          ? "italic"
          : "normal";
      for (const text of run.text.match(/\n|[^\S\n]+|\S+/gu) ?? []) {
        if (!text.trim()) {
          finishWord();
          if (text === "\n") finishLine();
          else if (line.length) {
            font(size, style);
            gap = { text: " ", width: measure(" "), style };
          }
        } else {
          font(size, style);
          const part = { text, style, width: measure(text) } as const;
          word.push(part);
          pending += part.width;
        }
      }
    }
    finishWord();
    if (line.length) finishLine();
    return lines;
  };

  // Let cover artwork keep its aspect ratio, with its own lettering if set.
  const cover = coverUrl ? art.get(coverUrl) : undefined;
  const showTitle = !cover || !hideCoverText;
  const titleSize = bookTitle.length > 60 ? 18 : compact ? 25 : 30;
  font(titleSize, "bold");
  const titleLines: string[] = pdf.splitTextToSize(bookTitle, column);
  font(13, "italic");
  const nameLines: string[] = author ? pdf.splitTextToSize(author, column) : [];
  const titleHeight = showTitle
    ? titleLines.length * titleSize * 0.42 + nameLines.length * 6 + 14
    : 0;
  let y = H / 2 - titleHeight / 2;
  if (cover) {
    const maxHeight = Math.max(34, H - 19 - titleHeight);
    const scale = Math.min((W - 14) / cover.width, maxHeight / cover.height);
    const width = cover.width * scale,
      height = cover.height * scale;
    const start = Math.max(8, (H - height - titleHeight) / 2);
    pdf.addImage(
      cover.data,
      cover.type === "png" ? "PNG" : "JPEG",
      (W - width) / 2,
      start,
      width,
      height,
      coverUrl!,
    );
    y = start + height + 12;
  } else {
    pdf.setFillColor("#FBF8F1");
    pdf.rect(0, 0, W, H, "F");
    pdf.setDrawColor("#C4AD84");
    pdf.setLineWidth(0.25);
    pdf.rect(9, 9, W - 18, H - 18);
    y = Math.max(38, y);
    if (excerpt) {
      font(10, "bold", gold);
      print(sampleName.toUpperCase(), center, y - 16, "center");
    }
    y += 6;
  }
  if (showTitle) {
    font(titleSize, "bold");
    for (const line of titleLines) {
      if (y > H - 15) {
        pdf.addPage();
        y = top;
      }
      print(line, center, y, "center");
      y += titleSize * 0.42;
    }
    if (y + 9 > H - 9 && nameLines.length) {
      pdf.addPage();
      y = top;
    }
    if (y < H - 11) rule(y - 1);
    y += 8;
    font(13, "italic", grey);
    for (const line of nameLines) {
      if (y > H - 12) {
        pdf.addPage();
        y = top;
      }
      print(line, center, y, "center");
      y += 6;
    }
  }

  const tocStart = pdf.getNumberOfPages() + 1;
  const rowH = compact ? 10 : 10.5;
  const firstRow = top + 32;
  const capacity = Math.floor((bottom - firstRow) / rowH) + 1;
  const indexPages =
    chapterContents.length > 1
      ? Math.ceil(chapterContents.length / capacity)
      : 0;
  for (let i = 0; i < indexPages; i++) pdf.addPage();
  const starts: number[] = [];
  let running = "";
  const newPage = (opener = false) => {
    pdf.addPage();
    const page = pdf.getNumberOfPages();
    font(9, "normal", grey);
    print(String(page), center, H - (compact ? 8 : 12), "center");
    if (!opener) {
      font(8.7, "italic", grey);
      print(
        short(page % 2 ? running : bookTitle, column),
        center,
        top - 9,
        "center",
      );
      pdf.setDrawColor("#DFD9CB");
      pdf.setLineWidth(0.2);
      pdf.line(left, top - 6, right, top - 6);
    }
    y = top;
  };

  for (const chapter of chapterContents) {
    running = chapter.title;
    newPage(true);
    starts.push(pdf.getNumberOfPages());
    y += compact ? 6 : 12;
    font(10, "bold", gold);
    print(
      chapterName.toUpperCase() + "  " + chapter.number,
      center,
      y,
      "center",
    );
    y += 11;
    const cleanTitle = chapter.title
      .replace(/^(?:Kapitel|Chapter)\s+\d+:\s*/i, "")
      .trim();
    font(19, "bold");
    for (const line of pdf.splitTextToSize(cleanTitle, column - 4)) {
      if (y > bottom - 25) newPage();
      font(19, "bold");
      print(line, center, y, "center");
      y += 8.5;
    }
    rule(y);
    y += compact ? 10 : 14;
    const blocks = parseHtml(chapter.html);
    const first = blocks[0];
    if (
      first &&
      (first.type === "h1" || first.type === "h2" || first.type === "h3") &&
      first.runs
        .map((r) => r.text)
        .join("")
        .trim() === chapter.title.trim()
    )
      blocks.shift();
    for (const block of blocks) {
      if (block.type === "img") {
        const image = art.get(block.src)!;
        const scale = Math.min(
          column / image.width,
          (compact ? 72 : 100) / image.height,
        );
        const width = image.width * scale,
          height = image.height * scale;
        if (y + height > bottom) newPage();
        pdf.addImage(
          image.data,
          image.type === "png" ? "PNG" : "JPEG",
          (W - width) / 2,
          y - 2,
          width,
          height,
          block.src,
        );
        y += height + 5;
        continue;
      }
      if (block.type === "hr") {
        if (y + 3 * leading > bottom) newPage();
        rule(y + 1);
        y += leading * 2;
        continue;
      }
      const heading =
        block.type === "h1" || block.type === "h2" || block.type === "h3";
      const quote = block.type === "quote";
      const bullet =
        block.type === "li" ? (block.ordered ? block.index + "." : "•") : "";
      const inset = quote || bullet ? 7 : 0;
      const size = heading
        ? block.type === "h1"
          ? 16
          : block.type === "h2"
            ? 14
            : 12.5
        : quote
          ? bodySize - 0.5
          : bodySize;
      const lineH = heading ? size * 0.5 : leading;
      const runs = heading
        ? block.runs.map((r) => ({ ...r, bold: true }))
        : block.runs;
      const lines = linesFor(runs, size, column - inset - (quote ? inset : 0));
      if (heading) {
        if (y + lineH * lines.length + leading * 2 > bottom) newPage();
        y += 2;
      }
      for (const [i, line] of lines.entries()) {
        const room = Math.floor((bottom - y) / lineH) + 1;
        const remaining = lines.length - i;
        if (
          room < 1 ||
          (room === 1 &&
            ((i === 0 && remaining > 1) || (i > 1 && remaining === 2)))
        )
          newPage();
        if (quote) {
          pdf.setDrawColor("#AB823D");
          pdf.setLineWidth(0.35);
          pdf.line(left + 1.5, y - lineH + 1, left + 1.5, y + 1);
        }
        if (bullet && i === 0) {
          font(size, "normal", gold);
          print(bullet, left + inset - 2, y, "right");
        }
        let x = left + inset;
        for (const part of line) {
          font(size, part.style, quote ? grey : ink);
          print(part.text, x, y);
          x += part.width;
        }
        y += lineH;
      }
      y += heading ? 2 : bullet ? 1 : compact ? 1.5 : 2;
    }
  }

  // Fill the reserved index using exactly the page numbers calculated above.
  if (indexPages)
    for (const [i, chapter] of chapterContents.entries()) {
      const row = i % capacity;
      if (row === 0) {
        pdf.setPage(tocStart + Math.floor(i / capacity));
        font(21, "bold");
        print(german ? "Inhalt" : "Contents", left, top + 8);
        font(9, "italic", grey);
        if (excerpt) print(sampleName, right, top + 8, "right");
        pdf.setLineWidth(0.3);
        pdf.setDrawColor("#B59563");
        pdf.line(left, top + 16, right, top + 16);
      }
      const rowY = firstRow + row * rowH;
      font(10, "bold", gold);
      print(String(chapter.number).padStart(2, "0"), left, rowY);
      font(11.5);
      const label = short(chapter.title, column - 28);
      print(label, left + 12, rowY);
      font(10.5, "bold");
      print(String(starts[i]), right, rowY, "right");
      pdf.setDrawColor("#DFD9CB");
      pdf.setLineWidth(0.15);
      pdf.line(left, rowY + 3.8, right, rowY + 3.8);
      pdf.link(left, rowY - 5, column, 9, { pageNumber: starts[i] });
    }
  pdf.save(fileStem(title, language, excerpt) + ".pdf");
}
