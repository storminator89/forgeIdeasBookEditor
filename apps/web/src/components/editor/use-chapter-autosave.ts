"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { recordWritingProgress } from "@/lib/writing-progress";

import {
  checkpointChapter,
  isChapterDraft,
  type ChapterDraft,
} from "@/lib/chapter-history";

type RecoveryDraft = { payload: ChapterDraft; savedAt: string };
function isDraft(value: unknown): value is RecoveryDraft {
  if (
    !value ||
    typeof value !== "object" ||
    !("payload" in value) ||
    !("savedAt" in value) ||
    typeof value.savedAt !== "string"
  )
    return false;
  return (
    isChapterDraft(value.payload) && Number.isFinite(Date.parse(value.savedAt))
  );
}

export function useChapterAutosave({
  bookId,
  chapterId,
  payload,
  initialPayload,
  initialWordCount,
  initialVersion,
  onRestore,
}: {
  bookId: string;
  chapterId: string;
  payload: ChapterDraft;
  initialPayload: ChapterDraft;
  initialWordCount: number;
  initialVersion: string;
  onRestore: (draft: ChapterDraft) => void;
}) {
  const version = useRef(initialVersion);
  const [conflict, setConflict] = useState(false);
  const ownDraft = useRef<string | null>(null);
  const initialSnapshot = useRef(JSON.stringify(initialPayload));
  const [savedSnapshot, setSavedSnapshot] = useState(initialSnapshot.current);
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState(false);
  const [lastSaved, setLastSaved] = useState<Date | null>(null);
  const [recovery, setRecovery] = useState<RecoveryDraft | null>(null);
  const [ready, setReady] = useState(false);
  const [localDraftAvailable, setLocalDraftAvailable] = useState(false);
  const snapshot = JSON.stringify(payload);
  const latestSnapshot = useRef(snapshot);
  latestSnapshot.current = snapshot;
  const inFlight = useRef<Promise<boolean> | null>(null);
  const savedSnapshotRef = useRef(initialSnapshot.current);
  const lastWordCount = useRef(initialWordCount);
  const key = `forge-draft:${bookId}:${chapterId}`;
  // Preserve a boundary on each explicit AI acceptance or restore. Without
  // this queue a quick keystroke (or undo) during the debounce would attribute
  // a whole combined change to the wrong author.
  type Pending = { snapshot: string; origin: "manual" | "ai" | "restore" };
  const boundaries = useRef<Pending[]>([]);
  const isDirty = snapshot !== savedSnapshot || boundaries.current.length > 0;
  const recordBoundary = useCallback((draft: ChapterDraft, origin: "ai" | "restore") => {
    const previous = latestSnapshot.current;
    const next = JSON.stringify(draft);
    if (next === previous) return;
    const queue = boundaries.current;
    if (previous !== (queue.at(-1)?.snapshot ?? savedSnapshotRef.current)) {
      queue.push({ snapshot: previous, origin: "manual" });
    }
    queue.push({ snapshot: next, origin });
    latestSnapshot.current = next;
  }, []);
  useEffect(() => {
    try {
      const stored = localStorage.getItem(key);
      const value: unknown = JSON.parse(stored || "null");
      if (isDraft(value)) ownDraft.current = stored;
      if (isDraft(value) && JSON.stringify(value.payload) !== initialSnapshot.current)
        setRecovery(value);
      localStorage.setItem(
        `forge-last-chapter:${bookId}`,
        JSON.stringify({ id: chapterId, openedAt: Date.now() }),
      );
    } catch {
      /* The editor remains usable without browser storage. */
    }
    setReady(true);
  }, [bookId, chapterId, key]);
  useEffect(() => {
    if (!ready || recovery) return;
    try {
      if (isDirty) {
        const serialized = JSON.stringify({
          payload: JSON.parse(snapshot),
          savedAt: new Date().toISOString(),
        });
        localStorage.setItem(key, serialized);
        ownDraft.current = serialized;
        setLocalDraftAvailable(true);
      } else {
        // Another tab may already have written a newer recovery draft.
        if (ownDraft.current && localStorage.getItem(key) === ownDraft.current) {
          localStorage.removeItem(key);
        }
        ownDraft.current = null;
        setLocalDraftAvailable(false);
        setSaveError(false);
        setConflict(false);
      }
    } catch {
      setLocalDraftAvailable(false);
    }
  }, [isDirty, key, snapshot, ready, recovery]);
  const saveChapter = useCallback(async (): Promise<boolean> => {
    if (!ready || recovery) return false;
    // Explicit saves and chapter navigation wait for an existing request, then
    // drain any edits made while it was running rather than dropping them.
    if (inFlight.current && !(await inFlight.current)) return false;
    while (boundaries.current.length || latestSnapshot.current !== savedSnapshotRef.current) {
      if (inFlight.current) {
        if (!(await inFlight.current)) return false;
        continue;
      }
      const boundary = boundaries.current[0];
      const submitted = boundary?.snapshot ?? latestSnapshot.current;
      if (boundary && submitted === savedSnapshotRef.current) {
        boundaries.current.shift();
        continue;
      }
      const previous = savedSnapshotRef.current;
      setIsSaving(true);
      const request = (async () => {
        const controller = new AbortController();
        const timeout = window.setTimeout(() => controller.abort(), 15_000);
        try {
          const response = await fetch(`/api/books/${bookId}/chapters/${chapterId}`, {
            method: "PATCH",
            headers: {
              "Content-Type": "application/json",
              "X-Chapter-Version": version.current,
              "X-Draft-Origin": boundary?.origin ?? "manual",
            },
            body: submitted,
            signal: controller.signal,
          });
          if (response.status === 409) setConflict(true);
          if (!response.ok) throw new Error("Save failed");
          const saved = await response.json();
          version.current = saved.updatedAt;
          setConflict(false);
          const previousDraft: ChapterDraft = JSON.parse(previous);
          const submittedDraft: ChapterDraft = JSON.parse(submitted);
          if (
            previousDraft.content !== submittedDraft.content ||
            previousDraft.title !== submittedDraft.title
          ) {
            checkpointChapter(bookId, chapterId, previousDraft, "automatic");
          }
          if (Number.isFinite(saved.wordCount)) {
            recordWritingProgress(bookId, saved.wordCount - lastWordCount.current);
            lastWordCount.current = saved.wordCount;
          }
          if (boundary) boundaries.current.shift();
          savedSnapshotRef.current = submitted;
          setSavedSnapshot(submitted);
          setLastSaved(new Date());
          setSaveError(false);
          return true;
        } catch {
          setSaveError(true);
          return false;
        } finally {
          window.clearTimeout(timeout);
          inFlight.current = null;
          setIsSaving(false);
        }
      })();
      inFlight.current = request;
      if (!(await request)) return false;
    }
    return true;
  }, [bookId, chapterId, recovery, ready]);
  useEffect(() => {
    if (!ready || recovery || !isDirty) return;
    const timer = window.setTimeout(
      () => {
        void saveChapter();
      },
      boundaries.current.length ? 0 : 1500,
    );
    return () => window.clearTimeout(timer);
  }, [snapshot, isDirty, ready, recovery, saveChapter, savedSnapshot]);
  useEffect(() => {
    const beforeUnload = (event: BeforeUnloadEvent) => {
      if (isDirty || recovery || inFlight.current) {
        event.preventDefault();
        event.returnValue = "";
      }
    };
    const shortcut = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "s") {
        event.preventDefault();
        void saveChapter();
      }
    };
    const online = () => {
      if (isDirty && !recovery) void saveChapter();
    };
    window.addEventListener("beforeunload", beforeUnload);
    window.addEventListener("keydown", shortcut);
    window.addEventListener("online", online);
    return () => {
      window.removeEventListener("beforeunload", beforeUnload);
      window.removeEventListener("keydown", shortcut);
      window.removeEventListener("online", online);
    };
  }, [isDirty, recovery, saveChapter]);
  const restoreDraft = () => {
    if (recovery) {
      recordBoundary(recovery.payload, "restore");
      onRestore(recovery.payload);
      setRecovery(null);
    }
  };
  const discardDraft = () => {
    setRecovery(null);
  };
  return {
    saveChapter,
    recordBoundary,
    isSaving,
    isDirty,
    saveError,
    conflict,
    lastSaved,
    localDraftAvailable,
    recovery,
    restoreDraft,
    discardDraft,
  };
}
