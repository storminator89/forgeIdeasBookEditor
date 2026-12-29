"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { Route } from "next";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  CheckCircle2,
  FileArchive,
  FileText,
  FolderOpen,
  GitBranch,
  Info,
  Loader2,
  LockKeyhole,
  Replace,
  Upload,
} from "lucide-react";
import { useI18n } from "./locale-provider";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { JOURNAL_LIMIT, PROJECT_LIMIT, type ProjectSummary } from "@/lib/project-files";
import { MAX_MANUSCRIPT_BYTES, type ImportBoundary, type ImportPreview } from "@/lib/manuscript-import";

// The first ZIP STORE entry in a Forge transfer is a size-bounded manifest.
// Display the counts locally. The server independently checks every entry.
async function describe(file: File) {
  const header = new DataView(await file.slice(0, 30).arrayBuffer());
  if (header.getUint32(0, true) !== 0x04034b50 || header.getUint16(8, true) !== 0) throw new Error();
  const length = header.getUint32(18, true);
  const position = 30 + header.getUint16(26, true) + header.getUint16(28, true);
  if (
    !length ||
    length > JOURNAL_LIMIT ||
    position + length > file.size ||
    (await file.slice(30, position).text()) !== "project.json"
  )
    throw new Error();
  const data = JSON.parse(await file.slice(position, position + length).text());
  if (
    data.format !== "Forge Studio" ||
    data.version !== 1 ||
    typeof data.title !== "string" ||
    !Array.isArray(data.media) ||
    !Array.isArray(data.revisions)
  )
    throw new Error();
  return {
    title: data.title.slice(0, 300),
    versions: data.revisions.length,
    media: data.media.length,
    scope: data.scope as ProjectSummary["scope"],
  };
}

export default function ManuscriptImport({ back }: { back: () => void }) {
  const { t, locale, intlLocale } = useI18n();
  const tr = (de: string, en: string) => t({ de, en });
  const number = (n: number) => n.toLocaleString(intlLocale);
  const router = useRouter();
  const chooser = useRef<HTMLInputElement>(null);
  const active = useRef<AbortController | null>(null);
  const [file, select] = useState<File>();
  const [title, rename] = useState("");
  const [loading, busy] = useState(false);
  const [preview, show] = useState<ImportPreview>();
  const [bounds, adjust] = useState<ImportBoundary[]>([]);
  const [visible, limit] = useState(24);
  const [archive, describeArchive] = useState<Awaited<ReturnType<typeof describe>>>();
  const [saving, save] = useState(false);
  const [error, warn] = useState("");
  const [drag, over] = useState(false);
  const [success, complete] = useState<{ id: string; summary: string }>();
  useEffect(() => () => active.current?.abort(), []);
  const invalid = tr(
    "Wähle eine unveränderte .forge.zip aus Forge Studio.",
    "Choose an unchanged .forge.zip from Forge Studio.",
  );
  const excessive = tr(
    "Die Datei ist zu groß oder hat zu viele Abschnitte.",
    "This file is too large or contains too many sections.",
  );
  const fileError = tr(
    "Die Datei enthält keinen lesbaren Text. Prüfe Format und Inhalt.",
    "No readable text found. Check the file format and contents.",
  );

  function form(input: File) {
    const data = new FormData();
    data.set("lang", locale);
    data.set("file", input);
    return data;
  }
  async function examine(input?: File) {
    if (!input || saving) return;
    active.current?.abort();
    const run = new AbortController();
    active.current = run;
    const project = /\.forge\.zip$/i.test(input.name);
    warn("");
    select(undefined);
    show(undefined);
    describeArchive(undefined);
    adjust([]);
    limit(24);
    busy(false);
    if (!project && !/\.(docx|txt|md)$/i.test(input.name)) {
      warn(
        tr(
          "Bitte DOCX, TXT, Markdown oder ein Forge-Projekt (.forge.zip) auswählen.",
          "Choose DOCX, TXT, Markdown or a Forge project (.forge.zip).",
        ),
      );
      return;
    }
    if (input.size > (project ? PROJECT_LIMIT : MAX_MANUSCRIPT_BYTES)) {
      warn(excessive);
      return;
    }
    select(input);
    rename(
      input.name
        .replace(/\.[^.]+$/, "")
        .replace(/[_-]/g, " ")
        .trim(),
    );
    busy(true);
    try {
      if (project) {
        const info = await describe(input);
        if (!run.signal.aborted) describeArchive(info);
        return;
      }
      const res = await fetch("/api/books/import?preview=1", {
        method: "POST",
        body: form(input),
        signal: run.signal,
      });
      if (!res.ok) {
        if (!run.signal.aborted) warn(res.status === 413 ? excessive : fileError);
        return;
      }
      const data: ImportPreview = await res.json();
      if (run.signal.aborted) return;
      adjust(data.sections.map(({ title }) => ({ start: true, title })));
      show(data);
    } catch {
      if (!run.signal.aborted) warn(project ? invalid : fileError);
    } finally {
      if (!run.signal.aborted) busy(false);
    }
  }

  async function persist() {
    if (!file || (!preview && !archive) || saving) return;
    save(true);
    warn("");
    try {
      const data = form(file);
      if (preview) {
        data.set("title", title.trim());
        data.set("plan", JSON.stringify({ fingerprint: preview.fingerprint, boundaries: bounds }));
      }
      const res = archive
        ? await fetch("/api/books/import-project?lang=" + locale, {
            method: "POST",
            headers: { "Content-Type": "application/zip" },
            body: file,
          })
        : await fetch("/api/books/import?summary=1", { method: "POST", body: data });
      if (!res.ok) {
        warn(
          res.status === 413
            ? excessive
            : res.status === 409
              ? tr(
                  "Der Stand hat sich geändert. Wähle die Datei erneut aus.",
                  "The source changed. Select the file again.",
                )
              : res.status >= 500
                ? tr(
                    "Der Import wurde unterbrochen. Prüfe deine Bibliothek, bevor du es erneut versuchst.",
                    "Import interrupted. Check your library before retrying.",
                  )
                : archive
                  ? invalid
                  : fileError,
        );
        return;
      }
      const saved = await res.json();
      const { chaptersImported: chapters, versionsImported: versions, mediaImported: media } = saved;
      const summary = archive
        ? tr(
            "Neue Buchkopie mit " +
              number(chapters) +
              (chapters === 1 ? " Kapitel, " : " Kapiteln, ") +
              number(versions) +
              (versions === 1 ? " Stand" : " Ständen") +
              " und " +
              number(media) +
              (media === 1 ? " Mediendatei." : " Mediendateien."),
            "Created a book copy with " +
              number(chapters) +
              (chapters === 1 ? " chapter, " : " chapters, ") +
              number(versions) +
              (versions === 1 ? " revision" : " revisions") +
              " and " +
              number(media) +
              (media === 1 ? " media file." : " media files."),
          ) +
          (saved.excluded
            ? tr(
                " Nicht mitgelieferte oder externe Bilder wurden weggelassen.",
                " Omitted external images and images outside the archive.",
              )
            : "")
        : tr(
            "„" + title.trim() + "“ ist jetzt in deiner Bibliothek.",
            "“" + title.trim() + "” is now in your library.",
          );
      complete({ id: saved.book.id, summary });
    } catch {
      warn(
        tr(
          "Verbindung unterbrochen. Prüfe vor einem neuen Versuch deine Bibliothek.",
          "Connection interrupted. Check your library before trying again.",
        ),
      );
    } finally {
      save(false);
    }
  }
  const starts = bounds.map(({ start }, index) => (start ? index : -1)).filter((index) => index !== -1);
  const groups = new Map(starts.map((index, n) => [index, n + 1]));
  const words =
    preview?.sections.reduce(
      (sum, row, i) => sum + row.wordCount + (bounds[i].start ? 0 : row.headingWords),
      0,
    ) ?? 0;
  const valid =
    archive ||
    (preview && title.trim() && bounds.every((b) => b.title.trim() && b.title.length <= 2048));
  function update(i: number, value: Partial<ImportBoundary>) {
    adjust((old) => old.map((row, index) => (index === i ? { ...row, ...value } : row)));
  }
  function preset(level: number) {
    adjust((previous) =>
      previous.map((row, i) => ({
        ...row,
        start: i === 0 || (preview?.sections[i]?.level ?? 1) <= level,
      })),
    );
  }
  const size = file
    ? file.size < 1048576
      ? number(Math.ceil(file.size / 1024)) + " KB"
      : (file.size / 1048576).toLocaleString(intlLocale, { maximumFractionDigits: 2 }) + " MB"
    : "";
  return (
    <main className="import-page" data-preview={!!preview && !success}>
      <button className="creation-back" type="button" disabled={saving} onClick={back}>
        <ArrowLeft size={16} />
        {tr("Zurück zur Auswahl", "Back to selection")}
      </button>
      <section>
        <header className="import-heading">
          <span>
            <BookOpen size={16} />
            {tr("Bibliothek", "Library")}
          </span>
          <h1>
            {success
              ? tr("Import erfolgreich", "Import complete")
              : archive
                ? tr("Buchkopie anlegen", "Import a copy")
                : tr("Werk importieren", "Import a manuscript")}
          </h1>
          {!success && (
            <p>
              {archive
                ? tr(
                    "Buch und Verlauf in dieser Bibliothek wieder öffnen.",
                    "Reopen a book and its history in this library.",
                  )
                : tr(
                    "Prüfe die Kapitel deines Manuskripts oder öffne eine Sicherung aus Forge Studio.",
                    "Review your manuscript’s chapters or open a Forge Studio backup.",
                  )}
            </p>
          )}
        </header>
        {success ? (
          <div className="import-finish">
            <CheckCircle2 size={32} />
            <p role="status">{success.summary}</p>
            <Button onClick={() => router.push(("/books/" + success.id) as Route)}>
              {tr("Zum Buch", "Go to book")}
              <ArrowRight />
            </Button>
          </div>
        ) : (
          <>
            <div className="import-steps">
              <div className="import-source">
                <input
                  ref={chooser}
                  hidden
                  type="file"
                  accept=".docx,.txt,.md,.zip"
                  aria-label={tr("Datei auswählen", "Choose file")}
                  onChange={(event) => {
                    void examine(event.target.files?.[0]);
                    event.target.value = "";
                  }}
                />
                {!file ? (
                  <button
                    className="import-target"
                    data-active={drag}
                    type="button"
                    onClick={() => chooser.current?.click()}
                    onDragOver={(e) => {
                      e.preventDefault();
                      over(true);
                    }}
                    onDragLeave={() => over(false)}
                    onDrop={(e) => {
                      e.preventDefault();
                      over(false);
                      void examine(e.dataTransfer.files[0]);
                    }}
                  >
                    <span>
                      <Upload size={23} />
                    </span>
                    <strong>
                      {tr("Datei hier ablegen oder auswählen", "Drop a file here or choose a file")}
                    </strong>
                    <small>DOCX, TXT, Markdown · 12 MB &nbsp; / &nbsp; .forge.zip · 96 MB</small>
                  </button>
                ) : (
                  <button
                    className="import-picked"
                    type="button"
                    disabled={saving}
                    onClick={() => chooser.current?.click()}
                  >
                    {loading ? (
                      <Loader2 className="animate-spin" />
                    ) : archive ? (
                      <FileArchive />
                    ) : (
                      <FileText />
                    )}
                    <span>
                      <b>{file.name}</b>
                      <small>
                        {loading ? tr("Vorschau wird erstellt …", "Preparing preview …") : size}
                      </small>
                    </span>
                    <Replace size={17} />
                    <span className="sr-only">{tr("Ändern", "Change")}</span>
                  </button>
                )}
                {!file && (
                  <p className="import-info">
                    <LockKeyhole size={15} />
                    {tr(
                      "Beim Auswählen wird dein Manuskript für die Vorschau eingelesen. Es wird erst beim Import gespeichert. OpenAI erhält keine Daten.",
                      "Choosing a manuscript prepares a preview. Nothing is saved until you import. No content is sent to OpenAI.",
                    )}
                  </p>
                )}
                {preview && (
                  <>
                    <label className="import-title">
                      {tr("Buchtitel", "Book title")}
                      <Input value={title} disabled={saving} onChange={(e) => rename(e.target.value)} />
                    </label>
                    <div className="import-totals">
                      <span>
                        <strong>{number(starts.length)}</strong>
                        {tr("Kapitel", starts.length === 1 ? "Chapter" : "Chapters")}
                      </span>
                      <span>
                        <strong>{number(words)}</strong>
                        {words === 1 ? tr("Wort", "Word") : tr("Wörter", "Words")}
                      </span>
                    </div>
                    <p className="import-info">
                      <Info size={15} />
                      {tr(
                        "Markierte Überschriften beginnen ein Kapitel. Entferne den Haken, um eine Überschrift im vorherigen Kapitel zu behalten.",
                        "Checked headings start chapters. Uncheck one to keep it inside the previous chapter.",
                      )}
                    </p>
                  </>
                )}
                {archive && (
                  <>
                    <div className="import-archive">
                      <GitBranch size={21} />
                      <span>
                        <strong>{archive.title}</strong>
                        <small>
                          {number(archive.versions)}{" "}
                          {archive.versions === 1 ? tr("Stand", "version") : tr("Stände", "versions")} ·{" "}
                          {number(archive.media)}{" "}
                          {archive.media === 1
                            ? tr("Mediendatei", "media file")
                            : tr("Mediendateien", "media files")}
                        </small>
                      </span>
                    </div>
                    <div className="transfer-notice">
                      <Check size={18} />
                      <span>
                        <b>{tr("Als Buchkopie importieren", "Import as a book copy")}</b>
                        {tr(
                          "Verlauf und Medien gehören zur Kopie. Bestehende Bücher und API-Schlüssel bleiben unverändert. Importiere nur vertrauenswürdige Sicherungen.",
                          "The copy has its own history and media. Existing books and API keys stay unchanged. Import only trusted backups.",
                        )}
                      </span>
                    </div>
                  </>
                )}
              </div>
              {preview && (
                <fieldset className="import-outline" disabled={saving}>
                  <legend>{tr("Kapitelfolge", "Chapter structure")}</legend>
                  {bounds.length > 1 && (
                    <div className="import-presets">
                      <button
                        type="button"
                        aria-pressed={starts.length === bounds.length}
                        onClick={() => preset(2)}
                      >
                        {tr("Alle Überschriften", "All headings")}
                      </button>
                      {preview.sections.some((s) => s.level === 2) && (
                        <button
                          type="button"
                          aria-pressed={bounds.every(
                            (b, i) => b.start === (i === 0 || preview.sections[i].level < 2),
                          )}
                          onClick={() => preset(1)}
                        >
                          {tr("Nur Hauptebene", "Top level only")}
                        </button>
                      )}
                      <button
                        type="button"
                        aria-pressed={starts.length === 1}
                        onClick={() => preset(0)}
                      >
                        {tr("Ein Kapitel", "One chapter")}
                      </button>
                    </div>
                  )}
                  <ol>
                    {preview.sections.slice(0, visible).map((part, i) => (
                      <li data-joined={!bounds[i].start} key={i}>
                        <span>{groups.has(i) ? String(groups.get(i)).padStart(2, "0") : "↳"}</span>
                        <div>
                          <input
                            aria-label={tr("Überschrift ", "Heading ") + (i + 1)}
                            value={bounds[i].title}
                            maxLength={2048}
                            aria-invalid={!bounds[i].title.trim() || bounds[i].title.length > 2048}
                            onChange={(event) => update(i, { title: event.target.value })}
                          />
                          <p>
                            {part.excerpt ||
                              tr(
                                "Kein Text vor der nächsten Überschrift",
                                "No text before the next heading",
                              )}
                          </p>
                        </div>
                        {i === 0 ? (
                          <FolderOpen size={18} aria-hidden />
                        ) : (
                          <input
                            type="checkbox"
                            checked={bounds[i].start}
                            onChange={(e) => update(i, { start: e.target.checked })}
                            aria-label={tr("Kapitel beginnen mit ", "Start chapter with ") + part.title}
                          />
                        )}
                      </li>
                    ))}
                    {bounds.length > visible && (
                      <li>
                        <Button variant="outline" type="button" onClick={() => limit(visible + 24)}>
                          {tr("Weitere zeigen", "Show more")}
                        </Button>
                      </li>
                    )}
                  </ol>
                </fieldset>
              )}
            </div>
            {error && (
              <p className="import-error" role="alert">
                <AlertCircle size={16} />
                {error}
              </p>
            )}
            {(preview || archive) && (
              <footer>
                <Button variant="outline" disabled={saving} onClick={back}>
                  {tr("Abbrechen", "Cancel")}
                </Button>
                <Button disabled={!valid || saving} onClick={() => void persist()}>
                  {saving ? <Loader2 className="animate-spin" /> : <Upload />}
                  {archive ? tr("Kopie anlegen", "Create copy") : tr("Importieren", "Import")}
                </Button>
              </footer>
            )}
          </>
        )}
      </section>
    </main>
  );
}
