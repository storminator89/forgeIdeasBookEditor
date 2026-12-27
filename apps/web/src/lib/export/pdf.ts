import { type Manuscript, slugify, resolveUrl } from "./shared";
import { jsPDF } from "jspdf";

export async function exportBook({
  bookId,
  bookTitle,
  author,
  language,
  coverUrl,
  hideCoverText,
  chapters: chapterEntries,
}: Manuscript) {
  const pdf = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });

  // Helper to preload an image and get its dimensions
  const loadImage = (src: string): Promise<{ dataUrl: string; width: number; height: number } | null> => {
    return new Promise((resolve) => {
      const img = new Image();
      img.crossOrigin = "anonymous";
      img.onload = () => {
        const canvas = document.createElement("canvas");
        canvas.width = img.naturalWidth;
        canvas.height = img.naturalHeight;
        const ctx = canvas.getContext("2d");
        if (ctx) {
          ctx.drawImage(img, 0, 0);
          try {
            const dataUrl = canvas.toDataURL("image/jpeg");
            resolve({ dataUrl, width: img.naturalWidth, height: img.naturalHeight });
            return;
          } catch (e) {
            console.error("Canvas export failed for PDF image preloading:", e);
          }
        }
        resolve({ dataUrl: src, width: img.naturalWidth, height: img.naturalHeight });
      };
      img.onerror = () => {
        resolve(null);
      };
      img.src = resolveUrl(src);
    });
  };

  // A4 page parameters with Golden Ratio margins
  const W = 210;
  const H = 297;
  const marginLeft = 30; // Bindungskante (Gutter margin)
  const marginRight = 25;
  const marginTop = 25;
  const marginBottom = 25;
  const contentW = W - marginLeft - marginRight;

  // Typography variables
  const bodySize = 10.5;
  const bodyLeading = 5.2; // space in mm
  const indentFirstLine = 0; // Remove indentations completely for clean modern block paragraphs!
  const paraSpacing = 2.5; // Small elegant vertical gap between paragraphs to distinguish them!

  const chapterContents = chapterEntries.map(({ title, content }) => ({ title, html: content }));
  // ── Fetch and Preload all images in the book ──
  const imageCache = new Map<string, { dataUrl: string; width: number; height: number }>();
  const allSrcs = new Set<string>();
  for (const ch of chapterContents) {
    const tmp = document.createElement("div");
    tmp.innerHTML = ch.html;
    const images = Array.from(tmp.querySelectorAll("img"));
    for (const img of images) {
      const src = img.getAttribute("src");
      if (src) allSrcs.add(src);
    }
  }

  await Promise.all(
    Array.from(allSrcs).map(async (src) => {
      const data = await loadImage(src);
      if (data) {
        imageCache.set(src, data);
      }
    }),
  );

  // HTML parser elements
  type TextRunType = { text: string; bold?: boolean; italic?: boolean };
  type Block =
    | { type: "h1" | "h2" | "h3"; runs: TextRunType[] }
    | { type: "p"; runs: TextRunType[]; indent?: boolean }
    | { type: "quote"; runs: TextRunType[] }
    | { type: "li"; runs: TextRunType[]; ordered?: boolean; index?: number }
    | { type: "hr" }
    | { type: "img"; src: string };

  const parseRuns = (node: Node): TextRunType[] => {
    const runs: TextRunType[] = [];
    if (node.nodeType === Node.TEXT_NODE) {
      const t = node.textContent || "";
      if (t) runs.push({ text: t });
      return runs;
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return runs;
    const el = node as HTMLElement;
    const tag = el.tagName.toLowerCase();
    const childRuns = Array.from(el.childNodes).flatMap(parseRuns);

    if (tag === "strong" || tag === "b") return childRuns.map((r) => ({ ...r, bold: true }));
    if (tag === "em" || tag === "i") return childRuns.map((r) => ({ ...r, italic: true }));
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
          blocks.push({ type: "li", runs: parseRuns(li), ordered: true, index: i + 1 });
        });
      } else if (tag === "hr") blocks.push({ type: "hr" });
      else if (tag === "p" || tag === "div") blocks.push({ type: "p", runs, indent: true });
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

  const chapterStartPages: number[] = [];

  const renderChapters = (startPage: number) => {
    let y = marginTop;
    let pageNum = startPage;

    const addPage = (opener = false) => {
      pageNum++;
      pdf.addPage();

      // Centered footer page number
      pdf.setFont("times", "normal");
      pdf.setFontSize(9);
      pdf.setTextColor(140);
      pdf.text(String(pageNum), W / 2, H - 12, { align: "center" });

      // Running headers (alternating left/right)
      // Suppressed on chapter start pages!
      if (!opener) {
        const isEven = pageNum % 2 === 0;
        const headerText = isEven ? bookTitle : currentChapterTitle;

        pdf.setFont("times", "italic");
        pdf.setFontSize(8.5);
        pdf.setTextColor(140);
        pdf.text(headerText, W / 2, marginTop - 10, { align: "center" });

        pdf.setDrawColor(225);
        pdf.setLineWidth(0.25);
        pdf.line(marginLeft, marginTop - 7, W - marginRight, marginTop - 7);
      }

      // Reset text color to black for subsequent body text
      pdf.setTextColor(0);
      y = marginTop;
    };

    const needSpace = (mm: number) => {
      if (y + mm > H - marginBottom) {
        addPage();
        return true;
      }
      return false;
    };

    const renderRuns = (
      runs: TextRunType[],
      x: number,
      maxWidth: number,
      fontSize: number,
      lineH: number,
      firstLineIndent?: number,
      isDropCapParagraph?: boolean,
    ) => {
      runs = mergeRuns(runs);
      let lineStartX = x;
      const line: { style: string; text: string; width: number }[] = [];
      let lineWidth = 0;
      let lineCount = 0;

      // 1. Pre-calculate drop cap dimensions and strip the first letter from runs
      let capW = 0;
      let firstLetter = "";
      let processedRuns = runs.map((r) => ({ ...r }));

      if (isDropCapParagraph && processedRuns.length > 0) {
        // Find the first non-empty text run and its first non-whitespace character
        for (let i = 0; i < processedRuns.length; i++) {
          const text = processedRuns[i].text;
          const trimmedIdx = text.search(/\S/);
          if (trimmedIdx !== -1) {
            firstLetter = text.charAt(trimmedIdx);
            processedRuns[i].text = text.slice(0, trimmedIdx) + text.slice(trimmedIdx + 1);

            pdf.setFont("times", "bold");
            pdf.setFontSize(22);
            capW = pdf.getTextWidth(firstLetter) + 1.5;
            break;
          }
        }
      }

      // 2. Draw the drop cap once at the starting position
      if (capW > 0) {
        pdf.setFont("times", "bold");
        pdf.setFontSize(22);
        pdf.setTextColor(180, 83, 9); // Gold/amber drop cap color
        pdf.text(firstLetter, x, y + 4.5); // Drop cap baseline alignment

        pdf.setFont("times", "normal");
        pdf.setFontSize(fontSize);
        pdf.setTextColor(0);
      }

      // 3. Set up indentation for drop cap or first line indent
      if (capW > 0) {
        lineStartX = x + capW;
      } else if (firstLineIndent) {
        lineStartX = x + firstLineIndent;
      }

      const flushLine = (force = false) => {
        if (!line.length && !force) return;
        needSpace(lineH);
        pdf.setFontSize(fontSize);
        pdf.setTextColor(0);
        let cursor = lineStartX;
        for (const segment of line) {
          pdf.setFont("times", segment.style);
          pdf.text(segment.text, cursor, y);
          cursor += segment.width;
        }
        y += lineH;
        line.length = 0;
        lineWidth = 0;
        lineCount++;
        lineStartX = x + (lineCount < 2 ? capW : 0);
      };

      for (const run of processedRuns) {
        const style = run.bold ? (run.italic ? "bolditalic" : "bold") : run.italic ? "italic" : "normal";
        for (const word of run.text.split(/(\n|[^\S\n]+)/)) {
          if (!word) continue;
          if (word === "\n") {
            flushLine(true);
            continue;
          }
          pdf.setFont("times", style);
          pdf.setFontSize(fontSize);
          const width = pdf.getTextWidth(word);
          if (lineWidth + width > maxWidth - (lineStartX - x)) {
            flushLine();
            if (!word.trim()) continue;
          }
          const last = line.at(-1);
          if (last?.style === style) {
            last.text += word;
            last.width += width;
          } else {
            line.push({ style, text: word, width });
          }
          lineWidth += width;
        }
      }
      flushLine();
    };

    let currentChapterTitle = "";

    for (let ci = 0; ci < chapterContents.length; ci++) {
      const ch = chapterContents[ci];
      currentChapterTitle = ch.title;

      // Start chapters on a fresh page (except the first)
      if (ci > 0) {
        addPage(true);
      }

      chapterStartPages[ci] = pageNum;

      // 1. Centered Chapter Header at 1/3 down the page
      y = marginTop + 15;

      // Roman numerals
      pdf.setFont("times", "bold");
      pdf.setFontSize(10.5);
      pdf.setTextColor(140);
      pdf.text(`K A P I T E L   ${ci + 1}`, W / 2, y, { align: "center" });
      y += 8;

      // Gold ornament flourish (drawn as premium vector diamond rule to support standard PDF encoding)
      pdf.setFillColor(180, 83, 9);
      pdf.setDrawColor(180, 83, 9);
      pdf.setLineWidth(0.3);
      const cx = W / 2;
      const cy = y;
      const r = 0.85; // diamond radius
      pdf.triangle(cx, cy - r, cx + r, cy, cx, cy + r, "F");
      pdf.triangle(cx, cy - r, cx - r, cy, cx, cy + r, "F");
      pdf.line(cx - 15, cy, cx - r - 1.5, cy);
      pdf.line(cx + r + 1.5, cy, cx + 15, cy);
      y += 8;

      // Clean Chapter Title without "Kapitel X:" prefix if it exists
      const cleanTitle = ch.title.replace(/^Kapitel\s+\d+:\s*/i, "").trim();
      pdf.setFont("times", "bold");
      pdf.setFontSize(18);
      pdf.setTextColor(30);
      const titleLines = pdf.splitTextToSize(cleanTitle, contentW - 20);
      pdf.text(titleLines, W / 2, y, { align: "center" });
      y += titleLines.length * 8 + 15; // Gap before text starts

      // Reset color to black
      pdf.setTextColor(0);

      // 2. Render Chapter Blocks on the same page!
      const blocks = parseHtml(ch.html);

      // Skip the first block if it is a heading and matches the chapter title to avoid duplicate title rendering
      let startBlockIdx = 0;
      if (
        blocks.length > 0 &&
        (blocks[0].type === "h1" || blocks[0].type === "h2" || blocks[0].type === "h3") &&
        blocks[0].runs
          .map((r) => r.text)
          .join("")
          .trim() === ch.title.trim()
      ) {
        startBlockIdx = 1;
      }

      for (let bi = startBlockIdx; bi < blocks.length; bi++) {
        const block = blocks[bi];

        if (block.type === "img") {
          const imgData = imageCache.get(block.src);
          if (imgData) {
            const aspect = imgData.width / imgData.height;
            let imgW = contentW;
            let imgH = imgW / aspect;

            if (imgH > 75) {
              imgH = 75;
              imgW = imgH * aspect;
            }

            needSpace(imgH + 5);

            const xOffset = marginLeft + (contentW - imgW) / 2;
            const ext = imgData.dataUrl.includes("image/png") ? "PNG" : "JPEG";
            try {
              pdf.addImage(imgData.dataUrl, ext, xOffset, y, imgW, imgH);
            } catch (e) {
              console.error("Failed to add image to PDF:", e);
            }
            y += imgH + 5;
          }
          continue;
        }

        if (block.type === "hr") {
          needSpace(10);
          y += 3;
          pdf.setFillColor(180, 83, 9);
          pdf.setDrawColor(180, 83, 9);
          pdf.setLineWidth(0.3);
          const cx = W / 2;
          const cy = y;
          const r = 0.85;
          pdf.triangle(cx, cy - r, cx + r, cy, cx, cy + r, "F");
          pdf.triangle(cx, cy - r, cx - r, cy, cx, cy + r, "F");
          pdf.line(cx - 15, cy, cx - r - 1.5, cy);
          pdf.line(cx + r + 1.5, cy, cx + 15, cy);
          y += 7;
          continue;
        }

        if (block.type === "h1" || block.type === "h2" || block.type === "h3") {
          const sizes = { h1: 15, h2: 13, h3: 11 };
          const sz = sizes[block.type];
          needSpace(sz / 2.2 + bodyLeading);
          y += sz / 4;
          pdf.setFont("times", "bold");
          pdf.setFontSize(sz);
          pdf.setTextColor(30);
          const text = block.runs.map((r) => r.text).join("");
          const splitLines = pdf.splitTextToSize(text, contentW);
          for (const line of splitLines) {
            needSpace(sz / 2.2);
            pdf.text(line, marginLeft, y);
            y += sz / 2.2;
          }
          pdf.setTextColor(0);
          y += 4;
          continue;
        }

        if (block.type === "quote") {
          const quoteX = marginLeft + 6;
          const quoteW = contentW - 12;
          needSpace(bodyLeading);
          pdf.setDrawColor(180, 83, 9);
          pdf.setLineWidth(0.5);
          pdf.line(marginLeft + 2, y - 3, marginLeft + 2, y + 5);
          renderRuns(block.runs, quoteX, quoteW, bodySize - 1, bodyLeading);
          y += 3;
          continue;
        }

        if (block.type === "li") {
          const bullet = block.ordered ? `${block.index}. ` : "•  ";
          const liX = marginLeft + 6;
          pdf.setFont("times", "normal");
          pdf.setFontSize(bodySize);
          pdf.text(bullet, marginLeft, y);
          renderRuns(block.runs, liX, contentW - 6, bodySize, bodyLeading);
          y += 1;
          continue;
        }

        // Paragraph rendering
        const isFirstParagraph = bi === 0 && block.type === "p";
        const doIndent = block.type === "p" && block.indent && !isFirstParagraph;
        renderRuns(
          block.runs,
          marginLeft,
          contentW,
          bodySize,
          bodyLeading,
          doIndent ? indentFirstLine : undefined,
          isFirstParagraph,
        );
        y += paraSpacing;
      }
    }
    return pageNum;
  };

  // Cover

  let coverImgData: string | null = null;
  if (coverUrl) {
    try {
      const resp = await fetch(coverUrl);
      const blob = await resp.blob();
      const reader = new FileReader();
      coverImgData = await new Promise<string>((resolve, reject) => {
        reader.onload = () => resolve(reader.result as string);
        reader.onerror = reject;
        reader.readAsDataURL(blob);
      });
    } catch {
      /* skip */
    }
  }

  if (coverImgData) {
    try {
      const img = new Image();
      img.src = coverImgData;
      await new Promise<void>((res, rej) => {
        img.onload = () => res();
        img.onerror = rej;
      });
      const imgAspect = img.width / img.height;
      const imgW = contentW;
      const imgH = imgW / imgAspect;
      const imgY = (H - imgH) / 2;
      const ext = coverImgData.includes("image/png") ? "PNG" : "JPEG";
      pdf.addImage(coverImgData, ext, marginLeft, imgY, imgW, imgH);

      if (!hideCoverText) {
        pdf.setDrawColor(255);
        pdf.setFillColor(255, 255, 255);
        pdf.rect(marginLeft, imgY + imgH - 30, imgW, 30, "F");
        pdf.setFontSize(24);
        pdf.setFont("times", "bold");
        pdf.text(bookTitle, W / 2, imgY + imgH - 18, { align: "center" });
        pdf.setFontSize(13);
        pdf.setFont("times", "italic");
        pdf.text(author, W / 2, imgY + imgH - 8, { align: "center" });
      }
    } catch {
      coverImgData = null;
    }
  }

  if (!coverImgData) {
    // Fine press clean layout text-only cover
    pdf.setFontSize(30);
    pdf.setFont("times", "bold");
    const titleLines = pdf.splitTextToSize(bookTitle, contentW - 20);
    const titleBlockH = titleLines.length * 12;
    const coverY = (H - titleBlockH) / 2 - 15;
    pdf.text(titleLines, W / 2, coverY, { align: "center" });

    pdf.setDrawColor(180, 83, 9); // Gold accent line
    pdf.setLineWidth(0.4);
    const lineY = coverY + titleBlockH + 6;
    pdf.line(W / 2 - 20, lineY, W / 2 + 20, lineY);

    pdf.setFontSize(14);
    pdf.setFont("times", "italic");
    pdf.setTextColor(80);
    pdf.text(author, W / 2, lineY + 12, { align: "center" });
    pdf.setTextColor(0);
  }

  // 2. Copyright / Imprint Page (Impressum) on page 2
  pdf.addPage();
  let copyrightY = H / 2 - 40;
  pdf.setFont("times", "bold");
  pdf.setFontSize(14);
  pdf.text(bookTitle, marginLeft, copyrightY);
  copyrightY += 10;

  pdf.setFont("times", "normal");
  pdf.setFontSize(9.5);
  pdf.setTextColor(80);
  const copyrightLines = [
    `© ${new Date().getFullYear()} ${author}. Alle Rechte vorbehalten.`,
    "",
    "Dieses Werk, einschließlich aller seiner Teile, ist urheberrechtlich geschützt.",
    "Jede Verwertung außerhalb der engen Grenzen des Urheberrechtsgesetzes ist",
    "ohne schriftliche Zustimmung des Autors unzulässig und strafbar.",
    "",
    "Erstellt mit Forge Studio.",
    `Projekt-ID: ${bookId}`,
    `Sprache: ${language === "de" ? "Deutsch" : "Englisch"}`,
  ];
  for (const line of copyrightLines) {
    pdf.text(line, marginLeft, copyrightY);
    copyrightY += 6;
  }
  pdf.setTextColor(0);

  // Reserve the index, then fill it using the actual page numbers from
  // one layout pass. Font metrics and images can change chapter lengths.
  const rowHeight = 8.5;
  const firstRow = marginTop + 43;
  const perPage = Math.floor((H - marginBottom - firstRow) / rowHeight) + 1;
  const indexPages = Math.ceil(chapterContents.length / perPage);
  for (let i = 0; i < indexPages; i++) pdf.addPage();
  pdf.addPage();
  renderChapters(pdf.getNumberOfPages());

  for (const [index, chapter] of chapterContents.entries()) {
    const row = index % perPage;
    if (row === 0) {
      pdf.setPage(3 + Math.floor(index / perPage));
      pdf.setTextColor(0);
      pdf.setFont("times", "bold");
      pdf.setFontSize(18);
      pdf.text("Inhaltsverzeichnis", W / 2, marginTop + 15, { align: "center" });
      pdf.setDrawColor(180, 83, 9);
      pdf.line(W / 2 - 15, marginTop + 25, W / 2 + 15, marginTop + 25);
      pdf.setFont("times", "normal");
      pdf.setFontSize(10.5);
    }
    const y = firstRow + row * rowHeight;
    const pageNumber = chapterStartPages[index];
    const pageLabel = String(pageNumber);
    const pageWidth = pdf.getTextWidth(pageLabel);
    const title = `Kapitel ${index + 1}: ${chapter.title}`;
    const lines: string[] = pdf.splitTextToSize(title, contentW - pageWidth - 10);
    const label = lines.length > 1 ? lines[0] + "…" : title;
    const width = pdf.getTextWidth(label);
    const dots = Math.floor((contentW - width - pageWidth - 4) / pdf.getTextWidth("."));
    pdf.text(label, marginLeft, y);
    pdf.text(pageLabel, W - marginRight - pageWidth, y);
    if (dots > 0) {
      pdf.setTextColor(150);
      pdf.text(".".repeat(dots), marginLeft + width + 2, y);
      pdf.setTextColor(0);
    }
    pdf.link(marginLeft, y - 4.5, contentW, 6, { pageNumber });
  }

  // Save PDF
  const fileName = `${slugify(bookTitle)}.pdf`;
  pdf.save(fileName);
}
