"use client";
import { useEffect, useState } from "react";
import { GitCommitHorizontal, Loader2, PenLine, Sparkles } from "lucide-react";
import { useI18n } from "@/components/locale-provider";
import type { DraftOrigin } from "@/lib/draft-history";
import type { WordHistory, WordSource } from "@/lib/word-origin";

type Actor = DraftOrigin | "unassigned";
type Props = {
  url: string;
  names: Record<DraftOrigin, string>;
  visit: (source: WordSource) => void;
};
export default function ChapterTrace({ url, names, visit }: Props) {
  const { t, intlLocale } = useI18n();
  const tr = (de: string, en: string) => t({ de, en });
  const [history, setHistory] = useState<WordHistory>();
  const [problem, setProblem] = useState("");
  const [filter, setFilter] = useState<Actor>();
  const [focused, setFocused] = useState<number>();
  useEffect(() => {
    const controller = new AbortController();
    fetch(url, { signal: controller.signal, cache: "no-store" })
      .then(async (r) => {
        if (!r.ok) throw new Error(String(r.status));
        const result = await r.json();
        if (!controller.signal.aborted) setHistory(result);
      })
      .catch((e) => {
        if (!controller.signal.aborted)
          setProblem(
            e.message === "413"
              ? tr(
                  "Das Kapitel ist zu lang für die Wortzuordnung.",
                  "This chapter is too long for word attribution.",
                )
              : tr("Die Herkunft konnte nicht geladen werden.", "Could not load attribution."),
          );
      });
    return () => controller.abort();
  }, [url]);
  if (problem) return <p role="alert">{problem}</p>;
  if (!history)
    return (
      <p className="trace-progress" role="status">
        <Loader2 size={16} className="animate-spin" />
        {tr("Vergleiche Textstände …", "Comparing revisions …")}
      </p>
    );
  if (!history.parts.length)
    return <p>{tr("Diese Fassung enthält keine Wörter.", "This version has no words.")}</p>;
  const labels = { ...names, unassigned: tr("Unklar", "Unclear") };
  const sourceFor = (id: number | null) => (id === null ? undefined : history.sources[id]);
  const counts = new Map<Actor, number>();
  const totals = new Map<number, number>();
  let total = 0;
  for (const { words, source } of history.parts) {
    const actor = sourceFor(source)?.origin ?? "unassigned";
    totals.set(source ?? -1, (totals.get(source ?? -1) ?? 0) + words);
    counts.set(actor, (counts.get(actor) ?? 0) + words);
    total += words;
  }
  const versions = Object.values(history.sources)
    .filter((row) => !filter || filter === row.origin)
    .sort((a, b) => b.seq - a.seq);
  const number = new Intl.NumberFormat(intlLocale);
  const time = new Intl.DateTimeFormat(intlLocale, { dateStyle: "medium", timeStyle: "short" });
  const activity = (source: WordSource) =>
    [
      labels[source.origin],
      time.format(new Date(source.createdAt)),
      source.oid?.slice(0, 7) ?? "#" + source.seq,
    ].join(" · ");
  return (
    <section className="git-trace">
      <div className="trace-actors">
        <strong>
          {number.format(total)} {total === 1 ? tr("Wort", "word") : tr("Wörter", "words")}
        </strong>
        {Array.from(counts).map(([actor, count]) => (
          <button
            type="button"
            key={actor}
            data-actor={actor}
            aria-pressed={filter === actor}
            onClick={() => {
              setFilter(filter === actor ? undefined : actor);
              setFocused(undefined);
            }}
          >
            {actor === "ai" ? (
              <Sparkles size={14} />
            ) : actor === "manual" ? (
              <PenLine size={14} />
            ) : (
              <GitCommitHorizontal size={14} />
            )}
            {labels[actor]} <b>{number.format(count)}</b>
          </button>
        ))}
      </div>
      <p className="trace-hint">
        {tr(
          "Die Farben zeigen, wer die Wörter zuletzt eingefügt oder geändert hat. Bei Wiederholungen und Verschiebungen kann die Zuordnung abweichen.",
          "Colours indicate who last added or changed a word. Repeated or moved phrases may be attributed incorrectly.",
        )}
      </p>
      {history.limited && (
        <p className="trace-hint">
          {tr(
            "Sehr langer Verlauf. Wörter außerhalb des geprüften Abschnitts bleiben unklar.",
            "Long history. Words beyond the scanned range remain unassigned.",
          )}
        </p>
      )}
      {versions.length > 0 && (
        <details className="trace-sources">
          <summary>
            {tr("Beteiligte Stände", "Source revisions")} · {versions.length}
          </summary>
          {versions.map((row) => (
            <button
              type="button"
              key={row.seq}
              disabled={!row.oid}
              data-actor={row.origin}
              onFocus={() => setFocused(row.seq)}
              onBlur={() => setFocused(undefined)}
              onMouseEnter={() => setFocused(row.seq)}
              onMouseLeave={() => setFocused(undefined)}
              onClick={() => visit(row)}
            >
              <GitCommitHorizontal size={16} />
              <span>{activity(row)}</span>
              <b>{number.format(totals.get(row.seq)!)}</b>
            </button>
          ))}
        </details>
      )}
      <p className="trace-words">
        {history.parts.map(({ source, text }, i) => {
          const row = sourceFor(source);
          const actor = row?.origin ?? "unassigned";
          const enabled = focused !== undefined ? source === focused : !filter || filter === actor;
          return (
            <span
              key={i}
              data-actor={actor}
              data-active={enabled}
              title={row ? activity(row) : labels.unassigned}
            >
              <span className="sr-only">{labels[actor]} – </span>
              {text}
            </span>
          );
        })}
      </p>
    </section>
  );
}
