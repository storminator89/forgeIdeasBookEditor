"use client";

import { useEffect, useRef, useState } from "react";
import { Check, ChevronDown, Loader2, Sparkles, Square } from "lucide-react";
import { useI18n } from "@/components/locale-provider";
import { Button } from "@/components/ui/button";
import AISetup from "@/components/AISetup";
import { textDifferences } from "@/lib/editorial-diff";

type Kind = "character" | "worldElement" | "plotPoint";
type Fields = Record<string, string>;
type Props<T extends Fields> = {
  bookId: string;
  kind: Kind;
  id?: string;
  current: T;
  apply: (patch: Partial<T>) => void;
};
type Suggestion = { before: Fields; after: Fields; keys: string[] };
const resource = { character: "characters", worldElement: "world", plotPoint: "plot" };

export default function RefineDraft<T extends Fields>({ bookId, kind, id, current, apply }: Props<T>) {
  const { t } = useI18n(),
    tr = (de: string, en: string) => t({ de, en });
  const [open, setOpen] = useState(false);
  const [prompt, setPrompt] = useState("");
  const [proposal, setProposal] = useState<Suggestion>();
  const [chosen, setChosen] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [setup, setSetup] = useState(false);
  const request = useRef<AbortController | null>(null);
  useEffect(() => () => request.current?.abort(), []);
  const fields: Record<string, string> = {
    name: "Name",
    title: tr("Titel", "Title"),
    description: tr("Beschreibung", "Description"),
    appearance: tr("Aussehen", "Appearance"),
    personality: tr("Persönlichkeit", "Personality"),
    role: tr("Rolle", "Role"),
    motivation: "Motivation",
    backstory: tr("Vorgeschichte", "Backstory"),
    type: tr("Typ", "Type"),
    arc: tr("Entwicklung", "Arc"),
  };
  const heading =
    kind === "character"
      ? tr("Figur mit KI vertiefen", "Develop with AI")
      : kind === "worldElement"
        ? tr("Welt mit KI ausbauen", "Build with AI")
        : tr("Handlung mit KI zuspitzen", "Refine plot with AI");
  const ideas = {
    character: [
      tr(
        "Gib der Figur eine unverwechselbare Sprechweise.",
        "Give this character a distinctive speaking style.",
      ),
      tr(
        "Schärfe den inneren Konflikt und die Motivation.",
        "Deepen the inner conflict and motivation.",
      ),
      tr(
        "Ergänze prägnante äußere Merkmale für ein Porträt.",
        "Add distinctive visual traits for a portrait.",
      ),
    ],
    plotPoint: [
      tr("Mach den Preis dieser Entscheidung spürbar.", "Reveal the cost of the decision."),
      tr(
        "Entwirf eine unerwartete, aber plausible Wendung.",
        "Develop a surprising but plausible twist.",
      ),
    ],
    worldElement: [
      tr(
        "Ergänze zwei sinnliche Details und eine Geschichte dazu.",
        "Add two sensory details and a backstory.",
      ),
      tr("Welche Regel dieser Welt hat einen hohen Preis?", "Which rule of this world comes at a cost?"),
    ],
  }[kind];
  async function suggest() {
    if (request.current || !prompt.trim()) return;
    const control = new AbortController();
    request.current = control;
    setError("");
    setSetup(false);
    setBusy(true);
    try {
      const response = await fetch("/api/books/" + bookId + "/" + resource[kind] + "/ai", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: control.signal,
        body: JSON.stringify({
          action: id ? "enhance" : "generate",
          prompt,
          workingCopy: current,
          [kind + "Id"]: id,
        }),
      });
      if (!response.ok) {
        if (response.status === 409) setSetup(true);
        else
          setError(
            tr(
              "Kein vollständiger Vorschlag. Prüfe Modell und Verbindung.",
              "No complete suggestion. Check the model and connection.",
            ),
          );
        return;
      }
      const after: Fields = (await response.json())[kind];
      const keys = Object.keys(current).filter(
        (key) => typeof after[key] === "string" && after[key] !== current[key],
      );
      if (!keys.length) {
        setError(tr("Der Vorschlag entspricht deinem Entwurf.", "The suggestion matches your draft."));
        return;
      }
      setProposal({ before: current, after, keys });
      setChosen(keys);
    } catch {
      if (!control.signal.aborted) setError(tr("Verbindung unterbrochen.", "Connection interrupted."));
    } finally {
      if (request.current === control) {
        setBusy(false);
        request.current = null;
      }
    }
  }
  const stale = proposal && chosen.some((key) => current[key] !== proposal.before[key]);
  function accept() {
    if (!proposal || !chosen.length || stale) return;
    const patch = Object.fromEntries(chosen.map((key) => [key, proposal.after[key]]));
    apply(patch as Partial<T>);
    setOpen(false);
    setProposal(undefined);
    setError("");
    setPrompt("");
  }
  return (
    <div className="refine-draft">
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)}>
        <Sparkles size={16} /> {heading} <ChevronDown size={16} />
      </button>
      {open && (
        <div>
          {!proposal ? (
            <>
              <div className="refine-ideas">
                {ideas.map((idea) => (
                  <button type="button" disabled={busy} key={idea} onClick={() => setPrompt(idea)}>
                    {idea}
                  </button>
                ))}
              </div>
              <textarea
                aria-label={tr("KI-Auftrag", "AI instructions")}
                value={prompt}
                disabled={busy}
                rows={2}
                maxLength={10000}
                placeholder={tr("Was möchtest du verändern?", "What would you like to change?")}
                onChange={(e) => setPrompt(e.target.value)}
              />
              <small>
                {tr(
                  "Sendet diesen Entwurf und Buchdaten zu Figuren, Welt und Handlung. Private Notizen bleiben lokal. Kosten möglich.",
                  "Sends this draft and book details about characters, world and plot. Private notes stay local. Charges may apply.",
                )}
              </small>
              {setup ? (
                <AISetup onClose={() => setSetup(false)} />
              ) : busy ? (
                <Button variant="outline" type="button" onClick={() => request.current?.abort()}>
                  <Loader2 className="animate-spin" />
                  <Square />
                  {tr("Stoppen", "Stop")}
                </Button>
              ) : (
                <Button type="button" disabled={!prompt.trim()} onClick={suggest}>
                  {tr("Vorschlag erstellen", "Get suggestion")}
                </Button>
              )}
            </>
          ) : (
            <>
              <strong>{tr("Änderungen auswählen", "Select changes")}</strong>
              {proposal.keys.map((key) => {
                const before = proposal.before[key],
                  after = proposal.after[key];
                const edits = textDifferences(before, after);
                return (
                  <label key={key}>
                    <input
                      type="checkbox"
                      checked={chosen.includes(key)}
                      onChange={(e) =>
                        setChosen(e.target.checked ? [...chosen, key] : chosen.filter((k) => k !== key))
                      }
                    />
                    <span>{fields[key] ?? key}</span>
                    <p>
                      {edits.map(({ from, to, replacement }, i) => (
                        <span key={i}>
                          {after.slice(edits[i - 1]?.to ?? 0, from)}
                          {replacement && <del>{replacement}</del>}
                          {from < to && <ins>{after.slice(from, to)}</ins>}
                        </span>
                      ))}
                      {after.slice(edits.at(-1)?.to ?? 0)}
                    </p>
                  </label>
                );
              })}
              <div className="flex flex-wrap gap-2">
                <Button type="button" variant="outline" onClick={() => setProposal(undefined)}>
                  {tr("Verwerfen", "Discard")}
                </Button>
                <Button type="button" disabled={stale || !chosen.length} onClick={accept}>
                  <Check />
                  {tr("Auswahl übernehmen", "Apply selected")}
                </Button>
              </div>
              {stale && (
                <p role="alert">
                  {tr(
                    "Ein ausgewähltes Feld wurde inzwischen bearbeitet. Wähle es ab oder erstelle einen neuen Vorschlag.",
                    "A selected field has changed. Deselect it or request a new suggestion.",
                  )}
                </p>
              )}
            </>
          )}
          {error && <p role="alert">{error}</p>}
        </div>
      )}
    </div>
  );
}
