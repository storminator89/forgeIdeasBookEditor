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

function split(source: string, headings: RegExpExecArray[], render: (s: string) => string) {
  const chapters: { title: string; content: string }[] = [];
  if (!headings.length) return [{ title: "Kapitel 1", content: render(source) }];
  const intro = render(source.slice(0, headings[0].index).trim());
  if (manuscriptText(intro) || /<img\b/i.test(intro)) chapters.push({ title: "Einleitung", content: intro });
  for (const [index, match] of headings.entries()) {
    const title = match[1] === undefined ? match[0].trim() : manuscriptText(match[1]);
    const body = source.slice(match.index + match[0].length, headings[index + 1]?.index);
    chapters.push({
      title: title || `Kapitel ${index + 1}`,
      content: render(body.trim()),
    });
  }
  return chapters;
}

async function convert(file: File) {
  const ext = file.name.split(".").pop()?.toLowerCase();
  if (ext === "docx") {
    const buffer = Buffer.from(await file.arrayBuffer());
    try {
      return (await mammoth.convertToHtml({ buffer })).value;
    } catch {
      throw new ApiError(400, "Die DOCX-Datei konnte nicht gelesen werden.");
    }
  }
  if (ext !== "txt" && ext !== "md") throw new ApiError(400, "Bitte DOCX, Markdown oder TXT auswählen.");
  const text = (await file.text()).replace(/\r\n?/g, "\n");
  const render = ext === "txt" ? paragraphs : (value: string) => markdown.render(value);
  // Only interpret standalone numbered chapter labels when no Markdown headings exist.
  if (ext === "txt" || !/^#{1,2}\s/m.test(text)) {
    const labels = [...text.matchAll(/^[ \t]*(?:Kapitel|Chapter)[ \t]+(?:\d+|[IVXLCDM]+)\b[^\n]*$/gim)];
    if (labels.length > 1) return split(text, labels, render);
  }
  return render(text);
}

export async function importChapters(file: File) {
  const converted = await convert(file);
  if (typeof converted === "string" && !converted.trim()) {
    throw new ApiError(400, "Die Datei enthält keinen Text.");
  }
  const chapters =
    typeof converted === "string"
      ? split(converted, [...converted.matchAll(/<h[12]\b[^>]*>([\s\S]*?)<\/h[12]>/gi)], (html) => html)
      : converted;
  return chapters.map(({ title, content }, orderIndex) => {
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
      orderIndex,
      wordCount: getTextStatistics(clean).wordCount,
    };
  });
}
