"use client";
import { useEffect, useRef, useState } from "react";
import {
  Archive,
  ArchiveRestore,
  BookOpen,
  Check,
  Download,
  FileImage,
  Info,
  Loader2,
} from "lucide-react";
import {
  PROJECT_LIMIT,
  resourceName,
  type TransferMode,
  type ProjectSummary,
} from "@/lib/project-files";
import { useI18n } from "./locale-provider";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "./ui/dialog";
import { Button } from "./ui/button";

type Props = { bookId: string; expected?: number; disabled?: boolean };
type Status = { busy: boolean; message: string; kind?: "success" | "error" };
const initial = { busy: false, message: "" };

export default function ProjectBackup({ bookId, expected, disabled }: Props) {
  const { t, intlLocale } = useI18n();
  const tr = (de: string, en: string) => t({ de, en });
  const [shown, open] = useState(false);
  const [scope, choose] = useState<TransferMode>("full");
  const [state, status] = useState<Status>(initial);
  const running = useRef<AbortController | null>(null);
  useEffect(() => () => running.current?.abort(), []);
  function cancel() {
    running.current?.abort();
    running.current = null;
    status(initial);
  }
  async function save() {
    const controller = new AbortController();
    running.current = controller;
    const signal = controller.signal;
    let message = tr(
      "Das Projekt konnte nicht gesichert werden. Versuche es erneut.",
      "Could not save this project. Try again.",
    );
    const pending = (message: string) => status({ busy: true, message });
    const tooBig = tr(
      "Die Sicherung überschreitet 96 MB. Wähle die Variante ohne Mediendateien.",
      "This backup exceeds 96 MB. Try a copy without media.",
    );
    try {
      pending(tr("Lese Versionsverlauf …", "Reading history …"));
      const query = new URLSearchParams({ scope });
      if (expected !== undefined) query.set("expected", String(expected));
      const response = await fetch("/api/books/" + bookId + "/archive?" + query, {
        signal,
        cache: "no-store",
      });
      if (!response.ok) {
        if (response.status === 409)
          message = tr(
            "Eine neuere Fassung liegt vor. Öffne den Verlauf erneut.",
            "A newer version exists. Reopen history.",
          );
        if (response.status === 413)
          message = tr(
            "Das Projekt übersteigt die Transfergrenze. Sichere den Verlauf über Git-Bundle.",
            "This project exceeds the transfer limit. Save the history as a Git bundle.",
          );
        throw new Error();
      }
      const raw = await response.arrayBuffer();
      const project: ProjectSummary = JSON.parse(new TextDecoder().decode(raw));
      const { default: JSZip } = await import("jszip");
      const zip = new JSZip();
      let bytes = 0;
      let sums = "";
      async function add(name: string, data: ArrayBuffer) {
        signal.throwIfAborted();
        bytes += data.byteLength;
        if (bytes > PROJECT_LIMIT) {
          message = tooBig;
          throw new Error();
        }
        const digest = await crypto.subtle.digest("SHA-256", data);
        sums +=
          Array.from(new Uint8Array(digest), (n) => n.toString(16).padStart(2, "0")).join("") +
          "  " +
          name +
          "\n";
        zip.file(name, data, { createFolders: false });
      }
      await add("project.json", raw);
      for (const [index, url] of project.media.entries()) {
        pending(
          tr("Sichere Medien", "Saving media") + " · " + (index + 1) + " / " + project.media.length,
        );
        const name = resourceName(url);
        const item = await fetch(url, { signal, redirect: "error" });
        if (!item.ok) {
          message = tr(
            "Eine Mediendatei fehlt. Du kannst weiterhin ohne Medien sichern.",
            "A media file is missing. You can still save a copy without media.",
          );
          throw new Error();
        }
        if (bytes + Number(item.headers.get("content-length")) > PROJECT_LIMIT) {
          await item.body?.cancel();
          message = tooBig;
          throw new Error();
        }
        await add(name, await item.arrayBuffer());
      }
      zip.file("SHA256SUMS", sums);
      signal.throwIfAborted();
      pending(tr("Erstelle ZIP-Datei …", "Building ZIP file …"));
      const blob = await zip.generateAsync({ type: "blob", compression: "STORE", streamFiles: false });
      signal.throwIfAborted();
      if (blob.size > PROJECT_LIMIT) {
        message = tooBig;
        throw new Error();
      }
      const link = document.createElement("a");
      link.href = URL.createObjectURL(blob);
      const safe = project.title
        .replace(/[^\p{L}\p{M}\p{N} _.-]/gu, "")
        .trim()
        .slice(0, 100);
      link.download = (safe || "Forge") + "-" + new Date().toISOString().slice(0, 10) + ".forge.zip";
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(link.href), 60000);
      status({
        busy: false,
        kind: "success",
        message:
          tr("Download gestartet", "Download started") +
          " · " +
          project.revisions.length +
          (project.revisions.length === 1 ? tr(" Stand", " version") : tr(" Stände", " versions")) +
          " · " +
          project.media.length +
          (project.media.length === 1
            ? tr(" Mediendatei", " media file")
            : tr(" Medien", " media files")) +
          " · " +
          (blob.size / 1048576).toLocaleString(intlLocale, {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2,
          }) +
          " MB",
      });
    } catch {
      if (!signal.aborted) status({ busy: false, message, kind: "error" });
    } finally {
      if (controller === running.current) running.current = null;
    }
  }

  return (
    <>
      <button
        className="bundle-link"
        type="button"
        disabled={disabled}
        onClick={() => {
          choose("full");
          status(initial);
          open(true);
        }}
      >
        <Archive size={16} />
        {tr("Projekt sichern", "Back up project")}
      </button>
      <Dialog
        open={shown}
        onOpenChange={(show) => {
          if (!show) cancel();
          open(show);
        }}
      >
        <DialogContent className="project-backup">
          <div className="backup-banner">
            <span>
              <ArchiveRestore size={15} /> Forge Studio · ZIP
            </span>
            <DialogTitle>{tr("Dein Buch mitnehmen", "Take your book with you")}</DialogTitle>
            <DialogDescription>
              {tr(
                "In Forge über „Neues Buch“ und „Importieren“ als eigenständige Kopie öffnen.",
                "In Forge, select “New book” and “Import” to open an independent copy.",
              )}
            </DialogDescription>
          </div>
          <div className="project-body">
            <fieldset disabled={state.busy}>
              <legend className="sr-only">{tr("Umfang der Sicherung", "Backup contents")}</legend>
              {(["full", "text"] as const).map((mode) => (
                <label key={mode}>
                  {mode === "full" ? <FileImage /> : <BookOpen />}
                  <span>
                    <b>
                      {mode === "full"
                        ? tr("Mit Bildern und Audio", "With images and audio")
                        : tr("Ohne Mediendateien", "Without media files")}
                    </b>
                    <small>
                      {mode === "full"
                        ? tr(
                            "Alle Fassungen, die Buchwelt und die zugehörigen lokalen Medien.",
                            "All revisions, story details and their local media.",
                          )
                        : tr(
                            "Die Textfassungen, Figuren, Stimmenprofile und die Planung. Bilder im Text entfallen beim Import.",
                            "Text versions, characters, voice profiles and planning. Imported chapters will omit images.",
                          )}
                    </small>
                  </span>
                  <input
                    type="radio"
                    name="archive-scope"
                    checked={mode === scope}
                    onChange={() => {
                      choose(mode);
                      status(initial);
                    }}
                  />
                </label>
              ))}
            </fieldset>
            <p>
              <Info size={16} />
              <span>
                {tr(
                  "Enthält auch private Notizen und gelöschte Texte. Bewahre die ZIP-Datei geschützt auf. API-Schlüssel bleiben hier. Maximal 96 MB.",
                  "Includes private notes and deleted text. Store your ZIP securely. API keys stay here. Up to 96 MB.",
                )}
              </span>
            </p>
            {state.message && (
              <output data-kind={state.kind} role="status">
                {state.kind === "success" && <Check size={18} />}
                {state.message}
              </output>
            )}
            <div>
              <Button
                type="button"
                variant="outline"
                onClick={() => (state.busy ? cancel() : open(false))}
              >
                {state.busy ? tr("Abbrechen", "Cancel") : tr("Schließen", "Close")}
              </Button>
              <Button type="button" disabled={state.busy} onClick={() => void save()}>
                {state.busy ? <Loader2 className="animate-spin" /> : <Download />}
                {tr("ZIP herunterladen", "Download ZIP")}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
