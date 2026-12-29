"use client";
import { useEffect, useRef, useState } from "react";
import { BookOpenText, Check, Loader2, MapPin, ScanText, Sparkles, UserRound } from "lucide-react";
import { useI18n } from "../locale-provider";
import { Dialog, DialogContent, DialogTitle } from "../ui/dialog";
import { Button } from "../ui/button";
import AISetup from "../AISetup";
import { useProviderUpdates } from "../use-provider-updates";
import type { Detection, DiscoveryPreview } from "@/lib/ai/discovery";
import { termKey } from "@/lib/story-index";
import type { Character, WorldElement } from "./BookEditorLayout";

type Chapter = { id: string; title: string; orderIndex: number; wordCount: number };
type Provider = {
  updatedAt: string;
  inherited: boolean;
  hasApiKey: boolean;
  apiEndpoint: string;
  model: string;
};
type Choice = { before: Detection; selected: boolean; name: string; description: string };
type Added = { characters: Character[]; worldElements: WorldElement[] };
type Props = {
  bookId: string;
  chapters: Chapter[];
  close: () => void;
  onSave: (result: Added) => void;
  showMatrix: () => void;
  openProfile: (section: "characters" | "world", id: string) => void;
};

export function DiscoverButton({ open }: { open: () => void }) {
  const { t } = useI18n();
  return (
    <button type="button" className="discovery-trigger" onClick={open} aria-haspopup="dialog">
      <ScanText size={17} />
      {t({ de: "Aus Text erkennen", en: "Find in text" })}
    </button>
  );
}

export default function DiscoverEntries({
  bookId,
  chapters,
  close,
  onSave,
  showMatrix,
  openProfile,
}: Props) {
  const { t, locale, intlLocale } = useI18n();
  const tr = (de: string, en: string) => t({ de, en });
  const path = "/api/books/" + bookId;
  const url = path + "/ai/discover";
  const [selection, choose] = useState(() =>
    chapters
      .filter((c) => c.wordCount > 0)
      .slice(0, 10)
      .map((c) => c.id),
  );
  const [preview, setPreview] = useState<DiscoveryPreview>();
  const [provider, updateProvider] = useState<Provider>();
  const [choices, review] = useState<Choice[]>();
  const [added, setAdded] = useState<Added>();
  const [hidden, setHidden] = useState(0);
  const [error, setError] = useState<string>();
  const [busy, work] = useState<"apply" | "suggest">();
  const [refresh, renew] = useState(0);
  const control = useRef<AbortController | null>(null);
  const pane = useRef<HTMLDivElement>(null);
  const selected = choices?.filter((row) => row.selected) ?? [];
  const invalid =
    selected.some((row) => !row.name.trim() || !row.description.trim()) ||
    new Set(selected.map((row) => termKey(row.name))).size !== selected.length;
  const providerURL = path + "/ai-settings";
  useProviderUpdates<Provider>(bookId, updateProvider);
  useEffect(() => {
    const abort = new AbortController();
    fetch(providerURL, { signal: abort.signal, cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data && !abort.signal.aborted) updateProvider(data);
      })
      .catch(() => {});
    return () => abort.abort();
  }, [providerURL, refresh]);
  useEffect(() => {
    setPreview(undefined);
    setError(undefined);
    if (!selection.length) return;
    const abort = new AbortController();
    fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: abort.signal,
      body: JSON.stringify({ action: "preview", chapterIds: selection, locale }),
    })
      .then(async (r) => {
        if (!r.ok) throw Error();
        return r.json();
      })
      .then((data) => {
        if (!abort.signal.aborted) setPreview(data);
      })
      .catch(() => {
        if (!abort.signal.aborted)
          setError(
            locale === "de" ? "Auszüge konnten nicht geladen werden." : "Could not load excerpts.",
          );
      });
    return () => abort.abort();
  }, [url, selection, locale, refresh]);
  useEffect(() => () => control.current?.abort(), []);
  const changed = choices?.some(
    (c) => c.before.name !== c.name || c.before.description !== c.description,
  );
  function leave(back = false) {
    if (
      busy === "apply" ||
      (!added &&
        changed &&
        !window.confirm(
          tr(
            "Deine Änderungen an den Vorschlägen verwerfen?",
            "Discard your edits to the suggestions?",
          ),
        ))
    )
      return;
    control.current?.abort();
    if (!back) return close();
    review(undefined);
    renew((n) => n + 1);
  }
  function update(i: number, item: Partial<Choice>) {
    review((items) => items?.map((row, index) => (index === i ? { ...row, ...item } : row)));
  }
  async function run(action: "suggest" | "apply") {
    if (busy || !preview || control.current) return;
    if (action === "suggest" && (!provider?.hasApiKey || !preview.coverage.sent)) return;
    if (action === "apply" && (!selected.length || invalid)) return;
    const abort = new AbortController();
    control.current = abort;
    work(action);
    setError(undefined);
    try {
      const response = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: abort.signal,
        body: JSON.stringify({
          action,
          locale,
          chapterIds: selection,
          version: preview.version,
          ...(action === "suggest"
            ? { providerVersion: provider?.updatedAt }
            : {
                entries: selected.map(({ before, name, description }) => ({
                  before,
                  name,
                  description,
                })),
              }),
        }),
      });
      if (!response.ok) {
        setError(
          response.status === 409
            ? tr(
                "Text, Namen oder KI-Einstellungen wurden geändert. Prüfe die Auswahl erneut.",
                "The text, names or AI connection changed. Review the selection again.",
              )
            : response.status === 429
              ? tr(
                  "Das Anfragelimit ist erreicht. Versuche es später erneut.",
                  "Rate limit reached. Try later.",
                )
              : action === "apply"
                ? tr("Speichern fehlgeschlagen. Prüfe die Namen.", "Save failed. Check the names.")
                : tr(
                    "Keine vollständige Antwort. Prüfe Modell, Schlüssel und Ausgabelimit.",
                    "No complete response. Check model, key and token limit.",
                  ),
        );
        return;
      }
      const result = await response.json();
      if (abort.signal.aborted) return;
      if (action === "suggest") {
        setHidden(result.excluded);
        review(
          result.entries.map((before: Detection) => ({
            before,
            name: before.name,
            description: before.description,
            selected: false,
          })),
        );
      } else {
        onSave(result);
        setAdded(result);
      }
      pane.current?.scrollTo(0, 0);
    } catch {
      if (!abort.signal.aborted)
        setError(
          tr(
            "Verbindung unterbrochen. Prüfe den letzten Stand.",
            "Connection interrupted. Check the latest version.",
          ),
        );
    } finally {
      control.current = null;
      work(undefined);
    }
  }
  const title = (n: number) => chapters.find((c) => c.orderIndex + 1 === n)?.title;
  const parts = preview?.coverage;
  return (
    <Dialog
      open
      onOpenChange={(v) => {
        if (!v) leave();
      }}
    >
      <DialogContent className="discovery" showCloseButton={false}>
        <header data-edition={2}>
          <small>
            <ScanText size={16} /> {tr("Manuskript", "Manuscript")}
          </small>
          <DialogTitle>
            {added
              ? tr("Im Buch gespeichert", "Saved to book")
              : choices
                ? tr("Vorschläge prüfen", "Review suggestions")
                : tr("Figuren & Orte finden", "Find characters & places")}
          </DialogTitle>
          <p>
            {added
              ? tr(
                  "Öffne ein Profil, um Details, Bild oder Stimme zu ergänzen.",
                  "Open a profile to add details, artwork or a voice.",
                )
              : choices
                ? tr(
                    "Prüfe Beschreibung und Textbeleg. Nur deine Auswahl wird angelegt.",
                    "Check each description against its source. Only selected entries will be added.",
                  )
                : tr(
                    "Wähle bis zu 30 Kapitel. Du entscheidest, welche Namen und Beschreibungen ins Buch kommen.",
                    "Pick up to 30 chapters. You choose which names and descriptions to keep.",
                  )}
          </p>
        </header>
        <div ref={pane} className="discovery-body">
          {added ? (
            <div className="discovery-success">
              {added.characters.map((c) => (
                <Button
                  variant="outline"
                  type="button"
                  key={c.id}
                  onClick={() => openProfile("characters", c.id)}
                >
                  <UserRound />
                  {c.name}
                </Button>
              ))}
              {added.worldElements.map((w) => (
                <Button
                  variant="outline"
                  type="button"
                  key={w.id}
                  onClick={() => openProfile("world", w.id)}
                >
                  <MapPin />
                  {w.name}
                </Button>
              ))}
            </div>
          ) : choices ? (
            <div className="discovery-results">
              {choices.length > 0 ? (
                <div>
                  <label>
                    <input
                      type="checkbox"
                      disabled={!!busy}
                      checked={selected.length === choices.length}
                      onChange={(event) =>
                        review(choices.map((c) => ({ ...c, selected: event.target.checked })))
                      }
                    />
                    {tr("Alle auswählen", "Select all")}
                  </label>
                  <span>
                    {selected.length} / {choices.length}
                  </span>
                </div>
              ) : (
                <p>
                  {tr(
                    "In diesen Auszügen gibt es keine neuen, belegten Vorschläge. Probiere andere Kapitel oder kleinere Abschnitte.",
                    "No new suggestions with matching quotes in these excerpts. Try other chapters or a smaller selection.",
                  )}
                </p>
              )}
              {choices.map(({ before, selected, name, description }, i) => {
                const person = before.kind === "character";
                return (
                  <fieldset
                    disabled={!!busy}
                    key={i}
                    data-checked={selected}
                    className="discovery-entry"
                  >
                    <div>
                      <label>
                        <input
                          type="checkbox"
                          checked={selected}
                          aria-label={before.name + " " + tr("auswählen", "select")}
                          onChange={(event) => update(i, { selected: event.target.checked })}
                        />
                        {person ? <UserRound size={15} /> : <MapPin size={15} />}{" "}
                        {person ? tr("Figur", "Character") : tr("Ort", "Place")}
                      </label>
                      <input
                        aria-label={tr("Name", "Name") + " " + (i + 1)}
                        value={name}
                        onChange={(e) => update(i, { name: e.target.value })}
                        maxLength={100}
                      />
                      <textarea
                        value={description}
                        aria-label={tr("Beschreibung", "Description") + " " + (i + 1)}
                        onChange={(event) => update(i, { description: event.target.value })}
                        rows={3}
                        maxLength={1000}
                      />
                    </div>
                    <div>
                      <small>
                        <BookOpenText size={16} />
                        {tr("Kapitel", "Chapter")} {before.chapter} · {title(before.chapter)}
                      </small>
                      <blockquote>{before.quote}</blockquote>
                    </div>
                  </fieldset>
                );
              })}
              {hidden > 0 && (
                <small>
                  {tr(
                    "Bereits vorhanden, doppelt oder ohne passenden Beleg",
                    "Existing, duplicate or unverified",
                  )}{" "}
                  · {hidden}
                </small>
              )}
            </div>
          ) : (
            <>
              <div className="discovery-choices">
                <div>
                  <strong>
                    {tr("Kapitel", "Chapters")} · {selection.length}
                  </strong>
                  <button
                    type="button"
                    onClick={() =>
                      choose(
                        selection.length
                          ? []
                          : chapters
                              .filter((c) => c.wordCount)
                              .slice(0, 30)
                              .map((c) => c.id),
                      )
                    }
                    disabled={!!busy}
                  >
                    {selection.length
                      ? tr("Auswahl aufheben", "Clear selection")
                      : tr("Kapitel mit Text", "Chapters with text")}
                  </button>
                </div>
                <div role="group" aria-label={tr("Kapitel wählen", "Choose chapters")}>
                  {chapters.map((c) => {
                    const checked = selection.includes(c.id);
                    return (
                      <label key={c.id}>
                        <input
                          disabled={!!busy || (!checked && selection.length >= 30)}
                          type="checkbox"
                          checked={checked}
                          onChange={() =>
                            choose(
                              checked ? selection.filter((id) => id !== c.id) : [...selection, c.id],
                            )
                          }
                        />
                        <span>
                          {c.orderIndex + 1}. {c.title}
                        </span>
                        <small>
                          {c.wordCount.toLocaleString(intlLocale)} {tr("W.", "w.")}
                        </small>
                      </label>
                    );
                  })}
                </div>
              </div>
              <div className="discovery-sample">
                <strong>{tr("Vor dem Senden", "Before sending")}</strong>
                {!selection.length ? (
                  <p>{tr("Wähle ein Kapitel mit Text aus.", "Choose a chapter with text.")}</p>
                ) : parts && preview ? (
                  <>
                    <span>
                      {parts.sent.toLocaleString(intlLocale)} / {parts.total.toLocaleString(intlLocale)}{" "}
                      {tr("Zeichen", "characters")}
                    </span>
                    <p>
                      {!parts.sent
                        ? tr(
                            "Die ausgewählten Kapitel enthalten noch keinen Text.",
                            "Your selected chapters have no text.",
                          )
                        : parts.sent < parts.total
                          ? tr(
                              "Für lange Kapitel werden Anfang, Mitte und Ende getrennt gelesen.",
                              "Long chapters are sampled at the beginning, middle and end.",
                            )
                          : tr(
                              "Nur die folgenden Textstellen und Kapitelnummern gehen an das Modell.",
                              "Only these excerpts and chapter numbers go to the model.",
                            )}
                    </p>
                    {preview.source
                      .filter((s) => s.excerpts.length)
                      .map((s) => (
                        <details key={s.chapter}>
                          <summary>
                            {s.chapter}. {title(s.chapter)}
                          </summary>
                          {s.excerpts.map((text, i) => (
                            <blockquote key={i}>{text}</blockquote>
                          ))}
                        </details>
                      ))}
                  </>
                ) : !error ? (
                  <Loader2 size={18} className="animate-spin" />
                ) : null}
                {provider && !provider.hasApiKey && (
                  <AISetup bookId={provider.inherited ? undefined : bookId} />
                )}
              </div>
            </>
          )}
        </div>
        {invalid && (
          <p role="alert">
            {tr(
              "Prüfe Namen und Beschreibungen. Jeder ausgewählte Name muss eindeutig sein.",
              "All selected names must be distinct and descriptions must be filled.",
            )}
          </p>
        )}
        {error && (
          <p role="alert">
            {error}{" "}
            {!choices && (
              <button type="button" className="underline" onClick={() => renew((n) => n + 1)}>
                {tr("Aktualisieren", "Refresh")}
              </button>
            )}
          </p>
        )}
        <footer>
          <div>
            {added ? (
              tr("Als gemeinsame Git-Version gespeichert.", "Saved as one Git revision.")
            ) : choices ? (
              tr(
                "Die KI kann sich irren. Der Manuskripttext bleibt unverändert.",
                "AI can make mistakes. Manuscript text is unchanged.",
              )
            ) : provider?.hasApiKey ? (
              <>
                {provider.model} · {new URL(provider.apiEndpoint).host}
                <small>{tr("1 KI-Anfrage · Kosten möglich", "1 AI request · charges may apply")}</small>
              </>
            ) : (
              tr("Für diese Analyse wird ein KI-Schlüssel benötigt.", "Analysis requires an AI key.")
            )}
          </div>
          <Button
            type="button"
            variant="outline"
            disabled={busy === "apply"}
            onClick={() => leave(!!choices && !added)}
          >
            {added
              ? tr("Schließen", "Close")
              : busy === "suggest"
                ? tr("Stoppen & schließen", "Stop and close")
                : choices
                  ? tr("Zurück", "Back")
                  : tr("Abbrechen", "Cancel")}
          </Button>
          {added ? (
            <Button type="button" onClick={showMatrix}>
              {tr("Kapitelmatrix", "Chapter map")}
            </Button>
          ) : choices ? (
            <Button
              type="button"
              disabled={!!busy || !selected.length || invalid}
              onClick={() => run("apply")}
            >
              {busy ? <Loader2 className="animate-spin" /> : <Check />}
              {tr("Auswahl anlegen", "Save selection")} · {selected.length}
            </Button>
          ) : (
            <Button
              type="button"
              disabled={!!busy || !provider?.hasApiKey || !parts?.sent}
              onClick={() => run("suggest")}
            >
              {busy ? <Loader2 className="animate-spin" /> : <Sparkles />}
              {tr("Mit KI untersuchen", "Analyze with AI")}
            </Button>
          )}
        </footer>
      </DialogContent>
    </Dialog>
  );
}
