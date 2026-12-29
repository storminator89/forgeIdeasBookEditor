"use client";
import AISetup from "./AISetup";
import MediaStudio from "@/components/MediaStudio";

import { useEffect, useImperativeHandle, useRef, useState, useMemo, type Ref } from "react";
import {
  ArrowUp,
  ArrowUpRight,
  Copy,
  Feather,
  Plus,
  RefreshCw,
  Sparkles,
  Square,
  BookOpen,
} from "lucide-react";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { useI18n } from "./locale-provider";
import { toast } from "sonner";
import { readGeneration } from "@/lib/ai/events";
import { manuscriptText } from "@/lib/text-statistics";
import { textDifferences } from "@/lib/editorial-diff";
import type { Passage } from "@/lib/ai/retrieve";
import type { WritingTarget } from "./editor/RichTextEditor";

const prompts = {
  library: [
    [
      "Entwirf drei ungewöhnliche Romanideen mit je einem Dilemma und einem ersten Satz.",
      "Pitch three unusual novels, each with a dilemma and a first line.",
    ],
    [
      "Stell mir drei Fragen, um aus meiner Idee eine Geschichte zu machen.",
      "Ask three questions to turn my idea into a story.",
    ],
    [
      "Schreibe einen Auftakt, der mit einer unmöglichen Entdeckung beginnt.",
      "Write an opening built around an impossible discovery.",
    ],
  ],
  overview: [
    [
      "Was ist das stärkste Versprechen meines Buchs? Wo löse ich es noch nicht ein?",
      "What does my story promise and where does it fall short?",
    ],
    [
      "Schreibe einen Klappentext ohne Spoiler in höchstens 100 Wörtern.",
      "Write a spoiler-free blurb in 100 words or less.",
    ],
  ],
  characters: [
    [
      "Welche Figuren verfolgen unvereinbare Ziele? Nenne konkrete Konflikte.",
      "Which characters have incompatible goals? Give concrete conflicts.",
    ],
    [
      "Zeige die Stimmen meiner Hauptfiguren im selben kurzen Dialog.",
      "Show the distinct voices of my leads in one short exchange.",
    ],
  ],
  chapters: [
    [
      "Wo fehlt zwischen zwei Kapiteln eine glaubwürdige Verbindung?",
      "Which chapter transition needs a stronger bridge?",
    ],
    [
      "Skizziere das nächste Kapitel mit Ziel, Hindernis und Wendepunkt.",
      "Outline the next chapter with goal, obstacle and turning point.",
    ],
  ],
  plot: [
    [
      "Prüfe die Kausalkette. Wo hängt der Plot vom Zufall ab?",
      "Check cause and effect. Where does the plot rely on coincidence?",
    ],
    [
      "Entwirf zwei Wendungen und zeige, wo ich sie vorbereiten kann.",
      "Propose two twists and where to foreshadow them.",
    ],
  ],
  world: [
    [
      "Welche Regeln meiner Welt widersprechen sich oder brauchen Grenzen?",
      "Which rules of my world conflict or need limits?",
    ],
    [
      "Entwirf einen Schauplatz, der die Hauptfigur zu einer Entscheidung zwingt.",
      "Design a location that forces the protagonist to make a choice.",
    ],
  ],
  editor: [
    [
      "Schreibe ab der Markierung oder Cursorposition nahtlos zwei Absätze weiter.",
      "Continue for two paragraphs after the selection or cursor.",
    ],
    [
      "Prüfe die Szene auf Perspektivwechsel und Widersprüche. Belege die Stellen.",
      "Check viewpoint shifts and continuity. Quote the relevant passages.",
    ],
    [
      "Zeige, wo ich Gefühle erkläre. Gib je eine konkrete Alternative.",
      "Where am I explaining feelings? Give concrete alternatives.",
    ],
  ],
  preview: [
    [
      "Prüfe den Einstieg aus Lesersicht. Welche Fragen bleiben hängen?",
      "Review the opening as a reader. What questions linger?",
    ],
  ],
  settings: [
    [
      "Formuliere knappe Stilregeln für dieses Buch als System-Prompt.",
      "Write concise style rules for this book as a system prompt.",
    ],
  ],
} as const;

function Comparison({ original, answer }: { original: string; answer: string }) {
  const { t } = useI18n();
  const [show, setShow] = useState(false);
  const changes = show ? textDifferences(original, answer) : [];
  return (
    <details onToggle={(e) => setShow(e.currentTarget.open)}>
      <summary>{t({ de: "Mit Auswahl vergleichen", en: "Compare to selection" })}</summary>
      {show && (
        <div className="muse-diff">
          {changes.map(({ from, to, replacement }, i) => (
            <span key={i}>
              {answer.slice(changes[i - 1]?.to ?? 0, from)}
              {replacement && <del>{replacement}</del>}
              {to > from && <ins>{answer.slice(from, to)}</ins>}
            </span>
          ))}
          {answer.slice(changes.at(-1)?.to ?? 0)}
        </div>
      )}
    </details>
  );
}
type Scope = "book" | "past" | "selection";
type Research = {
  contextVersion?: string;
  sources: Passage[];
  book: Record<string, string | null>;
  excluded: number[];
};
type Turn = {
  scope: Scope;
  question: string;
  answer: string;
  sources: Passage[];
  target?: WritingTarget | null;
  used?: boolean;
};
type Props = {
  area: keyof typeof prompts;
  bookId?: string;
  chapterId?: string;
  capture?: () => WritingTarget | null;
  ref?: Ref<{ open: (question?: string) => void }>;
  onIdea?: (answer: string) => void;
  initialPrompt?: () => string;
  onDescription?: (answer: string) => void;
  onDraft?: (text: string) => void;
  onNote?: (answer: string) => void;
};
type Config = {
  updatedAt: string;
  inherited?: boolean;
  hasApiKey: boolean;
  model: string;
  apiEndpoint: string;
};
export default function Muse({
  area,
  bookId,
  chapterId,
  capture,
  ref,
  onIdea,
  onDraft,
  onNote,
  initialPrompt,
  onDescription,
}: Props) {
  const { t, locale } = useI18n();
  const tr = (de: string, en: string) => t({ de, en });
  const [visible, setVisible] = useState(false);
  const [revision, setRevision] = useState(0);
  const [modifier, setModifier] = useState(tr("Strg", "Ctrl"));
  useEffect(() => {
    setModifier(/Mac|iPhone|iPad/.test(navigator.platform) ? "⌘" : tr("Strg", "Ctrl"));
  }, [locale]);
  const [config, setConfig] = useState<Config>();
  const [failed, setFailed] = useState(false);
  const [question, setQuestion] = useState("");
  const [scope, setScope] = useState<Scope>("book");
  const useBook = scope !== "selection";
  const cursorOnly = scope === "past" && !!chapterId;
  const [target, setTarget] = useState<WritingTarget | null>();
  const [research, setResearch] = useState<Research>();
  const [checking, setChecking] = useState(false);
  const [showSources, setShowSources] = useState(false);
  const [allTurns, setTurns] = useState<Turn[]>([]);
  const turns = useMemo(() => allTurns.filter((turn) => turn.scope === scope), [scope, allTurns]);
  const [stream, setStream] = useState<string | null>(null);
  const [error, setError] = useState("");
  const abort = useRef<AbortController | null>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const log = useRef<HTMLDivElement>(null);
  const busy = stream !== null;
  const last = turns.at(-1);
  const tooLong = (target?.selection.length ?? 0) > 8000;
  const open = (preset?: string) => {
    const next = capture?.();
    if (
      next?.before !== target?.before ||
      next?.selection !== target?.selection ||
      next?.after !== target?.after
    ) {
      setResearch(undefined);
      setShowSources(false);
    }
    setTarget(next);
    if (initialPrompt && !question && !turns.length) setQuestion(initialPrompt().slice(0, 3000));
    if (preset) {
      setQuestion(preset);
      setResearch(undefined);
      setShowSources(false);
    }
    setVisible(true);
  };
  useImperativeHandle(ref, () => ({ open }));
  useEffect(() => {
    function shortcut(e: KeyboardEvent) {
      if (
        (e.metaKey || e.ctrlKey) &&
        e.key.toLowerCase() === "j" &&
        !document.querySelector('[role="dialog"], dialog[open]')
      ) {
        e.preventDefault();
        open();
      }
    }
    window.addEventListener("keydown", shortcut);
    return () => window.removeEventListener("keydown", shortcut);
  });
  useEffect(() => () => abort.current?.abort(), []);
  useEffect(() => {
    if (!visible) return;
    const control = new AbortController();
    setFailed(false);
    setConfig(undefined);
    fetch(bookId ? "/api/books/" + bookId + "/ai-settings" : "/api/settings", {
      signal: control.signal,
    })
      .then((r) => {
        if (!r.ok) throw Error();
        return r.json();
      })
      .then(({ hasApiKey, model, apiEndpoint, inherited, updatedAt }) => {
        if (!control.signal.aborted) setConfig({ hasApiKey, model, apiEndpoint, inherited, updatedAt });
      })
      .catch(() => {
        if (!control.signal.aborted) setFailed(true);
      });
    return () => control.abort();
  }, [visible, bookId, revision]);
  useEffect(() => {
    if (log.current) log.current.scrollTop = log.current.scrollHeight;
  }, [turns, visible, busy]);
  function close() {
    abort.current?.abort();
    setVisible(false);
  }
  function reset() {
    setTurns((old) => old.filter((turn) => turn.scope !== scope));
    setError("");
    setQuestion("");
    setShowSources(false);
    setResearch(undefined);
    input.current?.focus();
  }
  function payload(prompt: string) {
    return {
      area,
      locale,
      bookId,
      chapterId,
      question: prompt,
      providerVersion: config?.updatedAt,
      useBook: !!bookId && useBook,
      cursorOnly,
      contextVersion: research?.contextVersion,
      selection: target?.selection,
      before: useBook ? target?.before : undefined,
      after: useBook && !cursorOnly ? target?.after : undefined,
      history: cursorOnly
        ? []
        : turns.slice(-4).map(({ question, answer }) => ({ question, answer: answer.slice(0, 4000) })),
    };
  }
  async function inspect() {
    if (checking || busy) return;
    if (research) {
      setShowSources(!showSources);
      return;
    }
    const controller = new AbortController();
    abort.current = controller;
    setChecking(true);
    setError("");
    try {
      const response = await fetch("/api/ai/muse", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({ ...payload(question.trim() || area), preview: true }),
      });
      if (!response.ok) throw Error();
      const result = await response.json();
      if (!controller.signal.aborted) {
        setResearch({ ...result, excluded: [] });
        setShowSources(true);
        log.current?.scrollTo(0, 0);
      }
    } catch {
      if (!controller.signal.aborted)
        setError(tr("Quellen konnten nicht geladen werden.", "Could not load sources."));
    } finally {
      setChecking(false);
      abort.current = null;
    }
  }
  async function send(prompt: string) {
    if (!prompt.trim() || busy || checking || tooLong || !config?.hasApiKey) return;
    const controller = new AbortController();
    abort.current = controller;
    setError("");
    setStream("");
    setQuestion("");
    setShowSources(false);
    const draft = prompt.trim();
    try {
      const response = await fetch("/api/ai/muse", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          ...payload(draft),
          excerpts: research?.sources.filter((_, i) => !research.excluded.includes(i)),
        }),
      });
      if (response.status === 412) {
        setQuestion(prompt);
        setResearch(undefined);
        setError(
          tr(
            "Der Buchstand hat sich geändert. Prüfe die Quellen vor dem Senden erneut.",
            "Your book has changed. Check the sources again before sending.",
          ),
        );
        return;
      }
      if (response.status === 409) {
        setRevision((n) => n + 1);
        setQuestion(prompt);
        setError(
          tr(
            "Die KI-Verbindung hat sich geändert. Prüfe den Anbieter vor dem erneuten Senden.",
            "The AI connection changed. Review the provider before resending.",
          ),
        );
        return;
      }
      let sources: Passage[] = [];
      const value = await readGeneration(
        response,
        (token) => {
          if (!controller.signal.aborted) setStream((prev) => (prev ?? "") + token);
        },
        (items) => {
          sources = items;
        },
      );
      const answer = manuscriptText(value);
      if (!answer || controller.signal.aborted) throw Error();
      setResearch(undefined);
      setTurns((prev) => [...prev.slice(-11), { scope, question: draft, answer, sources, target }]);
    } catch {
      setQuestion(prompt);
      if (!controller.signal.aborted)
        setError(
          tr(
            "Keine vollständige Antwort. Prüfe Modell und Zugang oder versuche es erneut.",
            "No complete reply. Check your model and credentials or retry.",
          ),
        );
    } finally {
      if (abort.current === controller) {
        setStream(null);
        abort.current = null;
      }
    }
  }
  function apply(turn: Turn, replace: boolean) {
    if (!turn.target?.apply(turn.answer, replace)) {
      setError(
        tr(
          "Der Text hat sich geändert. Markiere ihn erneut und frage Muse noch einmal.",
          "The text changed. Select it again and ask Muse again.",
        ),
      );
      return;
    }
    setTurns((prev) => prev.map((item) => (item === turn ? { ...item, used: true } : item)));
    close();
    toast.success(tr("Übernommen · Strg/⌘ + Z zum Rückgängigmachen", "Applied · Ctrl/⌘ + Z to undo"));
  }
  const label = tr("Muse fragen", "Ask Muse");
  return (
    <>
      <button
        type="button"
        className="muse-trigger"
        onClick={() => open()}
        title={label + " (" + modifier + " + J)"}
        aria-keyshortcuts="Control+J Meta+J"
        aria-haspopup="dialog"
      >
        <Sparkles size={16} />
        <span>Muse</span>
        <kbd>{modifier} J</kbd>
      </button>
      <Dialog
        open={visible}
        onOpenChange={(v) => {
          if (!v) close();
        }}
      >
        <DialogContent className="muse-panel" initialFocus={input}>
          <header>
            <DialogTitle>
              <Sparkles size={19} /> Muse
            </DialogTitle>
            <small>
              {config?.hasApiKey ? config.model : tr("KI-Schreibpartner", "AI writing partner")}
            </small>
            <button
              type="button"
              disabled={busy || checking}
              onClick={reset}
              title={tr("Neuer Chat", "New chat")}
            >
              <Plus size={16} />
              {tr("Neu", "New")}
            </button>
          </header>
          <div className="muse-log" ref={log}>
            {showSources && research ? (
              <section className="muse-research">
                <h3>{tr("Quellen auswählen", "Select sources")}</h3>
                <p>
                  {cursorOnly
                    ? tr(
                        "Nur frühere Kapitel, der Text vor dem Cursor und deine Auswahl. Ohne Kapitelpläne, Figurenprofile und frühere Antworten.",
                        "Only earlier chapters, the text before the cursor and your selection. No outlines, character profiles or previous replies.",
                      )
                    : tr(
                        "Lokal gesucht. Die Auswahl gilt für die nächste Frage. Buchdaten und Cursorumfeld werden zusätzlich gesendet.",
                        "Searched locally. Selections apply to the next question. Book details and text around the cursor are also sent.",
                      )}
                </p>
                <details>
                  <summary>
                    {cursorOnly
                      ? tr("Vor dem Cursor und Auswahl", "Before the cursor and selection")
                      : tr("Buchdaten und Cursorumfeld", "Book details and cursor context")}
                  </summary>
                  <p>
                    {[
                      ...Object.values(research.book ?? {}),
                      target?.before,
                      target?.selection,
                      cursorOnly ? undefined : target?.after,
                    ]
                      .filter(Boolean)
                      .join("\n")}
                  </p>
                </details>
                {research.sources.map((source, i) => (
                  <div key={i}>
                    <label>
                      <input
                        type="checkbox"
                        checked={!research.excluded.includes(i)}
                        onChange={(e) => {
                          setResearch({
                            ...research,
                            excluded: e.target.checked
                              ? research.excluded.filter((n) => n !== i)
                              : [...research.excluded, i],
                          });
                        }}
                      />
                      {source.title}
                    </label>
                    <details>
                      <summary>
                        {source.text.slice(0, 85)}
                        {source.text.length > 85 ? "…" : ""}
                      </summary>
                      <p>{source.text}</p>
                    </details>
                  </div>
                ))}
                {!research.sources.length && (
                  <p>{tr("Noch keine Auszüge vorhanden.", "No excerpts available yet.")}</p>
                )}
                <div className="muse-actions">
                  <button
                    onClick={() => {
                      setShowSources(false);
                      setResearch(undefined);
                    }}
                  >
                    {tr("Automatisch auswählen", "Select automatically")}
                  </button>
                  <button className="muse-primary" onClick={() => setShowSources(false)}>
                    {tr("Auswahl verwenden", "Use selection")}
                  </button>
                </div>
              </section>
            ) : (
              <>
                {!last && !busy && (
                  <>
                    <div className="muse-welcome">
                      <Feather size={21} />
                      <h3>
                        {bookId
                          ? tr("Frag dein Buch.", "Ask your book.")
                          : tr("Was wäre, wenn …", "What if …")}
                      </h3>
                      <p>
                        {bookId
                          ? tr(
                              "Erkunde Zusammenhänge oder probiere eine neue Fassung aus.",
                              "Explore connections or try a fresh take.",
                            )
                          : tr(
                              "Von der ersten Idee zur eigenen Geschichte.",
                              "From a first idea to your own story.",
                            )}
                      </p>
                    </div>
                    {prompts[area].map((pair) => (
                      <button
                        type="button"
                        className="muse-prompt"
                        key={pair[0]}
                        onClick={() => {
                          setQuestion(pair[locale === "de" ? 0 : 1]);
                          input.current?.focus();
                        }}
                      >
                        {pair[locale === "de" ? 0 : 1]}
                        <ArrowUpRight size={16} />
                      </button>
                    ))}
                  </>
                )}
                {turns.map((turn, i) => (
                  <article key={i}>
                    <p className="muse-question">{turn.question}</p>
                    {turn.target?.selection && (
                      <Comparison original={turn.target.selection} answer={turn.answer} />
                    )}
                    <CitedAnswer key={turn.question + turn.answer.slice(0, 40)} turn={turn} />
                    <div className="muse-actions">
                      <button
                        onClick={async () => {
                          try {
                            await navigator.clipboard.writeText(turn.answer);
                            toast.success(tr("Kopiert", "Copied"));
                          } catch {
                            toast.error(tr("Bitte manuell kopieren", "Please copy manually"));
                          }
                        }}
                      >
                        <Copy size={14} />
                        {tr("Kopieren", "Copy")}
                      </button>
                      {turn === last && !busy && (
                        <>
                          <MediaStudio
                            bookId={bookId}
                            context={() => ({ area: "idea", title: turn.question, text: turn.answer })}
                          />
                          <button onClick={() => send(turn.question)}>
                            <RefreshCw size={14} />
                            {tr("Variante", "Variation")}
                          </button>
                          {onIdea && (
                            <button
                              className="muse-primary"
                              onClick={() => {
                                close();
                                onIdea(turn.answer);
                              }}
                            >
                              {tr("Im Story-Wizard öffnen", "Open in story wizard")}
                            </button>
                          )}
                          {onDescription && (
                            <button
                              className="muse-primary"
                              onClick={() => {
                                close();
                                onDescription(turn.answer);
                              }}
                            >
                              {tr("An Beschreibung anhängen", "Append to description")}
                            </button>
                          )}
                          {onDraft && (
                            <button
                              className="muse-primary"
                              onClick={() => {
                                close();
                                onDraft(turn.answer);
                              }}
                            >
                              {area === "world"
                                ? tr("Als Weltelement entwerfen", "Draft world element")
                                : area === "characters"
                                  ? tr("Als Figur entwerfen", "Draft character")
                                  : tr("Als Handlungspunkt entwerfen", "Draft plot point")}
                            </button>
                          )}
                          {onNote && (
                            <button
                              onClick={() => {
                                onNote(turn.answer);
                                close();
                              }}
                            >
                              {tr("An Notizen anhängen", "Append to notes")}
                            </button>
                          )}
                          {turn.target && !turn.used && (
                            <>
                              <button className="muse-primary" onClick={() => apply(turn, false)}>
                                {turn.target.selection
                                  ? tr("Dahinter einfügen", "Insert after")
                                  : tr("Am Cursor einfügen", "Insert at cursor")}
                              </button>
                              {turn.target.canReplace && (
                                <button className="muse-primary" onClick={() => apply(turn, true)}>
                                  {tr("Auswahl ersetzen", "Replace selection")}
                                </button>
                              )}
                            </>
                          )}
                        </>
                      )}
                    </div>
                  </article>
                ))}
                {busy && (
                  <p role="status" className="muse-answer">
                    {stream || tr("Muse schreibt …", "Muse is writing …")}
                  </p>
                )}
              </>
            )}
          </div>
          <footer>
            {(error || failed || tooLong) && (
              <p role="alert">
                {tooLong
                  ? tr("Bitte höchstens 8.000 Zeichen markieren.", "Select up to 8,000 characters.")
                  : error || tr("Einstellungen nicht verfügbar.", "Settings unavailable.")}
              </p>
            )}
            {config && !config.hasApiKey && (
              <div className="muse-setup">
                {tr("Verbinde zuerst ein KI-Modell.", "Connect an AI model first.")}{" "}
                <AISetup
                  bookId={config.inherited === false ? bookId : undefined}
                  onClose={() => setRevision((n) => n + 1)}
                />
              </div>
            )}
            {bookId && (
              <div className="muse-context">
                <select
                  aria-label={tr("Kontext für Muse", "Muse context")}
                  value={scope}
                  disabled={busy || checking}
                  onChange={(event) => {
                    setScope(event.target.value as Scope);
                    setError("");
                    setResearch(undefined);
                    setShowSources(false);
                  }}
                >
                  <option value="book">{tr("Buchkontext", "Book context")}</option>
                  {chapterId && <option value="past">{tr("Bis zum Cursor", "Up to cursor")}</option>}
                  <option value="selection">{tr("Ohne Buchkontext", "No book context")}</option>
                </select>
                {useBook && (
                  <button type="button" disabled={busy || checking || tooLong} onClick={inspect}>
                    {checking
                      ? "…"
                      : showSources
                        ? tr("Zurück", "Back")
                        : research
                          ? tr("Quellen", "Sources") +
                            " (" +
                            (research.sources.length - research.excluded.length) +
                            ")"
                          : tr("Quellen prüfen", "Check sources")}
                  </button>
                )}
                {!!target?.selection && (
                  <span>
                    {tr("Auswahl", "Selection")} · {target.selection.length}
                  </span>
                )}
              </div>
            )}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void send(question);
              }}
            >
              <textarea
                maxLength={3000}
                rows={2}
                ref={input}
                value={question}
                disabled={busy}
                onChange={(e) => setQuestion(e.target.value)}
                placeholder={
                  last && !cursorOnly
                    ? tr("Frag weiter …", "Ask a follow-up …")
                    : tr("Was möchtest du ausprobieren?", "What would you like to try?")
                }
                aria-label={label}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                    e.preventDefault();
                    void send(question);
                  }
                }}
              />
              {busy ? (
                <button type="button" aria-label="Stop" onClick={() => abort.current?.abort()}>
                  <Square size={15} />
                </button>
              ) : (
                <button
                  type="submit"
                  disabled={!question.trim() || !config?.hasApiKey || tooLong || checking}
                  aria-label={tr("Senden", "Send")}
                >
                  <ArrowUp size={19} />
                </button>
              )}
            </form>
            <small>
              {config?.hasApiKey && <>{config.apiEndpoint.split("/")[2]} · </>}
              {cursorOnly ? (
                tr(
                  "Frage, Auswahl und bisheriger Text. Ohne Buchplanung und Chatverlauf.",
                  "Question, selection and earlier text. No outlines or chat history.",
                )
              ) : (
                <>
                  {tr("Frage, Auswahl und letzte Antworten", "Question, selection and recent replies")}
                  {bookId && useBook ? tr(" + Buchauszüge", " + book excerpts") : ""}
                </>
              )}
            </small>
          </footer>
        </DialogContent>
      </Dialog>
    </>
  );
}

// Show the actual excerpt transmitted on this turn, even after the underlying
// manuscript changes. A cited source does not prove a generated claim.
function CitedAnswer({ turn }: { turn: Turn }) {
  const { t } = useI18n();
  const tr = (de: string, en: string) => t({ de, en });
  const references = useRef<HTMLDetailsElement>(null);
  function reveal(index: number) {
    const group = references.current;
    const target = group?.querySelectorAll<HTMLDetailsElement>("details")[index];
    if (!group || !target) return;
    group.open = true;
    target.open = true;
    target.querySelector("summary")?.focus({ preventScroll: true });
    target.scrollIntoView({ block: "nearest" });
  }
  return (
    <>
      <p className="muse-answer">
        {turn.answer.split(/(\[\d{1,2}\])/g).map((token, i) => {
          if (i % 2 === 0) return token;
          const index = Number(token.slice(1, -1)) - 1;
          const passage = turn.sources[index];
          return passage ? (
            <button
              key={i}
              type="button"
              className="muse-cite"
              aria-label={tr("Quelle anzeigen ", "Show source ") + token + " " + passage.title}
              title={passage.title}
              onClick={() => reveal(index)}
            >
              {token}
            </button>
          ) : (
            <span
              key={i}
              className="muse-missing"
              title={tr(
                "Keine Quelle mit dieser Nummer übermittelt",
                "No source with this number was sent",
              )}
            >
              {token}
            </span>
          );
        })}
      </p>
      {!!turn.sources.length && (
        <details ref={references}>
          <summary>
            <BookOpen size={14} />
            {tr("Mitgesendete Quellen", "Sources sent")} ({turn.sources.length})
          </summary>
          {turn.sources.map((s, index) => (
            <details key={index}>
              <summary>
                [{index + 1}] {s.title}
              </summary>
              <p>{s.text}</p>
            </details>
          ))}
        </details>
      )}
    </>
  );
}
