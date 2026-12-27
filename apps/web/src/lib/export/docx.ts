import { type Manuscript, slugify, resolveUrl } from "./shared";
import { Document, Packer, Paragraph, TextRun, HeadingLevel, AlignmentType, PageBreak, ImageRun } from "docx";

export async function exportBook({ bookTitle, author, chapters: chapterEntries }: Manuscript) {
  const docxImageCache = new Map<
    string,
    { data: ArrayBuffer; width: number; height: number; type: "png" | "jpg" | "gif" }
  >();

  const loadDocxImage = async (
    src: string,
  ): Promise<{ data: ArrayBuffer; width: number; height: number; type: "png" | "jpg" | "gif" } | null> => {
    try {
      const response = await fetch(resolveUrl(src));
      if (!response.ok) return null;
      let blob = await response.blob();
      const url = URL.createObjectURL(blob);
      try {
        const image = new Image();
        image.src = url;
        await image.decode();
        const { naturalWidth: width, naturalHeight: height } = image;
        // Word cannot read a WebP stream labelled as PNG.
        if (!["image/png", "image/jpeg", "image/gif"].includes(blob.type)) {
          const canvas = document.createElement("canvas");
          canvas.width = width;
          canvas.height = height;
          const context = canvas.getContext("2d");
          if (!context) return null;
          context.drawImage(image, 0, 0);
          blob = await new Promise<Blob>((resolve, reject) =>
            canvas.toBlob(
              (value) => (value ? resolve(value) : reject(new Error("PNG conversion failed"))),
              "image/png",
            ),
          );
        }
        const type = blob.type === "image/jpeg" ? "jpg" : blob.type === "image/gif" ? "gif" : "png";
        return { data: await blob.arrayBuffer(), type, width, height };
      } finally {
        URL.revokeObjectURL(url);
      }
    } catch (e) {
      console.error("Failed to load image for DOCX:", e);
      return null;
    }
  };

  // Preload all images in the book for DOCX
  const allDocxSrcs = new Set<string>();
  for (const ch of chapterEntries) {
    const tmp = document.createElement("div");
    tmp.innerHTML = ch.content || "";
    const images = Array.from(tmp.querySelectorAll("img"));
    for (const img of images) {
      const src = img.getAttribute("src");
      if (src) allDocxSrcs.add(src);
    }
  }

  await Promise.all(
    Array.from(allDocxSrcs).map(async (src) => {
      const data = await loadDocxImage(src);
      if (data) {
        docxImageCache.set(src, data);
      }
    }),
  );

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
        if (text.trim()) {
          runs.push(new TextRun({ text, font: "Georgia" }));
        }
      } else if (node.nodeType === Node.ELEMENT_NODE) {
        const element = node as HTMLElement;
        const tagName = element.tagName.toLowerCase();

        if (tagName === "strong" || tagName === "b") {
          const childText = element.textContent || "";
          runs.push(new TextRun({ text: childText, bold: true, font: "Georgia" }));
        } else if (tagName === "em" || tagName === "i") {
          const childText = element.textContent || "";
          runs.push(new TextRun({ text: childText, italics: true, font: "Georgia" }));
        } else if (tagName === "u") {
          const childText = element.textContent || "";
          runs.push(new TextRun({ text: childText, underline: {}, font: "Georgia" }));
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
            children: [new TextRun({ text: element.textContent || "", bold: true, font: "Georgia" })],
            spacing: { before: 400, after: 200 },
          }),
        );
      } else if (tagName === "h2") {
        paragraphs.push(
          new Paragraph({
            heading: HeadingLevel.HEADING_2,
            children: [new TextRun({ text: element.textContent || "", bold: true, font: "Georgia" })],
            spacing: { before: 300, after: 150 },
          }),
        );
      } else if (tagName === "h3") {
        paragraphs.push(
          new Paragraph({
            heading: HeadingLevel.HEADING_3,
            children: [new TextRun({ text: element.textContent || "", bold: true, font: "Georgia" })],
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
              indent: isFirstParagraph ? undefined : { firstLine: 720 },
            }),
          );
          isFirstParagraph = false;
        }
      } else if (tagName === "blockquote") {
        paragraphs.push(
          new Paragraph({
            children: [new TextRun({ text: element.textContent || "", italics: true, font: "Georgia" })],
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
              children: [new TextRun({ text: prefix + (li.textContent || ""), font: "Georgia" })],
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
          children: [new TextRun({ text: tempDiv.textContent, font: "Georgia" })],
          spacing: { after: 200 },
        }),
      );
    }

    return paragraphs;
  };

  const children: Paragraph[] = [];

  // Modern minimalist deluxe Title Page
  children.push(
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 3000 },
      children: [
        new TextRun({
          text: bookTitle,
          bold: true,
          size: 64, // 32pt
          font: "Georgia",
        }),
      ],
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 600 },
      children: [
        new TextRun({
          text: author,
          size: 28, // 14pt
          italics: true,
          font: "Georgia",
        }),
      ],
    }),
    new Paragraph({
      children: [new PageBreak()],
    }),
  );

  // Add chapters
  for (let i = 0; i < chapterEntries.length; i++) {
    const chapter = chapterEntries[i];

    children.push(
      new Paragraph({
        heading: HeadingLevel.HEADING_1,
        alignment: AlignmentType.CENTER,
        spacing: { before: 600, after: 200 },
        children: [
          new TextRun({
            text: `Kapitel ${i + 1}`,
            size: 24, // 12pt
            font: "Georgia",
            bold: true,
          }),
        ],
      }),
      new Paragraph({
        heading: HeadingLevel.HEADING_2,
        alignment: AlignmentType.CENTER,
        spacing: { after: 600 },
        children: [
          new TextRun({
            text: chapter.title,
            bold: true,
            size: 36, // 18pt
            font: "Georgia",
          }),
        ],
      }),
    );

    const contentParagraphs = htmlToParagraphs(chapter.content || "");
    children.push(...contentParagraphs);

    if (i < chapterEntries.length - 1) {
      children.push(
        new Paragraph({
          children: [new PageBreak()],
        }),
      );
    }
  }

  // Create document with default styles set globally
  const doc = new Document({
    creator: author,
    title: bookTitle,
    description: `${bookTitle} by ${author}`,
    sections: [
      {
        properties: {},
        children: children,
      },
    ],
  });

  const blob = await Packer.toBlob(doc);
  const fileName = `${slugify(bookTitle)}.docx`;
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
