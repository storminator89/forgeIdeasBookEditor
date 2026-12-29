"use client";
import AISetup from "./AISetup";
import { PronunciationPreview } from "./StoryDictionary";
import MediaBrief from "./MediaBrief";
import { MediaLibrary, TranscriptCheck } from "./MediaLibrary";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  Upload,
  X,
  AudioLines,
  Download,
  ImagePlus,
  Images,
  RefreshCw,
  Loader2,
  Square,
  Palette,
  Check,
  Plus,
  GalleryHorizontalEnd,
} from "lucide-react";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { useI18n } from "./locale-provider";
import { preferredModel, useModelCatalog } from "./use-model-catalog";
import {
  imageFormats,
  MAX_REFERENCE_BYTES,
  MAX_REFERENCES,
  UPLOADED_ART,
  MAX_IMAGE_PROMPT,
  MAX_CHAT_AUDIO,
  MAX_SPEECH,
  MAX_SPEECH_LINES,
  MAX_SPEECH_REQUESTS,
  castSuggestions,
  narrationPlan,
  auditionText,
  MEDIA_STREAM,
  type RecordingProgress,
  scriptLines,
  type StudioAsset,
  type CastMember,
  type VoiceProfile,
} from "@/lib/ai/media";
import { readMedia } from "@/lib/ai/read-media";
import { isRealtimeSpeech, isChatAudio, modelKind, speechVoices } from "@/lib/ai/model-catalog";

export type MediaContext = {
  initialMode?: "image" | "speech";
  area: "character" | "world" | "plot" | "chapter" | "cover" | "idea";
  title: string;
  text: string;
  description?: string;
  source?: string;
  onCreated?: (asset: StudioAsset) => void;
  delivery?: string;
  voiceProfile?: VoiceProfile | null;
  setVoiceProfile?: (profile: VoiceProfile) => void;
  apply?: (url: string, origin: "manual" | "ai") => boolean | Promise<boolean>;
};
type Provider = {
  inherited?: boolean;
  model: string;
  hasApiKey: boolean;
  apiEndpoint: string;
  updatedAt: string;
};
type Props = { bookId?: string; context: () => MediaContext; label?: string; compact?: boolean };

export default function MediaStudio({ bookId, context, label, compact }: Props) {
  const { t } = useI18n();
  const [draft, setDraft] = useState<MediaContext>();
  const title = label || t({ de: "Bild & Ton", en: "Image & audio" });
  return (
    <>
      <button
        type="button"
        className="media-trigger"
        aria-haspopup="dialog"
        title={title}
        aria-label={title}
        onClick={() => setDraft(context())}
      >
        <GalleryHorizontalEnd size={17} />
        {!compact && <span>{title}</span>}
      </button>
      {draft && <StudioPanel bookId={bookId} context={draft} close={() => setDraft(undefined)} />}
    </>
  );
}

function StudioPanel({
  bookId,
  context,
  close,
}: {
  bookId?: string;
  context: MediaContext;
  close: () => void;
}) {
  const { t, intlLocale } = useI18n();
  const tr = (de: string, en: string) => t({ de, en });
  const path = bookId ? "/api/books/" + bookId : "/api";
  const area = context.area;
  const title = context.title.trim().slice(0, 200) || tr("Neuer Entwurf", "New draft");
  const template = {
    character: tr(
      "Literarisches Figurenporträt. Zeige Mimik, Kleidung und eine charakteristische Geste.",
      "Literary character portrait. Capture expression, clothes and a distinctive gesture.",
    ),
    world: tr(
      "Atmosphärische Buchillustration. Zeige den Ort oder Gegenstand mit greifbaren Details.",
      "An atmospheric book illustration of this place or object with tangible details.",
    ),
    plot: tr(
      "Filmische Schlüsselszene. Zeige den entscheidenden Moment der Handlung.",
      "Cinematic key scene. Show the decisive moment of this plot point.",
    ),
    chapter: tr(
      "Illustriere eine einzige Szene aus dem folgenden Text. Achte auf Perspektive und Licht.",
      "Illustrate a single scene from this passage. Pay attention to perspective and light.",
    ),
    cover: tr(
      "Buchcover mit einem starken Motiv. Lass oben Platz für die spätere Typografie.",
      "A book cover with a single striking motif. Leave space at the top for type.",
    ),
    idea: tr(
      "Erstelle eine atmosphärische Illustration zu dieser Idee.",
      "Draw an atmospheric illustration of this idea.",
    ),
  };
  const applyLabel =
    area === "character"
      ? tr("Als Porträt verwenden", "Use as portrait")
      : area === "cover"
        ? tr("Als Cover verwenden", "Use as cover")
        : area === "chapter"
          ? tr("In Kapitel einfügen", "Insert in chapter")
          : tr("Bild übernehmen", "Use image");
  const initial = [
    context.title,
    template[area],
    tr("Ohne Schrift oder Wasserzeichen.", "No lettering or watermark."),
    context.description ?? context.text,
  ]
    .filter(Boolean)
    .join("\n");
  const [prompt, setPrompt] = useState(initial.slice(0, MAX_IMAGE_PROMPT));
  const [text, setText] = useState(context.text);
  const narration = (
    context.delivery ||
    tr(
      "Lies den Text wortgetreu als Hörbuch. Natürliche Pausen, ruhige Erzählstimme.",
      "Read the text verbatim like an audiobook. Natural pauses and a calm narrative voice.",
    )
  ).slice(0, 900);
  const [instructions, setInstructions] = useState(context.voiceProfile?.instructions ?? narration);
  const [cast, setCast] = useState<CastMember[]>([]);
  const [roles, setRoles] = useState<(string | null)[]>();
  const [speaker, setSpeaker] = useState("");
  const preview = useRef<HTMLDivElement>(null);
  const [mode, setMode] = useState<"image" | "speech">(context.initialMode ?? "image");
  const [settings, setSettings] = useState<Provider>();
  const [assets, setAssets] = useState<StudioAsset[]>([]);
  const [active, setActive] = useState<StudioAsset>();
  const [references, setReferences] = useState<string[]>([]);
  const fileInput = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [models, setModels] = useState({ image: "", speech: "" });
  const [size, setSize] = useState<string>(
    area === "cover" || area === "character" ? "1024x1536" : "1536x1024",
  );
  const [quality, setQuality] = useState("low");
  const [voice, setVoice] = useState(context.voiceProfile?.voice || "alloy");
  const [speed, setSpeed] = useState(context.voiceProfile?.speed ?? 1);
  const [pending, setPending] = useState(false);
  const [progress, setProgress] = useState<RecordingProgress>();
  const [applying, setApplying] = useState(false);
  const [failure, setFailure] = useState("");
  const [connectionError, setConnectionError] = useState(false);
  const [revision, setRevision] = useState(0);
  const abort = useRef<AbortController | null>(null);
  const { catalog, loading, failed, reload } = useModelCatalog(
    !!settings?.hasApiKey,
    bookId,
    settings?.updatedAt,
  );
  const model = models[mode];
  const legacy = model.startsWith("dall-e-");
  const chatAudio = isChatAudio(model);
  const realtime = isRealtimeSpeech(model);
  const speedLimit = realtime ? 1.5 : 2;
  const effectiveSpeed = Math.min(speedLimit, speed);
  const maxSpeech = chatAudio ? MAX_CHAT_AUDIO : MAX_SPEECH;
  const lines = useMemo(() => (text.length <= MAX_SPEECH ? scriptLines(text.trim()) : []), [text]);
  useEffect(() => {
    const control = new AbortController();
    setConnectionError(false);
    if (bookId && area !== "character") {
      fetch(path + "/media?cast=1", { signal: control.signal, cache: "no-store" })
        .then((res) => (res.ok ? res.json() : []))
        .then((rows) => {
          if (!control.signal.aborted) setCast(rows);
        })
        .catch(() => {
          if (!control.signal.aborted) setCast([]);
        });
    }
    Promise.all(
      [path + (bookId ? "/ai-settings" : "/settings"), path + "/media"].map((url) =>
        fetch(url, { signal: control.signal, cache: "no-store" }).then((res) => {
          if (!res.ok) throw Error();
          return res.json();
        }),
      ),
    )
      .then(([provider, media]) => {
        if (!control.signal.aborted) {
          setSettings(provider);
          setAssets(media);
        }
      })
      .catch(() => {
        if (!control.signal.aborted) setConnectionError(true);
      });
    return () => {
      control.abort();
      abort.current?.abort();
    };
  }, [path, bookId, revision, area]);
  useEffect(() => {
    if (!catalog || !settings) return;
    setModels({
      image: preferredModel(settings.apiEndpoint, "image", catalog.image),
      speech: preferredModel(settings.apiEndpoint, "speech", catalog.speech),
    });
  }, [catalog, settings]);
  const available = catalog?.[mode] ?? [];
  const voices = speechVoices(model);
  const selectedVoice = voices.includes(voice) ? voice : voices[0];
  const speakers = cast.filter((c) => c.voiceProfile);
  const assignments = chatAudio ? undefined : roles;
  const plan =
    mode === "speech" && text.length <= maxSpeech
      ? narrationPlan(
          text.trim(),
          { voice: selectedVoice, speed: effectiveSpeed, instructions },
          assignments,
          cast,
        )
      : [];
  const parts = plan?.length ?? 0;
  const castIssue =
    !!assignments &&
    (!plan ||
      plan.some((part) => !voices.includes(part.profile.voice) || part.profile.speed > speedLimit));
  const tooMany = parts > MAX_SPEECH_REQUESTS;
  const multivoice = !!speakers.length && !chatAudio && lines.length > 1;

  function pickSpeaker(id: string) {
    const profile = speakers.find((c) => c.id === id)?.voiceProfile;
    setSpeaker(id);
    setVoice(profile?.voice ?? "alloy");
    setSpeed(profile?.speed ?? 1);
    setInstructions(profile?.instructions ?? narration);
  }
  function applyVoice() {
    context.setVoiceProfile?.({ voice: selectedVoice, speed: effectiveSpeed, instructions });
    toast.success(
      tr(
        "Stimme übernommen. Speichere die Figur, um sie im Buch zu verwenden.",
        "Voice applied. Save the character to use it in your book.",
      ),
    );
    close();
  }
  const canStart =
    !!settings?.hasApiKey &&
    !loading &&
    !pending &&
    !applying &&
    !uploading &&
    modelKind(model) === mode;
  const audition =
    mode === "speech" && !assignments && text.trim().length > 240 ? auditionText(text) : "";
  const canSubmit =
    canStart &&
    (mode === "image"
      ? !!prompt.trim() && prompt.length <= MAX_IMAGE_PROMPT
      : !!text.trim() && text.length <= maxSpeech && !castIssue && !tooMany);
  function stop() {
    abort.current?.abort();
    setPending(false);
  }
  function dismiss() {
    if (
      pending &&
      !confirm(
        tr(
          "Erstellung abbrechen? Bereits gesendete Anfragen können Kosten verursachen.",
          "Cancel generation? Requests already sent may still be billed.",
        ),
      )
    )
      return;
    if (!applying) {
      stop();
      close();
    }
  }
  function addReference(id: string) {
    setReferences((prev) => (prev.length >= MAX_REFERENCES || prev.includes(id) ? prev : [...prev, id]));
  }
  async function uploadReference(file?: File) {
    if (!file || uploading || pending) return;
    setFailure("");
    if (
      !["image/jpeg", "image/png", "image/webp"].includes(file.type) ||
      file.size > MAX_REFERENCE_BYTES
    ) {
      setFailure(
        tr("Verwende PNG, JPG oder WebP mit höchstens 12 MB.", "Use PNG, JPG or WebP up to 12 MB."),
      );
      return;
    }
    setUploading(true);
    try {
      const data = new FormData();
      data.append("file", file);
      data.append("title", file.name);
      data.append("studio", "1");
      if (bookId) data.append("bookId", bookId);
      const response = await fetch("/api/upload", { method: "POST", body: data });
      if (!response.ok) throw Error();
      const { asset }: { asset: StudioAsset } = await response.json();
      setAssets((prev) => [asset, ...prev]);
      setActive(asset);
      addReference(asset.id);
      context.onCreated?.(asset);
      toast.success(tr("In der lokalen Mediathek gespeichert.", "Saved in your local library."));
    } catch {
      setFailure(tr("Das Bild konnte nicht importiert werden.", "Image import failed."));
    } finally {
      setUploading(false);
    }
  }
  async function generate(sample = false) {
    if (!(sample ? canStart && audition : canSubmit) || !settings || abort.current) return;
    const control = new AbortController();
    abort.current = control;
    setPending(true);
    setFailure("");
    setProgress(undefined);
    const data = {
      title: sample ? (tr("Hörprobe · ", "Audition · ") + title).slice(0, 200) : title,
      source: sample ? undefined : context.source,
      model,
      providerVersion: settings.updatedAt,
    };
    try {
      const response = await fetch(path + "/media", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: !sample && mode === "speech" && parts > 1 ? MEDIA_STREAM : "application/json",
        },
        signal: control.signal,
        body: JSON.stringify(
          mode === "image"
            ? {
                ...data,
                kind: "image",
                prompt,
                size,
                quality,
                references: !legacy && references.length ? references : undefined,
              }
            : {
                ...data,
                kind: "speech",
                voice: selectedVoice,
                input: sample ? audition : text,
                roles: sample ? undefined : assignments,
                speed: chatAudio ? 1 : effectiveSpeed,
                instructions: model.startsWith("tts-1") ? undefined : instructions,
              },
        ),
      });
      const result = await readMedia(response, (step) => {
        if (!control.signal.aborted) setProgress(step);
      });
      if ("status" in result) {
        const error = [401, 403].includes(result.status)
          ? tr("Prüfe Schlüssel und Modellzugriff.", "Check your key and model access.")
          : result.status === 413
            ? tr(
                "Referenzen dürfen zusammen höchstens 32 MB groß sein.",
                "Combined references must not exceed 32 MB.",
              )
            : result.status === 409
              ? tr(
                  "Verbindung geändert. Lade die Einstellungen neu.",
                  "Connection changed. Reload your settings.",
                )
              : result.status === 429
                ? tr("Anfragelimit erreicht oder kein Guthaben.", "Rate limit or quota reached.")
                : tr(
                    "Erstellung fehlgeschlagen. Prüfe Modell, Eingabe und Zugang.",
                    "Generation failed. Check the model, input and access.",
                  );
        throw Error(error + " (" + result.status + ")");
      }
      const { asset } = result;
      if (control.signal.aborted) return;
      setActive(asset);
      setAssets((prev) => [asset, ...prev]);
      context.onCreated?.(asset);
      if (window.innerWidth <= 860)
        requestAnimationFrame(() => preview.current?.scrollIntoView({ block: "start" }));
      toast.success(tr("In der Mediathek gespeichert.", "Saved in your media library."));
    } catch (error) {
      if (!control.signal.aborted)
        setFailure(
          error instanceof Error ? error.message : tr("Verbindung unterbrochen.", "Disconnected."),
        );
    } finally {
      if (abort.current === control) {
        abort.current = null;
        setPending(false);
      }
    }
  }
  async function apply(asset: StudioAsset) {
    setApplying(true);
    setFailure("");
    try {
      if (
        !(await context.apply?.(
          asset.url,
          asset.model === UPLOADED_ART || asset.url.startsWith("/atelier/") ? "manual" : "ai",
        ))
      )
        throw Error();
      toast.success(tr("Bild übernommen.", "Image applied."));
      close();
    } catch {
      setFailure(
        tr(
          "Das Ziel wurde geändert oder konnte nicht gespeichert werden. Öffne das Atelier erneut. Dein Bild bleibt in der Mediathek.",
          "The target changed or could not be saved. Reopen Media Studio. The image remains in your media library.",
        ),
      );
    } finally {
      setApplying(false);
    }
  }
  const sizes = [tr("Quadrat", "Square"), tr("Hochformat", "Portrait"), tr("Querformat", "Landscape")];
  const styles = [
    tr("Aquarell auf rauem Papier", "Watercolor on rough paper"),
    tr("Tusche und feine Schraffur", "Ink and fine crosshatching"),
    tr("Filmisches Gegenlicht", "Cinematic backlight"),
  ];
  const images = assets.filter((a) => a.kind === "image");
  const attached = legacy
    ? []
    : references
        .map((id) => images.find((image) => image.id === id))
        .filter((a): a is StudioAsset => !!a);
  const maxRefs = references.length >= MAX_REFERENCES;
  const shortName = (asset: StudioAsset) =>
    asset.title.replace(/[\\/:*?"<>|]/g, "-").slice(0, 75) + "." + asset.url.split(".").at(-1);
  return (
    <Dialog
      open
      onOpenChange={(v) => {
        if (!v) dismiss();
      }}
    >
      <DialogContent className="media-dialog">
        <header>
          <div>
            <DialogTitle>
              <Palette size={22} />
              {tr("Medienatelier", "Media Studio")}
            </DialogTitle>
            <p>{title}</p>
          </div>
          <div role="group" aria-label={tr("Medienart", "Media type")}>
            {(["image", "speech"] as const).map((kind) => (
              <button
                type="button"
                disabled={pending || uploading || applying}
                key={kind}
                aria-pressed={kind === mode}
                onClick={() => {
                  if (mode === kind) return;
                  setMode(kind);
                  setFailure("");
                  setActive(undefined);
                }}
              >
                {kind === "image" ? <Images size={17} /> : <AudioLines size={17} />}
                {kind === "image" ? tr("Bild", "Image") : tr("Vertonung", "Speech")}
              </button>
            ))}
          </div>
        </header>
        <div className="media-layout">
          <section>
            {connectionError || (settings && !settings.hasApiKey) ? (
              <div className="media-warning">
                <p>
                  {connectionError
                    ? tr("Verbindung nicht verfügbar.", "Connection unavailable.")
                    : tr(
                        "Speichere deinen OpenAI-Schlüssel in den zentralen Einstellungen.",
                        "Save your OpenAI key in shared settings.",
                      )}
                </p>
                <div className="media-row">
                  {settings && (
                    <AISetup
                      bookId={settings.inherited === false ? bookId : undefined}
                      onClose={() => setRevision((n) => n + 1)}
                    />
                  )}
                  <button type="button" onClick={() => setRevision((n) => n + 1)}>
                    <RefreshCw size={14} />
                    {tr("Erneut prüfen", "Check again")}
                  </button>
                </div>
              </div>
            ) : (
              <div className="media-row">
                <label>
                  {mode === "image"
                    ? tr("Bildmodell", "Image model")
                    : tr("Sprachsynthese", "Text to speech")}
                  {available.length ? (
                    <select
                      value={model}
                      disabled={pending}
                      onChange={(e) => setModels({ ...models, [mode]: e.target.value })}
                    >
                      {available.map((id) => (
                        <option key={id}>{id}</option>
                      ))}
                    </select>
                  ) : (
                    <input
                      disabled={pending || loading || !settings}
                      value={model}
                      onChange={(e) => setModels({ ...models, [mode]: e.target.value })}
                      placeholder={
                        loading || !settings
                          ? tr("Modelle laden …", "Loading models…")
                          : tr("Modell-ID", "Model ID")
                      }
                    />
                  )}
                </label>
                <button
                  className="media-refresh"
                  type="button"
                  disabled={!settings || pending || loading}
                  onClick={reload}
                  aria-label={tr("Modelle aktualisieren", "Refresh models")}
                >
                  <RefreshCw size={16} className={loading ? "animate-spin" : ""} />
                </button>
              </div>
            )}
            {!loading && settings?.hasApiKey && (failed || (catalog && !available.length)) && (
              <small>
                {tr(
                  "Kein passendes Modell gefunden. Du kannst eine kompatible Modell-ID eingeben.",
                  "No matching models found. Enter a compatible model ID manually.",
                )}
              </small>
            )}
            <fieldset disabled={pending || applying || uploading}>
              {mode === "image" ? (
                <>
                  <label>
                    {tr("Bildbeschreibung", "Image prompt")}
                    <textarea
                      value={prompt}
                      maxLength={MAX_IMAGE_PROMPT}
                      rows={7}
                      onChange={(e) => setPrompt(e.target.value)}
                    />
                  </label>
                  {initial.length > MAX_IMAGE_PROMPT && (
                    <small>
                      {tr(
                        "Der Kontext wurde auf 4.000 Zeichen gekürzt.",
                        "Context shortened to 4,000 characters.",
                      )}
                    </small>
                  )}
                  {settings?.hasApiKey && (
                    <MediaBrief
                      kind="image"
                      bookId={bookId}
                      provider={settings}
                      text={prompt}
                      apply={setPrompt}
                    />
                  )}
                  <div className="media-styles">
                    {styles.map((style) => (
                      <button
                        type="button"
                        key={style}
                        disabled={prompt.length + style.length + 2 > MAX_IMAGE_PROMPT}
                        onClick={() => setPrompt(prompt + "\n\n" + style)}
                      >
                        <Plus size={12} />
                        {style}
                      </button>
                    ))}
                  </div>
                  {cast.length > 0 && (
                    <div className="media-cast">
                      <span>{tr("Figur zur Beschreibung hinzufügen", "Add character to prompt")}</span>
                      <div>
                        {cast.map((c) => {
                          const line = [c.name, c.appearance].filter(Boolean).join(" · ");
                          const portrait = images.find((a) => a.url === c.imageUrl);
                          return (
                            <button
                              key={c.id}
                              type="button"
                              disabled={
                                prompt.includes(line) ||
                                prompt.length + line.length + 2 > MAX_IMAGE_PROMPT
                              }
                              onClick={() => {
                                setPrompt((prev) => prev + "\n\n" + line);
                                if (portrait && !legacy && !maxRefs) addReference(portrait.id);
                              }}
                            >
                              {portrait ? <img alt="" src={portrait.url} /> : <Plus size={14} />}
                              {c.name}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                  <div className="media-row">
                    <label>
                      {tr("Format", "Format")}
                      <select
                        disabled={model === "dall-e-2"}
                        value={model === "dall-e-2" ? "1024x1024" : size}
                        onChange={(e) => setSize(e.target.value)}
                      >
                        {imageFormats.map((s, i) => (
                          <option key={s} value={s}>
                            {sizes[i]}
                          </option>
                        ))}
                      </select>
                    </label>
                    {!legacy && (
                      <label>
                        {tr("Qualität", "Quality")}
                        <select value={quality} onChange={(e) => setQuality(e.target.value)}>
                          <option value="low">{tr("Entwurf", "Draft")}</option>
                          <option value="medium">{tr("Mittel", "Medium")}</option>
                          <option value="high">{tr("Hoch", "High")}</option>
                        </select>
                      </label>
                    )}
                  </div>
                  {!legacy && (
                    <div className="references">
                      <div className="media-row">
                        <label>
                          {tr("Bildreferenzen mitsenden", "Send reference images")} · {references.length}
                          /{MAX_REFERENCES}
                          <select
                            value=""
                            disabled={maxRefs || !images.length}
                            onChange={(e) => addReference(e.target.value)}
                          >
                            <option value="" disabled>
                              {maxRefs
                                ? tr("Maximum erreicht", "Limit reached")
                                : tr("Aus Mediathek wählen", "Choose from library")}
                            </option>
                            {images.map((a, i) => (
                              <option value={a.id} disabled={references.includes(a.id)} key={a.id}>
                                {images.length - i} · {a.title}
                              </option>
                            ))}
                          </select>
                        </label>
                        <input
                          ref={fileInput}
                          hidden
                          type="file"
                          accept="image/png,image/jpeg,image/webp"
                          onChange={(e) => {
                            void uploadReference(e.target.files?.[0]);
                            e.target.value = "";
                          }}
                        />
                        <button
                          type="button"
                          disabled={maxRefs || !settings}
                          onClick={() => fileInput.current?.click()}
                          title={tr(
                            "Nur lokal importieren. Erst beim Erstellen mitsenden.",
                            "Import locally. Sent only when generating.",
                          )}
                        >
                          {uploading ? (
                            <Loader2 size={16} className="animate-spin" />
                          ) : (
                            <Upload size={16} />
                          )}
                          {tr("Importieren", "Import")}
                        </button>
                      </div>
                      {attached.length > 0 && (
                        <div className="reference-preview">
                          {attached.map((a) => (
                            <button
                              type="button"
                              key={a.id}
                              title={tr("Referenz entfernen", "Remove reference") + " · " + a.title}
                              onClick={() => setReferences((prev) => prev.filter((id) => id !== a.id))}
                            >
                              <img alt={a.title} src={a.url} />
                              <X size={14} />
                            </button>
                          ))}
                          <small>
                            {tr(
                              "Diese Bilder werden mit der Beschreibung gesendet. Tippe auf ein Bild, um es abzuwählen.",
                              "These images go with your prompt. Click an image to remove it.",
                            )}
                          </small>
                        </div>
                      )}
                    </div>
                  )}
                </>
              ) : (
                <>
                  {speakers.length > 0 && (
                    <label>
                      {tr("Sprecherrolle", "Speaking role")}
                      <select value={speaker} onChange={(e) => pickSpeaker(e.target.value)}>
                        <option value="">{tr("Erzählstimme", "Narrator")}</option>
                        {speakers.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name} · {c.voiceProfile?.voice}
                          </option>
                        ))}
                      </select>
                    </label>
                  )}
                  <label>
                    {tr("Sprechtext", "Script")}
                    <textarea
                      value={text}
                      rows={5}
                      onChange={(e) => {
                        setRoles(undefined);
                        setText(e.target.value);
                      }}
                    />
                  </label>
                  <small role={text.length > maxSpeech ? "alert" : undefined}>
                    {text.length.toLocaleString(intlLocale)} / {maxSpeech.toLocaleString(intlLocale)} ·{" "}
                    {text.length > maxSpeech
                      ? tr(
                          "Bitte Text kürzen oder Modell wechseln.",
                          "Shorten the text or change models.",
                        )
                      : parts +
                        " " +
                        (parts === 1 ? tr("Anfrage", "request") : tr("Anfragen", "requests")) +
                        " · " +
                        (realtime || parts > 1 ? "WAV" : "MP3")}
                  </small>
                  {bookId && (
                    <PronunciationPreview
                      bookId={bookId}
                      text={text}
                      apply={(next) => {
                        if (roles && scriptLines(next.trim()).length !== roles.length)
                          setRoles(undefined);
                        setText(next);
                      }}
                    />
                  )}
                  {area === "character" && settings?.hasApiKey && (
                    <MediaBrief
                      kind="audition"
                      bookId={bookId}
                      provider={settings}
                      text={text}
                      direction={model.startsWith("tts-1") ? undefined : instructions}
                      apply={setText}
                    />
                  )}
                  {multivoice && lines.length <= MAX_SPEECH_LINES && (
                    <div className="casting">
                      <button
                        type="button"
                        aria-expanded={!!assignments}
                        onClick={() =>
                          setRoles(assignments ? undefined : castSuggestions(lines, speakers))
                        }
                      >
                        <AudioLines size={17} />
                        {tr("Mit verteilten Rollen", "Multiple speakers")}
                        <span>
                          {assignments ? tr("Zurücksetzen", "Reset") : tr("Aufteilen", "Split script")}
                        </span>
                      </button>
                      {assignments && (
                        <>
                          <small>
                            {tr(
                              "Prüfe die lokal erkannten Sprecher. Jede Figur verwendet ihre gespeicherte Stimme und Sprechweise. Textänderungen setzen die Rollen zurück.",
                              "Check locally suggested speakers. Characters use their saved voice and direction. Editing the script resets casting.",
                            )}
                          </small>
                          <div className="casting-lines">
                            {lines.map(({ text, dialogue }, i) => {
                              const performer = speakers.find((s) => s.id === assignments[i]);
                              const profile = performer?.voiceProfile;
                              return (
                                <div key={i} data-dialogue={dialogue}>
                                  <p>{text}</p>
                                  <div>
                                    {performer?.imageUrl &&
                                    /^\/(api\/uploads|atelier)\//.test(performer.imageUrl) ? (
                                      <img alt="" src={performer.imageUrl} />
                                    ) : (
                                      <AudioLines size={17} />
                                    )}
                                    <select
                                      value={assignments[i] || ""}
                                      aria-label={
                                        tr("Rolle für Abschnitt ", "Speaker for line ") + (i + 1)
                                      }
                                      onChange={(event) => {
                                        const next = [...assignments];
                                        next[i] = event.target.value || null;
                                        setRoles(next);
                                      }}
                                    >
                                      <option value="">
                                        {tr("Grundstimme", "Base voice")} · {selectedVoice}
                                      </option>
                                      {speakers.map((c) => (
                                        <option
                                          key={c.id}
                                          value={c.id}
                                          disabled={
                                            !voices.includes(c.voiceProfile!.voice) ||
                                            c.voiceProfile!.speed > speedLimit
                                          }
                                        >
                                          {c.name} · {c.voiceProfile?.voice}
                                        </option>
                                      ))}
                                    </select>
                                  </div>
                                  {profile && (
                                    <small>
                                      {profile.speed.toLocaleString(intlLocale)} ×{" "}
                                      {model.startsWith("tts-1") ? "" : profile.instructions}
                                    </small>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                          {castIssue && (
                            <small role="alert">
                              {tr(
                                "Stimme oder Tempo nicht verfügbar. Ändere die Zuordnung oder das Modell.",
                                "A voice or speed is unavailable. Change the role or model.",
                              )}
                            </small>
                          )}
                          {tooMany && (
                            <small role="alert">
                              {tr(
                                "Maximal 32 Anfragen. Kürze die Szene oder fasse Rollen zusammen.",
                                "Maximum 32 requests. Shorten the scene or combine roles.",
                              )}
                            </small>
                          )}
                        </>
                      )}
                    </div>
                  )}
                  {multivoice && lines.length > MAX_SPEECH_LINES && (
                    <small>
                      {tr(
                        "Für verteilte Rollen wähle einen kürzeren Ausschnitt mit höchstens 80 Abschnitten.",
                        "For multiple voices choose a shorter excerpt with up to 80 lines.",
                      )}
                    </small>
                  )}
                  {realtime && (
                    <small role="note">
                      {tr(
                        "Realtime liest deinen Text ohne Mikrofon. Prüfe die Aufnahme auf Abweichungen vom Wortlaut.",
                        "Realtime reads the script without a microphone. Check the recording for changes to the wording.",
                      )}
                    </small>
                  )}
                  {/^(?:tts-1|gpt-4o-mini-tts)(?:-|$)/.test(model) &&
                    settings?.apiEndpoint.startsWith("https://api.openai.com/") && (
                      <small role="note">
                        {tr(
                          "OpenAI stellt dieses Modell am 6. Januar 2027 ein. Wähle nach Möglichkeit GPT-Realtime.",
                          "OpenAI retires this model on January 6, 2027. Choose GPT-Realtime if available.",
                        )}
                      </small>
                    )}
                  {chatAudio && (
                    <small role="note">
                      {tr(
                        "Dialogmodell für kurze Hörproben. Es kann den Wortlaut verändern. Für längere Lesungen wähle Realtime oder TTS.",
                        "Audio chat for short performances. It can change the wording. Choose Realtime or TTS for longer readings.",
                      )}
                    </small>
                  )}
                  <div className="media-row">
                    <label>
                      {tr("KI-Stimme", "AI voice")}
                      <select value={selectedVoice} onChange={(e) => setVoice(e.target.value)}>
                        {voices.map((v) => (
                          <option key={v} value={v}>
                            {v[0].toUpperCase() + v.slice(1)}
                          </option>
                        ))}
                      </select>
                    </label>
                    {!chatAudio && (
                      <label>
                        {tr("Tempo", "Speed")} · {effectiveSpeed.toLocaleString(intlLocale)} ×
                        <input
                          type="range"
                          min=".5"
                          max={speedLimit}
                          step=".05"
                          value={effectiveSpeed}
                          onChange={(e) => setSpeed(Number(e.target.value))}
                        />
                      </label>
                    )}
                  </div>
                  {speed > speedLimit && (
                    <small role="alert">
                      {tr(
                        "Realtime unterstützt bis zu 1,5 ×. Das Tempo wurde für diese Aufnahme begrenzt.",
                        "Realtime supports up to 1.5×. Speed is capped for this recording.",
                      )}
                    </small>
                  )}
                  {voice !== selectedVoice && (
                    <small role="alert">
                      {tr(
                        "Dieses Modell unterstützt die gespeicherte Stimme nicht. Prüfe die Auswahl.",
                        "The saved voice is unavailable for this model. Check the selection.",
                      )}
                    </small>
                  )}
                  {!model.startsWith("tts-1") && (
                    <label>
                      {tr("Sprechweise", "Voice direction")}
                      <textarea
                        value={instructions}
                        maxLength={900}
                        rows={3}
                        onChange={(e) => setInstructions(e.target.value)}
                      />
                    </label>
                  )}
                  {audition && (
                    <details className="media-audition">
                      <summary>
                        {tr("Kurze Hörprobe", "Short audition")} · {selectedVoice} · 1{" "}
                        {tr("Anfrage", "request")}
                      </summary>
                      <p>{audition}</p>
                      <small>
                        {tr(
                          "Nur dieser Auszug wird vertont. Die Probe bleibt separat in der Mediathek. Kosten möglich.",
                          "Only this excerpt will be read. The clip stays separate in your library. Charges may apply.",
                        )}
                      </small>
                      <Button
                        type="button"
                        disabled={!canStart}
                        variant="outline"
                        onClick={() => void generate(true)}
                      >
                        <AudioLines size={16} /> {tr("Hörprobe erstellen", "Create audition")}
                      </Button>
                    </details>
                  )}
                  {context.setVoiceProfile && (
                    <Button variant="outline" type="button" onClick={applyVoice}>
                      <Check size={16} />
                      {tr("Stimme für Figur übernehmen", "Use voice for character")}
                    </Button>
                  )}
                  <small>
                    {tr(
                      "Kennzeichne veröffentlichte Aufnahmen als KI-Stimme.",
                      "Disclose that recordings use an AI voice when sharing them.",
                    )}
                  </small>
                </>
              )}
            </fieldset>
            {failure && <p role="alert">{failure}</p>}
            {pending && progress && (
              <div className="recording-progress" role="status">
                <strong>
                  {progress.completed === progress.total
                    ? tr("Aufnahme wird gespeichert …", "Saving recording…")
                    : tr("Abschnitt", "Section") +
                      " " +
                      (progress.completed + 1) +
                      " / " +
                      progress.total +
                      " · " +
                      progress.voice}
                </strong>
                <progress
                  max={progress.total}
                  value={progress.completed}
                  aria-label={tr("Fertige Abschnitte", "Completed sections")}
                />
                <small>
                  {tr(
                    "Bei Abbruch wird keine Teildatei gespeichert. Begonnene Anfragen können Kosten verursachen.",
                    "Cancellation discards the partial file. Started requests may still be billed.",
                  )}
                </small>
              </div>
            )}
            <div className="media-submit">
              {settings?.hasApiKey && (
                <small>
                  {tr("Sendet die sichtbare Eingabe an ", "Sends the displayed input to ")}
                  <b>{settings.apiEndpoint.split("/")[2]}</b>.{" "}
                  {mode === "image" && attached.length > 0 && (
                    <strong>
                      {attached.length} {tr("Bild(er) angehängt.", "image(s) attached.")}{" "}
                    </strong>
                  )}
                  {tr("Kosten möglich.", "Charges may apply.")}
                </small>
              )}
              {pending ? (
                <Button type="button" variant="outline" onClick={stop}>
                  <Square size={15} />
                  {tr("Stoppen", "Stop")}
                </Button>
              ) : (
                <Button type="button" disabled={!canSubmit} onClick={() => void generate()}>
                  {mode === "image" ? <ImagePlus /> : <AudioLines />}
                  {mode === "image"
                    ? tr("Bild erstellen", "Generate image")
                    : tr("Vertonen", "Generate speech")}
                  {mode === "speech" && parts > 1 && " · " + parts + " " + tr("Anfragen", "requests")}
                </Button>
              )}
            </div>
          </section>
          <aside>
            <div
              ref={preview}
              className="media-preview"
              data-empty={!active}
              data-audio={mode === "speech"}
            >
              {pending ? (
                <div role="status">
                  <Loader2 size={26} className="animate-spin" />
                  {mode === "image"
                    ? tr("Bild entsteht …", "Creating artwork…")
                    : tr("Stimme wird aufgenommen …", "Generating voice…")}
                </div>
              ) : active ? (
                active.kind === "image" ? (
                  <img src={active.url} alt={active.title} />
                ) : (
                  <div>
                    <AudioLines size={54} />
                    <strong>{active.title}</strong>
                    <audio key={active.id} controls preload="metadata" src={active.url} />
                  </div>
                )
              ) : (
                <div>
                  {mode === "image" ? <Images size={30} /> : <AudioLines size={35} />}
                  <strong>
                    {mode === "image"
                      ? tr("Dein Bildentwurf", "Your illustration")
                      : tr("Deine Hörprobe", "Your narration")}
                  </strong>
                  <small>{tr("Hier kannst du das Ergebnis prüfen.", "Review the result here.")}</small>
                </div>
              )}
            </div>
            {active && !pending && (
              <>
                <small>
                  {tr("Aus Mediathek", "Library item")} ·{" "}
                  {active.model === UPLOADED_ART ? tr("Import", "Imported") : active.model} ·{" "}
                  {active.voice || active.title}
                </small>
                <div className="media-row">
                  <a download={shortName(active)} href={active.url}>
                    <Download size={15} />
                    {tr("Download", "Download")}
                  </a>
                  {active.kind === "image" && !legacy && !references.includes(active.id) && (
                    <button
                      type="button"
                      disabled={pending || maxRefs}
                      onClick={() => addReference(active.id)}
                    >
                      <Plus size={14} />
                      {tr("Als Referenz", "Use as reference")}
                    </button>
                  )}
                  {active.kind === "image" && context.apply && (
                    <Button type="button" disabled={applying} onClick={() => apply(active)}>
                      <Check size={16} />
                      {applyLabel}
                    </Button>
                  )}
                </div>
              </>
            )}
            {active?.review && !pending && <TranscriptCheck key={active.id} review={active.review} />}
            <MediaLibrary
              assets={assets}
              active={active}
              pending={pending}
              source={context.source}
              project={!!bookId}
              select={(item) => {
                setActive(item);
                setMode(item.kind === "image" ? "image" : "speech");
                setFailure("");
                preview.current?.scrollIntoView({ block: "nearest" });
              }}
            />
          </aside>
        </div>
      </DialogContent>
    </Dialog>
  );
}
