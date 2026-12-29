"use client";
import { useEffect, useRef, useState } from "react";
import { Sparkles, Check, Square, Undo2 } from "lucide-react";
import { useI18n } from "./locale-provider";
import { Button } from "./ui/button";

type Props = {
  bookId?: string;
  provider: { apiEndpoint: string; model: string; updatedAt: string };
  kind: "image" | "audition";
  text: string;
  direction?: string;
  apply: (value: string) => void;
};

export default function MediaBrief({ bookId, provider, kind, text, direction, apply }: Props) {
  const { t, locale } = useI18n();
  const tr = (de: string, en: string) => t({ de, en });
  const [open, setOpen] = useState(false);
  const [instruction, setInstruction] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [proposal, setProposal] = useState<{ original: string; version: string; answer: string }>();
  const [undo, setUndo] = useState<{ original: string; accepted: string }>();
  const abort = useRef<AbortController | null>(null);
  useEffect(() => () => abort.current?.abort(), []);
  const picture = kind === "image";
  const version = JSON.stringify([provider.updatedAt, text, direction]);
  async function suggest() {
    if (abort.current || !text.trim() || text.length > 8000) return;
    const control = new AbortController();
    abort.current = control;
    setPending(true);
    setError("");
    try {
      const response = await fetch("/api/ai/media-brief", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: control.signal,
        body: JSON.stringify({
          bookId,
          kind,
          providerVersion: provider.updatedAt,
          locale,
          text,
          direction,
          instruction,
        }),
      });
      if (!response.ok) throw Error();
      const { text: answer } = await response.json();
      if (!control.signal.aborted) setProposal({ original: text, version, answer });
    } catch {
      if (!control.signal.aborted)
        setError(
          tr(
            "Kein Textvorschlag. Prüfe Modell und Verbindung.",
            "No text suggestion. Check model and connection.",
          ),
        );
    } finally {
      if (abort.current === control) {
        abort.current = null;
        setPending(false);
      }
    }
  }
  function accept() {
    if (!proposal || proposal.version !== version) return;
    setUndo({ original: proposal.original, accepted: proposal.answer });
    apply(proposal.answer);
    setProposal(undefined);
    setOpen(false);
  }
  return (
    <div className="media-brief">
      <div>
        <button type="button" aria-expanded={open} onClick={() => setOpen(!open)}>
          <Sparkles size={15} />
          {picture
            ? tr("Bildidee ausarbeiten", "Refine image prompt")
            : tr("Stimmprobe schreiben", "Write voice audition")}
        </button>
        {undo && text === undo.accepted && (
          <button
            type="button"
            onClick={() => {
              apply(undo.original);
              setUndo(undefined);
              setProposal(undefined);
            }}
          >
            <Undo2 size={14} />
            {tr("Zurück", "Undo")}
          </button>
        )}
      </div>
      {open && (
        <section>
          <label>
            {tr("Regiewunsch (optional)", "Creative direction (optional)")}
            <input
              maxLength={600}
              disabled={pending}
              value={instruction}
              onChange={(e) => {
                setProposal(undefined);
                setInstruction(e.target.value);
              }}
              placeholder={
                picture
                  ? tr("z. B. aus der Sicht eines Kindes", "e.g. from a child's perspective")
                  : tr("z. B. ein leises Geständnis im Regen", "e.g. a quiet confession in the rain")
              }
            />
          </label>
          <small>
            {provider.model} · {provider.apiEndpoint.split("/")[2]} ·{" "}
            {picture
              ? tr(
                  "Sendet nur Bildbeschreibung und Regiewunsch.",
                  "Sends only the prompt and creative direction.",
                )
              : tr(
                  "Sendet Sprechtext, Sprechweise und Regiewunsch.",
                  "Sends script, voice direction and your request.",
                )}{" "}
            {tr("Textanfrage kann Kosten verursachen.", "Text request may incur charges.")}
          </small>
          {text.length > 8000 && (
            <small role="alert">
              {tr("Kürze den Text auf 8.000 Zeichen.", "Shorten the text to 8,000 characters.")}
            </small>
          )}
          {error && <small role="alert">{error}</small>}
          {proposal && (
            <>
              <p>{proposal.answer}</p>
              {proposal.version !== version && (
                <small role="alert">
                  {tr(
                    "Eingabe geändert. Bitte neu erstellen.",
                    "Input changed. Request a new suggestion.",
                  )}
                </small>
              )}
            </>
          )}
          <div>
            {pending ? (
              <Button type="button" size="sm" variant="outline" onClick={() => abort.current?.abort()}>
                <Square />
                {tr("Stoppen", "Stop")}
              </Button>
            ) : (
              <>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={!text.trim() || text.length > 8000}
                  onClick={suggest}
                >
                  {proposal
                    ? tr("Neue Variante", "New variant")
                    : tr("Text vorschlagen", "Suggest text")}
                </Button>
                {proposal && (
                  <Button
                    type="button"
                    size="sm"
                    disabled={proposal.version !== version}
                    onClick={accept}
                  >
                    <Check />
                    {tr("Text übernehmen", "Use text")}
                  </Button>
                )}
              </>
            )}
          </div>
        </section>
      )}
    </div>
  );
}
