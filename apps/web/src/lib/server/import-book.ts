import { createHash } from "node:crypto";
import { unzipSync } from "fflate";
import { z } from "zod";
import { MAX_MANUSCRIPT_BYTES, MAX_SECTIONS, type ImportPreview } from "../manuscript-import";
import MarkdownIt from "markdown-it";
import mammoth from "mammoth";
import sanitizeHtml from "sanitize-html";
import { getTextStatistics, manuscriptText } from "../text-statistics";
import { ApiError } from "./api";

const markdown = new MarkdownIt({ html: false, breaks: true });

function paragraphs(text: string) {
  return text
    .split(/\n(?:[ \t]*\n)+/)
    .filter((p) => p.trim())
    .map((p) => `<p>${markdown.utils.escapeHtml(p).replaceAll("\n", "<br>")}</p>`)
    .join("\n");
}

function split(
  source: string,
  headings: RegExpExecArray[],
  render: (s: string) => string,
  en: boolean,
) {
  const chapters: { title: string; content: string; level: number }[] = [];
  const name = en ? "Chapter " : "Kapitel ";
  if (!headings.length) return [{ title: name + "1", content: render(source), level: 0 }];
  if (headings.length > MAX_SECTIONS) throw new ApiError(413, "Too many headings");
  const intro = render(source.slice(0, headings[0].index).trim());
  if (manuscriptText(intro) || /<img\b/i.test(intro))
    chapters.push({ title: en ? "Introduction" : "Einleitung", content: intro, level: 0 });
  for (const [index, match] of headings.entries()) {
    const title = match[1] === undefined ? match[0].trim() : manuscriptText(match[1]);
    const body = source.slice(match.index + match[0].length, headings[index + 1]?.index);
    chapters.push({
      title: title || name + (index + 1),
      level: /^<h2\b/i.test(match[0]) ? 2 : 1,
      content: render(body.trim()),
    });
  }
  return chapters;
}

async function convert(file: File, en: boolean) {
  if (file.size > MAX_MANUSCRIPT_BYTES) throw new ApiError(413, "File too large");
  const ext = file.name.split(".").pop()?.toLowerCase();
  if (ext === "docx") {
    const buffer = Buffer.from(await file.arrayBuffer());
    try {
      // Inspect the declared DOCX expansion before opening it with Mammoth.
      let count = 0,
        total = 0;
      unzipSync(buffer, {
        filter: (entry) => {
          total += entry.originalSize;
          if (++count > 4096 || total > 48 * 1024 * 1024) throw new ApiError(413, "Document too large");
          return false;
        },
      });
      return (await mammoth.convertToHtml({ buffer })).value;
    } catch (error) {
      if (error instanceof ApiError) throw error;
      throw new ApiError(400, "Die DOCX-Datei konnte nicht gelesen werden.");
    }
  }
  if (ext !== "txt" && ext !== "md")
    throw new ApiError(400, "Bitte DOCX, Markdown oder TXT auswählen.");
  const text = (await file.text()).replace(/\r\n?/g, "\n");
  const render = ext === "txt" ? paragraphs : (value: string) => markdown.render(value);
  // Only interpret standalone numbered chapter labels when no Markdown headings exist.
  if (ext === "txt" || !/^#{1,2}\s/m.test(text)) {
    const labels = [...text.matchAll(/^[ \t]*(?:Kapitel|Chapter)[ \t]+(?:\d+|[IVXLCDM]+)\b[^\n]*$/gim)];
    if (labels.length > 1) return split(text, labels, render, en);
  }
  return render(text);
}

export async function readSections(file: File, en = false) {
  const converted = await convert(file, en);
  if (typeof converted === "string" && !converted.trim()) {
    throw new ApiError(400, "Die Datei enthält keinen Text.");
  }
  const chapters =
    typeof converted === "string"
      ? split(
          converted,
          [...converted.matchAll(/<h[12]\b[^>]*>([\s\S]*?)<\/h[12]>/gi)],
          (html) => html,
          en,
        )
      : converted;
  if (chapters.length > MAX_SECTIONS) throw new ApiError(413, "Too many headings");
  return chapters.map(({ title, content, level }) => {
    const clean = sanitizeHtml(content, {
      allowedTags: [...sanitizeHtml.defaults.allowedTags, "img"],
      allowedSchemesByTag: { img: ["https", "http", "data"] },
      allowedSchemes: ["http", "https", "mailto"],
      allowedAttributes: {
        a: ["href", "title"],
        img: ["src", "alt", "title", "width", "height"],
      },
    });
    return {
      title,
      content: clean,
      level,
      wordCount: getTextStatistics(clean).wordCount,
    };
  });
}

type Sections = Awaited<ReturnType<typeof readSections>>;
function fingerprint(sections: Sections) {
  return createHash("sha256").update(JSON.stringify(sections)).digest("hex");
}
export function previewSections(sections: Sections): ImportPreview {
  return {
    fingerprint: fingerprint(sections),
    sections: sections.map(({ title, level, content, wordCount }) => ({
      title,
      level,
      wordCount,
      headingWords: getTextStatistics(markdown.utils.escapeHtml(title)).wordCount,
      excerpt: manuscriptText(content).replace(/\s+/gu, " ").slice(0, 170),
    })),
  };
}
const grouping = z.strictObject({
  fingerprint: z.string().length(64),
  boundaries: z
    .array(z.strictObject({ title: z.string().trim().min(1).max(2048), start: z.boolean() }))
    .max(MAX_SECTIONS),
});
export function mergeSections(sections: Sections, plan: FormDataEntryValue | null) {
  let boundaries = sections.map(({ title }) => ({ title, start: true }));
  if (plan !== null) {
    if (typeof plan !== "string" || plan.length > 2_000_000) throw new ApiError(400, "Invalid plan");
    let result;
    try {
      result = grouping.parse(JSON.parse(plan));
    } catch {
      throw new ApiError(400, "Invalid plan");
    }
    if (
      result.fingerprint !== fingerprint(sections) ||
      sections.length !== result.boundaries.length ||
      !result.boundaries[0]?.start
    )
      throw new ApiError(409, "The file changed after preview");
    boundaries = result.boundaries;
  }
  // A boundary can be moved without discarding body text or a subheading.
  const chapters: { title: string; content: string; orderIndex: number }[] = [];
  for (const [index, row] of sections.entries()) {
    const boundary = boundaries[index];
    const previous = chapters.at(-1);
    if (!previous || boundary.start) {
      chapters.push({ title: boundary.title, content: row.content, orderIndex: chapters.length });
    } else {
      const heading = markdown.utils.escapeHtml(boundary.title);
      previous.content += "<h2>" + heading + "</h2>" + row.content;
    }
  }
  return chapters.map((chapter) => ({
    ...chapter,
    wordCount: getTextStatistics(chapter.content).wordCount,
  }));
}
