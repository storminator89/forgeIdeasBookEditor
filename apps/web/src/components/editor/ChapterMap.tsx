"use client";
import { useEffect, useMemo, useState } from "react";
import { type Route } from "next";
import { useRouter } from "next/navigation";
import {
  ArrowUpRight,
  Check,
  Plus,
  Link2Off,
  Loader2,
  RotateCw,
  Sparkles,
  MapPin,
  Waypoints,
} from "lucide-react";
import { useI18n } from "../locale-provider";
import { Button } from "../ui/button";
import StoryDictionary from "../StoryDictionary";
import MediaStudio from "../MediaStudio";
import SectionHeading from "./SectionHeading";
import { rememberPassage } from "@/lib/passage-hop";
import { type StoryMap, type ChapterTrack, type StoryEntity, termKey } from "@/lib/story-index";

type Props = {
  bookId: string;
  discoverAction?: React.ReactNode;
  revision: object;
  ask: (prompt: string) => void;
  profile: (item: StoryEntity) => void;
};
type Cell = { entity: string; chapter: string };
function phase(chapter: ChapterTrack, item: StoryEntity) {
  const linked = chapter.links.includes(item.id);
  if (chapter.hits[item.id]) return linked ? "both" : "mention";
  return linked ? "plan" : "empty";
}
export default function ChapterMap({ bookId, ask, profile, revision, discoverAction }: Props) {
  const [book, setBook] = useState<StoryMap>();
  const [filter, setFilter] = useState<"all" | StoryEntity["kind"]>("all");
  const [search, setSearch] = useState("");
  const [focus, setFocus] = useState<Cell>();
  const [refresh, update] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<"load" | "stale" | "save">();
  const router = useRouter();
  const path = "/api/books/" + bookId + "/story-map";
  const { t, intlLocale } = useI18n();
  const tr = (de: string, en: string) => t({ de, en });
  useEffect(() => {
    const control = new AbortController();
    setError(undefined);
    fetch(path, { signal: control.signal, cache: "no-store" })
      .then(async (r) => {
        if (!r.ok) throw Error();
        return r.json();
      })
      .then((data: StoryMap) => {
        if (control.signal.aborted) return;
        setBook(data);
      })
      .catch(() => {
        if (!control.signal.aborted) setError("load");
      });
    return () => control.abort();
  }, [path, refresh, revision]);
  const entries = useMemo(
    () =>
      book?.entities.filter(
        (row) =>
          (filter === "all" || filter === row.kind) && termKey(row.label).includes(termKey(search)),
      ) ?? [],
    [book, filter, search],
  );
  const tabs = {
    all: tr("Alle", "All"),
    character: tr("Figuren", "Characters"),
    plot: tr("Handlung", "Plot"),
    world: tr("Welt", "World"),
  };
  const item = entries.find((e) => e.id === focus?.entity) ?? entries[0];
  const chapter = book?.chapters.find((e) => e.id === focus?.chapter) ?? book?.chapters[0];
  const hit = chapter && item && chapter.hits[item.id];
  const linked = chapter && item && chapter.links.includes(item.id);
  const sequence =
    book && item ? book.chapters.flatMap((c, i) => (phase(c, item) !== "empty" ? [i + 1] : [])) : [];
  const passage = hit ? hit.before + hit.match + hit.after : (chapter?.summary ?? "");
  const highest = useMemo(
    () => book?.chapters.reduce((n, c) => Math.max(c.wordCount, n), 1) ?? 1,
    [book],
  );
  const total = useMemo(() => book?.chapters.reduce((n, c) => n + c.wordCount, 0) ?? 0, [book]);
  const chapterNo = book && chapter ? book.chapters.indexOf(chapter) + 1 : 0;
  function open(ch: ChapterTrack, match?: string) {
    if (match) rememberPassage(ch.id, match);
    router.push(("/books/" + bookId + "/chapter/" + ch.id) as Route);
  }
  async function toggle() {
    if (!item || !chapter || !book || busy || error === "stale") return;
    const { id } = item;
    setBusy(true);
    try {
      const response = await fetch(path, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "link",
          chapterId: chapter.id,
          id,
          linked: !linked,
          version: chapter.version,
        }),
      });
      if (!response.ok) {
        setError(response.status === 409 ? "stale" : "save");
        return;
      }
      const { version } = await response.json();
      setBook({
        ...book,
        chapters: book.chapters.map((row) =>
          row.id === chapter.id
            ? {
                ...row,
                version,
                links: linked ? row.links.filter((key) => key !== id) : [...row.links, id],
              }
            : row,
        ),
      });
      setError(undefined);
    } catch {
      setError("save");
    } finally {
      setBusy(false);
    }
  }
  const descriptions = {
    both: tr("Verknüpft & genannt", "Linked & mentioned"),
    plan: tr("Verknüpft", "Linked"),
    mention: tr("Im Text genannt", "Mentioned in text"),
    empty: tr("Keine Zuordnung", "No link"),
  };
  return (
    <div className="story-map">
      <SectionHeading
        title={tr("Kapitelmatrix", "Chapter map")}
        subtitle={tr(
          "Wer taucht wo auf? Gleiche deine Planung mit dem Text ab.",
          "Compare planned appearances and mentions in the manuscript.",
        )}
        edition={2}
      >
        {discoverAction}
        <StoryDictionary bookId={bookId} onSaved={() => update((i) => i + 1)} />
      </SectionHeading>
      {error && (
        <div role="alert">
          {error === "stale"
            ? tr("Das Kapitel wurde inzwischen geändert.", "The chapter has changed.")
            : tr("Die Matrix ist gerade nicht aktuell.", "The map is out of date.")}
          <Button variant="outline" type="button" onClick={() => update((i) => i + 1)}>
            <RotateCw />
            {tr("Neu laden", "Reload")}
          </Button>
        </div>
      )}
      {!book ? (
        !error && <Loader2 className="animate-spin m-auto" />
      ) : !book.entities.length || !book.chapters.length ? (
        <div className="map-empty">
          {tr(
            "Lege ein Kapitel und eine Figur, einen Handlungspunkt oder einen Ort an. Die Verbindungen erscheinen hier.",
            "Add a chapter and a character, plot point or place to see their connections.",
          )}
        </div>
      ) : (
        <>
          <div className="map-filters">
            <div>
              {(Object.keys(tabs) as (keyof typeof tabs)[]).map((id) => (
                <button
                  type="button"
                  key={id}
                  aria-pressed={id === filter}
                  onClick={() => setFilter(id)}
                >
                  {tabs[id]}
                </button>
              ))}
            </div>
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              aria-label={tr("Einträge filtern", "Filter entries")}
              placeholder={tr("Name oder Titel …", "Name or title…")}
            />
          </div>
          {entries.length === 0 ? (
            <div className="map-empty">{tr("Keine passenden Einträge.", "No matching entries.")}</div>
          ) : (
            <section className="map-panel">
              <div
                className="map-scroll"
                tabIndex={0}
                role="region"
                aria-label={tr("Kapitel und Verknüpfungen", "Chapters and links")}
              >
                <table>
                  <thead>
                    <tr>
                      <th scope="col">
                        <strong>
                          {book.chapters.length} {tr("Kapitel", "Chapters")}
                        </strong>
                        <span>
                          {total.toLocaleString(intlLocale)} {tr("Wörter", "words")}
                        </span>
                      </th>
                      {book.chapters.map((col, i) => (
                        <th key={col.id} scope="col">
                          <button type="button" onClick={() => open(col)} title={col.title}>
                            <span>
                              {String(i + 1).padStart(2, "0")} ·{" "}
                              {col.wordCount.toLocaleString(intlLocale)} {tr("W.", "w.")}
                            </span>
                            <strong>{col.title}</strong>
                            <i>
                              <b style={{ width: (100 * col.wordCount) / highest + "%" }} />
                            </i>
                          </button>
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {entries.map((row) => (
                      <tr key={row.id} data-kind={row.kind} data-picked={row === item}>
                        <th scope="row">
                          <button type="button" title={row.label} onClick={() => profile(row)}>
                            {row.imageUrl ? (
                              <img src={row.imageUrl} alt="" />
                            ) : (
                              <i aria-hidden="true">
                                {row.kind === "character" ? (
                                  Array.from(row.label)[0]
                                ) : row.kind === "plot" ? (
                                  <Waypoints size={17} />
                                ) : (
                                  <MapPin size={16} />
                                )}
                              </i>
                            )}
                            <span>{row.label}</span>
                          </button>
                        </th>
                        {book.chapters.map((col, i) => {
                          const state = phase(col, row),
                            mentions = col.hits[row.id]?.count;
                          const cellLabel = [
                            row.label,
                            tr("Kapitel", "Chapter") + " " + (i + 1),
                            descriptions[state],
                            mentions,
                          ]
                            .filter(Boolean)
                            .join(" · ");
                          return (
                            <td key={col.id}>
                              <button
                                type="button"
                                className="map-cell"
                                data-state={state}
                                aria-label={cellLabel}
                                aria-pressed={row === item && col === chapter}
                                title={cellLabel}
                                onClick={() => setFocus({ entity: row.id, chapter: col.id })}
                              >
                                {mentions ||
                                  (state === "plan" ? <Check size={16} /> : <Plus size={14} />)}
                              </button>
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="map-legend">
                {(["both", "plan", "mention"] as const).map((s) => (
                  <span key={s}>
                    <b data-state={s}>{s === "plan" ? <Check size={13} /> : "#"}</b>
                    {descriptions[s]}
                  </span>
                ))}
                <small>
                  {tr(
                    "Zahl = Nennungen. Ein Name im Text belegt keine Anwesenheit.",
                    "Number = mentions. A name in the text does not establish physical presence.",
                  )}
                </small>
              </div>
            </section>
          )}
          {chapter && item && (
            <section className="map-detail">
              <header>
                {item.imageUrl && <img alt="" src={item.imageUrl} />}
                <div>
                  <small>
                    {tabs[item.kind]} · {tr("Kapitel", "Chapter")} {chapterNo} · {chapter.title}
                  </small>
                  <h3>{item.label}</h3>
                </div>
                {item.kind !== "world" && (
                  <Button variant="outline" type="button" disabled={busy || !!error} onClick={toggle}>
                    {busy ? <Loader2 className="animate-spin" /> : linked ? <Link2Off /> : <Plus />}
                    {linked
                      ? tr("Verknüpfung lösen", "Unlink")
                      : tr("Mit Kapitel verknüpfen", "Link to chapter")}
                  </Button>
                )}
              </header>
              {hit ? (
                <blockquote>
                  {hit.before}
                  <mark>{hit.match}</mark>
                  {hit.after}
                </blockquote>
              ) : (
                <p>
                  {item.kind === "plot"
                    ? tr(
                        "Handlungspunkte werden manuell verknüpft.",
                        "Plot points are linked manually.",
                      )
                    : tr(
                        "Keine eindeutige Nennung in diesem Kapitel.",
                        "No clear mention in this chapter.",
                      )}{" "}
                  {chapter.summary && <em>{chapter.summary}</em>}
                </p>
              )}
              <footer>
                <Button type="button" onClick={() => open(chapter, hit?.match)}>
                  {hit ? tr("Zur Textstelle", "Go to passage") : tr("Kapitel öffnen", "Open chapter")}{" "}
                  <ArrowUpRight />
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() =>
                    ask(
                      [
                        tr("Prüfe die Entwicklung von ", "Check the development of ") +
                          item.label +
                          ".",
                        tr(
                          "Verknüpfungen oder Nennungen in den Kapiteln ",
                          "Links or mentions in chapters ",
                        ) +
                          (sequence.slice(0, 100).join(", ") || "—") +
                          ".",
                        tr("Fokus auf Kapitel ", "Focus on chapter ") +
                          chapterNo +
                          " · " +
                          chapter.title +
                          ".",
                        tr(
                          "Trenne belegte Textstellen von Planung und Vermutungen. Nenne zwei konkrete Verbesserungen.",
                          "Distinguish textual evidence from plans and assumptions. Suggest two specific improvements.",
                        ),
                        passage,
                      ]
                        .join("\n")
                        .slice(0, 3000),
                    )
                  }
                >
                  <Sparkles />
                  {tr("Verlauf mit Muse prüfen", "Review arc with Muse")}
                </Button>
                <MediaStudio
                  bookId={bookId}
                  context={() => ({
                    area: "chapter",
                    title: chapter.title,
                    source: chapter.id,
                    text: passage || chapter.title,
                    description: [item.label, chapter.title, passage].filter(Boolean).join("\n"),
                  })}
                  label={tr("Szene vertonen oder illustrieren", "Narrate or illustrate scene")}
                />
              </footer>
            </section>
          )}
        </>
      )}
    </div>
  );
}
