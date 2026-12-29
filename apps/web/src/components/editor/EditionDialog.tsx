"use client";

import { useMemo, useState } from "react";
import {
  BookOpen,
  Download,
  FileText,
  Image,
  Loader2,
  LockKeyhole,
  X,
} from "lucide-react";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/components/locale-provider";
import { getTextStatistics } from "@/lib/text-statistics";
import {
  withoutIllustrations,
  type ExportFormat,
  type Manuscript,
} from "@/lib/export/shared";

type Props = {
  source: Manuscript;
  busy: boolean;
  close: () => void;
  download: (
    format: ExportFormat,
    draft: Manuscript,
  ) => Promise<string | null | undefined>;
};

export default function EditionDialog({
  source,
  busy,
  close,
  download,
}: Props) {
  const { t, locale } = useI18n();
  const tr = (de: string, en: string) => t({ de, en });
  const chapters = useMemo(
    () =>
      source.chapters.map(({ title, content }, index) => {
        const words = getTextStatistics(content).wordCount;
        const pictures = content.match(/<img\b/gi)?.length ?? 0;
        return {
          title,
          content,
          words,
          pictures,
          index,
          hasContent: !!(words || pictures),
        };
      }),
    [source.chapters],
  );
  const [picked, select] = useState(
    () => new Set(chapters.filter((c) => c.hasContent).map((c) => c.index)),
  );
  const [title, setTitle] = useState(source.bookTitle);
  const [author, setAuthor] = useState(source.author);
  const [cover, setCover] = useState(!!source.coverUrl);
  const [pictures, setPictures] = useState(true);
  const [format, choose] = useState<"a4" | "a5" | "epub" | "docx">("a5");
  const [problem, message] = useState("");
  const selection = chapters.filter((c) => picked.has(c.index));
  const words = selection.reduce((n, c) => n + c.words, 0);
  const illustrations = selection.reduce((n, c) => n + c.pictures, 0);
  const file: ExportFormat =
    format === "a4" || format === "a5" ? "pdf" : format;
  const image = cover ? source.coverUrl : null;
  const options = [
    ["a5", "PDF · A5", tr("Buchformat", "Book size")],
    ["a4", "PDF · A4", tr("Manuskript", "Manuscript")],
    ["epub", "EPUB", "E-Reader"],
    ["docx", "DOCX", "Word"],
  ] as const;

  async function submit() {
    message("");
    const result = await download(file, {
      bookTitle: title.trim(),
      author: author.trim(),
      language: source.language,
      coverUrl: image,
      hideCoverText: !!image && source.hideCoverText,
      excerpt: true,
      paper: format === "a5" ? "a5" : "a4",
      chapters: selection.map((c) => ({
        title: c.title,
        number: c.index + 1,
        content: pictures ? c.content : withoutIllustrations(c.content),
      })),
    });
    if (result === null) close();
    else if (result) message(result);
  }
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !busy) close();
      }}
    >
      <DialogContent className="edition-dialog" showCloseButton={false}>
        <header>
          <div>
            <DialogTitle>
              {tr("Leseprobe gestalten", "Create a sample")}
            </DialogTitle>
            <DialogDescription>
              {tr(
                "Die Auswahl und der Name gelten nur für diese Datei.",
                "The selection and byline apply to this file only.",
              )}
            </DialogDescription>
          </div>
          <DialogClose aria-label={tr("Schließen", "Close")} disabled={busy}>
            <X size={19} />
          </DialogClose>
        </header>
        <div className="edition-body">
          <div className="edition-scope">
            <div className="edition-proof">
              <div className="edition-book" aria-hidden="true">
                {image ? <img src={image} alt="" /> : <BookOpen size={24} />}
              </div>
              <div>
                <span>{tr("Leseprobe", "Sample")}</span>
                <strong>{title.trim() || tr("Ohne Titel", "Untitled")}</strong>
                {author.trim() && <p>{author}</p>}
              </div>
            </div>
            <div className="edition-choices">
              <b>{tr("Kapitel", "Chapters")}</b>
              <button
                type="button"
                disabled={busy}
                onClick={() =>
                  select(
                    new Set(
                      chapters.filter((c) => c.hasContent).map((c) => c.index),
                    ),
                  )
                }
              >
                {tr("Mit Inhalt", "With content")}
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() =>
                  select(
                    new Set(
                      picked.size === chapters.length
                        ? []
                        : chapters.map((c) => c.index),
                    ),
                  )
                }
              >
                {picked.size === chapters.length
                  ? tr("Keine", "None")
                  : tr("Alle", "All")}
              </button>
            </div>
            <fieldset disabled={busy} className="edition-list">
              <legend className="sr-only">
                {tr("Kapitel auswählen", "Select chapters")}
              </legend>
              {chapters.map((c) => (
                <label key={c.index}>
                  <input
                    type="checkbox"
                    checked={picked.has(c.index)}
                    onChange={(event) => {
                      const next = new Set(picked);
                      if (event.currentTarget.checked) next.add(c.index);
                      else next.delete(c.index);
                      select(next);
                    }}
                  />
                  <span>{String(c.index + 1).padStart(2, "0")}</span>
                  <strong>{c.title || tr("Ohne Titel", "Untitled")}</strong>
                  <small>
                    {c.words
                      ? c.words.toLocaleString(locale) +
                        " " +
                        tr("Wörter", "words")
                      : c.pictures
                        ? tr("Nur Bild", "Image only")
                        : tr("Leer", "Empty")}
                  </small>
                </label>
              ))}
            </fieldset>
          </div>
          <fieldset
            className="edition-config"
            disabled={busy}
            onChange={() => message("")}
          >
            <legend className="sr-only">{tr("Ausgabe", "Output")}</legend>
            <b id="edition-format">{tr("Dateiformat", "File format")}</b>
            <div
              role="radiogroup"
              aria-labelledby="edition-format"
              className="edition-types"
            >
              {options.map(([value, name, note]) => (
                <label key={value}>
                  <input
                    type="radio"
                    name="edition-output"
                    value={value}
                    checked={format === value}
                    onChange={() => choose(value)}
                  />
                  {value === "epub" || value === "a5" ? (
                    <BookOpen size={18} />
                  ) : (
                    <FileText size={18} />
                  )}
                  <span>
                    <strong>{name}</strong>
                    <small>{note}</small>
                  </span>
                </label>
              ))}
            </div>
            <label className="edition-field">
              {tr("Titel der Leseprobe", "Sample title")}
              <input value={title} onChange={(e) => setTitle(e.target.value)} />
            </label>
            <label className="edition-field">
              {tr("Name im Buch", "Byline")}
              <input
                value={author}
                onChange={(e) => setAuthor(e.target.value)}
                placeholder={tr("Ohne Namensangabe", "No byline")}
              />
            </label>
            <div className="edition-visuals">
              {source.coverUrl && (
                <label>
                  <input
                    type="checkbox"
                    checked={cover}
                    onChange={(e) => setCover(e.target.checked)}
                  />
                  Cover
                </label>
              )}
              {chapters.some((c) => c.pictures > 0) && (
                <label>
                  <input
                    type="checkbox"
                    checked={pictures}
                    onChange={(e) => setPictures(e.target.checked)}
                  />
                  {tr("Illustrationen", "Illustrations")} ({illustrations})
                </label>
              )}
            </div>
            {(image || (pictures && !!illustrations)) && (
              <small>
                <Image size={15} aria-hidden="true" />
                {tr(
                  "Schrift in Bildern bleibt sichtbar.",
                  "Text within images will still be visible.",
                )}
              </small>
            )}
            <small>
              <LockKeyhole size={15} aria-hidden="true" />
              {tr(
                "Ohne Notizen, KI-Verlauf und Projekt-ID. Es wird nichts verschickt.",
                "No notes, AI history or project ID. Nothing is sent.",
              )}
            </small>
          </fieldset>
        </div>
        {problem && <p role="alert">{problem}</p>}
        <footer>
          <span aria-live="polite">
            <strong>
              {selection.length} {tr("von", "of")} {chapters.length}{" "}
              {tr("Kapiteln", "chapters")}
            </strong>
            <small>
              {words.toLocaleString(locale)} {tr("Wörter", "words")} ·{" "}
              {Math.ceil(words / 225)} Min.
            </small>
          </span>
          <Button
            type="button"
            onClick={() => void submit()}
            disabled={
              !title.trim() ||
              busy ||
              !selection.length ||
              (!words && (!pictures || !illustrations))
            }
          >
            {busy ? <Loader2 className="animate-spin" /> : <Download />}
            {tr(
              file.toUpperCase() + " herunterladen",
              "Download " + file.toUpperCase(),
            )}
          </Button>
        </footer>
      </DialogContent>
    </Dialog>
  );
}
