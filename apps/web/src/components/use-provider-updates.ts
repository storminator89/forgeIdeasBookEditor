"use client";
import { useEffect, useEffectEvent } from "react";

const eventName = "forge-provider-updated";

// Notify without placing provider credentials, URLs or models on the event bus.
export function notifyProviderChange() {
  window.dispatchEvent(new Event(eventName));
  try {
    localStorage.setItem(eventName, String(Date.now()));
  } catch {}
}

export function useProviderUpdates<T>(bookId: string | undefined, apply: (settings: T) => void) {
  const current = useEffectEvent(apply);
  useEffect(() => {
    let controller: AbortController | undefined;
    function refresh() {
      controller?.abort();
      const request = new AbortController();
      controller = request;
      fetch(bookId ? "/api/books/" + bookId + "/ai-settings" : "/api/settings", {
        signal: request.signal,
        cache: "no-store",
      })
        .then((res) => (res.ok ? res.json() : null))
        .then((result) => {
          if (result && !request.signal.aborted) current(result);
        })
        .catch(() => {});
    }
    function storage(event: StorageEvent) {
      if (event.key === eventName) refresh();
    }
    window.addEventListener(eventName, refresh);
    window.addEventListener("storage", storage);
    return () => {
      controller?.abort();
      window.removeEventListener(eventName, refresh);
      window.removeEventListener("storage", storage);
    };
  }, [bookId]);
}
