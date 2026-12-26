"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import type { Route } from "next";
import { ArrowRight, PenLine } from "lucide-react";
import { useI18n } from "@/components/locale-provider";

import { chapterToResume, readVisit, type ChapterSummary } from "@/lib/library";
export default function ContinueWriting({
  bookId,
  chapters,
}: {
  bookId: string;
  chapters: ChapterSummary[];
}) {
  const { t } = useI18n();
  const [lastId, setLastId] = useState<string | null>(null);
  useEffect(() => {
    setLastId(readVisit(bookId)?.id ?? null);
  }, [bookId]);
  const chapter = chapterToResume(chapters, lastId ?? undefined);
  if (!chapter) return null;
  return (
    <Link
      href={`/books/${bookId}/chapter/${chapter.id}` as Route}
      className="continue-writing"
    >
      <span className="continue-writing-icon">
        <PenLine size={19} />
      </span>
      <div>
        <strong>
          {t(
            { de: "Kapitel {{number}}", en: "Chapter {{number}}" },
            { number: chapter.orderIndex + 1 },
          )}{" "}
          {chapter.title &&
            !/^(?:Kapitel|Chapter) \d+$/i.test(chapter.title.trim()) &&
            `· ${chapter.title}`}
        </strong>
      </div>
      <span className="continue-writing-action">
        {t({ de: "Weiterschreiben", en: "Keep writing" })}
        <ArrowRight size={17} />
      </span>
    </Link>
  );
}
