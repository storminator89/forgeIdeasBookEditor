"use client";

import { useState, useEffect, useMemo, useRef } from "react";
import { AudioLines, BookA, Check, Plus, RotateCcw, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { useI18n } from "./locale-provider";
import { Button } from "./ui/button";
import { Dialog, DialogContent, DialogTitle } from "./ui/dialog";
import { termKey, pronunciation, type StoryEntity, type BookTerm } from "@/lib/story-index";

type Props = {
  bookId: string;
  onSaved?: (terms: BookTerm[]) => void;
};
const path = (id: string) => "/api/books/" + id + "/story-map";
const fresh = () => ({ term: "", target: "", spoken: "" });

export default function StoryDictionary({ bookId, onSaved }: Props) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        className="story-glossary-button"
        type="button"
        aria-haspopup="dialog"
        onClick={() => setOpen(true)}
      >
        <BookA size={16} /> {t({ de: "Namen & Aussprache", en: "Names & pronunciation" })}
      </button>
      {open && <DictionaryEditor bookId={bookId} onSaved={onSaved} close={() => setOpen(false)} />}
    </>
  );
}

function DictionaryEditor({ bookId, onSaved, close }: Props & { close: () => void }) {
  const { t } = useI18n();
  const tr = (de: string, en: string) => t({ de, en });
  const [entities, setEntities] = useState<StoryEntity[]>([]);
  const [saved, setSaved] = useState<BookTerm[]>();
  const [draft, setDraft] = useState<BookTerm[]>([]);
  const [error, setError] = useState<"load" | "save" | "stale">();
  const [retry, setRetry] = useState(0);
  const [busy, setBusy] = useState(false);
  const body = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const controller = new AbortController();
    fetch(path(bookId) + "?view=terms", { signal: controller.signal, cache: "no-store" })
      .then(async (r) => {
        if (!r.ok) throw Error();
        return r.json();
      })
      .then((data) => {
        if (controller.signal.aborted) return;
        setEntities(data.entities.filter((e: StoryEntity) => e.kind !== "plot"));
        setSaved(data.terms);
        setDraft(data.terms.length ? data.terms : [fresh()]);
        setError(undefined);
      })
      .catch(() => {
        if (!controller.signal.aborted) setError("load");
      });
    return () => controller.abort();
  }, [retry, bookId]);
  const rows = draft
    .map(({ term, spoken, target }) => ({ term: term.trim(), spoken: spoken.trim(), target }))
    .filter((r) => r.term || r.spoken || r.target);
  const changed = !!saved && JSON.stringify(saved) !== JSON.stringify(rows);
  const words = rows.map((r) => termKey(r.term));
  const invalid = rows.some((r) => !/[\p{L}\p{N}]/u.test(r.term) || !(r.spoken || r.target));
  const duplicates = words.length !== new Set(words).size;
  const checkChanges = () =>
    !changed || confirm(tr("Änderungen am Wörterbuch verwerfen?", "Discard dictionary changes?"));
  function cancel() {
    if (!busy && checkChanges()) close();
  }
  function update(i: number, value: Partial<BookTerm>) {
    setDraft((old) => old.map((row, index) => (index === i ? { ...row, ...value } : row)));
  }
  async function submit() {
    if (!changed || invalid || duplicates || busy || error === "stale") return;
    setBusy(true);
    try {
      const response = await fetch(path(bookId), {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "terms", terms: rows, before: saved }),
      });
      if (response.status === 409) {
        setError("stale");
        return;
      }
      if (!response.ok) throw Error();
      const terms: BookTerm[] = await response.json();
      onSaved?.(terms);
      toast.success(tr("Wörterbuch im Buch gespeichert.", "Dictionary saved to this book."));
      close();
    } catch {
      setError("save");
    } finally {
      setBusy(false);
    }
  }
  return (
    <Dialog
      open
      onOpenChange={(v) => {
        if (!v) cancel();
      }}
    >
      <DialogContent className="story-glossary">
        <header>
          <DialogTitle>{tr("Namen & Aussprache", "Names & pronunciation")}</DialogTitle>
          <p>
            {tr(
              "Ordne Spitznamen einer Figur oder einem Ort zu. Bei einer Lesung kannst du abweichende Schreibweisen für die Aussprache übernehmen.",
              "Link aliases to characters or places. For a reading, you can apply alternate spellings to guide pronunciation.",
            )}
          </p>
        </header>
        <div className="glossary-scroll" ref={body}>
          {saved
            ? draft.map((item, i) => (
                <fieldset key={i} disabled={busy}>
                  <label>
                    {tr("Im Manuskript", "In manuscript")}
                    <input
                      aria-label={tr("Im Manuskript", "In manuscript") + " " + (i + 1)}
                      value={item.term}
                      maxLength={80}
                      onChange={(e) => update(i, { term: e.target.value })}
                      placeholder="Inez"
                    />
                  </label>
                  <label>
                    {tr("Gehört zu", "Refers to")}
                    <select
                      aria-label={tr("Gehört zu", "Refers to") + " " + (i + 1)}
                      value={item.target}
                      onChange={(e) => {
                        const target = e.target.value;
                        update(i, {
                          target,
                          term:
                            item.term || entities.find((v) => v.id === target)?.label.slice(0, 80) || "",
                        });
                      }}
                    >
                      <option value="">{tr("Nur Aussprache", "Pronunciation only")}</option>
                      {item.target && !entities.some((v) => v.id === item.target) && (
                        <option value={item.target}>{tr("Entfernter Eintrag", "Removed entry")}</option>
                      )}
                      {entities.map((v) => (
                        <option key={v.id} value={v.id}>
                          {v.label} ·{" "}
                          {v.kind === "world" ? tr("Welt", "World") : tr("Figur", "Character")}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    {tr("So vorlesen", "Read as")}
                    <input
                      aria-label={tr("So vorlesen", "Read as") + " " + (i + 1)}
                      value={item.spoken}
                      maxLength={80}
                      onChange={(e) => update(i, { spoken: e.target.value })}
                      placeholder={item.target ? tr("Optional", "Optional") : "Inés"}
                    />
                  </label>
                  <button
                    type="button"
                    onClick={() => setDraft((old) => old.filter((_, index) => i !== index))}
                    aria-label={tr("Entfernen", "Remove") + " " + (item.term || i + 1)}
                  >
                    <Trash2 size={16} />
                  </button>
                </fieldset>
              ))
            : !error && <p role="status">{tr("Wörterbuch wird geladen …", "Loading dictionary…")}</p>}
          {saved && (
            <button
              className="dictionary-add"
              type="button"
              disabled={busy || draft.length >= 200}
              onClick={() => {
                setDraft((old) => [...old, fresh()]);
                requestAnimationFrame(() =>
                  body.current
                    ?.querySelectorAll("fieldset")
                    [draft.length]?.querySelector("input")
                    ?.focus(),
                );
              }}
            >
              <Plus size={16} />
              {tr("Eintrag hinzufügen", "Add entry")}
            </button>
          )}
        </div>
        {(invalid || duplicates) && (
          <small role="alert">
            {duplicates
              ? tr("Verwende jede Schreibweise nur einmal.", "Use each spelling only once.")
              : tr(
                  "Ergänze einen Namen und eine Zuordnung oder Aussprache.",
                  "Enter a name and a link or pronunciation.",
                )}
          </small>
        )}
        {error && (
          <p role="alert">
            {error === "stale"
              ? tr(
                  "Das Wörterbuch wurde an anderer Stelle geändert.",
                  "This dictionary changed elsewhere.",
                )
              : tr("Das Wörterbuch ist derzeit nicht verfügbar.", "Dictionary unavailable.")}{" "}
            <button
              className="underline"
              type="button"
              onClick={() => {
                if (checkChanges()) setRetry((n) => n + 1);
              }}
            >
              {tr("Neu laden", "Reload")}
            </button>
          </p>
        )}
        <footer>
          <small>
            {tr(
              "Lokal in diesem Buch und seinem Git-Verlauf.",
              "Local to this book and its Git history.",
            )}
          </small>
          <Button type="button" variant="outline" onClick={cancel} disabled={busy}>
            {tr("Abbrechen", "Cancel")}
          </Button>
          <Button
            type="button"
            onClick={submit}
            disabled={!changed || busy || invalid || duplicates || error === "stale"}
          >
            <Check />
            {tr("Wörterbuch sichern", "Save dictionary")}
          </Button>
        </footer>
      </DialogContent>
    </Dialog>
  );
}

// Replacement is explicit, reversible and affects only the script in the open
// media dialog. It cannot change chapter text or an AI prompt behind the scenes.
export function PronunciationPreview({
  bookId,
  text,
  apply,
}: {
  bookId: string;
  text: string;
  apply: (value: string) => void;
}) {
  const { t } = useI18n();
  const tr = (de: string, en: string) => t({ de, en });
  const [terms, setTerms] = useState<BookTerm[]>([]);
  const [undo, setUndo] = useState<{ before: string; after: string }>();
  useEffect(() => {
    const controller = new AbortController();
    fetch(path(bookId) + "?view=terms", { signal: controller.signal, cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!controller.signal.aborted && data?.terms) setTerms(data.terms);
      })
      .catch(() => {});
    return () => controller.abort();
  }, [bookId]);
  const result = useMemo(() => pronunciation(text, terms), [text, terms]);
  const active = undo && undo.after === text;
  const pairs = [
    ...new Set(result.hits.map((hit) => text.slice(hit.start, hit.end) + " → " + hit.value)),
  ];
  return (
    <div className="pronunciation">
      <StoryDictionary
        bookId={bookId}
        onSaved={(value) => {
          setTerms(value);
          setUndo(undefined);
        }}
      />
      {active ? (
        <button
          type="button"
          onClick={() => {
            apply(undo.before);
            setUndo(undefined);
          }}
        >
          <RotateCcw size={14} />
          {tr("Schreibweise zurücksetzen", "Undo pronunciation")}
        </button>
      ) : (
        result.text !== text && (
          <details>
            <summary>
              {result.hits.length} {tr("Treffer prüfen", "matches to check")}
            </summary>
            <p>{pairs.join(" · ")}</p>
            <small>
              {tr(
                "Ändert nur den Sprechtext. Bitte prüfe danach die Rollen.",
                "Only the script will change. Check the roles afterwards.",
              )}
            </small>
            <button
              type="button"
              onClick={() => {
                setUndo({ before: text, after: result.text });
                apply(result.text);
              }}
            >
              <AudioLines size={14} />
              {tr("Aussprache anwenden", "Apply pronunciation")}
            </button>
          </details>
        )
      )}
    </div>
  );
}
