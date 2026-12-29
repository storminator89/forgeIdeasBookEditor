"use client";
import { useEffect, useRef, useState } from "react";
import { Pause, Play } from "lucide-react";
import { useI18n } from "./locale-provider";
import type { StudioAsset } from "@/lib/ai/media";

type Track = Pick<StudioAsset, "url" | "id" | "title" | "kind" | "voice"> & { createdAt?: string };
function clock(seconds: number) {
  return Math.floor(seconds / 60) + ":" + String(Math.floor(seconds % 60)).padStart(2, "0");
}

// Keep the audio node outside the fullscreen portal. Switching from the
// book to a spread or fullscreen should not restart a reading.
export function useListening(tracks: Track[]) {
  const { t, intlLocale } = useI18n();
  const tr = (de: string, en: string) => t({ de, en });
  const player = useRef<HTMLAudioElement>(null);
  const [picked, setPicked] = useState("");
  const [playing, setPlaying] = useState(false);
  const [duration, setDuration] = useState(0);
  const [time, setTime] = useState(0);
  const [error, setError] = useState(false);
  const active = tracks.find((item) => item.id === picked) ?? tracks[0];
  const id = active?.id;

  useEffect(() => {
    const node = player.current;
    setTime(0);
    setDuration(node && Number.isFinite(node.duration) ? node.duration : 0);
    setPlaying(false);
    setError(false);
    if (!node) return;
    function stopForOtherPlayer(event: Event) {
      if (event.target !== node && event.target instanceof HTMLMediaElement) node?.pause();
    }
    document.addEventListener("play", stopForOtherPlayer, true);
    return () => {
      node.pause();
      document.removeEventListener("play", stopForOtherPlayer, true);
    };
  }, [id]);

  if (!active) return { element: null, controls: null };
  const description = (track: Track) => {
    const date = track.createdAt && new Date(track.createdAt);
    const stamp =
      date && !Number.isNaN(date.getTime())
        ? date.toLocaleString(intlLocale, { dateStyle: "short", timeStyle: "short" })
        : "";
    return track.kind === "ambience"
      ? tr("Hörkulisse", "Soundscape") + " · " + track.title
      : [track.title, tr("KI", "AI"), track.voice, stamp].filter(Boolean).join(" · ");
  };
  const max = duration || 1;
  const elapsed = Math.min(time, max);
  return {
    element: (
      <audio
        key={id}
        ref={player}
        hidden
        src={active.url}
        preload="metadata"
        onDurationChange={(e) =>
          setDuration(Number.isFinite(e.currentTarget.duration) ? e.currentTarget.duration : 0)
        }
        onTimeUpdate={(e) => setTime(Math.round(e.currentTarget.currentTime * 10) / 10)}
        onPlay={() => {
          setPlaying(true);
          setError(false);
        }}
        onPause={() => setPlaying(false)}
        onEnded={() => setPlaying(false)}
        onError={() => setError(true)}
      />
    ),
    controls: (
      <div className="listening" role="group" aria-label={tr("Aufnahme anhören", "Listen to recording")}>
        <button
          type="button"
          className="listening-toggle"
          aria-label={
            playing
              ? tr("Wiedergabe pausieren", "Pause playback")
              : tr("Aufnahme abspielen", "Play recording")
          }
          onClick={() => {
            const node = player.current;
            if (!node) return;
            if (!node.paused) {
              node.pause();
              return;
            }
            if (node.error) node.load();
            void node.play().catch((e) => {
              if (e.name !== "AbortError" && player.current === node) setError(true);
            });
          }}
        >
          {playing ? <Pause size={15} fill="currentColor" /> : <Play size={15} fill="currentColor" />}
        </button>
        <div>
          {tracks.length === 1 ? (
            <span title={description(active)}>{description(active)}</span>
          ) : (
            <select
              aria-label={tr("Aufnahme wählen", "Choose recording")}
              value={id}
              onChange={(e) => setPicked(e.target.value)}
            >
              {tracks.map((track, i) => (
                <option key={track.id} value={track.id}>
                  {i + 1} · {description(track)}
                </option>
              ))}
            </select>
          )}
          {error ? (
            <small role="alert">{tr("Aufnahme nicht verfügbar", "Recording unavailable")}</small>
          ) : (
            <input
              type="range"
              min="0"
              max={max}
              step="0.1"
              value={elapsed}
              aria-label={tr("Wiedergabeposition", "Playback position")}
              aria-valuetext={clock(elapsed) + " / " + clock(duration)}
              disabled={!duration}
              onChange={(e) => {
                if (!player.current) return;
                const next = Number(e.target.value);
                player.current.currentTime = next;
                setTime(next);
              }}
            />
          )}
        </div>
        <time>
          {clock(elapsed)} / {clock(duration)}
        </time>
      </div>
    ),
  };
}

export function SampleAudio() {
  const { t } = useI18n();
  const { element, controls } = useListening([
    {
      id: "harbour",
      kind: "ambience",
      title: t({ de: "Hafen bei Ebbe", en: "Harbour at low tide" }),
      url: "/atelier/harbour.mp3",
    },
  ]);
  return (
    <>
      {element}
      {controls}
    </>
  );
}
