"use client";
import ChapterStarter, { type LeadIn } from "./ChapterStarter";
import GitHistory from "./GitHistory";
import type { CommentFile } from "@/lib/docx-comments";
import { GitBranch } from "lucide-react";
import { useProviderUpdates } from "@/components/use-provider-updates";
import AISetup from "@/components/AISetup";
import MediaStudio from "@/components/MediaStudio";

import { coverEdition } from "@/lib/library";
import Muse from "@/components/Muse";

import { useState, useCallback, useEffect, useRef } from "react";
import Link from "next/link";
import type { Route } from "next";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  PanelLeft,
  NotebookPen,
  PenLine,
  BookOpen,
  ChevronDown,
  LibraryBig,
  X,
  Save,
  Loader2,
  Sparkles,
  ChevronLeft,
  ChevronRight,
  Users,
  Map,
  Globe,
  MoreHorizontal,
  Trash2,
  Check,
  AlignJustify,
  Maximize2,
  Minimize2,
  Wand2,
  History,
  BookOpenCheck,
  Download,
  List,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useChapterAutosave } from "@/components/editor/use-chapter-autosave";
import RichTextEditor, {
  getTextStatistics,
  type EditorialSession,
  type RichTextEditorRef,
} from "@/components/editor/RichTextEditor";
import AdvancedAIPanel from "@/components/editor/AdvancedAIPanel";
import { useI18n } from "@/components/locale-provider";
import { ReadingPreferences, useReadingPreferences } from "./ReadingPreferences";
import { ModeToggle } from "@/components/mode-toggle";
import { toast } from "sonner";
import ChapterHistoryDialog from "@/components/editor/ChapterHistoryDialog";
import EditorialDialog from "@/components/editor/EditorialDialog";
import ChapterSwitcher from "@/components/editor/ChapterSwitcher";
import { readGeneration } from "@/lib/ai/events";
import { manuscriptText } from "@/lib/text-statistics";
import type { ChapterDraft } from "@/lib/chapter-history";
import ChapterToolPanel from "./ChapterToolPanel";

type AISettings = {
  updatedAt?: Date | string;
  inherited?: boolean;
  id: string;
  apiEndpoint: string;
  apiKey: string | null;
  model: string;
  temperature: number;
  maxTokens: number;
  systemPrompt: string | null;
} | null;

type Book = {
  id: string;
  title: string;
  genre: string | null;
  writingStyle: string | null;
  targetAudience: string | null;
  language: string;
  aiSettings: AISettings;
};

type ChapterCharacter = {
  character: {
    id: string;
    name: string;
    role: string;
    description: string | null;
    personality: string | null;
  };
};

type ChapterPlotPoint = {
  plotPoint: {
    id: string;
    title: string;
    type: string;
  };
};

type Chapter = {
  leadIn?: LeadIn;
  updatedAt: Date | string;
  id: string;
  bookId: string;
  orderIndex: number;
  title: string;
  content: string;
  summary: string | null;
  notes: string | null;
  wordCount: number;
  status: string;
  book: Book;
  chapterCharacters: ChapterCharacter[];
  chapterPlotPoints: ChapterPlotPoint[];
};

type SimpleCharacter = {
  id: string;
  name: string;
  role: string;
  description: string | null;
  personality: string | null;
  backstory: string | null;
  appearance: string | null;
  motivation: string | null;
  imageUrl: string | null;
};

type SimplePlotPoint = {
  id: string;
  title: string;
  type: string;
  description: string | null;
};

type SimpleChapter = {
  id: string;
  title: string;
  orderIndex: number;
};

type SimpleWorldElement = {
  id: string;
  name: string;
  type: string;
  description: string | null;
  imageUrl: string | null;
};

type Props = {
  chapter: Chapter;
  allCharacters: SimpleCharacter[];
  allPlotPoints: SimplePlotPoint[];
  allWorldElements: SimpleWorldElement[];
  chapters: SimpleChapter[];
};

export default function ChapterEditorView({
  chapter,
  allCharacters,
  allPlotPoints,
  allWorldElements,
  chapters,
}: Props) {
  const { t, intlLocale } = useI18n();
  const router = useRouter();
  const reading = useReadingPreferences();
  const [rail, setRail] = useState(true);
  const [showNotes, setShowNotes] = useState(false);
  useEffect(() => {
    try {
      setRail(localStorage.getItem("forge-chapter-rail") !== "closed");
    } catch {}
  }, []);
  const [title, setTitle] = useState(chapter.title);
  const [starter, showStarter] = useState(!chapter.wordCount && !chapter.content.replace(/<\/?p>|<br\s*\/?>/gi, "").trim());
  const [content, setContent] = useState(chapter.content);
  const [summary, setSummary] = useState(chapter.summary || "");
  const [notes, setNotes] = useState(chapter.notes || "");
  const [status, setStatus] = useState(chapter.status);
  const [provider, setProvider] = useState(chapter.book.aiSettings);
  useProviderUpdates<AISettings>(chapter.bookId, setProvider);
  const [isGenerating, setIsGenerating] = useState(false);
  const [streamedText, setStreamedText] = useState("");
  const abortControllerRef = useRef<AbortController | null>(null);
  const muse = useRef<{ open: (question?: string) => void }>(null);
  const editorRef = useRef<RichTextEditorRef>(null);
  const [showAIPanel, setShowAIPanel] = useState(false);
  const [aiPrompt, setAiPrompt] = useState("");
  const [proposal, setProposal] = useState<{ apply: () => boolean } | null>(null);
  const [generated, setGenerated] = useState(false);
  useEffect(() => () => abortControllerRef.current?.abort(), []);

  // AI context selection states
  const [selectedCharacterIds, setSelectedCharacterIds] = useState<string[]>(
    chapter.chapterCharacters.map((cc) => cc.character.id),
  );
  const [selectedPlotPointIds, setSelectedPlotPointIds] = useState<string[]>(
    chapter.chapterPlotPoints.map((cp) => cp.plotPoint.id),
  );
  const [selectedWorldElementIds, setSelectedWorldElementIds] = useState<string[]>([]);
  const [includeChapters, setIncludeChapters] = useState(true);
  const [useSummaryAsPrompt, setUseSummaryAsPrompt] = useState(true);
  const [targetLength, setTargetLength] = useState("medium");

  // Advanced AI panel state
  const [showAdvancedAI, setShowAdvancedAI] = useState(false);

  // Dynamic sliding reference drawers state
  const [activeDrawer, setActiveDrawer] = useState<"characters" | "plot" | "world" | null>(
    null,
  );
  const [drawerSearchQuery, setDrawerSearchQuery] = useState("");

  // Reset drawer search when switching drawers
  useEffect(() => {
    setDrawerSearchQuery("");
  }, [activeDrawer]);

  // Focus mode state
  const [isFocusMode, setIsFocusMode] = useState(false);
  const [gitOpen, setGitOpen] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const [comments, setComments] = useState<CommentFile>();
  const [review, setReview] = useState<{
    session: EditorialSession;
    sourceId?: string;
  } | null>(null);
  const [showChapterSwitcher, setShowChapterSwitcher] = useState(false);
  const applyDraft = (draft: ChapterDraft) => {
    setTitle(draft.title);
    setContent(draft.content);
    setSummary(draft.summary);
    setNotes(draft.notes);
    setStatus(draft.status);
  };
  useEffect(() => {
    if (!isFocusMode) return;
    const previousOverflow = document.body.style.overflow;
    document.body.dataset.writingFocus = "true";
    document.body.style.overflow = "hidden";
    return () => {
      delete document.body.dataset.writingFocus;
      document.body.style.overflow = previousOverflow;
    };
  }, [isFocusMode]);

  // Calculate text statistics
  const stats = getTextStatistics(content);

  // Find prev/next chapters
  const currentIndex = chapters.findIndex((c) => c.id === chapter.id);
  const prevChapter = currentIndex > 0 ? chapters[currentIndex - 1] : null;
  const nextChapter = currentIndex < chapters.length - 1 ? chapters[currentIndex + 1] : null;

  const openReview = useCallback(
    (sourceId?: string) => {
      const session = editorRef.current?.beginReview();
      if (!session) {
        toast.info(
          t({
            de: "Warte, bis der Editor bereit ist.",
            en: "Wait until the editor is ready.",
          }),
        );
        return;
      }
      setShowHistory(false);
      setReview({ session, sourceId });
    },
    [t],
  );

  // ESC key to exit focus mode
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (
        review ||
        gitOpen ||
        showHistory ||
        showChapterSwitcher ||
        document.querySelector(".chapter-tool-panel:modal, .muse-panel")
      )
        return;
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === "e") {
        e.preventDefault();
        if (!e.repeat) openReview();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setShowChapterSwitcher(true);
      }
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === "f") {
        e.preventDefault();
        setIsFocusMode((focus) => !focus);
      }
      if (
        e.key === "Escape" &&
        isFocusMode &&
        !document.querySelector(
          '.reading-settings, [role="dialog"]:not([hidden]), [role="menu"]',
        )
      ) {
        setIsFocusMode(false);
      }
    };
    // TipTap consumes Escape on the editable surface. Observe it before the editor.
    window.addEventListener("keydown", handleKeyDown, true);
    return () => window.removeEventListener("keydown", handleKeyDown, true);
  }, [isFocusMode, gitOpen, showHistory, showChapterSwitcher, review, openReview]);

  const {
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
  } = useChapterAutosave({
    bookId: chapter.bookId,
    chapterId: chapter.id,
    payload: { title, content, summary, notes, status },
    initialPayload: {
      title: chapter.title,
      content: chapter.content,
      summary: chapter.summary || "",
      notes: chapter.notes || "",
      status: chapter.status,
    },
    initialWordCount: chapter.wordCount,
    initialVersion: new Date(chapter.updatedAt).toISOString(),
    onRestore: applyDraft,
  });

  const navigateTo = async (href: string): Promise<boolean> => {
    if (isGenerating || recovery) {
      toast.error(
        t({
          de: "Beende zuerst die Generierung oder entscheide über den lokalen Entwurf.",
          en: "Finish generation or resolve the local draft first.",
        }),
      );
      return false;
    }
    if (!(await saveChapter())) {
      toast.error(
        t({
          de: "Wechsel angehalten: Änderungen konnten nicht gespeichert werden.",
          en: "Navigation paused: your changes could not be saved.",
        }),
      );
      return false;
    }
    router.push(href as Route);
    return true;
  };
  const openGit = async () => {
    if (isGenerating || recovery || !(await saveChapter())) {
      toast.error(
        t({
          de: "Speichere zuerst deine Änderungen und beende laufende Entwürfe.",
          en: "Save your changes and finish generating drafts first.",
        }),
      );
      return;
    }
    setGitOpen(true);
  };
  const downloadChapter = () => {
    const blob = new Blob([`${title}\n\n${manuscriptText(content)}\n`], {
      type: "text/plain;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${title.replace(/[\\/:*?"<>|]/g, "-").slice(0, 100) || "Kapitel"}.txt`;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  const followSavedLink = (event: React.MouseEvent<HTMLAnchorElement>, href: string) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    void navigateTo(href);
  };

  const handleGenerateText = async () => {
    if (
      isGenerating ||
      recovery ||
      (!aiPrompt.trim() && !(useSummaryAsPrompt && summary.trim()))
    )
      return;
    const insert = editorRef.current?.beginInsertion();
    const context = editorRef.current?.capture();
    if (!insert || !context) return;
    setProposal(null);
    setIsGenerating(true);
    setGenerated(false);
    setStreamedText("");
    let partial = "";

    const abortController = new AbortController();
    abortControllerRef.current = abortController;

    try {
      const response = await fetch(`/api/books/${chapter.bookId}/ai/generate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          prompt: aiPrompt,
          chapterId: chapter.id,
          characterIds: selectedCharacterIds,
          plotPointIds: selectedPlotPointIds,
          worldElementIds: selectedWorldElementIds,
          useSummaryAsPrompt,
          includeChapters,
          chapterSummary: useSummaryAsPrompt ? summary : undefined,
          precedingText: (context.before + context.selection).slice(-4500),
          followingText: context.after,
          targetLength,
          stream: true,
        }),
        signal: abortController.signal,
      });

      const html = await readGeneration(response, (token) => {
        partial += token;
        setStreamedText(partial);
      });
      if (abortController.signal.aborted) return;
      setStreamedText(manuscriptText(html));
      setProposal({ apply: () => insert(html) });
    } catch {
      setStreamedText("");
      if (abortController.signal.aborted) {
        toast.info(t({ de: "Generierung gestoppt.", en: "Generation stopped." }));
      } else {
        toast.error(
          t({
            de: "KI-Generierung fehlgeschlagen.",
            en: "AI generation failed.",
          }),
        );
      }
    } finally {
      setIsGenerating(false);
      abortControllerRef.current = null;
    }
  };

  const handleAbortGeneration = () => {
    abortControllerRef.current?.abort();
  };

  const handleAdvancedAIInsert = (text: string) => {
    const target = editorRef.current?.capture();
    const answer = manuscriptText(text);
    if (answer && target?.apply(answer, false)) setShowAdvancedAI(false);
  };

  const handleDelete = async () => {
    if (
      !confirm(
        t({
          de: "Möchtest du dieses Kapitel wirklich löschen?",
          en: "Do you really want to delete this chapter?",
        }),
      )
    ) {
      return;
    }

    try {
      const response = await fetch(`/api/books/${chapter.bookId}/chapters/${chapter.id}`, {
        method: "DELETE",
      });
      if (!response.ok) throw new Error("Delete failed");
      router.push(`/books/${chapter.bookId}` as Route);
    } catch (error) {
      console.error("Error deleting chapter:", error);
      toast.error(
        t({
          de: "Kapitel konnte nicht gelöscht werden.",
          en: "Could not delete chapter.",
        }),
      );
    }
  };

  const promptSuffix =
    useSummaryAsPrompt && summary
      ? t({
          de: "(optional, ergänzt Zusammenfassung)",
          en: "(optional, adds summary)",
        })
      : "";

  return (
    <div
      data-font={reading.values.font}
      data-width={reading.values.width}
      style={{ "--reading-size": `${reading.values.size}px` } as React.CSSProperties}
      className={`chapter-writing-view flex h-full min-h-0 transition-all duration-500 relative ${isFocusMode ? "chapter-focus-mode bg-background" : "bg-background/10"}`}
    >
      {rail && !isFocusMode && !showAIPanel && !showAdvancedAI && !activeDrawer && (
        <aside className="writing-rail">
          <Link
            href={`/books/${chapter.bookId}` as Route}
            onClick={(e) => followSavedLink(e, `/books/${chapter.bookId}`)}
            className="rail-art"
            data-edition={coverEdition(chapter.book.title, chapter.book.genre)}
          >
            <span>
              <ArrowLeft size={14} />
              {t({ de: "Zum Buch", en: "Book overview" })}
            </span>
            <strong>{chapter.book.title}</strong>
          </Link>
          <div className="rail-tabs">
            <button aria-pressed={!showNotes} onClick={() => setShowNotes(false)}>
              <List size={15} />
              {t({ de: "Kapitel", en: "Chapters" })}
            </button>
            <button aria-pressed={showNotes} onClick={() => setShowNotes(true)}>
              <NotebookPen size={15} />
              {t({ de: "Notizen", en: "Notes" })}
            </button>
          </div>
          {showNotes ? (
            <label>
              {t({ de: "Kapitelnotizen", en: "Chapter notes" })}
              <textarea
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder={t({ de: "Ideen für diese Szene …", en: "Ideas for this scene …" })}
              />
            </label>
          ) : (
            <nav aria-label={t({ de: "Manuskript", en: "Manuscript" })}>
              {chapters.map((c) => (
                <Link
                  key={c.id}
                  aria-current={c.id === chapter.id ? "page" : undefined}
                  href={`/books/${chapter.bookId}/chapter/${c.id}` as Route}
                  onClick={(e) =>
                    followSavedLink(e, `/books/${chapter.bookId}/chapter/${c.id}`)
                  }
                >
                  <small>{String(c.orderIndex + 1).padStart(2, "0")}</small>
                  <span>
                    {(c.id === chapter.id ? title : c.title) ||
                      t({ de: "Ohne Titel", en: "Untitled" })}
                  </span>
                </Link>
              ))}
            </nav>
          )}
          <button className="rail-history" onClick={openGit}>
            <GitBranch size={16} />
            {t({ de: "Versionsverlauf", en: "Version history" })}
          </button>
          <button className="rail-review" onClick={() => openReview()}>
            <BookOpenCheck size={17} />
            {t({ de: "Text prüfen", en: "Review text" })}
          </button>
        </aside>
      )}
      {/* Main Editor */}
      <div className="chapter-writing-main flex-1 min-w-0 min-h-0 flex flex-col relative z-10">
        {/* Header - Hidden in Focus Mode */}
        <header
          inert={isFocusMode}
          aria-hidden={isFocusMode}
          className={`chapter-writing-header border-b border-border/40 bg-card/65 dark:bg-card/45 backdrop-blur-md px-6 py-4 flex items-center justify-between transition-all duration-500 ${
            isFocusMode
              ? "opacity-0 h-0 overflow-hidden py-0 border-none pointer-events-none"
              : "opacity-100"
          }`}
        >
          <div className="chapter-writing-breadcrumb">
            <Link
              href="/books"
              onClick={(event) => followSavedLink(event, "/books")}
              aria-label={t({ de: "Zur Bibliothek", en: "Back to library" })}
              title={t({ de: "Bibliothek", en: "Library" })}
            >
              <LibraryBig size={18} />
            </Link>
            <Link
              href={`/books/${chapter.bookId}` as Route}
              onClick={(event) => followSavedLink(event, `/books/${chapter.bookId}`)}
              className="flex items-center gap-2.5 text-xs font-sans font-bold text-muted-foreground hover:text-primary transition-colors group"
            >
              <ArrowLeft className="h-4 w-4 group-hover:-translate-x-0.5 transition-transform" />
              <span>{chapter.book.title}</span>
            </Link>
            <div className="h-4 w-px bg-border/40" />
            <button
              onClick={() => setShowChapterSwitcher(true)}
              className="text-xs font-sans font-semibold text-muted-foreground hover:text-foreground rounded-lg px-2 py-1"
              aria-label={t({de:"Kapitel {{number}} wechseln",en:"Chapter {{number}} · Switch chapter"},{number:chapter.orderIndex+1})}
              aria-keyshortcuts="Control+K Meta+K"
              title={t({
                de: "Kapitel wechseln (Strg/⌘ + K)",
                en: "Switch chapter (Ctrl/⌘ + K)",
              })}
            >
              {t({ de: "Kapitel", en: "Chapter" })} {chapter.orderIndex + 1}
              <ChevronDown size={14} />
            </button>
            <button
              className="rail-trigger"
              aria-pressed={rail}
              title={t({ de: "Seitenleiste", en: "Sidebar" })}
              onClick={() => {
                try {
                  localStorage.setItem("forge-chapter-rail", rail ? "closed" : "open");
                } catch {}
                setRail(!rail);
              }}
            >
              <PanelLeft size={17} />
            </button>
          </div>

          <div className="chapter-writing-actions flex items-center gap-2">
            <span
              className="chapter-save-state"
              data-error={saveError}
              role="status"
              title={lastSaved?.toLocaleTimeString(intlLocale)}
            >
              {isSaving
                ? t({ de: "Wird gespeichert …", en: "Saving …" })
                : saveError
                  ? localDraftAvailable
                    ? t({
                        de: "Speichern fehlgeschlagen · lokal gesichert",
                        en: "Save failed · backed up locally",
                      })
                    : t({ de: "Speichern fehlgeschlagen", en: "Save failed" })
                  : isDirty
                    ? t({
                        de: "Ungespeicherte Änderungen",
                        en: "Unsaved changes",
                      })
                    : t({ de: "Alles gespeichert", en: "All changes saved" })}
            </span>
            <Button
              variant="outline"
              size="sm"
              aria-label={t({ de: "Kapitel speichern", en: "Save chapter" })}
              onClick={saveChapter}
              disabled={isSaving}
              className="rounded-xl h-9.5 text-xs font-semibold px-4 border-border/40 hover:bg-secondary/45"
            >
              {isSaving ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Save className="h-4 w-4 text-primary" />
              )}
              <span className="ml-2 hidden sm:inline">
                {t({ de: "Speichern", en: "Save" })}
              </span>
            </Button>
            <MediaStudio
              compact
              bookId={chapter.bookId}
              context={() => {
                const target = editorRef.current?.capture();
                const text = target?.selection || manuscriptText(content) || summary;
                return {
                  area: "chapter",
                  title,
                  source: chapter.id,
                  text,
                  description: [
                    chapter.book.genre,
                    chapter.book.writingStyle,
                    summary,
                    target?.selection ||
                      [target?.before.slice(-1400), target?.after].filter(Boolean).join(" ") ||
                      text,
                  ]
                    .filter(Boolean)
                    .join("\n"),
                  apply: target?.illustrate,
                };
              }}
            />
            <Muse
              ref={muse}
              key={chapter.id}
              area="editor"
              bookId={chapter.bookId}
              chapterId={chapter.id}
              capture={() => editorRef.current?.capture() ?? null}
              onNote={(text) => {
                const value = [notes, text].filter(Boolean).join("\n\n");
                recordBoundary({ title, content, summary, notes: value, status }, "ai");
                setShowNotes(true);
                setNotes(value);
                toast.success(t({ de: "Notiz ergänzt", en: "Note added" }));
              }}
            />
            <Button
              id="chapter-assistant-trigger"
              title={t({ de: "Text generieren", en: "Generate text" })}
              aria-pressed={showAIPanel}
              variant={showAIPanel ? "default" : "outline"}
              size="sm"
              aria-label={t({
                de: "KI-Assistent öffnen",
                en: "Open AI assistant",
              })}
              onClick={() => {
                setActiveDrawer(null);
                setShowAIPanel(!showAIPanel);
                setShowAdvancedAI(false);
              }}
              className="rounded-xl h-9.5 text-xs font-semibold px-4 border-border/40"
            >
              <PenLine className="h-4 w-4 text-chart-1" />
              <span className="ml-2 hidden sm:inline">
                {t({ de: "Generator", en: "Generator" })}
              </span>
            </Button>
            <Button
              id="chapter-tools-trigger"
              title={t({ de: "KI-Werkzeuge", en: "AI tools" })}
              aria-pressed={showAdvancedAI}
              variant={showAdvancedAI ? "default" : "outline"}
              size="sm"
              aria-label={t({ de: "KI-Tools öffnen", en: "Open AI tools" })}
              onClick={() => {
                setActiveDrawer(null);
                setShowAdvancedAI(!showAdvancedAI);
                setShowAIPanel(false);
              }}
              className="rounded-xl h-9.5 text-xs font-semibold px-4 border-border/40"
            >
              <Wand2 className="h-4 w-4 text-primary" />
              <span className="ml-2 hidden sm:inline">
                {t({ de: "KI-Tools", en: "AI Tools" })}
              </span>
            </Button>
            <Button
              variant="outline"
              size="sm"
              aria-label={t({
                de: "Fokusmodus starten",
                en: "Enter focus mode",
              })}
              onClick={() => {
                setIsFocusMode(true);
                editorRef.current?.focus();
              }}
              title={t({
                de: "Fokus-Modus (ESC zum Beenden)",
                en: "Focus mode (ESC to exit)",
              })}
              className="rounded-xl h-9.5 text-xs font-semibold px-4 border-border/40 hover:bg-secondary/45"
            >
              <Maximize2 className="h-4 w-4 text-muted-foreground" />
              <span className="ml-2 hidden sm:inline">{t({ de: "Fokus", en: "Focus" })}</span>
            </Button>
            <DropdownMenu>
              <DropdownMenuTrigger
                id="chapter-reference-trigger"
                className="reference-button"
                aria-label={t({ de: "Referenzen", en: "References" })}
              >
                <BookOpen size={17} /> <span>{t({ de: "Referenzen", en: "References" })}</span>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-48">
                {(
                  [
                    ["characters", Users, t({ de: "Charaktere", en: "Characters" })],
                    ["plot", Map, t({ de: "Handlung", en: "Plot" })],
                    ["world", Globe, t({ de: "Welt", en: "World" })],
                  ] as const
                ).map(([id, Icon, label]) => (
                  <DropdownMenuItem
                    key={id}
                    onClick={() => {
                      setShowAIPanel(false);
                      setShowAdvancedAI(false);
                      setActiveDrawer(id);
                    }}
                  >
                    <Icon /> {label}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
            <ReadingPreferences {...reading} />
            <ModeToggle />
            <DropdownMenu>
              <DropdownMenuTrigger
                aria-label={t({ de: "Kapitelaktionen", en: "Chapter actions" })}
                className="inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-xl text-sm font-medium transition-all hover:bg-secondary/45 h-9.5 w-9.5 border border-border/40"
              >
                <MoreHorizontal className="h-4 w-4 text-muted-foreground" />
              </DropdownMenuTrigger>
              <DropdownMenuContent
                align="end"
                className="w-64 rounded-xl border-border/40 shadow-xl"
              >
                <DropdownMenuItem onClick={() => setShowChapterSwitcher(true)}>
                  <List className="h-4 w-4 mr-2" />
                  {t({ de: "Kapitel wechseln", en: "Switch chapter" })}
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => openReview()}>
                  <BookOpenCheck className="h-4 w-4 mr-2" />
                  {t({ de: "Lektorat", en: "Review" })}
                </DropdownMenuItem>
                <DropdownMenuItem onClick={openGit}>
                  <GitBranch className="h-4 w-4 mr-2" />
                  {t({ de: "Versionsverlauf", en: "Version history" })}
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => setShowHistory(true)}>
                  <History className="h-4 w-4 mr-2" />
                  {t({ de: "Textstände", en: "Snapshots" })}
                </DropdownMenuItem>
                <DropdownMenuItem onClick={downloadChapter}>
                  <Download className="h-4 w-4 mr-2" />
                  {t({
                    de: "Kapitel als Text herunterladen",
                    en: "Download chapter as text",
                  })}
                </DropdownMenuItem>
                <DropdownMenuItem
                  className="text-destructive focus:text-destructive rounded-lg text-xs"
                  onClick={handleDelete}
                >
                  <Trash2 className="h-4 w-4 mr-2" />
                  {t({ de: "Kapitel löschen", en: "Delete chapter" })}
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </header>

        {conflict && (
          <div className="draft-recovery" role="alert">
            <p>
              {t({
                de: "Das Kapitel wurde inzwischen geändert. Sichere deinen Text und lade die Seite neu, um beide Fassungen zu vergleichen.",
                en: "This chapter changed elsewhere. Save a copy of your text and reload to compare both versions.",
              })}
            </p>
            <Button size="sm" onClick={downloadChapter}>
              {t({ de: "Text herunterladen", en: "Download text" })}
            </Button>
          </div>
        )}
        {recovery && (
          <div className="draft-recovery" role="alert">
            <div>
              <strong>
                {t({
                  de: "Ein lokaler Entwurf wartet auf dich.",
                  en: "A local draft is waiting for you.",
                })}
              </strong>
              <p>
                {t({
                  de: "Hier liegen Änderungen vor, die noch nicht im Manuskript gespeichert wurden.",
                  en: "There are changes that have not been saved to the manuscript.",
                })}
              </p>
            </div>
            <Button size="sm" variant="outline" onClick={discardDraft}>
              {t({ de: "Verwerfen", en: "Discard" })}
            </Button>
            <Button size="sm" onClick={restoreDraft}>
              {t({ de: "Entwurf wiederherstellen", en: "Restore draft" })}
            </Button>
          </div>
        )}

        {/* Editor Content - Typewriter Sheet */}
        <div className="chapter-writing-scroll flex-1 min-h-0 overflow-auto p-4 md:p-8">
          <div
            className={`chapter-writing-sheet max-w-3xl mx-auto space-y-8 p-5 sm:p-8 md:p-12 rounded-3xl transition-all duration-500 ${
              isFocusMode ? "max-w-2xl mt-4" : "bg-card border border-border/30 shadow-md"
            }  relative`}
          >
            <div className="eyebrow chapter-number">
              {t({ de: "Kapitel", en: "Chapter" })}{" "}
              {String(chapter.orderIndex + 1).padStart(2, "0")}
            </div>
            <Input
              aria-label={t({ de: "Kapitel-Titel", en: "Chapter title" })}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={t({ de: "Kapitel-Titel", en: "Chapter title" })}
              className="text-3xl sm:text-4xl font-sans font-black tracking-tight border-none shadow-none focus-visible:ring-0 px-0 h-auto text-foreground pb-2 border-b border-border/20 pl-4"
            />

            {/* Content Editor - TipTap Rich Text */}
            <div className="chapter-body">
              <RichTextEditor
                chapterId={chapter.id}
                ref={editorRef}
                content={content}
                onChange={(next, origin) => {
                  if (origin === "ai")
                    recordBoundary({ title, content: next, summary, notes, status }, "ai");
                  if (starter) showStarter(false);
                  setContent(next);
                }}
                placeholder={t({
                  de: "Beginne mit dem Schreiben...",
                  en: "Start writing...",
                })}
                askMuse={(prompt) => muse.current?.open(prompt)}
                hideToolbar={isFocusMode}
                className={isFocusMode ? "border-none bg-transparent" : undefined}
              />
              {starter && !isFocusMode && !recovery && !stats.wordCount && content === chapter.content && (
                <ChapterStarter
                  edition={coverEdition(chapter.book.title, chapter.book.genre)}
                  previous={chapter.leadIn}
                  title={title}
                  summary={summary}
                  characters={chapter.chapterCharacters.map(({ character }) => character.name)}
                  plot={chapter.chapterPlotPoints.map(({ plotPoint }) => plotPoint.title)}
                  start={() => {
                    showStarter(false);
                    editorRef.current?.focus();
                  }}
                  ask={(prompt) => muse.current?.open(prompt)}
                />
              )}
            </div>

            {/* Summary - Hidden in Focus Mode */}
            <div
              inert={isFocusMode}
              aria-hidden={isFocusMode}
              className={`space-y-3 pt-6 border-t border-border/30 pl-4 transition-all duration-500 ${
                isFocusMode
                  ? "opacity-0 h-0 overflow-hidden pt-0 border-none pointer-events-none"
                  : "opacity-100"
              }`}
            >
              <label className="text-[10px] font-bold tracking-wider uppercase text-muted-foreground font-sans">
                {t({
                  de: "Zusammenfassung (für KI-Kontext)",
                  en: "Summary (for AI context)",
                })}
              </label>
              <textarea
                value={summary}
                onChange={(e) => setSummary(e.target.value)}
                placeholder={t({
                  de: "Kurze Zusammenfassung dieses Kapitels...",
                  en: "Short summary of this chapter...",
                })}
                className="w-full min-h-[90px] px-4 py-3 rounded-xl border border-border/45 bg-background/55 text-sm font-sans leading-relaxed resize-none focus:outline-none focus:border-primary/50 focus:ring-1 focus:ring-primary/30 transition-all shadow-inner"
              />
            </div>

            {/* Notes - Hidden in Focus Mode */}
            <div
              inert={isFocusMode}
              aria-hidden={isFocusMode}
              className={`space-y-3 pl-4 transition-all duration-500 ${isFocusMode ? "opacity-0 h-0 overflow-hidden pointer-events-none" : "opacity-100"}`}
            >
              <label className="text-[10px] font-bold tracking-wider uppercase text-muted-foreground font-sans">
                {t({ de: "Notizen", en: "Notes" })}
              </label>
              <textarea
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder={t({
                  de: "Private Notizen zu diesem Kapitel...",
                  en: "Private notes for this chapter...",
                })}
                className="w-full min-h-[90px] px-4 py-3 rounded-xl border border-border/45 bg-background/55 text-sm font-sans leading-relaxed resize-none focus:outline-none focus:border-primary/50 focus:ring-1 focus:ring-primary/30 transition-all shadow-inner"
              />
            </div>
          </div>
        </div>

        {/* Footer - Hidden in Focus Mode */}
        <footer
          inert={isFocusMode}
          aria-hidden={isFocusMode}
          className={`chapter-writing-footer border-t border-border/40 bg-card/65 dark:bg-card/45 backdrop-blur-md px-6 py-4 flex items-center justify-between transition-all duration-500 ${
            isFocusMode
              ? "opacity-0 h-0 overflow-hidden py-0 border-none pointer-events-none"
              : "opacity-100"
          }`}
        >
          <div className="flex items-center gap-5 text-[11px] text-muted-foreground overflow-x-auto hide-scrollbar font-sans">
            <div className="flex items-center gap-1.5" title={t({ de: "Wörter", en: "Words" })}>
              <span className="font-bold text-foreground">
                {stats.wordCount.toLocaleString(intlLocale)}
              </span>{" "}
              {t({ de: "Wörter", en: "Words" })}
            </div>
            <div className="h-3 w-px bg-border/40" />
            <div
              className="flex items-center gap-1.5"
              title={t({
                de: "Zeichen (inkl. Leerzeichen)",
                en: "Characters (including spaces)",
              })}
            >
              <span className="font-bold text-foreground">
                {stats.characterCount.toLocaleString(intlLocale)}
              </span>{" "}
              {t({ de: "Zeichen", en: "Characters" })}
            </div>
            <div className="h-3 w-px bg-border/40" />
            <div
              className="flex items-center gap-1.5"
              title={t({
                de: "Geschätzte Lesezeit",
                en: "Estimated reading time",
              })}
            >
              <span className="font-bold text-foreground">~{stats.readingTime}</span>{" "}
              {t({ de: "Min.", en: "min" })}
            </div>
            <div className="hidden sm:block h-3 w-px bg-border/40" />
            <div
              className="hidden sm:flex items-center gap-1.5"
              title={t({ de: "Absätze", en: "Paragraphs" })}
            >
              <span className="font-bold text-foreground">{stats.paragraphCount}</span>{" "}
              {t({ de: "Absätze", en: "Paragraphs" })}
            </div>

            <div className="h-3.5 w-px bg-border/40 mx-2" />

            <select
              aria-label={t({ de: "Kapitelstatus", en: "Chapter status" })}
              value={status}
              onChange={(e) => setStatus(e.target.value)}
              className="bg-background border border-border/45 rounded-lg px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider focus:outline-none focus:border-primary/50 shadow-sm"
            >
              <option value="draft">{t({ de: "Entwurf", en: "Draft" })}</option>
              <option value="in_progress">{t({ de: "In Arbeit", en: "In progress" })}</option>
              <option value="review">{t({ de: "Review", en: "Review" })}</option>
              <option value="completed">{t({ de: "Fertig", en: "Completed" })}</option>
            </select>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              className="review-launch"
              onClick={() => openReview()}
              title={t({
                de: "Lektorat (Strg/⌘ + Shift + E)",
                en: "Review (Ctrl/⌘ + Shift + E)",
              })}
            >
              <BookOpenCheck size={16} /> {t({ de: "Lektorat", en: "Review" })}
            </button>
            {prevChapter && (
              <Link
                href={`/books/${chapter.bookId}/chapter/${prevChapter.id}` as Route}
                onClick={(event) =>
                  followSavedLink(event, `/books/${chapter.bookId}/chapter/${prevChapter.id}`)
                }
              >
                <ChevronLeft className="h-4 w-4 mr-1 text-muted-foreground" />
                {t({ de: "Vorheriges", en: "Previous" })}
              </Link>
            )}
            {nextChapter && (
              <Link
                href={`/books/${chapter.bookId}/chapter/${nextChapter.id}` as Route}
                onClick={(event) =>
                  followSavedLink(event, `/books/${chapter.bookId}/chapter/${nextChapter.id}`)
                }
              >
                {t({ de: "Nächstes", en: "Next" })}
                <ChevronRight className="h-4 w-4 ml-1 text-muted-foreground" />
              </Link>
            )}
          </div>
        </footer>

        {isFocusMode && (
          <div className="chapter-focus-bar">
            <span>
              {stats.wordCount.toLocaleString(intlLocale)} {t({ de: "Wörter", en: "words" })}
            </span>
            <span className="text-xs" role="status" data-error={saveError}>
              {isSaving
                ? t({ de: "Speichert …", en: "Saving …" })
                : saveError
                  ? t({ de: "Speicherfehler", en: "Save failed" })
                  : isDirty
                    ? t({ de: "Ungespeichert", en: "Unsaved" })
                    : t({ de: "Gespeichert", en: "Saved" })}
            </span>
            <ReadingPreferences {...reading} />
            {saveError && (
              <Button size="sm" variant="ghost" onClick={() => void saveChapter()}>
                {t({ de: "Erneut versuchen", en: "Retry" })}
              </Button>
            )}
            <Button
              variant="ghost"
              size="icon-sm"
              onClick={() => setIsFocusMode(false)}
              aria-label={t({
                de: "Fokusmodus beenden",
                en: "Exit focus mode",
              })}
              title="Esc"
            >
              <Minimize2 className="h-4 w-4" />
            </Button>
          </div>
        )}
      </div>

      {review && (
        <EditorialDialog
          key={chapter.id}
          bookId={chapter.bookId}
          chapterId={chapter.id}
          session={review.session}
          feedback={{
            file: comments,
            update: setComments,
            append: (value) => {
              setNotes((previous) => [previous, value].filter(Boolean).join("\n\n"));
              toast.success(t({ de: "Notiz ergänzt", en: "Note added" }));
            },
          }}
          onSelectSentence={(from, to, prompt) => {
            setReview(null);
            // Wait until the modal releases its focus trap before moving the editor selection.
            requestAnimationFrame(() => {
              if (!review.session.select(from, to, !prompt)) {
                toast.error(t({
                  de: "Der Text hat sich geändert. Öffne das Lektorat erneut.",
                  en: "The text changed. Reopen review.",
                }));
                return;
              }
              if (prompt) muse.current?.open(prompt);
            });
          }}
          initialSource={review.sourceId}
          payload={{ title, content, summary, notes, status }}
          disabled={isGenerating || !!recovery || isSaving}
          onClose={() => setReview(null)}
        />
      )}
      {gitOpen && (
        <GitHistory
          bookId={chapter.bookId}
          chapterId={chapter.id}
          close={() => setGitOpen(false)}
        />
      )}
      {showHistory && (
        <ChapterHistoryDialog
          bookId={chapter.bookId}
          chapterId={chapter.id}
          payload={{ title, content, summary, notes, status }}
          disabled={isGenerating || !!recovery}
          onRestore={(draft) => {
            recordBoundary(draft, "restore");
            applyDraft(draft);
          }}
          onCompare={openReview}
          onClose={() => setShowHistory(false)}
        />
      )}
      {showChapterSwitcher && (
        <ChapterSwitcher
          chapters={chapters}
          currentId={chapter.id}
          onSelect={(id) => navigateTo(`/books/${chapter.bookId}/chapter/${id}`)}
          onClose={() => setShowChapterSwitcher(false)}
        />
      )}

      {/* Advanced AI Panel - Hidden in Focus Mode */}
      {showAdvancedAI && !isFocusMode && (
        <ChapterToolPanel
          triggerId="chapter-tools-trigger"
          label={t({ de: "KI-Werkzeuge", en: "AI Tools" })}
          onDismiss={() => setShowAdvancedAI(false)}
        >
          <div className="absolute -right-16 -top-16 w-32 h-32 bg-primary/10 rounded-full blur-xl pointer-events-none" />
          <div className="p-4 border-b border-border/40 bg-secondary/10 flex items-center gap-2">
            <Wand2 className="h-4.5 w-4.5 text-primary animate-pulse" />
            <h2 className="font-sans font-bold text-sm text-foreground">
              {t({ de: "KI-Werkzeuge", en: "AI Tools" })}
            </h2>
            <Button
              variant="ghost"
              size="icon-sm"
              className="ml-auto"
              aria-label={t({ de: "Schließen", en: "Close" })}
              onClick={() => setShowAdvancedAI(false)}
            >
              <X />
            </Button>
          </div>
          <AdvancedAIPanel
            bookId={chapter.bookId}
            chapterId={chapter.id}
            chapterTitle={title}
            provider={provider}
            currentContent={content}
            onInsertText={handleAdvancedAIInsert}
          />
        </ChapterToolPanel>
      )}

      {/* AI Panel - Hidden in Focus Mode */}
      {showAIPanel && !isFocusMode && (
        <ChapterToolPanel
          triggerId="chapter-assistant-trigger"
          label={t({ de: "KI-Assistent", en: "AI assistant" })}
          onDismiss={() => setShowAIPanel(false)}
        >
          <div className="absolute -right-16 -top-16 w-32 h-32 bg-chart-1/10 rounded-full blur-xl pointer-events-none" />
          <div className="p-4 border-b border-border/40 bg-secondary/10 flex items-center gap-2">
            <Sparkles className="h-4.5 w-4.5 text-chart-1 animate-pulse" />
            <h2 className="font-sans font-bold text-sm text-foreground">
              {t({ de: "KI-Assistent", en: "AI assistant" })}
            </h2>
            <Button
              variant="ghost"
              size="icon-sm"
              className="ml-auto"
              aria-label={t({ de: "Schließen", en: "Close" })}
              onClick={() => setShowAIPanel(false)}
            >
              <X />
            </Button>
          </div>

          <div className="flex-1 overflow-auto p-5 space-y-5">
            <div className="generator-notice">
              {provider?.apiKey ? (
                t({
                  de: "Muse verwendet Buchdaten, den Text am Cursor und deine Auswahl.",
                  en: "Uses book details, text near the cursor and the entries you select.",
                })
              ) : (
                <AISetup bookId={provider?.inherited === false ? chapter.bookId : undefined} />
              )}
            </div>
            <label className="flex items-start gap-2 text-sm cursor-pointer">
              <input
                type="checkbox"
                className="mt-1 accent-primary"
                checked={includeChapters}
                onChange={(e) => setIncludeChapters(e.target.checked)}
              />
              <span>
                {t({ de: "Andere Kapitel einbeziehen", en: "Include other chapters" })}
                <small className="mt-1 block text-muted-foreground">
                  {t({
                    de: "Frühere Textauszüge und Zusammenfassungen, einschließlich der weiteren Planung.",
                    en: "Earlier excerpts and summaries, including upcoming plans.",
                  })}
                </small>
              </span>
            </label>
            {/* Summary as Context Option */}
            {summary && (
              <Card className="border border-border/40 bg-background/35 rounded-xl overflow-hidden shadow-inner">
                <CardContent className="p-4">
                  <label className="flex items-center gap-2.5 text-xs font-semibold cursor-pointer">
                    <input
                      type="checkbox"
                      checked={useSummaryAsPrompt}
                      onChange={(e) => setUseSummaryAsPrompt(e.target.checked)}
                      className="rounded border-border text-primary focus:ring-primary h-4 w-4 cursor-pointer"
                    />
                    <span>
                      {t({
                        de: "Kapitelzusammenfassung als Kontext nutzen",
                        en: "Use chapter summary as context",
                      })}
                    </span>
                  </label>
                  {useSummaryAsPrompt && (
                    <p className="text-[11px] font-sans text-muted-foreground mt-2 pl-6.5 leading-relaxed bg-secondary/20 p-2 rounded-lg">
                      {summary.length > 100 ? summary.substring(0, 100) + "..." : summary}
                    </p>
                  )}
                </CardContent>
              </Card>
            )}

            {/* Character Selection */}
            <Card className="border border-border/40 rounded-xl overflow-hidden bg-background/25">
              <CardHeader className="pb-2 pt-3 px-4 bg-secondary/10 border-b border-border/20">
                <CardTitle className="text-xs font-bold tracking-wider uppercase text-muted-foreground flex items-center gap-2">
                  <Users className="h-4 w-4" />
                  {t({
                    de: "Charaktere für KI-Kontext",
                    en: "Characters for AI context",
                  })}
                  <span className="text-[10px] font-mono font-bold bg-primary/5 text-primary border px-1.5 py-0.5 rounded-md ml-auto">
                    {selectedCharacterIds.length}/{allCharacters.length}
                  </span>
                </CardTitle>
              </CardHeader>
              <CardContent className="text-xs p-3.5 max-h-36 overflow-auto">
                {allCharacters.length === 0 ? (
                  <span className="text-muted-foreground font-sans block text-center py-2">
                    {t({
                      de: "Keine Charaktere vorhanden",
                      en: "No characters available",
                    })}
                  </span>
                ) : (
                  <div className="space-y-1.5">
                    {allCharacters.map((char) => (
                      <label
                        key={char.id}
                        className="flex items-center gap-2.5 cursor-pointer hover:bg-secondary/45 p-1.5 rounded-lg transition-colors"
                      >
                        <input
                          type="checkbox"
                          checked={selectedCharacterIds.includes(char.id)}
                          onChange={(e) => {
                            if (e.target.checked) {
                              setSelectedCharacterIds([...selectedCharacterIds, char.id]);
                            } else {
                              setSelectedCharacterIds(
                                selectedCharacterIds.filter((id) => id !== char.id),
                              );
                            }
                          }}
                          className="rounded border-border text-primary focus:ring-primary h-4 w-4 cursor-pointer"
                        />
                        <span className="font-semibold text-foreground">{char.name}</span>
                        <span className="text-muted-foreground ml-auto text-[9px] uppercase tracking-wide font-medium">
                          {char.role}
                        </span>
                      </label>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Plot Point Selection */}
            <Card className="border border-border/40 rounded-xl overflow-hidden bg-background/25">
              <CardHeader className="pb-2 pt-3 px-4 bg-secondary/10 border-b border-border/20">
                <CardTitle className="text-xs font-bold tracking-wider uppercase text-muted-foreground flex items-center gap-2">
                  <Map className="h-4 w-4" />
                  {t({
                    de: "Handlungspunkte für KI-Kontext",
                    en: "Plot points for AI context",
                  })}
                  <span className="text-[10px] font-mono font-bold bg-primary/5 text-primary border px-1.5 py-0.5 rounded-md ml-auto">
                    {selectedPlotPointIds.length}/{allPlotPoints.length}
                  </span>
                </CardTitle>
              </CardHeader>
              <CardContent className="text-xs p-3.5 max-h-36 overflow-auto">
                {allPlotPoints.length === 0 ? (
                  <span className="text-muted-foreground font-sans block text-center py-2">
                    {t({
                      de: "Keine Handlungspunkte vorhanden",
                      en: "No plot points available",
                    })}
                  </span>
                ) : (
                  <div className="space-y-1.5">
                    {allPlotPoints.map((pp) => (
                      <label
                        key={pp.id}
                        className="flex items-center gap-2.5 cursor-pointer hover:bg-secondary/45 p-1.5 rounded-lg transition-colors"
                      >
                        <input
                          type="checkbox"
                          checked={selectedPlotPointIds.includes(pp.id)}
                          onChange={(e) => {
                            if (e.target.checked) {
                              setSelectedPlotPointIds([...selectedPlotPointIds, pp.id]);
                            } else {
                              setSelectedPlotPointIds(
                                selectedPlotPointIds.filter((id) => id !== pp.id),
                              );
                            }
                          }}
                          className="rounded border-border text-primary focus:ring-primary h-4 w-4 cursor-pointer"
                        />
                        <span className="font-semibold text-foreground line-clamp-1">
                          {pp.title}
                        </span>
                        <span className="text-muted-foreground ml-auto text-[9px] uppercase tracking-wide font-medium">
                          {pp.type}
                        </span>
                      </label>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>

            {/* World Element Selection */}
            <Card className="border border-border/40 rounded-xl overflow-hidden bg-background/25">
              <CardHeader className="pb-2 pt-3 px-4 bg-secondary/10 border-b border-border/20">
                <CardTitle className="text-xs font-bold tracking-wider uppercase text-muted-foreground flex items-center gap-2">
                  <Globe className="h-4 w-4" />
                  {t({
                    de: "Weltelemente für KI-Kontext",
                    en: "World elements for AI context",
                  })}
                  <span className="text-[10px] font-mono font-bold bg-primary/5 text-primary border px-1.5 py-0.5 rounded-md ml-auto">
                    {selectedWorldElementIds.length}/{allWorldElements.length}
                  </span>
                </CardTitle>
              </CardHeader>
              <CardContent className="text-xs p-3.5 max-h-36 overflow-auto">
                {allWorldElements.length === 0 ? (
                  <span className="text-muted-foreground font-sans block text-center py-2">
                    {t({
                      de: "Keine Weltelemente vorhanden",
                      en: "No world elements available",
                    })}
                  </span>
                ) : (
                  <div className="space-y-1.5">
                    {allWorldElements.map((we) => (
                      <label
                        key={we.id}
                        className="flex items-center gap-2.5 cursor-pointer hover:bg-secondary/45 p-1.5 rounded-lg transition-colors"
                      >
                        <input
                          type="checkbox"
                          checked={selectedWorldElementIds.includes(we.id)}
                          onChange={(e) => {
                            if (e.target.checked) {
                              setSelectedWorldElementIds([...selectedWorldElementIds, we.id]);
                            } else {
                              setSelectedWorldElementIds(
                                selectedWorldElementIds.filter((id) => id !== we.id),
                              );
                            }
                          }}
                          className="rounded border-border text-primary focus:ring-primary h-4 w-4 cursor-pointer"
                        />
                        <span className="font-semibold text-foreground">{we.name}</span>
                        <span className="text-muted-foreground ml-auto text-[9px] uppercase tracking-wide font-medium">
                          {we.type}
                        </span>
                      </label>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Length Selection */}
            <div className="space-y-2.5">
              <label className="text-xs font-bold tracking-wider uppercase text-muted-foreground flex items-center gap-2">
                <AlignJustify className="h-4 w-4" />
                {t({ de: "Ziel-Länge", en: "Target length" })}
              </label>
              <select
                value={targetLength}
                onChange={(e) => setTargetLength(e.target.value)}
                className="w-full h-10 px-3.5 rounded-xl border border-border/45 bg-background/55 text-xs font-sans shadow-inner focus:outline-none focus:border-primary/50 focus:ring-1 focus:ring-primary/30 transition-all"
              >
                <option value="short">
                  {t({
                    de: "Kurz (ca. 400-600 Wörter)",
                    en: "Short (about 400-600 words)",
                  })}
                </option>
                <option value="medium">
                  {t({
                    de: "Mittel (ca. 800-1200 Wörter)",
                    en: "Medium (about 800-1200 words)",
                  })}
                </option>
                <option value="long">
                  {t({
                    de: "Lang (Sehr ausführlich, 1500+)",
                    en: "Long (very detailed, 1500+)",
                  })}
                </option>
              </select>
            </div>

            {/* AI Prompt */}
            <div className="space-y-2.5 pt-4 border-t border-border/30">
              <label className="text-xs font-bold tracking-wider uppercase text-muted-foreground">
                {t({ de: "Prompt", en: "Prompt" })} {promptSuffix ? ` ${promptSuffix}` : ""}
              </label>
              <textarea
                value={aiPrompt}
                onChange={(e) => setAiPrompt(e.target.value)}
                placeholder={
                  useSummaryAsPrompt && summary
                    ? t({
                        de: "Optional: Zusätzliche Anweisungen...",
                        en: "Optional: additional instructions...",
                      })
                    : t({
                        de: "z.B. 'Schreibe eine Szene, in der der Protagonist auf den Antagonist trifft...'",
                        en: "e.g. 'Write a scene where the protagonist meets the antagonist...'",
                      })
                }
                className="w-full min-h-[90px] px-3.5 py-3 rounded-xl border border-border/45 bg-background/55 text-xs font-sans leading-relaxed resize-none focus:outline-none focus:border-primary/50 focus:ring-1 focus:ring-primary/30 transition-all shadow-inner"
              />
              {isGenerating ? (
                <Button
                  onClick={handleAbortGeneration}
                  variant="destructive"
                  className="w-full rounded-xl h-10.5 font-semibold text-xs shadow-md"
                >
                  <Loader2 className="mr-2 h-4 w-4 animate-spin text-white" />
                  {t({ de: "Generierung stoppen", en: "Stop generation" })}
                </Button>
              ) : (
                <Button
                  onClick={handleGenerateText}
                  disabled={
                    !!recovery ||
                    (!aiPrompt.trim() && !(useSummaryAsPrompt && summary)) ||
                    !provider?.apiKey
                  }
                  className="w-full rounded-xl h-10.5 font-semibold text-xs bg-primary text-primary-foreground shadow-md"
                >
                  {isGenerating ? (
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  ) : (
                    <Sparkles className="mr-2 h-4 w-4 text-chart-1 animate-pulse" />
                  )}
                  {t({ de: "Text generieren", en: "Generate text" })}
                </Button>
              )}
            </div>

            {/* Generated Text or Streaming Preview */}
            {streamedText && (
              <div className="space-y-2.5 pt-4 border-t border-border/30">
                <label className="text-xs font-bold tracking-wider uppercase text-muted-foreground">
                  {t({
                    de: "Vorschau der KI-Antwort",
                    en: "AI response preview",
                  })}
                </label>
                <div className="generation-text">
                  {streamedText}
                  {isGenerating && (
                    <span className="inline-block w-2.5 h-4 ml-0.5 bg-primary animate-pulse" />
                  )}
                </div>
                {proposal && !isGenerating && (
                  <div className="flex flex-wrap gap-2">
                    <Button
                      onClick={() => {
                        if (!proposal.apply()) {
                          toast.error(
                            t({
                              de: "Der Text hat sich geändert. Die Vorschau bleibt erhalten.",
                              en: "The text changed. The preview is still available.",
                            }),
                          );
                          return;
                        }
                        setGenerated(true);
                        setProposal(null);
                        setStreamedText("");
                      }}
                    >
                      {t({ de: "Am Cursor einfügen", en: "Insert at cursor" })}
                    </Button>
                    <Button
                      variant="outline"
                      onClick={() => {
                        setProposal(null);
                        setStreamedText("");
                      }}
                    >
                      {t({ de: "Verwerfen", en: "Discard" })}
                    </Button>
                  </div>
                )}
              </div>
            )}

            {!isGenerating && generated && (
              <div className="space-y-2.5 pt-4 border-t border-border/30 text-center p-4 bg-green-500/5 border border-green-500/25 rounded-xl animate-in fade-in duration-300">
                <div className="mx-auto h-8 w-8 rounded-full bg-green-500/10 flex items-center justify-center mb-2">
                  <Check className="h-4 w-4 text-green-600 dark:text-green-400" />
                </div>
                <p className="text-xs font-semibold text-green-700 dark:text-green-400">
                  {t({
                    de: "Text erfolgreich in den Editor geschrieben!",
                    en: "Text successfully written to the editor!",
                  })}
                </p>
                <Button
                  onClick={() => {
                    setGenerated(false);
                    setAiPrompt("");
                  }}
                  variant="ghost"
                  size="sm"
                  className="mt-2 text-[10px] h-7 font-semibold"
                >
                  {t({
                    de: "Bereit für neuen Prompt",
                    en: "Ready for new prompt",
                  })}
                </Button>
              </div>
            )}
          </div>
        </ChapterToolPanel>
      )}

      {activeDrawer && !isFocusMode && (
        <ChapterToolPanel
          triggerId="chapter-reference-trigger"
          label={t({ de: "Referenzen", en: "References" })}
          onDismiss={() => setActiveDrawer(null)}
        >
          <div className="absolute -left-16 -top-16 w-32 h-32 bg-primary/5 rounded-full blur-xl pointer-events-none" />

          {/* Drawer Header */}
          <div className="p-4 border-b border-border/40 bg-secondary/15 flex items-center justify-between">
            <h2 className="font-sans font-black text-sm text-foreground flex items-center gap-2">
              {activeDrawer === "characters" && (
                <>
                  <Users className="h-4.5 w-4.5 text-primary" />
                  {t({ de: "Charakter-Dossiers", en: "Character Dossiers" })}
                </>
              )}
              {activeDrawer === "plot" && (
                <>
                  <Map className="h-4.5 w-4.5 text-primary" />
                  {t({ de: "Handlungspunkte", en: "Plot Points" })}
                </>
              )}
              {activeDrawer === "world" && (
                <>
                  <Globe className="h-4.5 w-4.5 text-primary" />
                  {t({ de: "Welt-Referenzen", en: "World References" })}
                </>
              )}
            </h2>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setActiveDrawer(null)}
              className="h-7 px-2 text-xs hover:bg-secondary/40 font-semibold rounded-lg"
            >
              {t({ de: "Schließen", en: "Close" })}
            </Button>
          </div>

          {/* Drawer Search */}
          <div className="p-4.5 border-b border-border/30 bg-secondary/5">
            <Input
              placeholder={t({ de: "Suchen...", en: "Search..." })}
              value={drawerSearchQuery}
              onChange={(e) => setDrawerSearchQuery(e.target.value)}
              className="rounded-xl bg-background/55 text-xs h-9 border-border/40 shadow-inner"
            />
          </div>

          {/* Drawer Content Area */}
          <div className="flex-1 overflow-y-auto p-4 space-y-4">
            {/* Characters Dossier rendering */}
            {activeDrawer === "characters" && (
              <>
                {allCharacters
                  .filter(
                    (c) =>
                      c.name.toLowerCase().includes(drawerSearchQuery.toLowerCase()) ||
                      c.role.toLowerCase().includes(drawerSearchQuery.toLowerCase()) ||
                      c.description?.toLowerCase().includes(drawerSearchQuery.toLowerCase()),
                  )
                  .map((char) => (
                    <div
                      key={char.id}
                      className="p-4 rounded-xl border border-border/40 bg-background/45 shadow-sm space-y-3 relative overflow-hidden "
                    >
                      <div className="book-binding-line" />
                      <div className="flex items-start gap-3 pl-3">
                        {char.imageUrl ? (
                          <img
                            src={char.imageUrl}
                            alt={char.name}
                            className="h-10 w-10 rounded-lg object-cover border border-border/30 flex-shrink-0"
                          />
                        ) : (
                          <div className="h-10 w-10 rounded-lg bg-secondary/40 border border-border/30 flex items-center justify-center flex-shrink-0">
                            <Users className="h-4.5 w-4.5 text-muted-foreground/30" />
                          </div>
                        )}
                        <div>
                          <h3 className="font-bold text-sm text-foreground">{char.name}</h3>
                          <span className="text-[9px] uppercase tracking-wider font-semibold text-primary">
                            {char.role}
                          </span>
                        </div>
                      </div>

                      {char.description && (
                        <p className="text-xs font-sans text-muted-foreground leading-relaxed pl-3 border-t border-border/20 pt-2">
                          <span className="font-sans font-bold text-[10px] text-foreground block mb-0.5 uppercase tracking-wide">
                            {t({ de: "Beschreibung", en: "Description" })}
                          </span>
                          {char.description}
                        </p>
                      )}
                      {char.personality && (
                        <p className="text-xs font-sans text-muted-foreground leading-relaxed pl-3">
                          <span className="font-sans font-bold text-[10px] text-foreground block mb-0.5 uppercase tracking-wide">
                            {t({ de: "Persönlichkeit", en: "Personality" })}
                          </span>
                          {char.personality}
                        </p>
                      )}
                      {char.motivation && (
                        <p className="text-xs font-sans text-muted-foreground leading-relaxed pl-3">
                          <span className="font-sans font-bold text-[10px] text-foreground block mb-0.5 uppercase tracking-wide">
                            {t({ de: "Motivation", en: "Motivation" })}
                          </span>
                          {char.motivation}
                        </p>
                      )}
                      {char.backstory && (
                        <p className="text-xs font-sans text-muted-foreground leading-relaxed pl-3">
                          <span className="font-sans font-bold text-[10px] text-foreground block mb-0.5 uppercase tracking-wide">
                            {t({ de: "Hintergrund", en: "Backstory" })}
                          </span>
                          {char.backstory}
                        </p>
                      )}
                      {char.appearance && (
                        <p className="text-xs font-sans text-muted-foreground leading-relaxed pl-3">
                          <span className="font-sans font-bold text-[10px] text-foreground block mb-0.5 uppercase tracking-wide">
                            {t({ de: "Aussehen", en: "Appearance" })}
                          </span>
                          {char.appearance}
                        </p>
                      )}
                    </div>
                  ))}
                {allCharacters.filter((c) =>
                  c.name.toLowerCase().includes(drawerSearchQuery.toLowerCase()),
                ).length === 0 && (
                  <span className="text-xs text-muted-foreground text-center block py-8 font-sans">
                    {t({
                      de: "Keine Dossiers gefunden",
                      en: "No dossiers found",
                    })}
                  </span>
                )}
              </>
            )}

            {/* Plot Dossier rendering */}
            {activeDrawer === "plot" && (
              <div className="space-y-4">
                {allPlotPoints
                  .filter(
                    (p) =>
                      p.title.toLowerCase().includes(drawerSearchQuery.toLowerCase()) ||
                      p.type.toLowerCase().includes(drawerSearchQuery.toLowerCase()) ||
                      p.description?.toLowerCase().includes(drawerSearchQuery.toLowerCase()),
                  )
                  .map((plot) => (
                    <div
                      key={plot.id}
                      className="p-4 rounded-xl border border-border/40 bg-background/45 shadow-sm space-y-2 relative overflow-hidden "
                    >
                      <div className="book-binding-line" />
                      <div className="pl-3">
                        <h3 className="font-bold text-sm text-foreground">{plot.title}</h3>
                        <span className="text-[9px] uppercase tracking-wider font-semibold text-primary">
                          {plot.type}
                        </span>
                        {plot.description && (
                          <p className="text-xs font-sans text-muted-foreground leading-relaxed mt-2 pt-2 border-t border-border/20">
                            {plot.description}
                          </p>
                        )}
                      </div>
                    </div>
                  ))}
                {allPlotPoints.filter((p) =>
                  p.title.toLowerCase().includes(drawerSearchQuery.toLowerCase()),
                ).length === 0 && (
                  <span className="text-xs text-muted-foreground text-center block py-8 font-sans">
                    {t({
                      de: "Keine Handlungspunkte gefunden",
                      en: "No plot points found",
                    })}
                  </span>
                )}
              </div>
            )}

            {/* World Dossier rendering */}
            {activeDrawer === "world" && (
              <div className="space-y-4">
                {allWorldElements
                  .filter(
                    (w) =>
                      w.name.toLowerCase().includes(drawerSearchQuery.toLowerCase()) ||
                      w.type.toLowerCase().includes(drawerSearchQuery.toLowerCase()) ||
                      w.description?.toLowerCase().includes(drawerSearchQuery.toLowerCase()),
                  )
                  .map((elem) => (
                    <div
                      key={elem.id}
                      className="p-4 rounded-xl border border-border/40 bg-background/45 shadow-sm space-y-3 relative overflow-hidden "
                    >
                      <div className="book-binding-line" />
                      <div className="flex items-start gap-3 pl-3">
                        {elem.imageUrl ? (
                          <img
                            src={elem.imageUrl}
                            alt={elem.name}
                            className="h-10 w-10 rounded-lg object-cover border border-border/30 flex-shrink-0"
                          />
                        ) : (
                          <div className="h-10 w-10 rounded-lg bg-secondary/40 border border-border/30 flex items-center justify-center flex-shrink-0">
                            <Globe className="h-4.5 w-4.5 text-muted-foreground/30" />
                          </div>
                        )}
                        <div>
                          <h3 className="font-bold text-sm text-foreground">{elem.name}</h3>
                          <span className="text-[9px] uppercase tracking-wider font-semibold text-primary">
                            {elem.type}
                          </span>
                        </div>
                      </div>
                      {elem.description && (
                        <p className="text-xs font-sans text-muted-foreground leading-relaxed pl-3 border-t border-border/20 pt-2">
                          {elem.description}
                        </p>
                      )}
                    </div>
                  ))}
                {allWorldElements.filter((w) =>
                  w.name.toLowerCase().includes(drawerSearchQuery.toLowerCase()),
                ).length === 0 && (
                  <span className="text-xs text-muted-foreground text-center block py-8 font-sans">
                    {t({
                      de: "Keine Weltelemente gefunden",
                      en: "No world elements found",
                    })}
                  </span>
                )}
              </div>
            )}
          </div>
        </ChapterToolPanel>
      )}
    </div>
  );
}
