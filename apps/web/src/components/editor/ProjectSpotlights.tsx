"use client";

import { useEffect, useState } from "react";
import { ArrowUpRight, AudioLines, GitBranch, Plus, UsersRound } from "lucide-react";
import { useI18n } from "@/components/locale-provider";
import type { DraftEntry } from "@/lib/draft-history";

type Cast = {
  id: string;
  name: string;
  role: string;
  imageUrl: string | null;
  voiceProfile?: { voice: string } | null;
};
type Props = {
  book: { id: string; characters: Cast[] };
  historyOpen: boolean;
  onHistory: (seq?: number) => void;
  openProfile: (id?: string) => void;
  showCast: () => void;
};

export default function ProjectSpotlights({
  book,
  historyOpen,
  onHistory,
  openProfile,
  showCast,
}: Props) {
  const { t, intlLocale } = useI18n();
  const tr = (de: string, en: string) => t({ de, en });
  const [last, setLast] = useState<DraftEntry>();
  useEffect(() => {
    if (historyOpen) return;
    let active: AbortController | undefined;
    function refresh() {
      if (document.visibilityState !== "visible") return;
      active?.abort();
      const request = new AbortController();
      active = request;
      fetch("/api/books/" + book.id + "/history?latest=1", { signal: request.signal, cache: "no-store" })
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
          if (!request.signal.aborted) setLast(data?.entries?.[0]);
        })
        .catch(() => {
          if (!request.signal.aborted) setLast(undefined);
        });
    }
    refresh();
    document.addEventListener("visibilitychange", refresh);
    return () => {
      active?.abort();
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [book, historyOpen]);
  const cast = [...book.characters].sort(
    (a, b) => Number(b.role === "protagonist") - Number(a.role === "protagonist"),
  );
  const origin =
    last &&
    {
      manual: tr("Ich", "Me"),
      ai: tr("KI", "AI"),
      mixed: tr("Ich + KI", "Me + AI"),
      baseline: tr("Ausgangsstand", "Starting point"),
      checkpoint: tr("Markiert", "Bookmark"),
      import: tr("Import", "Import"),
      restore: tr("Wiederhergestellt", "Restored"),
      sample: tr("Beispiel", "Sample"),
    }[last.origin];
  return (
    <div className="project-shortcuts">
      <section data-edition="4">
        <header>
          <h3>
            <UsersRound size={17} />
            {tr("Figuren & Stimmen", "Cast & voices")}
          </h3>
          {cast.length > 0 && (
            <button type="button" onClick={showCast}>
              {tr("Alle Figuren", "All characters")}
              <ArrowUpRight size={14} />
            </button>
          )}
        </header>
        <div className="quick-cast">
          {cast.slice(0, 5).map((person) => (
            <button
              type="button"
              key={person.id}
              title={person.name}
              onClick={() => openProfile(person.id)}
            >
              {person.imageUrl ? (
                <img src={person.imageUrl} alt="" />
              ) : (
                <span
                  className="character-initial"
                  data-edition={(person.name.codePointAt(0) || 0) % 6}
                  aria-hidden="true"
                >
                  <span>{Array.from(person.name)[0]}</span>
                </span>
              )}
              {person.voiceProfile && (
                <span className="quick-cast-voice">
                  <AudioLines size={13} />
                  <span className="sr-only">
                    {tr("Stimme", "Voice")} {person.voiceProfile.voice} ·{" "}
                  </span>
                </span>
              )}
              <strong>{person.name}</strong>
            </button>
          ))}
          <button type="button" className="quick-cast-add" onClick={() => openProfile()}>
            <Plus size={20} />
            {cast.length
              ? tr("Figur", "Character")
              : tr("Erste Figur anlegen", "Create first character")}
          </button>
        </div>
      </section>
      <button type="button" className="quick-history" onClick={() => onHistory(last?.seq)}>
        <span>
          <GitBranch size={16} /> {tr("Letzte Änderung", "Last change")} <ArrowUpRight size={16} />
        </span>
        <strong>{last?.label || tr("Verlauf öffnen", "Open history")}</strong>
        {last ? (
          <span>
            <b data-origin={last.origin}>{origin}</b>
            <time dateTime={last.createdAt}>
              {new Date(last.createdAt).toLocaleString(intlLocale, {
                day: "2-digit",
                month: "short",
                hour: "2-digit",
                minute: "2-digit",
              })}
            </time>
            {last.oid && <code>{last.oid.slice(0, 7)}</code>}
          </span>
        ) : (
          <span>{tr("Lokaler Git-Verlauf", "Local Git history")}</span>
        )}
      </button>
    </div>
  );
}
