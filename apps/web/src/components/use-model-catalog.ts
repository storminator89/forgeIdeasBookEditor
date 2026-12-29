"use client";
import { useEffect, useState } from "react";
import { isChatAudio, isRealtimeSpeech, type ModelCatalog } from "@/lib/ai/model-catalog";

export function useModelCatalog(ready: boolean, bookId?: string, revision?: string) {
  const [catalog, setCatalog] = useState<ModelCatalog>();
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const [refresh, setRefresh] = useState(0);
  useEffect(() => {
    setCatalog(undefined);
    setFailed(false);
    setLoading(ready);
    if (!ready) return;
    const control = new AbortController();
    fetch("/api/settings/models" + (bookId ? "?bookId=" + encodeURIComponent(bookId) : ""), {
      signal: control.signal,
      cache: "no-store",
    })
      .then((r) => {
        if (!r.ok) throw Error();
        return r.json();
      })
      .then((data) => {
        if (!control.signal.aborted) setCatalog(data);
      })
      .catch(() => {
        if (!control.signal.aborted) setFailed(true);
      })
      .finally(() => {
        if (!control.signal.aborted) setLoading(false);
      });
    return () => control.abort();
  }, [bookId, ready, revision, refresh]);
  return { catalog, loading, failed, reload: () => setRefresh((i) => i + 1) };
}

// Only model names are stored on this device. Secrets stay on the server.
export function preferredModel(endpoint: string, kind: "image" | "speech", available: string[]) {
  let value: string | null = null;
  try {
    value = localStorage.getItem("forge-model:" + endpoint + ":" + kind);
  } catch {}
  if (value && available.includes(value)) return value;
  // Prefer a lower-cost current Realtime voice where possible. Legacy
  // Speech API models are being retired. Keep explicit choices above.
  if (kind === "speech") {
    const realtime = available.filter(isRealtimeSpeech);
    const latest = realtime.filter((id) => !/-\d{4}-\d{2}-\d{2}$/.test(id));
    const pick = latest.find((id) => /-mini$/.test(id)) ?? latest[0] ?? realtime[0];
    if (pick) return pick;
  }
  const narrators = available.filter((id) => !isChatAudio(id));
  if (kind === "speech" && narrators.length) available = narrators;
  return available.find((id) => !/-\d{4}-\d{2}-\d{2}$/.test(id)) ?? available[0] ?? "";
}
export function rememberModel(endpoint: string, kind: "image" | "speech", value: string) {
  try {
    localStorage.setItem("forge-model:" + endpoint + ":" + kind, value);
    return true;
  } catch {
    return false;
  }
}
