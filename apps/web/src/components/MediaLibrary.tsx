"use client";
import { useState } from "react";
import { AudioLines, CheckCircle2, FileSearch, Search } from "lucide-react";
import { useI18n } from "./locale-provider";
import type { StudioAsset } from "@/lib/ai/media";
import type { SpeechReview } from "@/lib/ai/speech-review";

export function TranscriptCheck({ review }: { review: SpeechReview }) {
  const { t } = useI18n();
  const tr = (de: string, en: string) => t({ de, en });
  const all = review.total === review.checked;
  const changed = review.differences > 0;
  return (
    <details className="transcript-check" data-warning={!all || changed} open={changed}>
      <summary>
        {!all || changed ? <FileSearch size={16} /> : <CheckCircle2 size={16} />}
        {changed
          ? review.differences +
            " " +
            (review.differences === 1
              ? tr("Abweichung im Transkript", "transcript difference")
              : tr("Abweichungen im Transkript", "transcript differences"))
          : all
            ? tr("Wortlaut im Transkript stimmt überein", "Transcript matches script")
            : tr("Transkript unvollständig", "Incomplete transcript")}
      </summary>
      {review.samples.map((item, index) => (
        <div key={index}>
          <small>
            {tr("Teil", "Part")} {item.part} · {item.voice}
          </small>
          <div>
            {item.expected && <del>{item.expected}</del>}
            {item.spoken && <ins>{item.spoken}</ins>}
          </div>
        </div>
      ))}
      <small>
        {review.checked} / {review.total} {tr("Teile geprüft", "parts checked")}.{" "}
        {tr(
          "Vergleich mit dem Modelltranskript, ohne Satzzeichen und Großschreibung. Hör die Aufnahme zur Kontrolle an. Der Vergleich bleibt nur in diesem Fenster verfügbar.",
          "Checked against the model’s transcript, ignoring punctuation and case. Listen to verify the recording. The review is available only in this window.",
        )}
      </small>
    </details>
  );
}

type Props = {
  assets: StudioAsset[];
  active?: StudioAsset;
  source?: string;
  project: boolean;
  pending: boolean;
  select: (item: StudioAsset) => void;
};

export function MediaLibrary({ assets, active, source, project, pending, select }: Props) {
  const { t, intlLocale } = useI18n();
  const tr = (de: string, en: string) => t({ de, en });
  const [query, setQuery] = useState("");
  const [kind, setKind] = useState("");
  const search = query.trim().toLocaleLowerCase();
  const local = source && assets.some((item) => item.source === source);
  const items = assets.filter(
    (item) =>
      (!kind ||
        (kind === "here"
          ? item.source === source
          : kind === "speech"
            ? item.kind !== "image"
            : item.kind === kind)) &&
      (!search || [item.title, item.model, item.voice].join(" ").toLocaleLowerCase().includes(search)),
  );
  const format = new Intl.DateTimeFormat(intlLocale, { dateStyle: "short", timeStyle: "short" });
  return (
    <div className="media-shelf">
      <h3>
        {tr("Mediathek", "Media library")}{" "}
        <span>
          {kind || query ? items.length + " / " : ""}
          {assets.length}
        </span>
      </h3>
      {!assets.length && (
        <small>
          {project
            ? tr(
                "Bilder und Aufnahmen bleiben in diesem Buch verfügbar.",
                "Images and recordings remain available in this book.",
              )
            : tr(
                "Verfügbar in deiner persönlichen Mediathek.",
                "Available in your personal media library.",
              )}
        </small>
      )}
      {assets.length >= 4 && (
        <section className="shelf-tools">
          <label>
            <Search size={15} />
            <input
              aria-label={tr("Mediathek durchsuchen", "Search media library")}
              type="search"
              placeholder={tr("Titel, Stimme, Modell", "Title, voice, model")}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </label>
          <select
            aria-label={tr("Medien filtern", "Filter media")}
            value={kind}
            onChange={(e) => setKind(e.target.value)}
          >
            <option value="">{tr("Alle", "All")}</option>
            <option value="image">{tr("Bilder", "Images")}</option>
            <option value="speech">{tr("Aufnahmen", "Recordings")}</option>
            {local && <option value="here">{tr("Hier erstellt", "From here")}</option>}
          </select>
        </section>
      )}
      {assets.length > 0 && items.length === 0 && (
        <small role="status">{tr("Keine passenden Medien.", "No matching media.")}</small>
      )}
      <div>
        {items.map((item) => (
          <button
            type="button"
            key={item.id}
            aria-label={item.title}
            aria-pressed={active?.id === item.id}
            disabled={pending}
            title={[
              item.title,
              item.voice || item.model,
              item.createdAt && format.format(new Date(item.createdAt)),
            ]
              .filter(Boolean)
              .join(" · ")}
            onClick={() => select(item)}
          >
            {item.kind === "image" ? (
              <img loading="lazy" src={item.url} alt="" />
            ) : (
              <>
                <AudioLines size={20} />
                <span>{item.title}</span>
              </>
            )}
          </button>
        ))}
      </div>
    </div>
  );
}
