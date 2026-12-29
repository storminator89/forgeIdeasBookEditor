"use client";
import { useEffect, useState } from "react";
import { notifyProviderChange } from "@/components/use-provider-updates";
import Link from "next/link";
import {
  KeyRound,
  Loader2,
  Eye,
  EyeOff,
  Save,
  RefreshCw,
  PenLine,
  Images,
  AudioLines,
  SlidersHorizontal,
} from "lucide-react";
import { toast } from "sonner";
import { useI18n } from "@/components/locale-provider";
import ModelCheck from "@/components/ModelCheck";
import { useModelCatalog, preferredModel, rememberModel } from "@/components/use-model-catalog";
import { Button } from "@/components/ui/button";
import { DEFAULT_OPENAI_MODEL, DEFAULT_PROVIDER_ENDPOINT, usesResponses } from "@/lib/provider-settings";

type Settings = {
  id: string;
  apiEndpoint: string;
  apiKey: string | null;
  model: string;
  temperature: number;
  maxTokens: number;
  systemPrompt: string | null;
  inherited?: boolean;
  updatedAt?: string;
};
type Props = {
  embedded?: boolean;
  onDone?: () => void;
  bookId?: string;
  initialSettings?: (Settings & { bookId: string }) | null;
  onSave?: (settings: Settings & { bookId: string }) => void;
};

export default function AISettingsForm({ bookId, initialSettings, onSave, embedded, onDone }: Props) {
  const { t } = useI18n();
  const tr = (de: string, en: string) => t({ de, en });
  const path = bookId ? "/api/books/" + bookId + "/ai-settings" : "/api/settings";
  const [saved, setSaved] = useState<Settings | null>(initialSettings ?? null);
  const [draft, setDraft] = useState<Settings | null>(initialSettings ?? null);
  const [custom, setCustom] = useState(!initialSettings?.inherited);
  const [secret, setSecret] = useState("");
  const [show, setShow] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState(false);
  const [retry, setRetry] = useState(0);
  const isCurrent = !!saved?.apiKey && !secret && draft?.apiEndpoint === saved.apiEndpoint;
  const { catalog, loading, failed, reload } = useModelCatalog(
    isCurrent,
    bookId,
    String(saved?.updatedAt),
  );
  const [media, setMedia] = useState({ image: "", speech: "" });
  useEffect(() => {
    if (!catalog || !saved) return;
    setMedia({
      image: preferredModel(saved.apiEndpoint, "image", catalog.image),
      speech: preferredModel(saved.apiEndpoint, "speech", catalog.speech),
    });
  }, [catalog, saved]);
  useEffect(() => {
    const control = new AbortController();
    setError(false);
    fetch(path, { signal: control.signal, cache: "no-store" })
      .then((response) => {
        if (!response.ok) throw Error();
        return response.json();
      })
      .then((data) => {
        if (!control.signal.aborted) {
          setDraft(data);
          setSaved(data);
          setCustom(!data.inherited);
        }
      })
      .catch(() => {
        if (!control.signal.aborted) setError(true);
      });
    return () => control.abort();
  }, [path, retry]);
  async function update(clear = false) {
    if (!draft || !saved || pending) return;
    if (
      clear &&
      !confirm(
        bookId
          ? tr(
              "Eigene Zugangsdaten entfernen und die zentrale KI verwenden?",
              "Remove this book’s credentials and use the shared settings?",
            )
          : tr(
              "Zentralen Schlüssel aus allen verknüpften Büchern entfernen?",
              "Remove the shared key from all linked books?",
            ),
      )
    )
      return;
    if (
      !clear &&
      !secret &&
      draft.apiEndpoint !== saved.apiEndpoint &&
      saved.apiKey &&
      !confirm(
        tr(
          "Ein anderer Endpunkt entfernt den bisherigen Schlüssel. Fortfahren?",
          "Changing the endpoint removes the saved key. Continue?",
        ),
      )
    )
      return;
    const { apiEndpoint, model, temperature, maxTokens, systemPrompt } = draft;
    setPending(true);
    try {
      const response = await fetch(path, {
        method: clear ? "DELETE" : "PATCH",
        headers: { "Content-Type": "application/json" },
        body: clear
          ? undefined
          : JSON.stringify({
              apiEndpoint,
              model,
              temperature,
              maxTokens,
              systemPrompt: systemPrompt || null,
              apiKey: secret || undefined,
            }),
      });
      if (!response.ok) throw Error();
      const data = await response.json();
      setDraft(data);
      setSaved(data);
      setSecret("");
      setShow(false);
      setCustom(!data.inherited);
      if (bookId) onSave?.(data);
      notifyProviderChange();
      toast.success(tr("Einstellungen gespeichert.", "Settings saved."));
    } catch {
      toast.error(
        tr(
          "Speichern fehlgeschlagen. Prüfe Endpunkt und Schlüssel.",
          "Could not save. Check the endpoint and key.",
        ),
      );
    } finally {
      setPending(false);
    }
  }
  if (error)
    return (
      <Button variant="outline" onClick={() => setRetry((n) => n + 1)}>
        {tr("Einstellungen erneut laden", "Retry settings")}
      </Button>
    );
  if (!draft || !saved) return <Loader2 className="animate-spin mx-auto" />;
  const inherited = !!bookId && !!saved.inherited;
  const hasOwn = !!saved.apiKey && !inherited;
  const responses = usesResponses(draft.apiEndpoint, draft.model);
  const invalid = !!catalog && !catalog.text.includes(draft.model);
  const oldModel =
    draft.apiEndpoint === DEFAULT_PROVIDER_ENDPOINT &&
    /^(?:gpt-4o(?:-mini)?|gpt-4\.1(?:-mini|-nano)?)(?:-\d{4}-\d{2}-\d{2})?$/.test(draft.model);
  return (
    <form
      className="provider-form"
      onSubmit={(e) => {
        e.preventDefault();
        e.stopPropagation();
        void update();
      }}
    >
      <section className="provider-info">
        {!bookId && <h1>{tr("KI-Einstellungen", "AI settings")}</h1>}
        <p>
          {!bookId
            ? tr(
                "Ein OpenAI-Schlüssel für Muse, Texte, Bilder und Vertonung in allen Büchern. Ein eigener Buchschlüssel hat Vorrang.",
                "One OpenAI key for Muse, writing, illustrations and speech in every book. A book’s own credentials take priority.",
              )
            : inherited
              ? tr(
                  "Dieses Buch ist mit den zentralen Einstellungen verknüpft. Änderungen dort gelten automatisch auch hier.",
                  "This book follows your shared settings. Changes there also apply here.",
                )
              : tr("Dieses Buch nutzt eine eigene Verbindung.", "This book uses its own connection.")}
        </p>
        <small>
          {saved.apiKey
            ? saved.apiEndpoint + " · " + saved.model
            : tr("Noch kein Schlüssel gespeichert", "No key saved")}
        </small>
        {bookId && (
          <div className="flex items-center flex-wrap gap-x-4">
            {!embedded && (
              <Link className="mt-4 text-sm" href="/settings">
                {tr("Zentrale Einstellungen", "Shared settings")} →
              </Link>
            )}
            <Button
              type="button"
              disabled={pending}
              onClick={() => {
                if (!inherited) {
                  void update(true);
                  return;
                }
                setSecret("");
                setDraft(saved);
                setCustom(!custom);
              }}
            >
              {inherited
                ? custom
                  ? tr("Abbrechen", "Cancel")
                  : tr("Eigener Buchschlüssel", "Custom book key")
                : tr("Zentrale KI verwenden", "Use shared AI")}
            </Button>
          </div>
        )}
      </section>
      {custom && (
        <fieldset disabled={pending}>
          <h3>
            <KeyRound /> {bookId ? tr("Buchschlüssel", "Book key") : tr("Zugang", "Connection")}
          </h3>
          <label htmlFor="studio-key">{tr("API-Schlüssel", "API key")}</label>
          <div className="provider-secret">
            <input
              id="studio-key"
              autoComplete="off"
              type={show ? "text" : "password"}
              spellCheck={false}
              value={secret}
              onChange={(e) => setSecret(e.target.value)}
              placeholder={hasOwn ? "••••••••••••••••" : "sk-…"}
              required={inherited}
            />
            <button
              type="button"
              aria-label={
                show ? tr("Schlüssel verbergen", "Hide key") : tr("Schlüssel anzeigen", "Show key")
              }
              onClick={() => setShow(!show)}
            >
              {show ? <EyeOff /> : <Eye />}
            </button>
          </div>
          <div className="flex justify-between gap-2 flex-wrap">
            <small>
              {hasOwn
                ? tr(
                    "Leer lassen, um den gespeicherten Schlüssel zu behalten.",
                    "Leave blank to keep the saved key.",
                  )
                : tr(
                    "Beim Speichern wird die Modellliste geladen. Es werden keine Buchinhalte gesendet.",
                    "Saving loads the model list. No book content is sent.",
                  )}
            </small>
            {hasOwn && !bookId && (
              <button type="button" className="text-xs underline" onClick={() => void update(true)}>
                {tr("Schlüssel entfernen", "Remove key")}
              </button>
            )}
          </div>
          <details open={draft.apiEndpoint !== "https://api.openai.com/v1"}>
            <summary>
              {tr("API-Endpunkt", "API endpoint")} ·{" "}
              {draft.apiEndpoint === "https://api.openai.com/v1"
                ? "OpenAI"
                : tr("Eigene Verbindung", "Custom connection")}
            </summary>
            <input
              aria-label={tr("API-Endpunkt", "API endpoint")}
              required
              type="url"
              value={draft.apiEndpoint}
              onChange={(e) => setDraft({ ...draft, apiEndpoint: e.target.value })}
            />
            <small>
              {tr(
                "Verwende nur vertrauenswürdige OpenAI-kompatible Dienste.",
                "Only use trusted OpenAI-compatible services.",
              )}
            </small>
          </details>
        </fieldset>
      )}
      {((!custom && !!saved.apiKey) || custom) && (
        <fieldset disabled={pending}>
          <div className="provider-head">
            <h3>
              <PenLine /> {tr("Modelle", "Models")}
            </h3>
            <button type="button" disabled={loading || !isCurrent} onClick={reload}>
              <RefreshCw className={loading ? "animate-spin" : ""} />{" "}
              {loading ? tr("Lade …", "Loading…") : tr("Aktualisieren", "Refresh")}
            </button>
          </div>
          <label>
            {tr("Textmodell", "Text model")}
            {catalog?.text.length && !(inherited && custom) ? (
              <select
                disabled={!custom}
                value={draft.model}
                onChange={(e) => setDraft({ ...draft, model: e.target.value })}
              >
                {invalid && <option>{draft.model}</option>}
                {catalog.text.map((m) => (
                  <option key={m}>{m}</option>
                ))}
              </select>
            ) : (
              <input
                disabled={!custom}
                required
                value={draft.model}
                onChange={(e) => setDraft({ ...draft, model: e.target.value })}
              />
            )}
          </label>
          {custom && !!catalog?.text.length && !inherited && (
            <details>
              <summary>{tr("Modell manuell eingeben", "Enter a custom model")}</summary>
              <input
                aria-label={tr("Eigener Modellname", "Custom model name")}
                value={draft.model}
                onChange={(e) => setDraft({ ...draft, model: e.target.value })}
              />
            </details>
          )}
          {invalid && (
            <small role="alert">
              {tr(
                "Dieses Modell steht nicht in der Liste. Wähle ein freigeschaltetes Textmodell und speichere erneut.",
                "This model is not listed. Pick an available text model and save again.",
              )}
            </small>
          )}
          {oldModel && !invalid && (
            <small role="note">
              {tr(
                "OpenAI hat die Abschaltung dieses Textmodells für Januar 2027 angekündigt. Wähle eine aktuelle Alternative und speichere erneut.",
                "OpenAI has announced retirement of this text model in January 2027. Choose a newer model and save again.",
              )}
            </small>
          )}
          {(oldModel || invalid) && custom && catalog?.text.includes(DEFAULT_OPENAI_MODEL) && (
            <button
              type="button"
              className="text-sm underline"
              onClick={() => setDraft({ ...draft, model: DEFAULT_OPENAI_MODEL })}
            >
              {DEFAULT_OPENAI_MODEL} {tr("auswählen", "· Select model")}
            </button>
          )}
          {failed && (
            <small role="alert">
              {tr(
                "Modellliste nicht verfügbar. Prüfe Zugang und Endpunkt oder gib die Modell-ID manuell ein.",
                "Model list unavailable. Check access and endpoint or enter a model ID manually.",
              )}
            </small>
          )}
          {catalog && !(inherited && custom) && (
            <>
              <div className="provider-media">
                {(["image", "speech"] as const).map((kind) => (
                  <label key={kind}>
                    <span>
                      {kind === "image" ? <Images /> : <AudioLines />}
                      {kind === "image"
                        ? tr("Bildmodell", "Image model")
                        : tr("Vertonung", "Speech")} · {catalog[kind].length}
                    </span>
                    <select
                      value={media[kind]}
                      disabled={!catalog[kind].length}
                      onChange={(e) => {
                        if (!rememberModel(saved.apiEndpoint, kind, e.target.value))
                          toast.error(
                            tr("Gerätespeicher nicht verfügbar.", "Device storage unavailable."),
                          );
                        setMedia({ ...media, [kind]: e.target.value });
                      }}
                    >
                      {!catalog[kind].length && (
                        <option>{tr("Kein passendes Modell", "No supported models")}</option>
                      )}
                      {catalog[kind].map((m) => (
                        <option key={m}>{m}</option>
                      ))}
                    </select>
                  </label>
                ))}
              </div>
              <small>
                {tr(
                  "Die Vorauswahl für Bild und Stimme wird sofort auf diesem Gerät gespeichert. Im Medienatelier kannst du sie pro Aufruf ändern.",
                  "Image and speech preferences are saved on this device immediately. Choose a different model for any request in Media Studio.",
                )}
              </small>
            </>
          )}
          {!(inherited && custom) && (
            <ModelCheck
              bookId={bookId}
              key={saved.apiEndpoint + String(saved.updatedAt)}
              ready={isCurrent && saved.model === draft.model}
            />
          )}
        </fieldset>
      )}
      {custom && (
        <>
          <fieldset disabled={pending}>
            <h3>
              <SlidersHorizontal />
              {tr("Stil und Umfang", "Style and length")}
            </h3>
            {responses ? (
              <small>
                {tr(
                  "OpenAI Responses API · Das Tokenlimit umfasst auch interne Verarbeitung. Bei langen Texten kann ein höheres Limit nötig sein.",
                  "OpenAI Responses API · The limit includes reasoning tokens. Long texts may need a higher budget.",
                )}
              </small>
            ) : (
              <label>
                {tr("Kreativität", "Creativity")} · {draft.temperature}
                <input
                  type="range"
                  min="0"
                  max="2"
                  step="0.1"
                  value={draft.temperature}
                  onChange={(e) => setDraft({ ...draft, temperature: Number(e.target.value) })}
                />
              </label>
            )}
            <label>
              {tr("Max. Tokens", "Max. tokens")} · {draft.maxTokens}
              <input
                type="range"
                min="256"
                max="16384"
                step="256"
                value={draft.maxTokens}
                onChange={(e) => setDraft({ ...draft, maxTokens: Number(e.target.value) })}
              />
            </label>
            <label>
              {tr("Eigene Stilanweisungen", "Custom style guidelines")}
              <textarea
                value={draft.systemPrompt || ""}
                rows={4}
                onChange={(e) => setDraft({ ...draft, systemPrompt: e.target.value })}
                placeholder={tr(
                  "Schreibe im Präsens, nah an der Hauptfigur …",
                  "Use present tense and a close point of view …",
                )}
              />
            </label>
          </fieldset>
        </>
      )}
      {(onDone || custom) && (
        <div className="settings-actions flex justify-end gap-3 flex-wrap">
          {onDone && (
            <Button disabled={pending} variant="outline" type="button" onClick={onDone}>
              {tr("Zurück zum Entwurf", "Back to draft")}
            </Button>
          )}
          {custom && (
            <Button disabled={pending} type="submit">
              {pending ? <Loader2 className="animate-spin" /> : <Save />}
              {tr("Einstellungen speichern", "Save settings")}
            </Button>
          )}
        </div>
      )}
    </form>
  );
}
