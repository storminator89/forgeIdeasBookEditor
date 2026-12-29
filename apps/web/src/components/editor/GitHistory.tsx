"use client";
import ProjectBackup from "@/components/ProjectBackup";
import { useEffect, useRef, useState } from "react";
import ChapterTrace from "./ChapterTrace";
import type { WordSource } from "@/lib/word-origin";
import {
  ArrowRight,
  Bookmark,
  Download,
  GitBranch,
  Search,
  GitCommitHorizontal,
  ListFilter,
  X,
  Loader2,
  PenLine,
  RotateCcw,
  Sparkles,
  Check,
} from "lucide-react";
import { toast } from "sonner";
import { useI18n } from "@/components/locale-provider";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import {
  chapterPath,
  entryFields,
  type DraftEntry,
  type DraftDetails,
  type DraftOrigin,
} from "@/lib/draft-history";
import { textDifferences } from "@/lib/editorial-diff";
import { manuscriptText } from "@/lib/text-statistics";

const names: Record<string, [string, string]> = {
  terms: ["Namen & Aussprache", "Names & pronunciation"],
  title: ["Titel", "Title"],
  content: ["Manuskript", "Manuscript"],
  notes: ["Notizen", "Notes"],
  status: ["Status", "Status"],
  summary: ["Zusammenfassung", "Summary"],
  name: ["Name", "Name"],
  role: ["Rolle", "Role"],
  personality: ["Persönlichkeit", "Personality"],
  arc: ["Entwicklung", "Arc"],
  motivation: ["Motivation", "Motivation"],
  appearance: ["Aussehen", "Appearance"],
  backstory: ["Vorgeschichte", "Backstory"],
  orderIndex: ["Position", "Position"],
  author: ["Autor", "Author"],
  description: ["Beschreibung", "Description"],
  genre: ["Genre", "Genre"],
  targetAudience: ["Zielgruppe", "Audience"],
  writingStyle: ["Schreibstil", "Style"],
  language: ["Sprache", "Language"],
  imageUrl: ["Bild", "Image"],
  coverUrl: ["Cover", "Cover"],
  type: ["Typ", "Type"],
  characters: ["Figuren", "Characters"],
  relationsFrom: ["Beziehungen", "Relationships"],
  chapterCharacters: ["Kapitelbesetzung", "Chapter cast"],
  chapterPlotPoints: ["Handlungspunkte", "Plot points"],
  imagePlaceholders: ["Bildplätze", "Image placeholders"],
  voiceProfile: ["Figurenstimme", "Character voice"],
  hideCoverText: ["Covertext ausblenden", "Hide cover text"],
};
const ignored = new Set(["id", "createdAt", "wordCount"]);
function human(value: unknown, labels: Record<string, string> = {}) {
  if (Array.isArray(value) && value.length && value.every((part) => typeof part?.term === "string")) {
    return value
      .map(({ term, spoken, target }) =>
        [term, spoken, target && (labels[target.slice(target.indexOf("-") + 1)] || target)]
          .filter(Boolean)
          .join(" → "),
      )
      .join("\n");
  }
  if (
    Array.isArray(value) &&
    value.length &&
    value.every((v) => v.characterId || v.relatedCharacterId || v.plotPointId)
  ) {
    return value
      .map((v) => {
        const id = v.characterId || v.relatedCharacterId || v.plotPointId;
        return [labels[id] || id, v.relationType, v.prominence, v.role, v.description]
          .filter(Boolean)
          .join(" · ");
      })
      .join("\n");
  }
  if (value == null) return "";
  if (typeof value === "string") return value;
  if (typeof value === "object" && "voice" in value && "speed" in value && "instructions" in value)
    return [String(value.voice), String(value.speed) + " ×", value.instructions]
      .filter(Boolean)
      .join(" · ");
  return JSON.stringify(value, null, 2);
}
function Changes({
  before,
  after,
  credits,
  oldNames,
  newNames,
  selection,
}: {
  selection?: { fields: string[]; active: string[]; toggle: (key: string) => void; disabled: boolean };
  oldNames?: Record<string, string>;
  newNames?: Record<string, string>;
  credits?: DraftDetails["credits"];
  before: DraftDetails["before"];
  after: DraftDetails["after"];
}) {
  const { t, locale } = useI18n();
  const keys =
    selection?.fields ??
    [...new Set([...Object.keys(before ?? {}), ...Object.keys(after ?? {})])].filter(
      (key) =>
        !ignored.has(key) &&
        human(before?.[key]) !== human(after?.[key]) &&
        !(before === null && ["[]", "false", "0"].includes(human(after?.[key]))),
    );
  if (!keys.length)
    return (
      <p className="git-empty">
        {t({ de: "Keine Unterschiede in diesem Eintrag.", en: "No differences for this entry." })}
      </p>
    );
  return (
    <div className="git-fields">
      {keys.map((key) => {
        const old = human(before?.[key], oldNames),
          next = human(after?.[key], newNames);
        const oldText = key === "content" ? manuscriptText(old) : old;
        const newText = key === "content" ? manuscriptText(next) : next;
        const changes = textDifferences(oldText, newText);
        const image = ["imageUrl", "coverUrl"].includes(key);
        const markup = key === "content" && (oldText === newText || /<img\b/i.test(old + next));
        return (
          <section key={key}>
            <h4>
              <label>
                {selection && (
                  <input
                    type="checkbox"
                    checked={selection.active.includes(key)}
                    disabled={selection.disabled}
                    onChange={() => selection.toggle(key)}
                  />
                )}
                {names[key]?.[locale === "de" ? 0 : 1] ?? key}
              </label>
              {credits?.[key] && (
                <span className="git-credit" data-origin={credits[key]}>
                  {credits[key] === "manual"
                    ? t({ de: "Ich", en: "Me" })
                    : credits[key] === "ai"
                      ? t({ de: "KI", en: "AI" })
                      : t({ de: "Ich + KI", en: "Me + AI" })}
                </span>
              )}
            </h4>
            {image ? (
              <div className="git-images">
                {[old, next].map((src, i) =>
                  src && /^\/(?:api\/uploads|atelier)\/[\w.-]+$/.test(src) ? (
                    <img
                      key={i}
                      alt={
                        i
                          ? t({ de: "Neues Bild", en: "New image" })
                          : t({ de: "Vorheriges Bild", en: "Previous image" })
                      }
                      src={src}
                    />
                  ) : null,
                )}
              </div>
            ) : null}
            <p>
              {changes.map(({ from, to, replacement }, i) => (
                <span key={i}>
                  {newText.slice(changes[i - 1]?.to ?? 0, from)}
                  {replacement && <del>{replacement}</del>}
                  {from < to && <ins>{newText.slice(from, to)}</ins>}
                </span>
              ))}
              {newText.slice(changes.at(-1)?.to ?? 0)}
            </p>
            {markup && (
              <details>
                <summary>
                  {t({
                    de: "Formatierung und Abbildungen anzeigen",
                    en: "View formatting and illustrations",
                  })}
                </summary>
                <del>{old}</del>
                <ins>{next}</ins>
              </details>
            )}
          </section>
        );
      })}
    </div>
  );
}

// The red/green preview always compares the current book to the values to
// restore. The server independently checks both the fields and journal head.
function RestoreFields({
  detail,
  busy,
  close,
  onRestore,
}: {
  detail: DraftDetails;
  busy: boolean;
  close: () => void;
  onRestore: (fields: string[]) => void;
}) {
  const { t } = useI18n();
  const tr = (de: string, en: string) => t({ de, en });
  const deleted = !detail.current;
  const fields = entryFields(detail.path)
    .filter((key) => Object.hasOwn(detail.after ?? {}, key))
    .filter(
      (key) => deleted || JSON.stringify(detail.current?.[key]) !== JSON.stringify(detail.after?.[key]),
    );
  const [picked, setPicked] = useState<string[]>(deleted ? fields : []);
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !busy) close();
      }}
    >
      <DialogContent className="git-recover">
        <header>
          <DialogTitle>{detail.labels[detail.path]}</DialogTitle>
          <p>
            {deleted
              ? tr(
                  "Der gelöschte Eintrag wird mit allen Feldern wieder angelegt.",
                  "The deleted entry will be recreated with all its fields.",
                )
              : tr(
                  "Wähle die Felder, die du zurückholen möchtest. Alles andere bleibt erhalten.",
                  "Select the fields to restore. Everything else stays as it is.",
                )}
          </p>
          {(fields.includes("relationsFrom") || fields.includes("characters") || deleted) && (
            <p>
              {tr(
                "Verknüpfungen zu gelöschten Figuren und eingehende Verweise erfordern die Buchwiederherstellung.",
                "Restore the whole book to recover links to deleted characters and incoming references.",
              )}
            </p>
          )}
          {!deleted && fields.length > 0 && (
            <label>
              <input
                type="checkbox"
                checked={picked.length === fields.length}
                disabled={busy}
                onChange={(event) => setPicked(event.target.checked ? fields : [])}
              />
              {tr("Alle Felder", "All fields")} · {picked.length}/{fields.length}
            </label>
          )}
        </header>
        <div
          className="git-comparison"
          tabIndex={0}
          role="region"
          aria-label={tr("Auswahl prüfen", "Review selection")}
        >
          {fields.length > 0 && (
            <div className="git-legend">
              <del>{tr("Aktuell", "Current")}</del>
              <ins>{tr("Nach Wiederherstellung", "After restore")}</ins>
            </div>
          )}
          <Changes
            before={detail.current}
            after={detail.after}
            oldNames={detail.references.current}
            newNames={detail.references.after}
            selection={
              deleted
                ? undefined
                : {
                    fields,
                    active: picked,
                    disabled: busy,
                    toggle: (key) =>
                      setPicked((values) =>
                        values.includes(key) ? values.filter((name) => name !== key) : [...values, key],
                      ),
                  }
            }
          />
        </div>
        <footer>
          <Button type="button" disabled={busy} variant="outline" onClick={close}>
            {tr("Abbrechen", "Cancel")}
          </Button>
          <Button type="button" disabled={busy || !picked.length} onClick={() => onRestore(picked)}>
            {busy ? <Loader2 className="animate-spin" /> : <RotateCcw />}
            {deleted
              ? tr("Eintrag zurückholen", "Recover entry")
              : tr("Auswahl wiederherstellen", "Restore selection")}
          </Button>
        </footer>
      </DialogContent>
    </Dialog>
  );
}

export type HistoryItem = { file: string; label: string };
type Props = {
  bookId: string;
  chapterId?: string;
  initialItem?: HistoryItem;
  initialSeq?: number;
  close: () => void;
};
type Index = { head: number; more: boolean; ready: boolean; entries: DraftEntry[] };
export default function GitHistory({ bookId, chapterId, initialItem, initialSeq, close }: Props) {
  const { t, intlLocale } = useI18n();
  const tr = (de: string, en: string) => t({ de, en });
  const sources: Record<DraftOrigin, string> = {
    ai: tr("KI", "AI"),
    manual: tr("Ich", "Me"),
    mixed: tr("Ich + KI", "Me + AI"),
    restore: tr("Wiederhergestellt", "Restored"),
    checkpoint: tr("Markiert", "Bookmark"),
    import: tr("Import", "Import"),
    sample: tr("Beispiel", "Sample"),
    baseline: tr("Ausgangsstand", "Starting point"),
  };
  const fileLabel = (path: string) => {
    const area = path.split("-")[0];
    return area === "chapter"
      ? tr("Kapitel", "Chapter")
      : area === "character"
        ? tr("Figur", "Character")
        : area === "world"
          ? tr("Welt", "World")
          : area === "plot"
            ? tr("Handlung", "Plot")
            : tr("Buch", "Book");
  };
  const path = "/api/books/" + bookId + "/history";
  const [item, setItem] = useState(initialItem);
  const [filter, setFilter] = useState("");
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  useEffect(() => {
    const wait = setTimeout(() => setQuery(search.trim()), 240);
    return () => clearTimeout(wait);
  }, [search]);
  const url =
    path +
    "?" +
    new URLSearchParams({
      ...(chapterId && { chapterId }),
      ...(item && { item: item.file }),
      ...(filter && { origin: filter }),
      ...(query && { q: query }),
    }).toString();
  const [data, setData] = useState<Index>();
  const [selected, setSelected] = useState<DraftEntry>();
  const [detail, setDetail] = useState<DraftDetails>();
  const [file, setFile] = useState("");
  const [compare, setCompare] = useState<"commit" | "current" | "snapshot" | "trace">("commit");
  const [compareTo, setCompareTo] = useState("");
  const [version, setVersion] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [label, setLabel] = useState("");
  const [confirming, setConfirming] = useState<"project" | "chapter" | "entry">();
  const [stale, setStale] = useState(false);
  const target = chapterId || file.match(/^chapter-([\w-]+)\.json$/)?.[1];
  const jump = useRef<{ seq: number; file?: string } | null>(initialSeq ? { seq: initialSeq } : null);
  function visitSource(source: WordSource) {
    const found = data?.entries.find((row) => row.seq === source.seq);
    if (found) {
      select(found);
      setFile(file);
      return;
    }
    if (!source.oid) return;
    jump.current = { seq: source.seq, file };
    setFilter("");
    setSearch(source.oid);
    setQuery(source.oid);
  }
  function select(row?: DraftEntry) {
    setSelected(row);
    setConfirming(undefined);
    setCompareTo("");
    setDetail(undefined);
    setFile(chapterId ? chapterPath(chapterId) : (item?.file ?? row?.paths[0] ?? ""));
    setCompare(row?.origin === "checkpoint" ? "snapshot" : "commit");
  }
  useEffect(() => {
    const control = new AbortController();
    setError("");
    setStale(false);
    setData(undefined);
    select(undefined);
    fetch(url, { signal: control.signal, cache: "no-store" })
      .then((res) => {
        if (!res.ok) throw Error();
        return res.json();
      })
      .then((index) => {
        if (!control.signal.aborted) {
          setData(index);
          const target = jump.current;
          jump.current = null;
          const source = target && index.entries.find((r: DraftEntry) => r.seq === target.seq);
          select(source || index.entries[0]);
          if (source && target?.file) setFile(target.file);
        }
      })
      .catch(() => {
        if (!control.signal.aborted)
          setError(tr("Der Verlauf konnte nicht geladen werden.", "Could not load history."));
      });
    return () => control.abort();
  }, [url, version]);
  useEffect(() => {
    if (!selected || !file) return;
    const control = new AbortController();
    setDetail(undefined);
    fetch(
      url +
        "&seq=" +
        selected.seq +
        "&path=" +
        encodeURIComponent(file) +
        (compareTo ? "&compare=" + compareTo : ""),
      { signal: control.signal, cache: "no-store" },
    )
      .then((response) => {
        if (!response.ok) throw Error();
        return response.json();
      })
      .then((info) => {
        if (!control.signal.aborted) {
          setDetail(info);
          if (info.head !== data?.head) setStale(true);
        }
      })
      .catch(() => {
        if (!control.signal.aborted)
          setError(tr("Der Vergleich ist nicht verfügbar.", "Comparison unavailable."));
      });
    return () => control.abort();
  }, [url, selected, file, data?.head, version, compareTo]);
  async function loadMore() {
    if (!data || busy) return;
    setBusy(true);
    try {
      const response = await fetch(url + "&cursor=" + data.entries.at(-1)?.seq);
      if (!response.ok) throw Error();
      const next: Index = await response.json();
      if (data.head !== next.head) setStale(true);
      setData({ ...data, more: next.more, entries: [...data.entries, ...next.entries] });
    } catch {
      setError(tr("Laden fehlgeschlagen.", "Could not load more."));
    } finally {
      setBusy(false);
    }
  }
  async function write(action: "restore" | "checkpoint" | "entry", fields?: string[]) {
    if (busy || !data || stale) return;
    setBusy(true);
    setError("");
    try {
      const response = await fetch(path, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          action === "entry"
            ? { action, expected: data.head, seq: selected?.seq, file, fields }
            : action === "checkpoint"
              ? { action, expected: data.head, chapterId, label }
              : {
                  action,
                  expected: data.head,
                  seq: selected?.seq,
                  chapterId: confirming === "chapter" ? target : undefined,
                },
        ),
      });
      if (!response.ok) {
        if (response.status === 409) {
          const problem = await response.json().catch(() => ({}));
          if (problem.error === "Book has changed") setStale(true);
        }
        throw Error();
      }
      if (action === "checkpoint") {
        setSaving(false);
        setLabel("");
        setFilter("");
        setSearch("");
        setQuery("");
        setVersion((v) => v + 1);
        toast.success(tr("Stand markiert.", "Version bookmarked."));
      } else {
        // Fetch the complete linked state and a fresh compare-and-swap token.
        window.location.reload();
      }
    } catch {
      setConfirming(undefined);
      setError(
        tr(
          "Die Änderung wurde nicht gespeichert. Lade den Verlauf neu.",
          "Could not save this change. Reload version history.",
        ),
      );
    } finally {
      setBusy(false);
    }
  }
  const entries = data?.entries;
  const recover = file.startsWith("character-")
    ? tr("Figur wiederherstellen", "Restore character")
    : file.startsWith("world-")
      ? tr("Weltelement wiederherstellen", "Restore world entry")
      : file.startsWith("plot-")
        ? tr("Handlungspunkt wiederherstellen", "Restore plot point")
        : tr("Buchdaten wiederherstellen", "Restore book details");
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !busy) close();
      }}
    >
      <DialogContent className="history-shell">
        <header>
          <div>
            <DialogTitle>
              <GitBranch size={22} /> {tr("Versionsverlauf", "Version history")}
            </DialogTitle>
            <p>
              {chapterId
                ? tr("Dieses Kapitel", "This chapter")
                : item
                  ? fileLabel(item.file)
                  : tr("Gesamtes Buch", "Entire book")}{" "}
              · Git / main · {tr("lokal", "local")}
            </p>
          </div>
          <div>
            <Button
              type="button"
              disabled={!data || busy || stale}
              onClick={() => {
                setSaving(!saving);
                setConfirming(undefined);
              }}
            >
              <Bookmark />
              {tr("Stand markieren", "Bookmark version")}
            </Button>
            <ProjectBackup bookId={bookId} expected={data?.head} disabled={!data || busy || stale} />
            <a
              className="bundle-link"
              href={path + "?export=bundle"}
              download
              title={tr(
                "Gesamten Buchverlauf mit Notizen exportieren",
                "Export full book history including notes",
              )}
            >
              <Download size={16} /> Git-Bundle
            </a>
          </div>
        </header>
        {saving && (
          <form
            className="bookmark-create"
            onSubmit={(e) => {
              e.preventDefault();
              void write("checkpoint");
            }}
          >
            <input
              aria-label={tr("Name des Stands", "Version name")}
              autoFocus
              value={label}
              maxLength={100}
              onChange={(e) => setLabel(e.target.value)}
              placeholder={tr("z. B. Vor dem zweiten Lektorat", "e.g. Before second review")}
            />
            <Button type="submit" disabled={!label.trim() || busy || stale}>
              <Check />
              {tr("Sichern", "Save")}
            </Button>
          </form>
        )}
        {(error || stale || (data && !data.ready)) && (
          <p className="git-warning" role="alert">
            {stale
              ? tr(
                  "Seit dem Öffnen wurde das Buch geändert.",
                  "The book changed since you opened history.",
                )
              : error ||
                tr(
                  "Lokal gesichert. Die Git-Synchronisierung steht noch aus.",
                  "Saved locally. Git sync is pending.",
                )}
            <button type="button" onClick={() => setVersion((v) => v + 1)}>
              {tr("Neu laden", "Reload")}
            </button>
          </p>
        )}
        <div className="history-columns">
          <aside>
            {item && (
              <button
                className="git-show-all"
                disabled={busy}
                onClick={() => setItem(undefined)}
                type="button"
                aria-label={item.label + " · " + tr("Filter entfernen", "Remove filter")}
                title={tr("Alle Einträge anzeigen", "Show all entries")}
              >
                <ListFilter size={15} />
                <span>{item.label}</span>
                <X size={15} />
              </button>
            )}
            <div className="git-filters">
              <label>
                <Search size={15} />
                <input
                  aria-label={tr("Stand oder Git-ID suchen", "Search version or Git ID")}
                  placeholder={tr("Name oder Git-ID", "Name or Git ID")}
                  type="search"
                  maxLength={160}
                  value={search}
                  disabled={busy}
                  onChange={(e) => setSearch(e.target.value)}
                />
              </label>
              <select
                aria-label={tr("Urheber filtern", "Filter changes")}
                value={filter}
                disabled={busy}
                onChange={(e) => setFilter(e.target.value)}
              >
                <option value="">{tr("Alle Änderungen", "All changes")}</option>
                {Object.entries(sources).map(([key, title]) => (
                  <option key={key} value={key}>
                    {title}
                  </option>
                ))}
              </select>
            </div>
            <div className="git-entries">
              {entries?.map((row) => (
                <button
                  type="button"
                  key={row.seq}
                  onClick={() => select(row)}
                  aria-pressed={selected?.seq === row.seq}
                  data-origin={row.origin}
                >
                  {row.origin === "ai" || row.origin === "mixed" ? (
                    <Sparkles />
                  ) : row.origin === "checkpoint" ? (
                    <Bookmark />
                  ) : row.origin === "restore" ? (
                    <RotateCcw />
                  ) : (
                    <PenLine />
                  )}
                  <span>
                    <b>{sources[row.origin]}</b> ·{" "}
                    {new Date(row.createdAt).toLocaleString(intlLocale, {
                      day: "2-digit",
                      month: "2-digit",
                      hour: "2-digit",
                      minute: "2-digit",
                      second: "2-digit",
                    })}
                  </span>
                  <strong>{row.label}</strong>
                  <code>{row.oid?.slice(0, 7) ?? "#" + row.seq}</code>
                </button>
              ))}
              {!entries?.length && data && (
                <p className="git-empty">{tr("Keine passenden Stände.", "No matching versions.")}</p>
              )}
              {data?.more && (
                <Button variant="ghost" type="button" onClick={loadMore} disabled={busy}>
                  {tr("Ältere Stände laden", "Load older versions")}
                </Button>
              )}
            </div>
          </aside>
          <section className="git-page">
            {selected && detail ? (
              <>
                <div className="git-file">
                  <h3>{selected.label}</h3>
                  <p>
                    <GitCommitHorizontal size={17} />
                    {selected.oid?.slice(0, 7)} · {sources[selected.origin]} ·{" "}
                    {new Date(selected.createdAt).toLocaleString(intlLocale)}
                  </p>
                  {!chapterId && !item && selected.paths.length > 1 && (
                    <select
                      aria-label={tr("Geänderter Eintrag", "Changed entry")}
                      value={file}
                      onChange={(e) => {
                        setConfirming(undefined);
                        setDetail(undefined);
                        if (compare === "trace") setCompare("commit");
                        setFile(e.target.value);
                      }}
                    >
                      {selected.paths.map((path, i) => (
                        <option value={path} key={path}>
                          {i + 1} · {fileLabel(path)} · {detail.labels[path]}
                        </option>
                      ))}
                    </select>
                  )}
                  {!chapterId && !item && entryFields(file).length > 0 && (
                    <button
                      className="git-only-this"
                      type="button"
                      disabled={busy}
                      onClick={() => {
                        setSearch("");
                        setQuery("");
                        setFilter("");
                        setItem({ file, label: detail.labels[file] || selected.label });
                      }}
                    >
                      <ListFilter size={14} /> {tr("Verlauf dieses Eintrags", "Entry history")}
                    </button>
                  )}
                  <div className="git-tabs">
                    <button
                      type="button"
                      aria-pressed={compare === "commit"}
                      onClick={() => setCompare("commit")}
                    >
                      {tr("Änderungen", "Changes")}
                    </button>
                    <button
                      type="button"
                      aria-pressed={compare === "snapshot"}
                      onClick={() => setCompare("snapshot")}
                    >
                      {tr("Fassung", "Version")}
                    </button>
                    <button
                      type="button"
                      aria-pressed={compare === "current"}
                      onClick={() => setCompare("current")}
                    >
                      {tr("Vergleichen", "Compare")}
                    </button>
                    {target && !!detail.after?.content && (
                      <button
                        type="button"
                        aria-pressed={compare === "trace"}
                        onClick={() => setCompare("trace")}
                      >
                        {tr("Herkunft", "Attribution")}
                      </button>
                    )}
                  </div>
                </div>
                {compare === "current" && (
                  <label className="git-base">
                    <span>{tr("Vergleichen mit", "Compare with")}</span>
                    <select
                      aria-label={tr("Vergleichen mit", "Compare with")}
                      value={compareTo}
                      onChange={(event) => {
                        setConfirming(undefined);
                        setCompareTo(event.target.value);
                      }}
                    >
                      <option value="">{tr("Aktueller Buchstand", "Latest version")}</option>
                      {entries
                        ?.filter((entry) => entry.seq !== selected.seq)
                        .map((entry) => (
                          <option key={entry.seq} value={entry.seq}>
                            {entry.oid?.slice(0, 7) ?? "#" + entry.seq} · {sources[entry.origin]} ·{" "}
                            {entry.label} · {new Date(entry.createdAt).toLocaleString(intlLocale)}
                          </option>
                        ))}
                    </select>
                  </label>
                )}
                <div
                  className="git-comparison"
                  key={file + selected.seq + compare + compareTo}
                  tabIndex={0}
                  role="region"
                  aria-label={tr("Details der Fassung", "Version details")}
                >
                  {compare === "trace" && target ? (
                    <ChapterTrace
                      url={path + "?chapterId=" + encodeURIComponent(target) + "&trace=" + selected.seq}
                      names={sources}
                      visit={visitSource}
                    />
                  ) : compare === "snapshot" ? (
                    detail.after ? (
                      <div className="git-plain">
                        <Changes before={null} after={detail.after} newNames={detail.references.after} />
                      </div>
                    ) : (
                      <p>{tr("Eintrag gelöscht.", "Entry removed.")}</p>
                    )
                  ) : (
                    <>
                      <div className="git-legend">
                        <del>{tr("Entfernt", "Removed")}</del>
                        <ins>{tr("Ergänzt", "Added")}</ins>
                        <span>
                          {compare === "commit" ? tr("Davor", "Before") : tr("Fassung", "Version")}{" "}
                          <ArrowRight size={12} />
                          {compare === "commit"
                            ? tr("Danach", "After")
                            : compareTo
                              ? (entries
                                  ?.find((entry) => entry.seq === Number(compareTo))
                                  ?.oid?.slice(0, 7) ?? "#" + compareTo)
                              : tr("Aktuell", "Latest")}
                        </span>
                      </div>
                      <Changes
                        oldNames={
                          compare === "commit" ? detail.references.before : detail.references.after
                        }
                        newNames={
                          compare === "commit" ? detail.references.after : detail.references.current
                        }
                        credits={compare === "commit" ? detail.credits : undefined}
                        before={compare === "commit" ? detail.before : detail.after}
                        after={compare === "commit" ? detail.after : detail.current}
                      />
                    </>
                  )}
                </div>
                <footer>
                  {confirming === "entry" ? (
                    <RestoreFields
                      detail={detail}
                      busy={busy || stale}
                      close={() => setConfirming(undefined)}
                      onRestore={(fields) => write("entry", fields)}
                    />
                  ) : confirming ? (
                    <>
                      <p>
                        {confirming === "chapter"
                          ? tr(
                              "Dieses Kapitel wiederherstellen? Der aktuelle Stand bleibt im Verlauf. Verknüpfungen zu gelöschten Figuren und Handlungspunkten lassen sich nur mit dem ganzen Buch zurückholen.",
                              "Restore this chapter? The current version stays in history. Restore the whole book to recover links to deleted characters and plot points.",
                            )
                          : tr(
                              "Das ganze Buch mit allen Kapiteln, Figuren, Notizen und Verknüpfungen auf diese Fassung zurücksetzen? Der aktuelle Stand bleibt im Verlauf. Einstellungen und Mediathek bleiben erhalten.",
                              "Restore the entire book, including chapters, characters, notes and links? The current version stays in history. Settings and media are preserved.",
                            )}
                      </p>
                      <Button
                        type="button"
                        variant="outline"
                        disabled={busy}
                        onClick={() => setConfirming(undefined)}
                      >
                        {tr("Abbrechen", "Cancel")}
                      </Button>
                      <Button type="button" disabled={busy || stale} onClick={() => write("restore")}>
                        {tr("Jetzt wiederherstellen", "Restore now")}
                      </Button>
                    </>
                  ) : (
                    <>
                      {!target && detail.after && entryFields(file).length > 0 && (
                        <Button
                          type="button"
                          disabled={stale || busy || selected.seq === data?.head}
                          onClick={() => {
                            if (compareTo) {
                              setDetail(undefined);
                              setCompareTo("");
                            }
                            setConfirming("entry");
                            setSaving(false);
                          }}
                        >
                          <RotateCcw /> {recover}
                        </Button>
                      )}
                      {target && detail.after && (
                        <Button
                          type="button"
                          disabled={stale || busy || selected.seq === data?.head}
                          onClick={() => {
                            setConfirming("chapter");
                            setSaving(false);
                          }}
                        >
                          <RotateCcw />
                          {tr("Kapitel wiederherstellen", "Restore chapter")}
                        </Button>
                      )}
                      {!chapterId && !item && (
                        <Button
                          type="button"
                          variant="outline"
                          disabled={stale || busy || selected.seq === data?.head}
                          onClick={() => {
                            setConfirming("project");
                            setSaving(false);
                          }}
                        >
                          <RotateCcw />
                          {tr("Buch wiederherstellen", "Restore book")}
                        </Button>
                      )}
                    </>
                  )}
                </footer>
              </>
            ) : selected || !data ? (
              <Loader2 className="animate-spin m-auto" />
            ) : (
              <p className="git-empty">{tr("Wähle einen Stand aus.", "Choose a version.")}</p>
            )}
          </section>
        </div>
        <small>
          {tr(
            "KI markiert übernommene Vorschläge aus der App. Eingefügter Fremdtext zählt als eigene Eingabe. Ein Git-Bundle enthält auch Notizen und gelöschte Texte des ganzen Buchs.",
            "AI identifies suggestions accepted in this app. Pasted content counts as your input. The Git bundle includes notes and deleted text for the entire book.",
          )}
        </small>
      </DialogContent>
    </Dialog>
  );
}
