"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { Route } from "next";
import { ArrowRight, ArrowLeft, Check, BookOpen, Loader2, Sparkles, Square, Undo2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/components/locale-provider";
import { genres, coverEdition } from "@/lib/library";
import { BookCover } from "@/components/book-cover";
import MediaStudio from "@/components/MediaStudio";
import Muse from "@/components/Muse";
import IdeaStarter from "@/components/IdeaStarter";
import type { StudioAsset } from "@/lib/ai/media";
import OutlineEditor, { validOutline, type Outline } from "./OutlineEditor";

type Question = { question: string; type: "text" | "select"; options?: string[] };
type Props = { initialIdea?: string; model: string; onCancel: () => void };
type Step = "idea" | "questions" | "review";
type Action = "questions" | "generate" | "create";

export default function StoryWizard({ onCancel, initialIdea = "", model }: Props) {
  const { t, locale } = useI18n(),
    tr = (de: string, en: string) => t({ de, en });
  const router = useRouter();
  const [step, setStep] = useState<Step>("idea");
  const [idea, setIdea] = useState(initialIdea.slice(0, 24000));
  const [genre, setGenre] = useState("");
  const [questions, setQuestions] = useState<Question[]>([]);
  const [answers, setAnswers] = useState<string[]>([]);
  const [result, setResult] = useState<Outline>();
  const [previous, setPrevious] = useState<Outline>();
  const [cover, setCover] = useState("");
  const [pending, setPending] = useState<Action>();
  const [error, setError] = useState("");
  const request = useRef<AbortController | null>(null);
  const assetIds = useRef(new Set<string>());
  const track = (asset: StudioAsset) => assetIds.current.add(asset.id);
  const review = step === "review";
  const stages = [tr("Idee", "Idea"), tr("Rückfragen", "Questions"), tr("Konzept", "Outline")];
  const stage = step === "idea" ? 0 : step === "questions" ? 1 : 2;
  const title = review && result ? result.book.title : tr("Deine Geschichte", "Your story");
  const action = step === "idea" ? "questions" : step === "questions" ? "generate" : "create";
  const busy = !!pending;
  const allowed = step === "review" ? result && validOutline(result) : !!idea.trim();
  const back = () => {
    if (busy) return;
    if (review) setStep("questions");
    else if (step === "questions") setStep("idea");
    else if (
      !idea.trim() ||
      confirm(
        tr(
          "Konzept verlassen? Ungespeicherte Eingaben gehen verloren.",
          "Leave the outline? Unsaved edits will be lost.",
        ),
      )
    )
      onCancel();
    setError("");
  };
  useEffect(() => () => request.current?.abort(), []);
  function stop() {
    if (request.current && pending !== "create") {
      request.current.abort();
      request.current = null;
      setPending(undefined);
      setError(
        tr(
          "Abgebrochen. Bereits gesendete Anfragen können Kosten verursachen.",
          "Cancelled. Submitted requests may still be billed.",
        ),
      );
    }
  }
  async function submit() {
    if (request.current || !allowed) return;
    const control = new AbortController();
    request.current = control;
    setPending(action);
    setError("");
    try {
      const body =
        action === "create" && result
          ? {
              ...result,
              assetIds: [...assetIds.current],
              book: { ...result.book, language: locale, coverUrl: cover || undefined },
            }
          : {
              action,
              storyIdea: idea,
              genre,
              locale,
              answers:
                action === "generate"
                  ? Object.fromEntries(questions.map((q, i) => [q.question, answers[i] ?? ""]))
                  : undefined,
            };
      const response = await fetch(
        action === "create" ? "/api/books/from-outline" : "/api/ai/story-wizard",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
          signal: control.signal,
        },
      );
      if (!response.ok) throw Error();
      const data = await response.json();
      if (control.signal.aborted) return;
      if (action === "create") {
        router.push(("/books/" + data.id) as Route);
        return;
      }
      if (action === "questions") {
        setAnswers(
          data.questions.map((q: Question) => {
            const i = questions.findIndex((prev) => q.question === prev.question);
            return (i >= 0 ? answers[i] : undefined) ?? "";
          }),
        );
        setQuestions(data.questions);
        setStep("questions");
      } else {
        setPrevious(result);
        setResult(data);
        setStep("review");
      }
      window.scrollTo({ top: 0 });
    } catch {
      if (!control.signal.aborted)
        setError(
          action === "create"
            ? tr(
                "Das Buch konnte nicht gespeichert werden. Dein Konzept bleibt hier geöffnet.",
                "Could not save your book. Your outline is still available here.",
              )
            : tr(
                "Die Antwort war unvollständig oder der Dienst ist nicht erreichbar. Prüfe Modell, Guthaben und Tokenlimit.",
                "The reply was incomplete or the provider is unavailable. Check model access, quota and token limit.",
              ),
        );
    } finally {
      if (request.current === control) {
        request.current = null;
        setPending(undefined);
      }
    }
  }
  const coverContext = () => ({
    area: "cover" as const,
    title,
    text: review && result ? result.book.description : idea,
    description: [review ? result?.book.genre : genre, review ? result?.book.description : idea]
      .filter(Boolean)
      .join("\n"),
    onCreated: track,
    apply: (url: string) => {
      setCover(url);
      return true;
    },
  });
  const pendingLabel =
    pending === "create"
      ? tr("Buch wird gespeichert …", "Saving book…")
      : pending === "questions"
        ? tr("Fragen zu deiner Idee entstehen …", "Preparing questions about your idea…")
        : tr(
            "Figuren, Handlung und Kapitel werden entworfen …",
            "Drafting characters, plot and chapters…",
          );
  return (
    <div className="story-wizard">
      <button type="button" className="story-back" disabled={busy} onClick={back}>
        <ArrowLeft size={16} />
        {step === "idea" ? tr("Zurück zur Auswahl", "Back to selection") : tr("Zurück", "Back")}
      </button>
      <div
        className="story-hero"
        data-edition={coverEdition(title, review ? result?.book.genre : genre || "Fantasy")}
      >
        <p>
          <Sparkles size={16} /> {tr("Story-Wizard", "Story wizard")} · {model}
        </p>
        <h1>
          {step === "idea"
            ? tr("Erzähl mir von deiner Idee.", "Tell me about your idea.")
            : step === "questions"
              ? tr("Gib der Geschichte eine Richtung.", "Give your story direction.")
              : tr("Dein Buch nimmt Form an.", "Your book takes shape.")}
        </h1>
        <ol>
          {stages.map((label, i) => (
            <li key={label} aria-current={i === stage ? "step" : undefined} data-complete={i < stage}>
              <span>{i < stage ? <Check size={14} /> : i + 1}</span>
              {label}
            </li>
          ))}
        </ol>
      </div>
      <div className="story-workspace">
        <aside>
          <BookCover
            title={title || tr("Dein Titel", "Your title")}
            genre={review ? result?.book.genre : genre || "Fantasy"}
            coverUrl={cover || null}
            decorative
          />
          <div>
            <MediaStudio label={tr("Cover & Ton", "Cover & voice")} context={coverContext} />
            {cover && (
              <button type="button" className="story-back" onClick={() => setCover("")}>
                {tr("Cover entfernen", "Remove cover")}
              </button>
            )}
            {step === "questions" && <blockquote>{idea}</blockquote>}
            {review && result && (
              <small>
                {result.chapterOutline.length} {tr("Kapitel", "chapters")} · {result.characters.length}{" "}
                {tr("Figuren", "characters")}
              </small>
            )}
            {review && previous && (
              <button
                type="button"
                className="story-back"
                onClick={() => {
                  setResult(previous);
                  setPrevious(result);
                }}
              >
                <Undo2 size={16} />
                {tr("Andere Fassung", "Other version")}
              </button>
            )}
          </div>
        </aside>
        <section className="story-sheet">
          {busy && pending !== "create" ? (
            <div className="story-progress" role="status">
              <Loader2 className="animate-spin" size={30} />
              <h2>{pendingLabel}</h2>
              <Button type="button" variant="outline" onClick={stop}>
                <Square size={14} />
                {tr("Stoppen", "Stop")}
              </Button>
            </div>
          ) : (
            <>
              {step === "idea" && (
                <div className="story-fields">
                  <div className="story-heading">
                    <h2>{tr("Geschichtsidee", "Story idea")}</h2>
                    <Muse
                      area="library"
                      initialPrompt={() =>
                        tr(
                          "Entwickle eine Prämisse aus dieser Idee. ",
                          "Develop a premise from this idea. ",
                        ) + idea
                      }
                      onDescription={(answer) =>
                        setIdea([idea, answer].filter(Boolean).join("\n\n").slice(0, 24000))
                      }
                    />
                  </div>
                  <textarea
                    aria-label={tr("Geschichtsidee", "Story idea")}
                    value={idea}
                    rows={5}
                    maxLength={24000}
                    onChange={(e) => setIdea(e.target.value)}
                    placeholder={tr(
                      "Eine Kartografin kehrt auf ihre Heimatinsel zurück. Am nächsten Morgen erlischt das Leuchtfeuer …",
                      "A mapmaker returns to her island home. The next morning the lighthouse goes dark…",
                    )}
                  />
                  <label>
                    Genre
                    <select value={genre} onChange={(e) => setGenre(e.target.value)}>
                      <option value="">{tr("Aus der Idee ableiten", "Infer from my idea")}</option>
                      {genres.map((g) => (
                        <option key={g.de}>{t(g)}</option>
                      ))}
                      {["Thriller", "Horror", "Drama", "Mystery"].map((g) => (
                        <option key={g}>{g}</option>
                      ))}
                    </select>
                  </label>
                  <IdeaStarter
                    genre={genre}
                    onUse={(text) => setIdea([idea, text].filter(Boolean).join("\n\n").slice(0, 24000))}
                  />
                </div>
              )}
              {step === "questions" && (
                <div className="story-fields">
                  <h2>{tr("Was ist dir wichtig?", "What matters to you?")}</h2>
                  {questions.map((q, i) => {
                    const update = (answer: string) =>
                      setAnswers((prev) => prev.map((value, j) => (j === i ? answer : value)));
                    return (
                      <label key={i}>
                        {q.question}
                        {q.type === "select" && q.options?.length ? (
                          <select value={answers[i]} onChange={(e) => update(e.target.value)}>
                            <option value="">{tr("Offenlassen", "Leave open")}</option>
                            {q.options.map((option, k) => (
                              <option key={k}>{option}</option>
                            ))}
                          </select>
                        ) : (
                          <textarea
                            rows={2}
                            placeholder={tr("Deine Antwort...", "Your answer…")}
                            value={answers[i]}
                            maxLength={2000}
                            onChange={(e) => update(e.target.value)}
                          />
                        )}
                      </label>
                    );
                  })}
                  {result && (
                    <button type="button" className="story-back" onClick={() => setStep("review")}>
                      <Undo2 size={16} />
                      {tr("Zurück zum bestehenden Konzept", "Return to existing outline")}
                    </button>
                  )}
                </div>
              )}
              {review && result && (
                <fieldset disabled={busy}>
                  <OutlineEditor value={result} change={setResult} onCreated={track} />
                </fieldset>
              )}
              {error && <p role="alert">{error}</p>}
              <footer>
                <small>
                  {review
                    ? allowed
                      ? tr(
                          "Alle Einträge bleiben nach dem Speichern bearbeitbar.",
                          "Everything stays editable after saving.",
                        )
                      : tr(
                          "Gib allen Einträgen einen Titel oder Namen.",
                          "Provide a title or name for each entry.",
                        )
                    : step === "idea"
                      ? tr(
                          "Sendet Idee und Genre für Rückfragen an dein Modell. Kosten möglich.",
                          "Sends your idea and genre to the model for questions. Charges may apply.",
                        )
                      : tr(
                          "Sendet Idee, Genre und Antworten für den Entwurf an dein Modell. Kosten möglich.",
                          "Sends your idea, genre and answers to draft the outline. Charges may apply.",
                        )}
                </small>
                <Button type="button" disabled={busy || !allowed} onClick={submit}>
                  {busy ? (
                    <Loader2 className="animate-spin" />
                  ) : review ? (
                    <BookOpen size={16} />
                  ) : (
                    <ArrowRight size={16} />
                  )}
                  {busy
                    ? pendingLabel
                    : review
                      ? tr("Buch erstellen", "Create book")
                      : step === "idea"
                        ? tr("Weiter", "Next")
                        : result
                          ? tr("Neue Variante", "New version")
                          : tr("Konzept entwerfen", "Draft outline")}
                </Button>
              </footer>
            </>
          )}
        </section>
      </div>
    </div>
  );
}
