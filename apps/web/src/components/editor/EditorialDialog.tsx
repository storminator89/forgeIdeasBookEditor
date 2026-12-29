"use client";

import ReaderFeedback, { type FeedbackSession } from "./ReaderFeedback";
import { useEffect, useMemo, useRef, useState } from "react";
import type { JSONContent as Node } from "@tiptap/react";
import {
  ArrowDown,
  ArrowUp,
  BookOpenCheck,
  Check,
  CheckCheck,
  Clock3,
  GitCompare,
  MessageSquareText,
  ChartNoAxesColumn,
  PenLine,
  RotateCcw,
  ShieldCheck,
  SpellCheck,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { useI18n } from "@/components/locale-provider";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  checkpointChapter,
  readChapterHistory,
  type ChapterDraft,
} from "@/lib/chapter-history";
import {
  applyDecisions,
  changeIndex,
  compareDocuments,
  suggestions,
  withSpacing,
  type Change,
  type Decision,
} from "@/lib/editorial-review";
import RhythmReview from "./RhythmReview";
import type { EditorialSession } from "./RichTextEditor";

type Props = {
  bookId: string;
  chapterId: string;
  payload: ChapterDraft;
  session: EditorialSession;
  feedback: FeedbackSession;
  initialSource?: string;
  onSelectSentence: (from: number, to: number, prompt?: string) => void;
  disabled: boolean;
  onClose: () => void;
};

type Translate = ReturnType<typeof useI18n>["t"];

function titleFor(change: Change, t: Translate) {
  if (change.kind === "text") {
    if (change.rule) return t(change.rule.title);
    if (change.from === change.to)
      return t({ de: "Text ergänzen", en: "Insert text" });
    if (!change.replacement)
      return t({ de: "Text entfernen", en: "Remove text" });
    return t({ de: "Formulierung", en: "Wording" });
  }
  if (!change.earlier) return t({ de: "Block entfernen", en: "Remove block" });
  if (!change.current) return t({ de: "Block einfügen", en: "Insert block" });
  return t({ de: "Inhalt oder Format", en: "Content or formatting" });
}

// Preview only text and labels. Do not mount images or HTML from local snapshots.
function blockText(node: Node | undefined, t: Translate): string {
  if (!node) return t({ de: "Kein Block", en: "No block" });
  if (node.type === "image") {
    const src = String(node.attrs?.src ?? "");
    const name = src.startsWith("data:")
      ? t({ de: "Eingebettet", en: "Embedded" })
      : src.split("/").pop()?.split("?")[0];
    return (
      t({ de: "Bild", en: "Image" }) + ": " + (node.attrs?.alt || name || "—")
    );
  }
  if (node.type === "horizontalRule")
    return t({ de: "Trennlinie", en: "Divider" });
  if (node.type === "hardBreak") return "\n";
  if (node.text) return node.text;
  const inline = node.type === "paragraph" || node.type === "heading";
  const content = node.content
    ?.map((child) => blockText(child, t))
    .join(inline ? "" : "\n");
  return content || t({ de: "Leerer Absatz", en: "Empty paragraph" });
}

function BlockPreview({ node }: { node?: Node }) {
  const { t } = useI18n();
  const formats = new Set<string>();
  const describe = (child: Node) => {
    if (child.type === "heading")
      formats.add(
        t({ de: "Überschrift", en: "Heading" }) + " " + child.attrs?.level,
      );
    if (child.type === "blockquote")
      formats.add(t({ de: "Zitat", en: "Quote" }));
    if (child.type === "bulletList" || child.type === "orderedList")
      formats.add(t({ de: "Liste", en: "List" }));
    for (const mark of child.marks ?? []) {
      const names: Record<string, string> = {
        bold: "Fett",
        italic: "Kursiv",
        strike: "Durchgestrichen",
        underline: "Unterstrichen",
        highlight: "Hervorgehoben",
      };
      formats.add(
        mark.type === "link"
          ? "Link: " + String(mark.attrs?.href ?? "")
          : t({ de: names[mark.type] ?? mark.type, en: mark.type }),
      );
    }
    child.content?.forEach(describe);
  };
  if (node) describe(node);
  return (
    <>
      {!!formats.size && <small>{[...formats].join(" · ")}</small>}
      {blockText(node, t)}
    </>
  );
}

function Excerpt({
  change,
  proposed,
  custom,
}: {
  change: Change;
  proposed: boolean;
  custom?: string;
}) {
  if (change.kind === "block")
    return <BlockPreview node={proposed ? change.earlier : change.current} />;
  const { source, from, to, replacement } = change;
  const start = Math.max(0, from - 150);
  const end = Math.min(source.length, to + 150);
  const value = proposed ? (custom ?? replacement) : source.slice(from, to);
  const Mark = proposed ? "ins" : "del";
  return (
    <>
      {start > 0 && "…"}
      {source.slice(start, from)}
      <Mark>
        {value === "" ? (
          <span className="review-gap" aria-hidden="true" />
        ) : /^ +$/.test(value) ? (
          "·".repeat(value.length)
        ) : (
          value
        )}
      </Mark>
      {source.slice(to, end)}
      {end < source.length && "…"}
    </>
  );
}

function snippet(change: Change, t: Translate) {
  if (change.kind === "block")
    return blockText(change.current ?? change.earlier, t).slice(0, 96);
  const start = Math.max(0, change.from - 20);
  return (start ? "…" : "") + change.source.slice(start, change.to + 28);
}

const batch = 40;

export default function EditorialDialog({
  bookId,
  chapterId,
  payload,
  disabled,
  session,
  initialSource,
  onSelectSentence,
  feedback,
  onClose,
}: Props) {
  const { t, intlLocale } = useI18n();
  const [history] = useState(() => {
    try {
      return readChapterHistory(bookId, chapterId);
    } catch {
      return null;
    }
  });
  const snapshots = history ?? [];
  const [mode, setMode] = useState<"check" | "rhythm" | "compare" | "feedback">(
    initialSource ? "compare" : "check",
  );
  const [sourceId, setSourceId] = useState(
    initialSource ??
      snapshots.find((s) => s.payload.content !== payload.content)?.id ??
      snapshots[0]?.id ??
      "",
  );
  const [targetId, setTargetId] = useState("");
  const [index, setIndex] = useState(0);
  const [decisions, setDecisions] = useState(new Map<number, Decision>());
  const [draft, setDraft] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const compare = mode === "compare";
  const rhythm = mode === "rhythm";
  const reader = mode === "feedback";
  const readOnly = compare && !!targetId;
  const source = snapshots.find((s) => s.id === sourceId);
  const target = snapshots.find((s) => s.id === targetId);
  const result = useMemo(() => {
    try {
      if (rhythm || reader) return [];
      if (!compare) return suggestions(session.manuscript);
      if (!source) return [];
      return compareDocuments(
        session.parse(source.payload.content),
        target ? session.parse(target.payload.content) : session.manuscript,
      );
    } catch {
      return null;
    }
  }, [session, compare, source, target, rhythm, reader]);
  const changes = result ?? [];
  const change = changes[index];
  const decision = decisions.get(index);
  const replacement =
    draft !== null && change?.kind === "text"
      ? withSpacing(change, draft)
      : decision?.custom;
  const currentItem = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    currentItem.current?.scrollIntoView({ block: "nearest" });
  }, [index, mode, sourceId, targetId]);
  const count = changes.length;
  const accepted = Array.from(decisions.values()).filter(
    (d) => d.accepted,
  ).length;
  const pageStart = Math.floor(index / batch) * batch;
  const date = (timestamp: string) =>
    new Date(timestamp).toLocaleString(intlLocale, {
      day: "2-digit",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
  const [pending, setPending] = useState<{ run: () => void } | null>(null);
  const cancel = t({ de: "Abbrechen", en: "Cancel" });
  const guard = (run: () => void) => {
    if (accepted || draft !== null) setPending({ run });
    else run();
  };
  const reset = (run: () => void) =>
    guard(() => {
      setIndex(0);
      setDraft(null);
      setError("");
      setDecisions(new Map());
      run();
    });
  const choose = (next: number) => {
    if (draft !== null || next < 0 || next >= count) return;
    setIndex(next);
  };
  const decide = (accept: boolean, custom?: string) => {
    const next = new Map(decisions);
    next.set(index, { accepted: accept, custom });
    setDecisions(next);
    setDraft(null);
    const open = changes.findIndex((_, i) => i > index && !next.has(i));
    const remaining =
      open === -1 ? changes.findIndex((_, i) => !next.has(i)) : open;
    if (remaining >= 0) setIndex(remaining);
  };
  const backup = () => {
    if (!checkpointChapter(bookId, chapterId, payload)) {
      setError(
        t({
          de: "Lokale Sicherung fehlgeschlagen. Prüfe den freien Browserspeicher. Dein Manuskript wurde nicht verändert.",
          en: "Local backup failed. Check your browser storage. The manuscript was not changed.",
        }),
      );
      return false;
    }
    return true;
  };
  const apply = () => {
    if (!accepted || disabled || readOnly || draft !== null) return;
    try {
      if (!session.isCurrent()) {
        setError(
          t({
            de: "Der Kapiteltext hat sich geändert. Öffne das Lektorat erneut.",
            en: "The chapter changed. Reopen review to continue.",
          }),
        );
        return;
      }
      const next = applyDecisions(session.manuscript, changes, decisions);
      if (!backup()) return;
      if (!session.apply(next)) throw new Error("Document changed");
      onClose();
      toast.success(
        t({
          de: "Auswahl übernommen. Der vorherige Textstand ist lokal gesichert.",
          en: "Selection applied. The previous draft was saved locally.",
        }),
      );
    } catch {
      setError(
        t({
          de: "Änderungen konnten nicht übernommen werden. Öffne das Lektorat erneut.",
          en: "Could not apply the changes. Reopen review to continue.",
        }),
      );
    }
  };
  const close = () => guard(onClose);
  const previous = t({ de: "Vorherige Stelle", en: "Previous change" });
  const next = t({ de: "Nächste Stelle", en: "Next change" });
  const checkLabel = t({ de: "Textprüfung", en: "Proofread" });
  const compareLabel = t({ de: "Versionsvergleich", en: "Compare versions" });
  const local = t({ de: "Auf diesem Gerät", en: "On this device" });
  const options = snapshots.map((s, i) => (
    <option value={s.id} key={s.id}>
      #{snapshots.length - i} · {date(s.savedAt)} ·{" "}
      {s.kind === "manual"
        ? t({ de: "Manuell", en: "Manual" })
        : t({ de: "Automatisch", en: "Automatic" })}
    </option>
  ));

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) {
          if (pending) setPending(null);
          else close();
        }
      }}
    >
      <DialogContent className="editorial" showCloseButton={false}>
        <header className="ed-head">
          <div className="ed-symbol">
            <BookOpenCheck size={23} />
          </div>
          <div>
            <DialogTitle>{t({ de: "Lektorat", en: "Review" })}</DialogTitle>
            <DialogDescription>
              {payload.title ||
                t({ de: "Unbenanntes Kapitel", en: "Untitled chapter" })}
            </DialogDescription>
          </div>
          <span>
            <ShieldCheck size={15} />
            {local}
          </span>
          <button
            type="button"
            className="ed-icon"
            onClick={() => (pending ? setPending(null) : close())}
            aria-label={t({ de: "Lektorat schließen", en: "Close review" })}
          >
            <X size={19} />
          </button>
        </header>
        {pending ? (
          <div className="ed-blank" role="alert">
            <h3>
              {t({ de: "Auswahl verwerfen?", en: "Discard your selection?" })}
            </h3>
            <p>
              {t({
                de: "Die vorgemerkten Änderungen wurden noch nicht ins Kapitel übernommen.",
                en: "Your selected changes have not been applied to the chapter yet.",
              })}
            </p>
            <div className="ed-actions">
              <button
                autoFocus
                className="ed-btn"
                onClick={() => setPending(null)}
              >
                {t({ de: "Weiter prüfen", en: "Keep reviewing" })}
              </button>
              <button
                className="ed-btn ed-primary"
                onClick={() => {
                  setPending(null);
                  pending.run();
                }}
              >
                {t({ de: "Auswahl verwerfen", en: "Discard selection" })}
              </button>
            </div>
          </div>
        ) : (
          <>
            <div className="ed-bar">
              <div
                className="ed-tabs"
                role="group"
                aria-label={t({ de: "Ansicht im Lektorat", en: "Review mode" })}
              >
                <button
                  aria-pressed={mode === "check"}
                  onClick={() =>
                    mode !== "check" && reset(() => setMode("check"))
                  }
                >
                  <SpellCheck size={16} />
                  {checkLabel}
                </button>
                <button
                  aria-pressed={rhythm}
                  onClick={() => !rhythm && reset(() => setMode("rhythm"))}
                >
                  <ChartNoAxesColumn size={16} />
                  {t({ de: "Rhythmus", en: "Rhythm" })}
                </button>
                <button
                  aria-pressed={compare}
                  onClick={() => !compare && reset(() => setMode("compare"))}
                >
                  <GitCompare size={16} />
                  {compareLabel}
                </button>
                <button
                  aria-pressed={reader}
                  onClick={() => !reader && reset(() => setMode("feedback"))}
                >
                  <MessageSquareText size={16} />
                  Feedback
                </button>
              </div>
              {compare && snapshots.length > 0 ? (
                <div className="ed-sources">
                  <label>
                    {t({ de: "Referenz", en: "Reference" })}
                    <select
                      aria-label={t({ de: "Referenz", en: "Reference" })}
                      value={sourceId}
                      onChange={(event) => {
                        const id = event.target.value;
                        reset(() => setSourceId(id));
                      }}
                    >
                      {options}
                    </select>
                  </label>
                  <label>
                    {t({ de: "Vergleichen mit", en: "Compare with" })}
                    <select
                      aria-label={t({
                        de: "Vergleichen mit",
                        en: "Compare with",
                      })}
                      value={targetId}
                      onChange={(event) => {
                        const id = event.target.value;
                        reset(() => setTargetId(id));
                      }}
                    >
                      <option value="">
                        {t({ de: "Aktueller Entwurf", en: "Current draft" })}
                      </option>
                      {options}
                    </select>
                  </label>
                </div>
              ) : reader ? (
                <span className="ed-info">
                  {t({ de: "Kommentare aus Word · DOCX", en: "Word comments · DOCX" })}
                </span>
              ) : rhythm ? (
                <span className="ed-info">
                  {t({
                    de: "Satzlänge, Füllwörter und Satzanfänge",
                    en: "Sentence length, fillers and openings",
                  })}
                </span>
              ) : (
                !compare && (
                  <span className="ed-info">
                    {t({
                      de: "Wortwiederholungen, Abstände und Satzzeichen",
                      en: "Repeated words, spacing and punctuation",
                    })}
                  </span>
                )
              )}
            </div>
            {reader ? (
              <ReaderFeedback
                title={payload.title}
                notes={payload.notes}
                session={session}
                feedback={feedback}
                open={onSelectSentence}
                disabled={disabled}
              />
            ) : rhythm ? (
              <RhythmReview
                bookId={bookId}
                title={payload.title}
                session={session}
                open={onSelectSentence}
              />
            ) : (
              <>
                {!result || (compare && !history) ? (
                  <div role="alert" className="ed-blank">
                    <h3>
                      {t({
                        de: "Textstand nicht lesbar",
                        en: "Cannot read snapshot",
                      })}
                    </h3>
                    <p>
                      {t({
                        de: "Prüfe den lokalen Speicher oder wähle einen anderen Textstand.",
                        en: "Check local storage or choose another snapshot.",
                      })}
                    </p>
                  </div>
                ) : compare && !source ? (
                  <div className="ed-blank">
                    <Clock3 size={33} />
                    <h3>
                      {saved
                        ? t({
                            de: "Erster Textstand gesichert",
                            en: "First snapshot saved",
                          })
                        : t({
                            de: "Noch kein Vergleich möglich",
                            en: "No snapshot to compare yet",
                          })}
                    </h3>
                    <p>
                      {t({
                        de: "Sichere eine Fassung, bearbeite dein Kapitel und öffne dann den Vergleich erneut.",
                        en: "Save a snapshot, edit your chapter and return here to compare.",
                      })}
                    </p>
                    {!saved && (
                      <button
                        className="ed-btn ed-primary"
                        disabled={disabled}
                        onClick={() => {
                          if (backup()) {
                            setError("");
                            setSaved(true);
                          }
                        }}
                      >
                        {t({ de: "Textstand sichern", en: "Save snapshot" })}
                      </button>
                    )}
                  </div>
                ) : !change ? (
                  <div className="ed-blank">
                    <CheckCheck size={36} />
                    <h3>
                      {compare
                        ? t({
                            de: "Keine Unterschiede im Kapiteltext",
                            en: "No differences in chapter content",
                          })
                        : t({
                            de: "Keine Auffälligkeiten gefunden",
                            en: "No suggestions found",
                          })}
                    </h3>
                    <p>
                      {compare
                        ? t({
                            de: "Titel, Status und Notizen sind vom Vergleich ausgenommen.",
                            en: "Title, status and notes are excluded from comparison.",
                          })
                        : t({
                            de: "Die lokale Prüfung erkennt ausgewählte Schreibmuster. Sie ersetzt keine vollständige Rechtschreibprüfung.",
                            en: "Local checks cover selected writing patterns, not full spellchecking.",
                          })}
                    </p>
                  </div>
                ) : (
                  <div className="ed-body">
                    <aside
                      className="ed-list"
                      aria-label={t({ de: "Fundstellen", en: "Findings" })}
                    >
                      <div className="ed-list-title">
                        {compare
                          ? t({ de: "Unterschiede", en: "Differences" })
                          : t({ de: "Vorschläge", en: "Suggestions" })}{" "}
                        <span>{count}</span>
                      </div>
                      <div className="ed-items" key={pageStart}>
                        {changes
                          .slice(pageStart, pageStart + batch)
                          .map((item, i) => {
                            const cursor = pageStart + i;
                            const answer = decisions.get(cursor);
                            return (
                              <button
                                key={cursor}
                                ref={cursor === index ? currentItem : null}
                                aria-current={
                                  cursor === index ? "true" : undefined
                                }
                                disabled={draft !== null}
                                onClick={() => choose(cursor)}
                              >
                                <span>
                                  {String(cursor + 1).padStart(2, "0")}
                                </span>
                                <div>
                                  <strong>{titleFor(item, t)}</strong>
                                  <small>{snippet(item, t)}</small>
                                </div>
                                {answer &&
                                  (answer.accepted ? (
                                    <Check
                                      size={17}
                                      aria-label={t({
                                        de: "Vorgemerkt",
                                        en: "Selected",
                                      })}
                                    />
                                  ) : (
                                    <X
                                      size={15}
                                      aria-label={t({
                                        de: "Verworfen",
                                        en: "Skipped",
                                      })}
                                    />
                                  ))}
                              </button>
                            );
                          })}
                      </div>
                      {count > batch && (
                        <div className="ed-pages">
                          <button
                            disabled={!pageStart || draft !== null}
                            onClick={() => choose(pageStart - batch)}
                          >
                            ← {t({ de: "Zurück", en: "Back" })}
                          </button>
                          {pageStart + 1}–{Math.min(count, pageStart + batch)}
                          <button
                            disabled={
                              pageStart + batch >= count || draft !== null
                            }
                            onClick={() => choose(pageStart + batch)}
                          >
                            {t({ de: "Weiter", en: "More" })} →
                          </button>
                        </div>
                      )}
                    </aside>
                    <div className="ed-stage">
                      <div className="ed-location">
                        <span className="eyebrow">
                          {t({ de: "Abschnitt", en: "Section" })}{" "}
                          {changeIndex(change) + 1}
                        </span>
                        <div className="ed-step">
                          <span aria-live="polite">
                            {index + 1} / {count}
                          </span>
                          <button
                            className="ed-icon"
                            aria-label={previous}
                            disabled={index === 0 || draft !== null}
                            onClick={() => choose(index - 1)}
                          >
                            <ArrowUp size={16} />
                          </button>
                          <button
                            className="ed-icon"
                            aria-label={next}
                            disabled={index === count - 1 || draft !== null}
                            onClick={() => choose(index + 1)}
                          >
                            <ArrowDown size={16} />
                          </button>
                        </div>
                      </div>
                      <div className="ed-scroll" key={index}>
                        <h3>{titleFor(change, t)}</h3>
                        <p className="ed-explain">
                          {readOnly
                            ? t({
                                de: "Nur Ansicht. Wähle den aktuellen Entwurf als Vergleichsziel, um Änderungen zu übernehmen.",
                                en: "Read only. Compare against the current draft to apply changes.",
                              })
                            : change.kind === "text" && change.rule
                              ? t(change.rule.reason)
                              : t({
                                  de: "Übernimm diese Stelle aus der Referenz oder behalte deinen Entwurf.",
                                  en: "Use this passage from the reference or keep your draft.",
                                })}
                        </p>
                        <div className="ed-pair">
                          <section>
                            <h4>
                              {readOnly
                                ? t({
                                    de: "Vergleichsstand",
                                    en: "Comparison snapshot",
                                  })
                                : t({
                                    de: "Aktueller Entwurf",
                                    en: "Current draft",
                                  })}
                            </h4>
                            <p>
                              <Excerpt change={change} proposed={false} />
                            </p>
                          </section>
                          <section>
                            <h4>
                              {draft !== null || decision?.custom !== undefined
                                ? t({
                                    de: "Eigene Fassung",
                                    en: "Your wording",
                                  })
                                : compare
                                  ? t({ de: "Referenz", en: "Reference" })
                                  : t({ de: "Vorschlag", en: "Suggestion" })}
                            </h4>
                            <p>
                              <Excerpt
                                change={change}
                                proposed
                                custom={replacement}
                              />
                            </p>
                          </section>
                        </div>
                        {draft !== null && (
                          <label className="ed-edit">
                            {t({
                              de: "Ersatz für die markierte Stelle",
                              en: "Replacement for the highlighted text",
                            })}
                            <input
                              autoFocus
                              value={draft}
                              maxLength={10000}
                              onChange={(event) => setDraft(event.target.value)}
                            />
                          </label>
                        )}
                        {!readOnly && (
                          <div className="ed-actions">
                            {draft !== null ? (
                              <>
                                <button
                                  className="ed-btn ed-primary"
                                  onClick={() => decide(true, replacement)}
                                >
                                  <Check size={16} />
                                  {t({
                                    de: "Fassung vormerken",
                                    en: "Select wording",
                                  })}
                                </button>
                                <button
                                  className="ed-btn"
                                  onClick={() => setDraft(null)}
                                >
                                  {cancel}
                                </button>
                              </>
                            ) : (
                              <>
                                <button
                                  className="ed-btn ed-primary"
                                  aria-pressed={decision?.accepted ?? false}
                                  onClick={() => decide(true, decision?.custom)}
                                >
                                  <Check size={16} />
                                  {decision?.accepted
                                    ? t({ de: "Vorgemerkt", en: "Selected" })
                                    : t({ de: "Vormerken", en: "Select" })}
                                </button>
                                <button
                                  className="ed-btn"
                                  aria-pressed={decision?.accepted === false}
                                  onClick={() => decide(false)}
                                >
                                  <X size={15} />
                                  {compare
                                    ? t({
                                        de: "Entwurf behalten",
                                        en: "Keep draft",
                                      })
                                    : t({ de: "Verwerfen", en: "Dismiss" })}
                                </button>
                                {change.kind === "text" && (
                                  <button
                                    className="ed-btn ed-soft"
                                    onClick={() =>
                                      setDraft(
                                        decision?.custom ?? change.replacement,
                                      )
                                    }
                                  >
                                    <PenLine size={15} />
                                    {t({ de: "Anpassen", en: "Customize" })}
                                  </button>
                                )}
                              </>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                )}
                {error && (
                  <p className="ed-error" role="alert">
                    {error}
                  </p>
                )}
                <footer className="ed-foot">
                  <div className="ed-progress" role="status">
                    {readOnly ? (
                      <>
                        <Clock3 size={15} />
                        {t({ de: "Nur Ansicht", en: "Read only" })}
                      </>
                    ) : disabled ? (
                      t({
                        de: "Speichern, Generierung oder Wiederherstellung noch offen.",
                        en: "Saving, generation or recovery is still pending.",
                      })
                    ) : (
                      <>
                        <span>
                          {t(
                            { de: "{{n}} vorgemerkt", en: "{{n}} selected" },
                            { n: accepted },
                          )}
                        </span>
                        {count > 0 && (
                          <span>
                            {t(
                              { de: "{{n}} offen", en: "{{n}} left" },
                              { n: count - decisions.size },
                            )}
                          </span>
                        )}
                      </>
                    )}
                  </div>
                  {!readOnly && count > 0 && (
                    <>
                      <button
                        type="button"
                        className="ed-icon"
                        disabled={!decisions.size || draft !== null}
                        title={t({
                          de: "Auswahl zurücksetzen",
                          en: "Reset choices",
                        })}
                        aria-label={t({
                          de: "Auswahl zurücksetzen",
                          en: "Reset choices",
                        })}
                        onClick={() => reset(() => {})}
                      >
                        <RotateCcw size={15} />
                      </button>
                      <button
                        className="ed-btn ed-primary"
                        disabled={disabled || accepted === 0 || draft !== null}
                        onClick={apply}
                      >
                        {t({ de: "Auswahl übernehmen", en: "Apply selection" })}
                      </button>
                    </>
                  )}
                  {(readOnly || !count) && (
                    <button className="ed-btn" onClick={close}>
                      {t({ de: "Schließen", en: "Close" })}
                    </button>
                  )}
                </footer>
              </>
            )}
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
