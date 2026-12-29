import { type Manuscript, collectArtwork, fileStem } from "./shared";
import {
  Document,
  Packer,
  Paragraph,
  TextRun,
  HeadingLevel,
  AlignmentType,
  ImageRun,
} from "docx";

export async function exportBook({
  bookTitle,
  author,
  coverUrl,
  hideCoverText,
  language,
  excerpt = false,
  chapters: chapterEntries,
}: Manuscript) {
  const docxImageCache = await collectArtwork(chapterEntries, coverUrl);
  const cover = coverUrl ? docxImageCache.get(coverUrl) : undefined;
  const chapterLabel = language.startsWith("de") ? "Kapitel" : "Chapter";

  // HTML parser and converter to docx structures
  const htmlToParagraphs = (html: string): Paragraph[] => {
    if (!html || html.trim() === "") return [];

    const paragraphs: Paragraph[] = [];
    const tempDiv = document.createElement("div");
    tempDiv.innerHTML = html;

    const processNode = (node: Node): TextRun[] => {
      const runs: TextRun[] = [];

      if (node.nodeType === Node.TEXT_NODE) {
        const text = node.textContent || "";
        if (text) {
          runs.push(new TextRun({ text, font: "Georgia" }));
        }
      } else if (node.nodeType === Node.ELEMENT_NODE) {
        const element = node as HTMLElement;
        const tagName = element.tagName.toLowerCase();

        if (tagName === "strong" || tagName === "b") {
          const childText = element.textContent || "";
          runs.push(
            new TextRun({ text: childText, bold: true, font: "Georgia" }),
          );
        } else if (tagName === "em" || tagName === "i") {
          const childText = element.textContent || "";
          runs.push(
            new TextRun({ text: childText, italics: true, font: "Georgia" }),
          );
        } else if (tagName === "u") {
          const childText = element.textContent || "";
          runs.push(
            new TextRun({ text: childText, underline: {}, font: "Georgia" }),
          );
        } else if (tagName === "br") {
          runs.push(new TextRun({ text: "", break: 1 }));
        } else {
          for (const child of Array.from(node.childNodes)) {
            runs.push(...processNode(child));
          }
        }
      }

      return runs;
    };

    let isFirstParagraph = true;

    const processElement = (element: Element) => {
      const tagName = element.tagName.toLowerCase();

      // Check if this element or any of its descendants is an image
      const imgEl = tagName === "img" ? element : element.querySelector("img");
      if (imgEl) {
        const src = imgEl.getAttribute("src") || "";
        const imgData = docxImageCache.get(src);
        if (imgData) {
          const aspect = imgData.width / imgData.height;
          let w = imgData.width;
          let h = imgData.height;
          if (w > 450) {
            w = 450;
            h = w / aspect;
          }
          if (h > 300) {
            h = 300;
            w = h * aspect;
          }

          paragraphs.push(
            new Paragraph({
              alignment: AlignmentType.CENTER,
              children: [
                new ImageRun({
                  data: imgData.data,
                  altText: {
                    title: "",
                    description: imgEl.getAttribute("alt") || "",
                    name: "Illustration",
                  },
                  transformation: {
                    width: w,
                    height: h,
                  },
                  type: imgData.type,
                }),
              ],
              spacing: { before: 200, after: 200 },
            }),
          );
          return;
        }
      }

      if (tagName === "h1") {
        paragraphs.push(
          new Paragraph({
            heading: HeadingLevel.HEADING_1,
            children: [
              new TextRun({
                text: element.textContent || "",
                bold: true,
                font: "Georgia",
              }),
            ],
            spacing: { before: 400, after: 200 },
          }),
        );
      } else if (tagName === "h2") {
        paragraphs.push(
          new Paragraph({
            heading: HeadingLevel.HEADING_2,
            children: [
              new TextRun({
                text: element.textContent || "",
                bold: true,
                font: "Georgia",
              }),
            ],
            spacing: { before: 300, after: 150 },
          }),
        );
      } else if (tagName === "h3") {
        paragraphs.push(
          new Paragraph({
            heading: HeadingLevel.HEADING_3,
            children: [
              new TextRun({
                text: element.textContent || "",
                bold: true,
                font: "Georgia",
              }),
            ],
            spacing: { before: 200, after: 100 },
          }),
        );
      } else if (tagName === "p") {
        const runs = processNode(element);
        if (runs.length > 0) {
          paragraphs.push(
            new Paragraph({
              children: runs,
              spacing: { line: 360, after: 0 }, // 1.5 line spacing, 0 margins
              // Suppress indentation on the very first paragraph of the chapter!
              indent: isFirstParagraph ? undefined : { firstLine: 300 },
            }),
          );
          isFirstParagraph = false;
        }
      } else if (tagName === "blockquote") {
        paragraphs.push(
          new Paragraph({
            children: [
              new TextRun({
                text: element.textContent || "",
                italics: true,
                font: "Georgia",
              }),
            ],
            spacing: { before: 200, after: 200 },
            indent: { left: 720, right: 720 },
          }),
        );
      } else if (tagName === "ul" || tagName === "ol") {
        const listItems = element.querySelectorAll("li");
        listItems.forEach((li, index) => {
          const prefix = tagName === "ol" ? `${index + 1}. ` : "• ";
          paragraphs.push(
            new Paragraph({
              children: [
                new TextRun({
                  text: prefix + (li.textContent || ""),
                  font: "Georgia",
                }),
              ],
              indent: { left: 720 },
              spacing: { after: 100 },
            }),
          );
        });
      } else {
        const text = element.textContent?.trim();
        if (text) {
          paragraphs.push(
            new Paragraph({
              children: [new TextRun({ text, font: "Georgia" })],
              spacing: { after: 200 },
            }),
          );
        }
      }
    };

    for (const child of Array.from(tempDiv.children)) {
      processElement(child);
    }

    if (paragraphs.length === 0 && tempDiv.textContent?.trim()) {
      paragraphs.push(
        new Paragraph({
          children: [
            new TextRun({ text: tempDiv.textContent, font: "Georgia" }),
          ],
          spacing: { after: 200 },
        }),
      );
    }

    return paragraphs;
  };

  const children: Paragraph[] = [];

  // Keep the entire cover inside a single printable page. A designed cover
  // with its own lettering should never be overprinted with a second title.
  if (cover) {
    const fit = Math.min(
      570 / cover.width,
      (hideCoverText ? 850 : 520) / cover.height,
    );
    children.push(
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { before: hideCoverText ? 200 : 130, after: 120 },
        children: [
          new ImageRun({
            data: cover.data,
            type: cover.type,
            altText: {
              name: "Cover",
              description: bookTitle,
              title: bookTitle,
            },
            transformation: {
              width: Math.round(cover.width * fit),
              height: Math.round(cover.height * fit),
            },
          }),
        ],
      }),
    );
  }
  if (!cover || !hideCoverText) {
    children.push(
      new Paragraph({
        alignment: AlignmentType.CENTER,
        heading: HeadingLevel.TITLE,
        spacing: { before: cover ? 400 : 3700 },
        children: [
          new TextRun({
            text: bookTitle,
            bold: true,
            size: bookTitle.length > 58 ? 40 : 52,
            color: "16283C",
            font: "Georgia",
          }),
        ],
      }),
    );
    if (author)
      children.push(
        new Paragraph({
          alignment: AlignmentType.CENTER,
          spacing: { before: 300 },
          children: [
            new TextRun({
              text: author,
              size: 28,
              italics: true,
              color: "4B5968",
              font: "Georgia",
            }),
          ],
        }),
      );
  }

  // Add chapters
  for (let i = 0; i < chapterEntries.length; i++) {
    const chapter = chapterEntries[i];

    children.push(
      new Paragraph({
        pageBreakBefore: true,
        keepNext: true,
        alignment: AlignmentType.CENTER,
        spacing: { before: 660, after: 140 },
        children: [
          new TextRun({
            text: `${chapterLabel.toLocaleUpperCase()}  ${chapter.number ?? i + 1}`,
            color: "845C27",
            size: 20,
            font: "Georgia",
            bold: true,
          }),
        ],
      }),
      new Paragraph({
        heading: HeadingLevel.HEADING_1,
        alignment: AlignmentType.CENTER,
        spacing: { before: 0, after: 520 },
        children: [
          new TextRun({
            text: chapter.title,
            bold: true,
            color: "16283C",
            size: 36, // 18pt
            font: "Georgia",
          }),
        ],
      }),
    );

    const markup = document.createElement("template");
    markup.innerHTML = chapter.content;
    const heading = markup.content.firstElementChild;
    if (
      heading?.matches("h1,h2,h3") &&
      heading.textContent?.trim() === chapter.title.trim()
    )
      heading.remove();
    const contentParagraphs = htmlToParagraphs(markup.innerHTML);
    children.push(...contentParagraphs);
  }

  // Create document with default styles set globally
  const doc = new Document({
    creator: author,
    title: bookTitle,
    description: author ? `${bookTitle} · ${author}` : bookTitle,
    styles: {
      default: {
        document: {
          run: { font: "Georgia", size: 23, color: "202D3B" },
          paragraph: { widowControl: true },
        },
      },
    },
    sections: [
      {
        properties: {},
        children: children,
      },
    ],
  });

  const blob = await Packer.toBlob(doc);
  const fileName = `${fileStem(bookTitle, language, excerpt)}.docx`;
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
