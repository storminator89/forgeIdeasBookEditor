"use client";

import type { Route } from "next";
import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowRight, Feather, Plus, Upload } from "lucide-react";
import { useI18n } from "@/components/locale-provider";
import { chapterToResume, type LibraryBook, type Visit } from "@/lib/library";
import {
  readWritingProgress,
  writingProgressEvent,
} from "@/lib/writing-progress";

function DailyGoal({ id }: { id: string }) {
  const { t, intlLocale } = useI18n();
  const [progress, setProgress] = useState(() => readWritingProgress(id));
  useEffect(() => {
    const update = () => setProgress(readWritingProgress(id));
    update();
    window.addEventListener("storage", update);
    window.addEventListener(writingProgressEvent, update);
    window.addEventListener("focus", update);
    return () => {
      window.removeEventListener("storage", update);
      window.removeEventListener(writingProgressEvent, update);
      window.removeEventListener("focus", update);
    };
  }, [id]);

  const words = Math.max(0, progress.words);
  const target = progress.dailyGoal;
  return (
    <Link
      href={`/books/${id}` as Route}
      className="daily-goal"
      title={t({
        de: "Schreibziele im Buch ansehen",
        en: "View writing goals in book",
      })}
    >
      <svg
        viewBox="0 0 40 40"
        width="38"
        height="38"
        fill="none"
        strokeWidth="3.5"
        aria-hidden="true"
      >
        <circle cx="20" cy="20" r="17" stroke="white" opacity=".23" />
        <circle
          cx="20"
          cy="20"
          r="17"
          transform="rotate(-90 20 20)"
          pathLength="100"
          stroke="currentColor"
          strokeLinecap="round"
          strokeDasharray={`${Math.min(100, (100 * words) / target)} 100`}
        />
        <path
          d="M20 11 Q21.5 18.5 28 20 Q21.5 21.5 20 29 Q18.5 21.5 12 20 Q18.5 18.5 20 11"
          fill="currentColor"
        />
      </svg>
      <span>
        {t({ de: "Tagesziel", en: "Daily goal" })}
        <strong>
          {words.toLocaleString(intlLocale)} /{" "}
          {target.toLocaleString(intlLocale)} {t({ de: "Wörter", en: "words" })}
        </strong>
      </span>
    </Link>
  );
}

export default function LibrarySpotlight({
  book,
  visit,
  muse,
}: {
  muse: React.ReactNode;
  book?: LibraryBook;
  visit?: Visit;
}) {
  const { t } = useI18n();
  const chapter = book && chapterToResume(book.chapters, visit?.id);
  const target =
    book && (chapter ? `/books/${book.id}/chapter/${chapter.id}` : `/books/${book.id}`);
  return (
    <section className="library-spotlight" aria-labelledby="spotlight-title">
      <div className="spotlight-copy">
        <div className="eyebrow">
          <Feather size={16} aria-hidden="true" />
          {visit
            ? t({ de: "Zuletzt geöffnet", en: "Last opened" })
            : book
              ? t({ de: "Aktuelles Projekt", en: "Current project" })
              : t({ de: "Dein Schreibstudio", en: "Your writing studio" })}
        </div>
        <h1 id="spotlight-title">
          {book?.title ?? t({ de: "Eine neue Geschichte.", en: "A new story." })}
        </h1>
        <p>
          {chapter ? (
            <>
              {t({ de: "Kapitel", en: "Chapter" })} {chapter.orderIndex + 1}
              {chapter.title && !/^(?:Kapitel|Chapter) \d+$/i.test(chapter.title.trim()) && (
                <>
                  <span className="spotlight-separator">·</span>
                  {chapter.title}
                </>
              )}
            </>
          ) : book ? (
            t({
              de: "Dein erstes Kapitel wartet.",
              en: "Your first chapter awaits.",
            })
          ) : (
            t({
              de: "Fang mit einer Idee an oder bring dein Manuskript mit.",
              en: "Start with an idea or bring your manuscript.",
            })
          )}
        </p>
        <div className="spotlight-actions">
          {target && book ? (
            <>
              <Link href={target as Route} className="spotlight-action">
                {chapter
                  ? t({ de: "Weiterschreiben", en: "Keep writing" })
                  : t({ de: "Buch öffnen", en: "Open book" })}
                <ArrowRight size={17} />
              </Link>
              <DailyGoal key={book.id} id={book.id} />
            </>
          ) : (
            <>
              <Link href="/books/new" className="spotlight-action">
                <Plus size={18} /> {t({ de: "Neues Buch", en: "New book" })}
              </Link>
              <Link href="/books/new?mode=import" className="spotlight-import">
                <Upload size={16} /> {t({ de: "Importieren", en: "Import" })}
              </Link>
            </>
          )}
          {muse}
        </div>
      </div>
    </section>
  );
}
