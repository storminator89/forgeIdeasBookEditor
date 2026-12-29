"use client";
import { useState, useMemo, Fragment, useRef, useEffect } from "react";
import { ChevronLeft, ChevronRight, Sparkles, TextCursorInput } from "lucide-react";
import { toast } from "sonner";
import { sentenceRhythm, type RhythmSentence } from "@/lib/sentence-rhythm";
import { useI18n } from "../locale-provider";
import MediaStudio from "../MediaStudio";
import type { EditorialSession } from "./RichTextEditor";

type Props = {
  session: EditorialSession;
  open: (from: number, to: number, prompt?: string) => void;
  bookId: string;
  title: string;
};
type Filter = "all" | "long" | "fillers" | "repeated";
function Highlight({ sentence: s }: { sentence: RhythmSentence }) {
  let offset = 0;
  const parts = s.fillers.map(({ from, to }) => {
    const before = s.text.slice(offset, from);
    offset = to;
    return (
      <Fragment key={from}>
        {before}
        <mark>{s.text.slice(from, to)}</mark>
      </Fragment>
    );
  });
  return (
    <>
      {parts}
      {s.text.slice(offset)}
    </>
  );
}

export default function RhythmReview({ session, open, bookId, title }: Props) {
  const { t, locale, intlLocale } = useI18n();
  const tr = (de: string, en: string) => t({ de, en });
  const rows = useMemo(() => sentenceRhythm(session.prose(), locale), [session, locale]);
  const [limit, changeLimit] = useState(30);
  const [filter, setFilter] = useState<Filter>("all");
  const [index, focus] = useState<number>();
  const groups = useMemo(
    () => ({
      all: rows,
      long: rows.filter((r) => r.words >= limit),
      fillers: rows.filter((r) => r.fillers.length),
      repeated: rows.filter((r) => r.repeat),
    }),
    [rows, limit],
  );
  const choices = groups[filter];
  const current =
    rows[index ?? -1] ??
    (filter === "all" ? (groups.long[0] ?? groups.fillers[0] ?? groups.repeated[0]) : undefined) ??
    choices[0] ??
    rows[0];
  const bars = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const group = bars.current;
    const picked = group?.querySelector<HTMLElement>('button[aria-pressed="true"]');
    if (!group || !picked) return;
    const box = group.getBoundingClientRect();
    const button = picked.getBoundingClientRect();
    if (button.left < box.left || button.right > box.right)
      group.scrollLeft += button.left - box.left - group.clientWidth / 2 + button.width / 2;
  }, [current]);
  if (!current)
    return (
      <div className="ed-blank">
        <h3>{tr("Noch keine Sätze", "No sentences yet")}</h3>
        <p>
          {tr(
            "Schreibe den ersten Absatz, um den Rhythmus zu prüfen.",
            "Write a paragraph to check its rhythm.",
          )}
        </p>
      </div>
    );
  const at = choices.indexOf(current);
  const prev = choices[at - 1],
    next = choices[at + 1];
  const pointer = Math.floor(current.index / 24) * 24;
  const window = rows.slice(pointer, pointer + 24);
  const peak = Math.max(10, ...window.map((row) => row.words));
  const wordCount = rows.reduce((n, r) => n + r.words, 0);
  const avg = (wordCount / rows.length).toLocaleString(intlLocale, { maximumFractionDigits: 1 });
  const label = tr("Satz", "Sentence");
  const words = tr("Wörter", "words");
  const categories = {
    all: tr("Alle Sätze", "All sentences"),
    long: tr("Lange Sätze", "Long sentences"),
    fillers: tr("Füllwörter", "Fillers"),
    repeated: tr("Gleicher Anfang", "Repeated openings"),
  };
  const repeats = current.repeat;
  const long = current.words >= limit;
  const fillers = !!current.fillers.length;
  const comment = repeats
    ? tr(
        "Drei oder mehr Sätze beginnen gleich. Ist die Wiederholung hier als Stilmittel gewollt?",
        "Three or more consecutive sentences share an opening. Is the repetition deliberate?",
      )
    : long
      ? tr(
          "Lies den Satz laut. Wo setzt du beim Lesen ab? Prüfe, ob dort ein Punkt die Szene klarer macht.",
          "Read aloud. Where do you pause? Consider a full stop there if it improves clarity.",
        )
      : fillers
        ? tr(
            "Lies den Satz ohne die markierten Wörter. Welche Nuance geht dabei verloren?",
            "Read without the highlighted words. Which nuance is lost?",
          )
        : current.words <= 5
          ? tr(
              "Ein kurzer Satz setzt einen Akzent. Achte beim Lesen auf die Wirkung der Pause.",
              "A short sentence adds emphasis. Listen for the effect of the pause.",
            )
          : tr(
              "Vergleiche das Tempo mit den Nachbarsätzen. Wo ändert sich die Stimmung?",
              "Compare the pace with the neighboring sentences. Where does the mood change?",
            );
  function choose(row: RhythmSentence) {
    if (!choices.includes(row)) setFilter("all");
    focus(row.index);
  }
  function show(muse = false) {
    if (!session.isCurrent()) {
      toast.error(
        tr(
          "Der Text hat sich geändert. Öffne das Lektorat erneut.",
          "The text changed. Reopen review.",
        ),
      );
      return;
    }
    const why =
      filter === "fillers" || fillers
        ? tr(
            "Prüfe, welche Füllwörter ohne Bedeutungsverlust entfallen können.",
            "Consider removing fillers without losing meaning.",
          )
        : repeats
          ? tr(
              "Variiere den Satzanfang, ohne die Perspektive zu wechseln.",
              "Vary the opening without changing perspective.",
            )
          : long
            ? tr(
                "Prüfe, wo ein zweiter Satz den Rhythmus verbessert.",
                "Consider splitting the sentence to improve its rhythm.",
              )
            : tr("Verbessere den Satzrhythmus im Kontext.", "Improve the rhythm in context.");
    open(
      current.from,
      current.to,
      muse
        ? why +
            " " +
            tr(
              "Bewahre Stimme, Zeitform und Fakten. Gib ausschließlich die überarbeitete Auswahl aus.",
              "Preserve voice, tense and facts. Return only the revised selection.",
            )
        : undefined,
    );
  }
  return (
    <>
      <div className="rhythm">
        <section className="rhythm-nav">
          <strong>{tr("Sätze im Kapitel", "Sentences in chapter")}</strong>
          {(Object.keys(groups) as Filter[]).map((kind) => (
            <button
              type="button"
              key={kind}
              aria-pressed={kind === filter}
              disabled={groups[kind].length === 0}
              onClick={() => {
                setFilter(kind);
                focus(groups[kind][0]?.index);
              }}
            >
              <span>{categories[kind]}</span>
              <b>{groups[kind].length.toLocaleString(intlLocale)}</b>
            </button>
          ))}
          <label>
            {tr("Lang ab", "Long from")}
            <select
              value={limit}
              onChange={(e) => {
                const value = Number(e.target.value);
                changeLimit(value);
                if (filter === "long") {
                  if (!rows.some((r) => r.words >= value)) setFilter("all");
                  focus(rows.find((r) => r.words >= value)?.index);
                }
              }}
            >
              {[15, 20, 25, 30, 35, 40, 50].map((n) => (
                <option key={n} value={n}>
                  {n} {tr("Wörtern", "words")}
                </option>
              ))}
            </select>
          </label>
          <p>
            {tr(
              "Jeder Satz zählt pro Kategorie einmal. Du entscheidest, welche Wirkung du erzielen möchtest.",
              "Counts refer to sentences. These are stylistic prompts for reflection.",
            )}
          </p>
        </section>
        <div className="rhythm-detail">
          <div>
            <h3>{tr("Satzlängen", "Sentence lengths")}</h3>
            <span>
              Ø {avg} {tr("Wörter je Satz", "words per sentence")}
            </span>
          </div>
          <div
            ref={bars}
            className="rhythm-bars"
            role="group"
            aria-label={tr("Satz zum Prüfen wählen", "Choose a sentence to review")}
          >
            {window.map((row) => {
              const tooltip = label + " " + (row.index + 1) + " · " + row.words + " " + words;
              return (
                <button
                  type="button"
                  key={row.index}
                  aria-label={tooltip}
                  title={tooltip}
                  aria-pressed={current === row}
                  onClick={() => choose(row)}
                  data-length={row.words >= limit ? "long" : row.words < 6 ? "short" : "medium"}
                >
                  <i
                    style={{
                      height: Math.max(6, (row.words / peak) * 85) + "px",
                    }}
                  />
                  <span>{row.index + 1}</span>
                </button>
              );
            })}
          </div>
          <div className="rhythm-focus" key={current.index} aria-live="polite">
            <small>
              {label} {current.index + 1} · {current.words}{" "}
              {current.words === 1 ? tr("Wort", "word") : words}
            </small>
            <blockquote>
              <Highlight sentence={current} />
            </blockquote>
            <p>{comment}</p>
          </div>
        </div>
      </div>
      <footer className="ed-foot rhythm-actions">
        <div className="ed-step">
          <button
            className="ed-icon"
            type="button"
            disabled={!prev}
            onClick={() => choose(prev)}
            aria-label={tr("Vorheriger Satz", "Previous sentence")}
          >
            <ChevronLeft size={17} />
          </button>
          <span>
            {at + 1} / {choices.length}
          </span>
          <button
            className="ed-icon"
            type="button"
            disabled={!next}
            onClick={() => choose(next)}
            aria-label={tr("Nächster Satz", "Next sentence")}
          >
            <ChevronRight size={17} />
          </button>
        </div>
        <button type="button" className="ed-btn" onClick={() => show()}>
          <TextCursorInput size={16} />
          {tr("Im Text öffnen", "Open in editor")}
        </button>
        <MediaStudio
          bookId={bookId}
          label={tr("Satz vertonen", "Narrate")}
          context={() => ({
            area: "chapter",
            initialMode: "speech",
            title: title + " · " + label + " " + (current.index + 1),
            text: current.text,
          })}
        />
        <button
          type="button"
          className="ed-btn ed-primary"
          onClick={() => show(true)}
          disabled={current.text.length > 8000}
        >
          <Sparkles size={16} />
          {tr("Mit Muse prüfen", "Review with Muse")}
        </button>
      </footer>
    </>
  );
}
