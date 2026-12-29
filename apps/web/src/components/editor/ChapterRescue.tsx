"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { BookOpen, FileDown, Loader2, RotateCw } from "lucide-react";
import { useI18n } from "../locale-provider";
import {
  isChapterDraft,
  readChapterHistory,
  type ChapterDraft,
} from "@/lib/chapter-history";
import { manuscriptText } from "@/lib/text-statistics";

type Copy = { payload: ChapterDraft; savedAt: string };
type Text = Pick<ChapterDraft, "content" | "title">;

function download(copy: Text, suffix: string) {
  const blob = new Blob(
    [copy.title, "\n\n", manuscriptText(copy.content), "\n"],
    {
      type: "text/plain;charset=utf-8",
    },
  );
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download =
    (copy.title
      .replace(/[^\p{L}\p{M}\p{N} -]/gu, "")
      .slice(0, 100)
      .trim() || "Forge") +
    "-" +
    suffix +
    ".txt";
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}

export function ChapterLoading() {
  const { t } = useI18n();
  const [delayed, delay] = useState(false);
  useEffect(() => {
    const timeout = window.setTimeout(() => delay(true), 15000);
    return () => clearTimeout(timeout);
  }, []);
  if (delayed) return <ChapterRescue delayed />;
  return (
    <p
      role="status"
      className="flex items-center justify-center gap-3 p-12 text-muted-foreground"
    >
      <Loader2 className="motion-safe:animate-spin" size={18} />
      {t({ de: "Kapitel wird geöffnet …", en: "Opening chapter …" })}
    </p>
  );
}

// Keep this view independent of the rich text editor, AI services and write APIs.
// Browser drafts are only read. Opening or downloading them never consumes them.
export default function ChapterRescue({
  delayed = false,
  missing = false,
} = {}) {
  const { t, locale } = useI18n();
  const tr = (de: string, en: string) => t({ de, en });
  const [, book, id] =
    usePathname().match(/^\/books\/([\w-]+)\/chapter\/([\w-]+)\/?$/) || [];
  const [draft, setDraft] = useState<Copy>();
  const [checkpoint, setCheckpoint] = useState<Copy>();
  const [state, report] = useState<"idle" | "loading" | "failed">("idle");
  useEffect(() => {
    if (!book || !id) return;
    let copy: Copy | undefined;
    try {
      const row = JSON.parse(
        localStorage.getItem(`forge-draft:${book}:${id}`) || "null",
      );
      if (
        isChapterDraft(row?.payload) &&
        typeof row.savedAt === "string" &&
        Number.isFinite(Date.parse(row.savedAt))
      )
        copy = row;
    } catch {
      /* Browser storage is optional. */
    }
    setDraft(copy);
    try {
      const last = readChapterHistory(book, id)[0];
      if (
        last &&
        (last.payload.content !== copy?.payload.content ||
          last.payload.title !== copy?.payload.title)
      ) {
        setCheckpoint(last);
      } else setCheckpoint(undefined);
    } catch {
      setCheckpoint(undefined);
    }
  }, [book, id]);

  async function saved() {
    report("loading");
    try {
      const result = await fetch(`/api/books/${book}/chapters/${id}`, {
        cache: "no-store",
        signal: AbortSignal.timeout(15000),
      });
      if (!result.ok) throw new Error();
      const row = await result.json();
      if (
        row.id !== id ||
        row.bookId !== book ||
        typeof row.content !== "string" ||
        typeof row.title !== "string"
      )
        throw new Error();
      download(row, tr("Gespeichert", "Saved"));
      report("idle");
    } catch {
      report("failed");
    }
  }

  return (
    <section className="chapter-rescue">
      <article aria-live="polite">
        <header>
          <BookOpen size={29} />
          <h1>
            {delayed
              ? tr(
                  "Das Öffnen dauert länger.",
                  "This chapter is taking longer to open.",
                )
              : missing
                ? tr("Kapitel nicht gefunden", "Chapter not found")
                : tr(
                    "Das Kapitel lässt sich gerade nicht öffnen.",
                    "This chapter couldn’t be opened.",
                  )}
          </h1>
          <p>
            {missing
              ? tr(
                  "Prüfe, ob das Kapitel noch im Buch vorhanden ist. Gelöschte Kapitel findest du im Versionsverlauf des Buchs.",
                  "Check whether the chapter is still in your book. You can find deleted chapters in the book’s version history.",
                )
              : tr(
                  "Du kannst es erneut versuchen oder zum Buch zurückkehren. Du musst das Kapitel nicht noch einmal anlegen.",
                  "Try again or return to your book. You don’t need to create the chapter again.",
                )}
          </p>
          <div>
            <button type="button" onClick={() => location.reload()}>
              <RotateCw size={15} />
              {tr("Neu laden", "Reload")}
            </button>
            <a href={book ? "/books/" + book : "/books"}>
              {book
                ? tr("Zurück zum Buch", "Back to book")
                : tr("Zur Bibliothek", "Library")}
            </a>
          </div>
        </header>
        {book && id && (!missing || draft || checkpoint) && (
          <section>
            <h2>{tr("Text sichern", "Save a text copy")}</h2>
            <p>
              {tr(
                "Jede TXT-Kopie enthält Titel und Text ohne Bilder oder Notizen. Beim Herunterladen bleibt dein Entwurf unverändert.",
                "Each TXT copy contains the title and text without images or notes. Downloading leaves the draft unchanged.",
              )}
            </p>
            {[draft, checkpoint].map(
              (copy, i) =>
                copy && (
                  <button
                    type="button"
                    key={i}
                    onClick={() =>
                      download(
                        copy.payload,
                        i === 0
                          ? tr("Entwurf", "Draft")
                          : tr("Textstand", "Snapshot"),
                      )
                    }
                  >
                    <FileDown size={16} />
                    <span>
                      {i === 0
                        ? tr("Entwurf auf diesem Gerät", "Draft on this device")
                        : tr(
                            "Letzter lokaler Textstand",
                            "Latest local snapshot",
                          )}
                    </span>
                    <time dateTime={copy.savedAt}>
                      {new Date(copy.savedAt).toLocaleString(locale, {
                        dateStyle: "medium",
                        timeStyle: "short",
                      })}
                    </time>
                  </button>
                ),
            )}
            {!missing && (
              <button
                type="button"
                onClick={saved}
                disabled={state === "loading"}
              >
                {state === "loading" ? (
                  <Loader2 size={16} className="motion-safe:animate-spin" />
                ) : (
                  <FileDown size={16} />
                )}
                {tr("Im Buch gespeicherte Fassung", "Copy saved in the book")}
              </button>
            )}
            {state === "failed" && (
              <p role="alert">
                {tr(
                  "Der gespeicherte Text ist gerade nicht erreichbar. Versuche es später erneut.",
                  "The saved text is currently unavailable. Try again later.",
                )}
              </p>
            )}
          </section>
        )}
      </article>
    </section>
  );
}
