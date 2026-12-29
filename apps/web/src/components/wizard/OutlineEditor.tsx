"use client";
import { useState } from "react";
import {
  BookOpen,
  Users,
  GitBranch,
  Globe2,
  Plus,
  ChevronDown,
  ArrowUp,
  ArrowDown,
  Trash2,
} from "lucide-react";
import { useI18n } from "@/components/locale-provider";
import MediaStudio from "@/components/MediaStudio";
import type { StudioAsset, VoiceProfile } from "@/lib/ai/media";

type Person = {
  name: string;
  role: string;
  description: string;
  personality: string;
  appearance: string;
  motivation: string;
  backstory: string;
  arc: string;
  imageUrl?: string | null;
  voiceProfile?: VoiceProfile;
};
type Place = { name: string; type: string; description: string; imageUrl?: string | null };
type Event = { title: string; type: string; description: string };
type Chapter = { title: string; summary: string };
export type Outline = {
  book: {
    title: string;
    description: string;
    genre: string;
    targetAudience: string;
    writingStyle: string;
    coverUrl?: string;
  };
  characters: Person[];
  plotPoints: Event[];
  worldElements: Place[];
  chapterOutline: Chapter[];
};
type Part = Exclude<keyof Outline, "book">;
type Row = Outline[Part][number];
type Props = {
  value: Outline;
  change: (draft: Outline) => void;
  onCreated: (asset: StudioAsset) => void;
};
const empty = {
  characters: {
    name: "",
    role: "supporting",
    description: "",
    personality: "",
    appearance: "",
    motivation: "",
    backstory: "",
    arc: "",
  },
  plotPoints: { title: "", type: "rising_action", description: "" },
  worldElements: { name: "", type: "location", description: "" },
  chapterOutline: { title: "", summary: "" },
} satisfies Record<Part, Row>;

export function validOutline(value: Outline) {
  return (
    !!value.book.title.trim() &&
    value.chapterOutline.length > 0 &&
    [...value.characters, ...value.worldElements].every((c) => c.name.trim()) &&
    [...value.plotPoints, ...value.chapterOutline].every((c) => c.title.trim())
  );
}

export default function OutlineEditor({ value, change, onCreated }: Props) {
  const { t } = useI18n(),
    tr = (de: string, en: string) => t({ de, en });
  const [part, setPart] = useState<Part>("characters");
  const [index, setIndex] = useState<number | null>(0);
  const parts = [
    { id: "characters", label: tr("Figuren", "Characters"), icon: Users },
    { id: "plotPoints", label: tr("Handlung", "Plot"), icon: GitBranch },
    { id: "worldElements", label: tr("Welt", "World"), icon: Globe2 },
    { id: "chapterOutline", label: tr("Kapitel", "Chapters"), icon: BookOpen },
  ] as const;
  const roleOptions = {
    protagonist: "Protagonist",
    antagonist: "Antagonist",
    supporting: tr("Nebenrolle", "Supporting"),
    minor: tr("Kleine Rolle", "Minor"),
  };
  const plotOptions = {
    hook: tr("Einstieg", "Hook"),
    rising_action: tr("Steigende Handlung", "Rising action"),
    climax: tr("Höhepunkt", "Climax"),
    falling_action: tr("Fallende Handlung", "Falling action"),
    resolution: tr("Auflösung", "Resolution"),
  };
  const worldOptions = {
    location: tr("Ort", "Location"),
    item: tr("Gegenstand", "Object"),
    concept: tr("Konzept", "Concept"),
    organization: tr("Organisation", "Organization"),
  };
  const book = value.book;
  const bookField = (fields: Partial<Outline["book"]>) =>
    change({ ...value, book: { ...book, ...fields } });
  const entries: Row[] = value[part];
  const replace = (rows: Row[]) => change({ ...value, [part]: rows });
  function update(i: number, fields: Partial<Person & Place & Event & Chapter>) {
    replace(entries.map((r, j) => (i === j ? { ...r, ...fields } : r)));
  }
  function move(i: number, by: number) {
    const rows = entries.slice();
    rows.splice(i + by, 0, ...rows.splice(i, 1));
    replace(rows);
    setIndex(i + by);
  }
  return (
    <>
      <div className="story-fields">
        <label>
          {tr("Buchtitel", "Book title")}
          <input
            className="story-title"
            value={book.title}
            required
            onChange={(e) => bookField({ title: e.target.value })}
          />
        </label>
        <label>
          {tr("Klappentext", "Blurb")}
          <textarea
            value={book.description}
            rows={3}
            onChange={(e) => bookField({ description: e.target.value })}
          />
        </label>
        <details>
          <summary>
            {book.genre || "Genre"} · {book.targetAudience || tr("Zielgruppe", "Audience")} ·{" "}
            {tr("Stil", "Style")}
          </summary>
          <div className="story-fields">
            <div className="story-pair">
              <label>
                Genre
                <input value={book.genre} onChange={(e) => bookField({ genre: e.target.value })} />
              </label>
              <label>
                {tr("Zielgruppe", "Audience")}
                <input
                  value={book.targetAudience}
                  onChange={(e) => bookField({ targetAudience: e.target.value })}
                />
              </label>
            </div>
            <label>
              {tr("Stil", "Style")}
              <input
                value={book.writingStyle}
                onChange={(e) => bookField({ writingStyle: e.target.value })}
              />
            </label>
          </div>
        </details>
      </div>
      <div className="story-tabs" role="group" aria-label={tr("Konzept bearbeiten", "Edit outline")}>
        {parts.map(({ id, label, icon: Icon }) => (
          <button
            type="button"
            aria-pressed={id === part}
            key={id}
            onClick={() => {
              setPart(id);
              setIndex(0);
            }}
          >
            <Icon size={16} /> {label} <small>{value[id].length}</small>
          </button>
        ))}
      </div>
      <div className="story-rows">
        {entries.map((row, i) => {
          const title = "name" in row ? row.name : row.title;
          const description = "summary" in row ? row.summary : row.description;
          const isChapter = "summary" in row;
          const person = "role" in row ? row : null;
          const image = "imageUrl" in row ? row.imageUrl : null;
          const options: Record<string, string> = person
            ? roleOptions
            : part === "worldElements"
              ? worldOptions
              : plotOptions;
          const code = person?.role || ("type" in row ? row.type : "");
          const expanded = index === i;
          return (
            <section className="story-entry" key={part + i}>
              <button
                className="story-toggle"
                type="button"
                aria-expanded={expanded}
                onClick={() => setIndex(expanded ? null : i)}
              >
                {image ? <img alt="" src={image} /> : <span>{String(i + 1).padStart(2, "0")}</span>}
                <strong>{title || tr("Ohne Namen", "Untitled")}</strong>
                {code && <small>{options[code] || code}</small>}
                <ChevronDown size={16} />
              </button>
              {expanded && (
                <div className="story-fields">
                  <div className="story-pair">
                    <label>
                      {"name" in row ? tr("Name", "Name") : tr("Titel", "Title")}
                      <input
                        required
                        value={title}
                        onChange={(e) =>
                          update(i, "name" in row ? { name: e.target.value } : { title: e.target.value })
                        }
                      />
                    </label>
                    {!isChapter && (
                      <label>
                        {person ? tr("Rolle", "Role") : tr("Typ", "Type")}
                        <select
                          value={code}
                          onChange={(e) =>
                            update(i, person ? { role: e.target.value } : { type: e.target.value })
                          }
                        >
                          {!Object.hasOwn(options, code) && <option value={code}>{code}</option>}
                          {Object.entries(options).map(([v, label]) => (
                            <option key={v} value={v}>
                              {label}
                            </option>
                          ))}
                        </select>
                      </label>
                    )}
                  </div>
                  <label>
                    {isChapter ? tr("Zusammenfassung", "Summary") : tr("Beschreibung", "Description")}
                    <textarea
                      rows={3}
                      value={description}
                      onChange={(e) =>
                        update(
                          i,
                          isChapter ? { summary: e.target.value } : { description: e.target.value },
                        )
                      }
                    />
                  </label>
                  {person && (
                    <details>
                      <summary>
                        {tr(
                          "Aussehen, Persönlichkeit und Entwicklung",
                          "Appearance, personality and arc",
                        )}
                      </summary>
                      <div className="story-fields">
                        {(
                          [
                            ["appearance", tr("Aussehen", "Appearance")],
                            ["personality", tr("Persönlichkeit", "Personality")],
                            ["motivation", "Motivation"],
                            ["backstory", tr("Vorgeschichte", "Backstory")],
                            ["arc", tr("Entwicklung", "Character arc")],
                          ] as const
                        ).map(([key, label]) => (
                          <label key={key}>
                            {label}
                            <textarea
                              rows={2}
                              value={person[key] ?? ""}
                              onChange={(e) => update(i, { [key]: e.target.value })}
                            />
                          </label>
                        ))}
                      </div>
                    </details>
                  )}
                  <div className="story-actions">
                    <MediaStudio
                      label={person ? tr("Porträt & Stimme", "Portrait & voice") : undefined}
                      context={() => ({
                        area: person
                          ? "character"
                          : isChapter
                            ? "chapter"
                            : part === "plotPoints"
                              ? "plot"
                              : "world",
                        title,
                        text: description || title,
                        description: [
                          book.genre,
                          person?.appearance,
                          description,
                          person?.personality,
                          person?.motivation,
                          book.description,
                        ]
                          .filter(Boolean)
                          .join("\n"),
                        delivery: person?.personality,
                        voiceProfile: person?.voiceProfile,
                        setVoiceProfile: person
                          ? (voiceProfile) => update(i, { voiceProfile })
                          : undefined,
                        apply:
                          "name" in row
                            ? (url) => {
                                update(i, { imageUrl: url });
                                return true;
                              }
                            : undefined,
                        onCreated,
                      })}
                    />
                    {person?.voiceProfile && (
                      <small>
                        {person.voiceProfile.voice} · {person.voiceProfile.speed} ×
                      </small>
                    )}
                    {image && (
                      <button type="button" onClick={() => update(i, { imageUrl: null })}>
                        {tr("Bild entfernen", "Remove image")}
                      </button>
                    )}
                    <div />
                    <button
                      type="button"
                      disabled={i === 0}
                      aria-label={tr("Nach oben", "Move up")}
                      onClick={() => move(i, -1)}
                    >
                      <ArrowUp size={16} />
                    </button>
                    <button
                      type="button"
                      disabled={i === entries.length - 1}
                      aria-label={tr("Nach unten", "Move down")}
                      onClick={() => move(i, 1)}
                    >
                      <ArrowDown size={16} />
                    </button>
                    <button
                      type="button"
                      disabled={isChapter && entries.length === 1}
                      aria-label={tr("Eintrag entfernen", "Remove entry")}
                      onClick={() => {
                        if (
                          title &&
                          !confirm(
                            tr(
                              "Eintrag aus dem Konzept entfernen?",
                              "Remove this entry from the outline?",
                            ),
                          )
                        )
                          return;
                        replace(entries.filter((_, j) => i !== j));
                        setIndex(null);
                      }}
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                </div>
              )}
            </section>
          );
        })}
        <button
          type="button"
          className="story-add"
          disabled={entries.length >= 100}
          onClick={() => {
            replace([...entries, { ...empty[part] }]);
            setIndex(entries.length);
          }}
        >
          <Plus size={15} />
          {tr("Eintrag ergänzen", "Add entry")}
        </button>
      </div>
    </>
  );
}
