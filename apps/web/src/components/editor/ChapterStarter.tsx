"use client";
import { useState } from "react";
import { ArrowRight, Feather, Sparkles } from "lucide-react";
import { useI18n } from "../locale-provider";

export type LeadIn = { title: string; number: number; text: string };
type Props = {
  title: string;
  previous?: LeadIn;
  edition: number;
  summary: string;
  plot: string[];
  characters: string[];
  start: () => void;
  ask: (prompt: string) => void;
};
function shorten(value: string, size: number) {
  return value.length > size
    ? value
        .slice(0, size)
        .replace(/[\uD800-\uDBFF]$/, "")
        .trim() + "…"
    : value;
}

export default function ChapterStarter({
  title,
  previous,
  edition,
  summary,
  plot,
  characters,
  start,
  ask,
}: Props) {
  const { t } = useI18n();
  const tr = (de: string, en: string) => t({ de, en });
  const ideas = [
    tr(
      "Etwas Vertrautes fehlt. Woran merkt die erste Figur, dass heute etwas anders ist?",
      "Something familiar is missing. How does the first character notice that today is different?",
    ),
    tr(
      "Beginne mit einer Antwort. Lass die Frage erst im Lauf der Szene erkennbar werden.",
      "Open with an answer. Reveal the question gradually over the course of the scene.",
    ),
    tr(
      "Zwei Menschen wollen den gleichen Gegenstand. Wer tut so, als sei er wertlos?",
      "Two people want the same object. Who pretends it is worthless?",
    ),
    tr(
      "Beschreibe einen Ort nur durch seine Geräusche. Welches davon verstummt zuerst?",
      "Describe a place through its sounds. Which one falls silent first?",
    ),
    tr(
      "Jemand hat genau eine Minute, um eine Spur zu verwischen. Was bleibt zurück?",
      "Someone has one minute to cover their tracks. What do they leave behind?",
    ),
  ];
  const [index, setIndex] = useState(0);
  const plan = [
    summary.trim(),
    plot.length > 0 && tr("Handlung · ", "Plot · ") + plot.join(", "),
    characters.length > 0 &&
      tr("Figuren · ", "Cast · ") + characters.join(", "),
  ]
    .filter(Boolean)
    .join("\n");
  type Source = "earlier" | "plan" | "idea";
  const [source, choose] = useState<Source>(
    plan ? "plan" : previous ? "earlier" : "idea",
  );
  const current =
    source === "plan" && !plan ? (previous ? "earlier" : "idea") : source;
  const label =
    current === "earlier" && previous
      ? tr("Kapitel ", "Chapter ") +
        previous.number +
        " · " +
        shorten(previous.title, 130)
      : current === "plan"
        ? tr("Für diese Szene", "For this scene")
        : tr("Ein erster Gedanke", "A first thought");
  const line =
    current === "earlier" && previous
      ? previous.text
      : current === "plan"
        ? shorten(plan, 410)
        : ideas[index];
  const prompt = [
    tr(
      "Schreibe einen möglichen ersten Absatz für das Kapitel „",
      "Write one possible opening paragraph for the chapter “",
    ) +
      shorten(title, 240) +
      tr(
        "“. Bleibe bei Perspektive und Ton des Manuskripts. Gib nur den Absatz aus.",
        "”. Keep the manuscript’s point of view and tone. Return only the paragraph.",
      ),
    current === "earlier"
      ? tr(
          "Schließe an diese letzten Zeilen an, ohne sie zu wiederholen.",
          "Continue from these closing lines without repeating them.",
        )
      : label,
    line,
  ].join("\n\n");
  return (
    <aside
      className="chapter-starter"
      data-edition={edition}
      aria-label={tr("Einstieg ins Kapitel", "Start the chapter")}
    >
      <div className="starter-top">
        <Feather aria-hidden="true" size={17} />
        {previous && (
          <button
            type="button"
            aria-pressed={current === "earlier"}
            onClick={() => choose("earlier")}
          >
            {tr("Zuvor", "Previously")}
          </button>
        )}
        {plan && (
          <button
            type="button"
            aria-pressed={current === "plan"}
            onClick={() => choose("plan")}
          >
            {tr("Planung", "Plan")}
          </button>
        )}
        {previous || plan ? (
          <button
            type="button"
            aria-pressed={current === "idea"}
            onClick={() => choose("idea")}
          >
            {tr("Impuls", "Idea")}
          </button>
        ) : (
          <strong>{tr("Schreibimpuls", "Writing prompt")}</strong>
        )}
      </div>
      <section aria-live="polite">
        <h2>{label}</h2>
        <p>{line}</p>
        {current === "idea" && (
          <button
            type="button"
            className="starter-next"
            onClick={() => setIndex((index + 1) % ideas.length)}
          >
            {tr("Anderer Impuls", "Another idea")} <ArrowRight size={14} />
          </button>
        )}
      </section>
      <footer>
        <button type="button" onClick={start}>
          {tr("Selbst schreiben", "Start writing")}
        </button>
        <button type="button" onClick={() => ask(prompt)}>
          <Sparkles size={15} />
          {tr("Einstieg mit Muse", "Start with Muse")}
        </button>
      </footer>
    </aside>
  );
}
