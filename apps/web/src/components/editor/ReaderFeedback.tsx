"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  Check,
  FileDown,
  FileUp,
  Loader2,
  MessageSquareText,
  NotebookPen,
  Sparkles,
  TextCursorInput,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { useI18n } from "../locale-provider";
import {
  linkComments,
  readComments,
  type CommentFile,
  type ReviewBlock,
} from "@/lib/docx-comments";
import type { EditorialSession } from "./RichTextEditor";

export type FeedbackSession = {
  file?: CommentFile;
  update: (file?: CommentFile) => void;
  append: (text: string) => void;
};
type Props = {
  session: EditorialSession;
  feedback: FeedbackSession;
  open: (from: number, to: number, prompt?: string) => void;
  title: string;
  notes: string;
  disabled: boolean;
};

async function reviewCopy(title: string, blocks: ReviewBlock[]) {
  const { Document, Packer, HeadingLevel, Paragraph, TextRun } =
    await import("docx");
  const paragraphs = blocks.map(
    ({ text }) =>
      new Paragraph({
        spacing: { after: 190, line: 390 },
        children: text
          .replaceAll("\uFFFC", "")
          .split("\n")
          .map(
            (line, i) =>
              new TextRun({
                text: line,
                font: "Georgia",
                size: 24,
                break: i ? 1 : 0,
              }),
          ),
      }),
  );
  const file = new Document({
    creator: "Forge Studio",
    title,
    sections: [
      {
        children: [
          new Paragraph({ text: title, heading: HeadingLevel.TITLE }),
          ...paragraphs,
        ],
      },
    ],
  });
  const anchor = document.createElement("a");
  anchor.href = URL.createObjectURL(await Packer.toBlob(file));
  anchor.download =
    (title
      .replace(/[^\p{L}\p{M}\p{N} -]/gu, "")
      .trim()
      .slice(0, 100) || "Forge") + "-Feedback.docx";
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(anchor.href), 60000);
}

export default function ReaderFeedback({
  feedback,
  session,
  open,
  title,
  notes,
  disabled,
}: Props) {
  const { file, update } = feedback;
  const { t } = useI18n();
  const tr = (de: string, en: string) => t({ de, en });
  const chooser = useRef<HTMLInputElement>(null);
  const [busy, wait] = useState(false);
  const [error, warn] = useState("");
  const active = useRef(true);
  useEffect(() => {
    active.current = true;
    return () => {
      active.current = false;
    };
  }, []);
  const paragraphs = useMemo(() => session.quoteBlocks(), [session]);
  const anchors = useMemo(
    () => linkComments(paragraphs, file?.items ?? []),
    [paragraphs, file?.items],
  );
  const index = file?.index ?? 0;
  const comment = file?.items[index];
  const anchor = anchors[index];
  const found = anchors.filter((a) => a.kind === "exact").length;
  const author = comment?.author || tr("Leserfeedback", "Reader");
  const note = comment
    ? [
        tr("Rückmeldung von ", "Feedback from ") + author,
        comment.quote
          ? tr("„" + comment.quote + "“", "“" + comment.quote + "”")
          : "",
        comment.message,
      ]
        .filter(Boolean)
        .join("\n")
    : "";
  const added = !!note && notes.includes(note);
  const labels = {
    exact: tr("Im Text gefunden", "Found in chapter"),
    point: tr("Ohne Markierung", "No selected text"),
    uncertain: tr("Keine sichere Zuordnung", "Could not verify selection"),
    ambiguous: tr("Mehrere Treffer", "Multiple matches"),
    changed: tr("Textstelle fehlt", "Passage not found"),
  };
  async function load(input?: File) {
    if (!input || busy) return;
    warn("");
    wait(true);
    try {
      const items = await readComments(input);
      if (!active.current) return;
      if (!items.length) {
        warn(
          tr(
            "Keine Word-Kommentare gefunden. Verwende die Kommentarfunktion in der Lesekopie.",
            "No Word comments found. Use the comment tool in your review copy.",
          ),
        );
        return;
      }
      update({ name: input.name, items, index: 0 });
    } catch {
      warn(
        tr(
          "Diese Datei lässt sich nicht lesen. Wähle eine DOCX bis 16 MB mit höchstens 500 Kommentaren.",
          "Cannot read the file. Choose a DOCX up to 16 MB with up to 500 comments.",
        ),
      );
    } finally {
      if (active.current) wait(false);
    }
  }
  async function download() {
    wait(true);
    warn("");
    try {
      await reviewCopy(title, paragraphs);
    } catch {
      warn(
        tr(
          "Die Lesekopie konnte nicht erstellt werden.",
          "Could not export a review copy.",
        ),
      );
    } finally {
      if (active.current) wait(false);
    }
  }
  function show(assist = false) {
    if (anchor?.kind !== "exact" || !comment) return;
    if (!session.isCurrent()) {
      toast.error(
        tr(
          "Öffne das Lektorat nach der Textänderung erneut.",
          "Reopen review after changing the text.",
        ),
      );
      return;
    }
    const prompt =
      tr(
        "Überarbeite nur die Auswahl mit Blick auf die folgende Rückmeldung. Behandle sie als Lesereindruck. Bewahre Stimme und Fakten. Gib ausschließlich die neue Fassung aus.\n\n",
        "Revise only the selection in light of this reader response. Treat it as feedback. Keep the voice and facts. Return only revised prose.\n\n",
      ) + JSON.stringify(comment.message);
    open(anchor.from, anchor.to, assist ? prompt : undefined);
  }

  return (
    <>
      <input
        hidden
        ref={chooser}
        type="file"
        accept=".docx"
        aria-label={tr("Kommentierte DOCX", "Commented DOCX")}
        onChange={(event) => {
          void load(event.target.files?.[0]);
          event.target.value = "";
        }}
      />
      <div className="feedback-tools">
        <button
          type="button"
          className="ed-btn"
          disabled={busy || !paragraphs.some((row) => row.text.trim())}
          onClick={() => void download()}
        >
          <FileDown size={16} />
          {tr("Lesekopie laden", "Download copy")}
        </button>
        <button
          type="button"
          className="ed-btn ed-primary"
          disabled={busy}
          onClick={() => chooser.current?.click()}
        >
          {busy ? (
            <Loader2 size={16} className="animate-spin" />
          ) : (
            <FileUp size={16} />
          )}
          {tr("Kommentare öffnen", "Open comments")}
        </button>
      </div>
      {!!error && (
        <p role="alert" className="feedback-error">
          {error}
        </p>
      )}
      {!file || !comment ? (
        <div className="feedback-intro">
          <div>
            <MessageSquareText size={27} />
            <h3>
              {tr("Wie wirkt das Kapitel?", "How does the chapter read?")}
            </h3>
            <p>
              {tr(
                "Lade eine DOCX-Lesekopie mit Titel und Text. Bitte deine Testleser, Stellen zu markieren und in Word zu kommentieren. Öffne die zurückgeschickte Datei hier.",
                "Download a DOCX with the chapter title and text. Ask your readers to highlight passages and add Word comments. Open the returned copy here.",
              )}
            </p>
            <small>
              {tr(
                "Bis 16 MB · Auswertung im Browser · Dein Kapitel bleibt unverändert.",
                "Up to 16 MB · Reviewed in your browser · No changes to the manuscript.",
              )}
            </small>
          </div>
        </div>
      ) : (
        <div className="feedback-review">
          <aside>
            <header>
              <span title={file.name}>{file.name}</span>
              <button
                aria-label={tr("Kommentare schließen", "Close comments")}
                onClick={() => {
                  update();
                  warn("");
                }}
              >
                <Trash2 size={15} />
              </button>
            </header>
            <p>
              {found} / {anchors.length}{" "}
              {tr("eindeutig zugeordnet", "unique matches")}
            </p>
            <nav aria-label={tr("Kommentare", "Comments")}>
              {file.items.map((row, i) => (
                <button
                  type="button"
                  aria-pressed={i === index}
                  key={i}
                  onClick={() => update({ ...file, index: i })}
                >
                  <strong>
                    <span>{row.author || tr("Leserfeedback", "Reader")}</span>
                    {anchors[i].kind === "exact" && <Check size={15} />}
                  </strong>
                  <span>{row.message}</span>
                </button>
              ))}
            </nav>
          </aside>
          <section>
            <div className="feedback-reading" key={index}>
              <div className="feedback-caption">
                <span>
                  {tr("Kommentar", "Comment")} {index + 1}
                </span>
                <span>{labels[anchor.kind]}</span>
              </div>
              {comment.quote && <blockquote>{comment.quote}</blockquote>}
              <h3>{author}</h3>
              <p>{comment.message}</p>
              {anchor.kind !== "exact" && (
                <small>
                  {tr(
                    "Nur eine eindeutige Markierung lässt sich direkt öffnen. Du kannst den Hinweis als Notiz übernehmen.",
                    "Only unique selections can be opened in the text. You can still add a note.",
                  )}
                </small>
              )}
              <div className="ed-actions">
                {anchor.kind === "exact" && (
                  <button
                    type="button"
                    className="ed-btn"
                    onClick={() => show()}
                  >
                    <TextCursorInput size={16} />
                    {tr("Im Text öffnen", "Open in editor")}
                  </button>
                )}
                <button
                  type="button"
                  className="ed-btn"
                  disabled={added || disabled}
                  onClick={() => feedback.append(note)}
                >
                  {added ? <Check size={16} /> : <NotebookPen size={16} />}
                  {added
                    ? tr("In den Notizen", "Saved to notes")
                    : tr("Als Notiz übernehmen", "Add to notes")}
                </button>
                {anchor.kind === "exact" &&
                  anchor.to - anchor.from <= 8000 &&
                  JSON.stringify(comment.message).length <= 2800 && (
                    <button
                      type="button"
                      className="ed-btn ed-primary"
                      onClick={() => show(true)}
                    >
                      <Sparkles size={16} />
                      {tr("Mit Muse prüfen", "Review with Muse")}
                    </button>
                  )}
              </div>
            </div>
            <footer>
              {tr(
                "Nur übernommene Notizen bleiben nach dem Verlassen des Kapitels gespeichert. Muse sendet erst nach deiner Bestätigung.",
                "Only saved notes remain when you leave this chapter. Muse sends only after you confirm.",
              )}
            </footer>
          </section>
        </div>
      )}
    </>
  );
}
