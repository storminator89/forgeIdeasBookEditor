"use client";
import StoryDictionary from "../StoryDictionary";
import ChapterMap from "./ChapterMap";
import DiscoverEntries, { DiscoverButton } from "./DiscoverEntries";
import ProjectSpotlights from "./ProjectSpotlights";
import GitHistory, { type HistoryItem } from "./GitHistory";
import { useProviderUpdates } from "@/components/use-provider-updates";
import MediaStudio from "@/components/MediaStudio";

import SectionHeading from "./SectionHeading";

import Muse from "@/components/Muse";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import type { Route } from "next";
import { useRouter } from "next/navigation";
import {
  type DropResult,
} from "@hello-pangea/dnd";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import { BookCover } from "@/components/book-cover";
import {
  ArrowLeft,
  BookOpen,
  Users,
  Map,
  Globe,
  Settings,
  Plus,
  FileText,
  Loader2,
  Eye,
  Trash2,
  LayoutGrid,
  TableProperties,
  GitBranch,
  Link2,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Card,
} from "@/components/ui/card";
import AISettingsForm from "@/components/editor/AISettingsForm";
import CharacterForm from "@/components/editor/CharacterForm";
import PlotPointForm from "@/components/editor/PlotPointForm";
import WorldElementForm from "@/components/editor/WorldElementForm";
import CharacterAIPanel from "@/components/editor/CharacterAIPanel";
import BookPreview from "@/components/editor/BookPreview";
import CharacterRelationModal from "@/components/editor/CharacterRelationModal";
import CharacterRelationshipGraph from "@/components/editor/CharacterRelationshipGraph";
import GlobalSearch from "@/components/editor/GlobalSearch";
import OverviewTab from "@/components/editor/OverviewTab";
import ChapterTab from "@/components/editor/ChapterTab";
import PlotTab from "@/components/editor/PlotTab";
import WorldTab from "@/components/editor/WorldTab";
import { useI18n } from "@/components/locale-provider";

type Chapter = {
  id: string;
  title: string;
  orderIndex: number;
  status: string;
  wordCount: number;
  summary?: string | null;
};

type CharacterRelation = {
  id: string;
  relationType: string;
  description: string | null;
  relatedCharacter: {
    id: string;
    name: string;
    role: string;
    imageUrl: string | null;
  };
};

export type Character = {
  id: string;
  name: string;
  role: string;
  description: string | null;
  personality: string | null;
  backstory: string | null;
  appearance: string | null;
  motivation: string | null;
  arc: string | null;
  notes: string | null;
  imageUrl: string | null;
  voiceProfile?: { voice: string; instructions: string; speed: number } | null;
  relationsFrom?: CharacterRelation[];
  relationsTo?: Array<{
    id: string;
    relationType: string;
    description: string | null;
    character: {
      id: string;
      name: string;
      role: string;
      imageUrl: string | null;
    };
  }>;
};

type CharacterWithRelations = Character & {
  relationsFrom: Array<{
    id: string;
    relationType: string;
    description: string | null;
    relatedCharacter: {
      id: string;
      name: string;
      role: string;
      imageUrl: string | null;
    };
  }>;
};

type PlotPoint = {
  id: string;
  title: string;
  description: string | null;
  type: string;
  orderIndex: number;
};

export type WorldElement = {
  id: string;
  name: string;
  type: string;
  description: string | null;
  imageUrl: string | null;
};

type AISettings = {
  id: string;
  bookId: string;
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
  author: string | null;
  description: string | null;
  genre: string | null;
  targetAudience: string | null;
  writingStyle: string | null;
  language: string;
  coverUrl: string | null;
  hideCoverText: boolean;
  chapters: Chapter[];
  characters: Character[];
  plotPoints: PlotPoint[];
  worldElements: WorldElement[];
  aiSettings: AISettings;
};

type Props = {
  book: Book;
  initialTab?: string;
};

const bookTabs = ["overview", "chapters", "characters", "plot", "matrix", "world", "preview", "settings"] as const;
type Tab = (typeof bookTabs)[number];
const resolveTab = (name?: string | null): Tab => bookTabs.find((tab) => tab === name) ?? "overview";

export default function BookEditorLayout({ book: initialBook, initialTab }: Props) {
  const { t, intlLocale } = useI18n();
  const router = useRouter();
  const [book, setBook] = useState(initialBook);
  const [discover, setDiscover] = useState(false);
  const hasText = book.chapters.some(chapter => chapter.wordCount > 0);
  const discoverAction = hasText && <DiscoverButton open={() => setDiscover(true)} />;
  const muse = useRef<{open: (question?:string)=>void}>(null);
  useProviderUpdates<AISettings>(book.id, (aiSettings) =>
    setBook((prev) => ({ ...prev, aiSettings })),
  );
  const [gitOpen, setGitOpen] = useState<{item?: HistoryItem; seq?:number}>();
  // Render direct links to the requested area on the first paint. Preserve
  // tab state across native Next.js navigation and browser back/forward.
  const [activeTab, setActiveTabState] = useState<Tab>(() => resolveTab(initialTab));
  useEffect(() => {
    const restoreTab = () =>
      setActiveTabState(resolveTab(new URLSearchParams(window.location.search).get("tab")));
    restoreTab();
    window.addEventListener("popstate", restoreTab);
    return () => window.removeEventListener("popstate", restoreTab);
  }, []);
  const setActiveTab = (tab: Tab) => {
    setActiveTabState(tab);
    const url = new URL(window.location.href);
    url.searchParams.set("tab", tab);
    window.history.replaceState(null, "", url);
  };

  // Chapter state
  const [isCreatingChapter, setIsCreatingChapter] = useState(false);

  // Entity Editing State
  const [draft, setDraft] = useState("");
  const [showCharacterForm, setShowCharacterForm] = useState(false);
  const [editingCharacter, setEditingCharacter] = useState<Character | null>(
    null,
  );
  const [showPlotForm, setShowPlotForm] = useState(false);
  const [editingPlotPoint, setEditingPlotPoint] = useState<PlotPoint | null>(
    null,
  );
  const [showWorldForm, setShowWorldForm] = useState(false);
  const [editingWorldElement, setEditingWorldElement] =
    useState<WorldElement | null>(null);

  // Character relationships state
  const [characterViewMode, setCharacterViewMode] = useState<"cards" | "graph">(
    "cards",
  );
  const [showRelationModal, setShowRelationModal] = useState(false);
  const [editingRelationsCharacter, setEditingRelationsCharacter] =
    useState<CharacterWithRelations | null>(null);

  const handleCharacterNodeClick = (characterId: string) => {
    const character = book.characters.find((c) => c.id === characterId);
    if (character) {
      setEditingCharacter(character);
      setShowCharacterForm(true);
    }
  };

  const totalWords = book.chapters.reduce((sum, ch) => sum + ch.wordCount, 0);

  const handleCreateChapter = async () => {
    setIsCreatingChapter(true);
    try {
      const response = await fetch(`/api/books/${book.id}/chapters`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      if (response.ok) {
        const chapter = await response.json();
        router.push(`/books/${book.id}/chapter/${chapter.id}` as Route);
      } else {
        throw new Error("Create chapter failed");
      }
    } catch (error) {
      console.error("Error creating chapter:", error);
      toast.error(
        t({
          de: "Kapitel konnte nicht erstellt werden.",
          en: "Could not create chapter.",
        }),
      );
    } finally {
      setIsCreatingChapter(false);
    }
  };

  const handleChapterReorder = async (result: DropResult) => {
    if (!result.destination) return;
    if (result.source.index === result.destination.index) return;

    const reorderedChapters = Array.from(book.chapters);
    const [removed] = reorderedChapters.splice(result.source.index, 1);
    reorderedChapters.splice(result.destination.index, 0, removed);

    // Update order indexes locally
    const updatedChapters = reorderedChapters.map((ch, idx) => ({
      ...ch,
      orderIndex: idx,
    }));

    // Optimistic update
    setBook((prev) => ({ ...prev, chapters: updatedChapters }));

    // Save to API
    try {
      const response = await fetch(`/api/books/${book.id}/chapters`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          chapterIds: updatedChapters.map((ch) => ch.id),
        }),
      });
      if (!response.ok) throw new Error("Reorder failed");
    } catch (error) {
      console.error("Error reordering chapters:", error);
      toast.error(
        t({
          de: "Reihenfolge konnte nicht gespeichert werden.",
          en: "Could not save chapter order.",
        }),
      );
      // Revert on error
      setBook((prev) => ({ ...prev, chapters: book.chapters }));
    }
  };

  const handleCharacterSave = (savedCharacter: Character) => {
    if (editingCharacter) {
      setBook((prev) => ({
        ...prev,
        characters: prev.characters.map((c) =>
          c.id === savedCharacter.id ? { ...c, ...savedCharacter } : c,
        ),
      }));
    } else {
      setBook((prev) => ({
        ...prev,
        characters: [...prev.characters, savedCharacter],
      }));
    }
    setDraft("");
    setShowCharacterForm(false);
    setEditingCharacter(null);
  };

  const handleCharacterDelete = async (characterId: string) => {
    if (
      !confirm(
        t({
          de: "Möchtest du diesen Charakter wirklich löschen?",
          en: "Do you really want to delete this character?",
        }),
      )
    )
      return;
    try {
      const response = await fetch(
        `/api/books/${book.id}/characters/${characterId}`,
        {
          method: "DELETE",
        },
      );
      if (!response.ok) throw new Error("Delete failed");
      setBook((prev) => ({
        ...prev,
        characters: prev.characters
          .filter((c) => c.id !== characterId)
          .map((c) => ({
            ...c,
            relationsFrom: c.relationsFrom?.filter(
              (r) => r.relatedCharacter.id !== characterId,
            ),
          })),
      }));
    } catch (error) {
      console.error("Error deleting character:", error);
      toast.error(
        t({
          de: "Löschen fehlgeschlagen. Bitte erneut versuchen.",
          en: "Delete failed. Please try again.",
        }),
      );
    }
  };

  const handlePlotPointSave = (savedPlotPoint: PlotPoint) => {
    if (editingPlotPoint) {
      setBook((prev) => ({
        ...prev,
        plotPoints: prev.plotPoints.map((p) =>
          p.id === savedPlotPoint.id ? savedPlotPoint : p,
        ),
      }));
    } else {
      setBook((prev) => ({
        ...prev,
        plotPoints: [...prev.plotPoints, savedPlotPoint],
      }));
    }
    setDraft("");
    setShowPlotForm(false);
    setEditingPlotPoint(null);
  };

  const handlePlotPointDelete = async (plotPointId: string) => {
    if (
      !confirm(
        t({
          de: "Möchtest du diesen Handlungspunkt wirklich löschen?",
          en: "Do you really want to delete this plot point?",
        }),
      )
    )
      return;
    try {
      const response = await fetch(
        `/api/books/${book.id}/plot/${plotPointId}`,
        {
          method: "DELETE",
        },
      );
      if (!response.ok) throw new Error("Delete failed");
      setBook((prev) => ({
        ...prev,
        plotPoints: prev.plotPoints.filter((p) => p.id !== plotPointId),
      }));
    } catch (error) {
      console.error("Error deleting plot point:", error);
      toast.error(
        t({
          de: "Löschen fehlgeschlagen. Bitte erneut versuchen.",
          en: "Delete failed. Please try again.",
        }),
      );
    }
  };

  const handleWorldElementSave = (savedWorldElement: WorldElement) => {
    if (editingWorldElement) {
      setBook((prev) => ({
        ...prev,
        worldElements: prev.worldElements.map((w) =>
          w.id === savedWorldElement.id ? savedWorldElement : w,
        ),
      }));
    } else {
      setBook((prev) => ({
        ...prev,
        worldElements: [...prev.worldElements, savedWorldElement],
      }));
    }
    setDraft("");
    setShowWorldForm(false);
    setEditingWorldElement(null);
  };

  const handleWorldElementDelete = async (worldElementId: string) => {
    if (
      !confirm(
        t({
          de: "Möchtest du dieses Weltelement wirklich löschen?",
          en: "Do you really want to delete this world element?",
        }),
      )
    )
      return;
    try {
      const response = await fetch(
        `/api/books/${book.id}/world/${worldElementId}`,
        {
          method: "DELETE",
        },
      );
      if (!response.ok) throw new Error("Delete failed");
      setBook((prev) => ({
        ...prev,
        worldElements: prev.worldElements.filter(
          (w) => w.id !== worldElementId,
        ),
      }));
    } catch (error) {
      console.error("Error deleting world element:", error);
      toast.error(
        t({
          de: "Löschen fehlgeschlagen. Bitte erneut versuchen.",
          en: "Delete failed. Please try again.",
        }),
      );
    }
  };

  function openProfile(section: string, id: string) {
    if (section === "characters") handleCharacterNodeClick(id);
    if (section === "world") {
      const row = book.worldElements.find(entry => entry.id === id);
      if (row) {
        setEditingWorldElement(row);
        setShowWorldForm(true);
      }
    }
    if (section === "plot") {
      const row = book.plotPoints.find(entry => entry.id === id);
      if (row) {
        setEditingPlotPoint(row);
        setShowPlotForm(true);
      }
    }
  }

  const tabs: { id: Tab; label: string; icon: typeof BookOpen }[] = [
    {
      id: "overview",
      label: t({ de: "Übersicht", en: "Overview" }),
      icon: BookOpen,
    },
    {
      id: "chapters",
      label: t({ de: "Kapitel", en: "Chapters" }),
      icon: FileText,
    },
    {
      id: "characters",
      label: t({ de: "Charaktere", en: "Characters" }),
      icon: Users,
    },
    { id: "matrix", label: t({de:"Kapitelmatrix", en:"Chapter map"}), icon: TableProperties },
    { id: "plot", label: t({ de: "Handlung", en: "Plot" }), icon: Map },
    { id: "world", label: t({ de: "Welt", en: "World" }), icon: Globe },
    { id: "preview", label: t({ de: "Vorschau", en: "Preview" }), icon: Eye },
    {
      id: "settings",
      label: t({ de: "Einstellungen", en: "Settings" }),
      icon: Settings,
    },
  ];

  return (
    <div className="book-workspace" data-area={activeTab}>
      <aside className="book-sidebar">
        <Link href="/books" className="book-sidebar-back">
          <ArrowLeft size={15} />
          {t({ de: "Bibliothek", en: "Library" })}
        </Link>
        <div className="book-sidebar-project">
          <BookCover
            title={book.title}
            genre={book.genre}
            coverUrl={book.coverUrl}
            decorative
          />
          <div>
            <span>{book.genre || t({ de: "Buchprojekt", en: "Book project" })}</span>
            <h1>{book.title}</h1>
            <p>{book.author || t({ de: "Deine nächste Geschichte", en: "Your next story" })}</p>
          </div>
        </div>
        <div className="book-sidebar-search">
          <GlobalSearch bookId={book.id} onNavigateToTab={(tab, id) => {
            setActiveTab(tab as Tab);
            if (id) openProfile(tab, id);
          }} />
        </div>
        <span className="sidebar-eyebrow">
          {t({ de: "Buchbereiche", en: "Book sections" })}
        </span>
        <nav
          className="book-tab-nav"
          aria-label={t({ de: "Buchbereiche", en: "Book sections" })}
        >
          {tabs.map((tab) => {
            const count =
              tab.id === "chapters"
                ? book.chapters.length
                : tab.id === "characters"
                  ? book.characters.length
                  : tab.id === "plot"
                    ? book.plotPoints.length
                    : tab.id === "world"
                      ? book.worldElements.length
                      : null;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                aria-pressed={activeTab === tab.id}
                className={cn("book-tab-button", activeTab === tab.id && "active")}
              >
                <tab.icon size={17} />
                <span>{tab.label}</span>
                {count !== null && <small>{count}</small>}
              </button>
            );
          })}
        </nav>
        <div className="book-sidebar-progress">
          <span>{t({ de: "Wörter im Manuskript", en: "Words in manuscript" })}</span>
          <strong>{totalWords.toLocaleString(intlLocale)}</strong>
          <p>
            {book.chapters.filter((ch) => ch.status === "completed").length} /{" "}
            {book.chapters.length} {t({ de: "Kapitel fertig", en: "chapters complete" })}
          </p>
          <div
            className="manuscript-progress"
            role="progressbar"
            aria-label={t({
              de: "Abgeschlossene Kapitel",
              en: "Completed chapters",
            })}
            aria-valuemin={0}
            aria-valuemax={Math.max(1, book.chapters.length)}
            aria-valuenow={book.chapters.filter((ch) => ch.status === "completed").length}
          >
            <span
              style={{
                width: `${book.chapters.length ? (book.chapters.filter((ch) => ch.status === "completed").length / book.chapters.length) * 100 : 0}%`,
              }}
            />
          </div>
          <Button
            onClick={handleCreateChapter}
            disabled={isCreatingChapter}
            className="w-full mt-5"
          >
            {isCreatingChapter ? <Loader2 className="animate-spin" /> : <Plus />}
            {t({ de: "Neues Kapitel", en: "New chapter" })}
          </Button>
        </div>
      </aside>
      <main className="book-workspace-main">
        <div className="book-workspace-topbar">
          <span>
            {book.title}
            <span className="mx-2 text-muted-foreground">/</span>
            <strong>{tabs.find((tab) => tab.id === activeTab)?.label}</strong>
          </span>
          <span className="book-workspace-mode">
            {totalWords.toLocaleString(intlLocale)} {t({ de: "Wörter", en: "words" })}
          </span>
          <button
            type="button"
            className="git-trigger"
            onClick={() => setGitOpen({})}
            title={t({ de: "Versionsverlauf", en: "Version history" })}
            aria-label={t({ de: "Versionsverlauf", en: "Version history" })}
          >
            <GitBranch size={16} />
            <span>{t({ de: "Versionsverlauf", en: "Version history" })}</span>
          </button>
          {gitOpen && <GitHistory bookId={book.id} initialItem={gitOpen.item} initialSeq={gitOpen.seq} close={() => setGitOpen(undefined)} />}
          <MediaStudio
            bookId={book.id}
            context={() => ({
              area: activeTab === "overview" ? "cover" : "idea",
              title: book.title,
              text: book.description || book.title,
              description: [book.genre, book.writingStyle, book.description]
                .filter(Boolean)
                .join("\n"),
              apply:
                activeTab === "overview"
                  ? async (url, origin) => {
                      const response = await fetch("/api/books/" + book.id, {
                        method: "PATCH",
                        headers: {
                          "Content-Type": "application/json",
                          "X-Draft-Origin": origin,
                        },
                        body: JSON.stringify({ coverUrl: url }),
                      });
                      if (response.ok) setBook((prev) => ({ ...prev, coverUrl: url }));
                      return response.ok;
                    }
                  : undefined,
            })}
          />
          <Muse
            key={book.id}
            area={activeTab === "matrix" ? "plot" : activeTab}
            ref={muse}
            bookId={book.id}
            onDraft={
              ["world", "characters", "plot"].includes(activeTab)
                ? (text) => {
                    setDraft(text);
                    if (activeTab === "characters") setShowCharacterForm(true);
                    if (activeTab === "plot") setShowPlotForm(true);
                    if (activeTab === "world") setShowWorldForm(true);
                  }
                : undefined
            }
          />
        </div>
        <div className="book-workspace-panel">
          <div className="book-section" key={activeTab}>
            {activeTab === "overview" && (
              <OverviewTab
                book={book}
                setBook={setBook}
                setActiveTab={setActiveTab}
                handleCreateChapter={handleCreateChapter}
                isCreatingChapter={isCreatingChapter}
              >
                {hasText && !book.characters.length && !book.worldElements.length && (
                  <section className="discovery-callout">
                    <div>
                      <h3>{t({ de: "Wer lebt in deinem Manuskript?", en: "Who lives in your manuscript?" })}</h3>
                      <p>{t({
                        de: "Lass die KI Figuren und Orte mit passenden Textbelegen vorschlagen.",
                        en: "Have AI identify characters and places with matching excerpts.",
                      })}</p>
                    </div>
                    {discoverAction}
                  </section>
                )}
                <ProjectSpotlights
                  book={book}
                  historyOpen={!!gitOpen}
                  onHistory={(seq) => setGitOpen({ seq })}
                  openProfile={(id) => {
                    setEditingCharacter(book.characters.find((person) => person.id === id) || null);
                    setShowCharacterForm(true);
                  }}
                  showCast={() => setActiveTab("characters")}
                />
              </OverviewTab>
            )}

            {activeTab === "chapters" && (
              <ChapterTab
                bookId={book.id}
                chapters={book.chapters}
                onReorder={handleChapterReorder}
                onCreate={handleCreateChapter}
                isCreating={isCreatingChapter}
              />
            )}

            {activeTab === "characters" && (
              <div className="space-y-6">
                <SectionHeading
                  title={t({ de: "Charaktere", en: "Characters" })}
                  edition={4}
                  subtitle={t({
                    de: "Figuren, Motive und Beziehungen",
                    en: "Cast, motivation and relationships",
                  })}
                >
                  <div className="flex items-center bg-secondary/50 rounded-xl p-1 border border-border/40">
                    <button
                      onClick={() => setCharacterViewMode("cards")}
                      className={cn(
                        "p-1.5 rounded-lg transition-all cursor-pointer",
                        characterViewMode === "cards"
                          ? "bg-background shadow-sm text-foreground"
                          : "text-muted-foreground hover:text-foreground",
                      )}
                      title={t({ de: "Kartenansicht", en: "Card view" })}
                    >
                      <LayoutGrid className="h-4 w-4" />
                    </button>
                    <button
                      onClick={() => setCharacterViewMode("graph")}
                      className={cn(
                        "p-1.5 rounded-lg transition-all cursor-pointer",
                        characterViewMode === "graph"
                          ? "bg-background shadow-sm text-foreground"
                          : "text-muted-foreground hover:text-foreground",
                      )}
                      title={t({
                        de: "Beziehungs-Graph",
                        en: "Relationship graph",
                      })}
                    >
                      <GitBranch className="h-4 w-4" />
                    </button>
                  </div>
                  {discoverAction}
                  <Button
                    onClick={() => setShowCharacterForm(true)}
                    className="rounded-xl shadow-md shadow-primary/10"
                  >
                    <Plus className="mr-2 h-4 w-4" />
                    {t({ de: "Neuer Charakter", en: "New character" })}
                  </Button>
                </SectionHeading>

                {characterViewMode === "cards" && (
                  <CharacterAIPanel
                    bookId={book.id}
                    onCharacterCreated={handleCharacterSave}
                  />
                )}

                {characterViewMode === "graph" ? (
                  <Card className="character-graph-card overflow-hidden border border-border/40 shadow-inner bg-card/25 rounded-2xl">
                    <CharacterRelationshipGraph
                      characters={book.characters}
                      onNodeClick={handleCharacterNodeClick}
                    />
                  </Card>
                ) : (
                  <div className="portrait-grid">
                    {book.characters.map((character) => (
                      <Card
                        key={character.id}
                        className="character-card group cursor-pointer hover:shadow-xl hover:shadow-primary/5 hover:border-primary/40 transition-all duration-300 overflow-hidden bg-card/50 backdrop-blur-sm border border-border/40 rounded-2xl flex flex-col justify-between "
                        onClick={() => {
                          setEditingCharacter(character);
                          setShowCharacterForm(true);
                        }}
                      >
                        <div className="flex h-full relative">
                          {/* Binder left line */}
                          <div className="book-binding-line" />

                          {/* Character Image Strip */}
                          <div className="w-22 bg-secondary/35 relative overflow-hidden flex-shrink-0 border-r border-border/20 pl-2">
                            {character.imageUrl ? (
                              <img
                                src={character.imageUrl}
                                alt={character.name}
                                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                              />
                            ) : (
                              <div
                                className="character-initial"
                                data-edition={character.name.codePointAt(0)! % 6}
                                aria-hidden="true"
                              >
                                <span>{Array.from(character.name)[0]}</span>
                              </div>
                            )}
                          </div>

                          <div className="flex-1 p-5 flex flex-col justify-between">
                            <div>
                              <h3>
                                <button type="button" className="character-name">
                                  {character.name}
                                </button>
                              </h3>
                              <div className="text-[10px] font-bold tracking-wider uppercase text-muted-foreground mb-2.5">
                                {(
                                  {
                                    protagonist: t({ de: "Hauptfigur", en: "Protagonist" }),
                                    antagonist: t({ de: "Gegenfigur", en: "Antagonist" }),
                                    supporting: t({ de: "Nebenfigur", en: "Supporting" }),
                                    minor: t({ de: "Randfigur", en: "Minor" }),
                                  } as Record<string, string>
                                )[character.role] || character.role}
                              </div>
                              <p className="text-xs font-sans text-muted-foreground line-clamp-3 leading-relaxed">
                                {character.description ||
                                  t({
                                    de: "Keine Beschreibung",
                                    en: "No description",
                                  })}
                              </p>
                            </div>

                            <div className="mt-4 pt-3 border-t border-border/30 flex gap-1.5 justify-end opacity-100 sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100 transition-all transform translate-y-1.5 group-hover:translate-y-0">
                              <Button
                                size="icon"
                                variant="secondary"
                                className="h-7.5 w-7.5 rounded-lg border border-border bg-card/95 hover:bg-secondary"
                                onClick={(event) => {
                                  event.stopPropagation();
                                  setGitOpen({item: {file: "character-" + character.id + ".json", label: character.name}});
                                }}
                                title={t({de:"Verlauf von {{name}}", en:"History of {{name}}"}, {name: character.name})}
                              >
                                <GitBranch className="h-3.5 w-3.5 text-muted-foreground" />
                              </Button>
                              <Button
                                size="icon"
                                variant="secondary"
                                className="h-7.5 w-7.5 rounded-lg border border-border bg-card/95 hover:bg-secondary"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setEditingRelationsCharacter({
                                    ...character,
                                    relationsFrom: character.relationsFrom ?? [],
                                  });
                                  setShowRelationModal(true);
                                }}
                                title={t({
                                  de: "Beziehungen bearbeiten",
                                  en: "Edit relationships",
                                })}
                              >
                                <Link2 className="h-3.5 w-3.5 text-muted-foreground" />
                              </Button>
                              <Button
                                size="icon"
                                variant="ghost"
                                className="h-7.5 w-7.5 rounded-lg text-destructive hover:bg-destructive/10"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleCharacterDelete(character.id);
                                }}
                                aria-label={t({
                                  de: "Charakter löschen",
                                  en: "Delete character",
                                })}
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </Button>
                            </div>
                          </div>
                        </div>
                      </Card>
                    ))}
                    {book.characters.length === 0 && (
                      <div className="col-span-full py-16 text-center rounded-2xl border border-dashed border-border/40 text-muted-foreground font-sans">
                        <p>
                          {t({
                            de: "Erstelle deinen ersten Charakter",
                            en: "Create your first character",
                          })}
                        </p>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {activeTab === "matrix" && (
              <ChapterMap
                bookId={book.id}
                ask={(prompt) => muse.current?.open(prompt)}
                discoverAction={discoverAction}
                profile={(entity) => openProfile(
                  entity.kind === "character" ? "characters" : entity.kind,
                  entity.id.slice(entity.kind.length + 1),
                )}
                revision={book}
              />
            )}

            {activeTab === "plot" && (
              <PlotTab
                bookId={book.id}
                plotPoints={book.plotPoints}
                onEdit={(point) => {
                  setEditingPlotPoint(point);
                  setShowPlotForm(true);
                }}
                onHistory={setGitOpen}
                onDelete={handlePlotPointDelete}
                onCreate={() => {
                  setEditingPlotPoint(null);
                  setShowPlotForm(true);
                }}
                onSave={handlePlotPointSave}
              />
            )}

            {activeTab === "world" && (
              <WorldTab
                worldElements={book.worldElements}
                onEdit={(element) => {
                  setEditingWorldElement(element);
                  setShowWorldForm(true);
                }}
                onHistory={setGitOpen}
                onDelete={handleWorldElementDelete}
                onCreate={() => {
                  setEditingWorldElement(null);
                  setShowWorldForm(true);
                }}
              />
            )}

            {activeTab === "preview" && (
              <div>
                <BookPreview
                  bookId={book.id}
                  bookTitle={book.title}
                  genre={book.genre}
                  author={book.author || t({ de: "Autor", en: "Author" })}
                  language={book.language}
                  coverUrl={book.coverUrl}
                  hideCoverText={book.hideCoverText}
                  onClose={() => setActiveTab("overview")}
                />
              </div>
            )}

            {activeTab === "settings" && (
              <div className="space-y-6 max-w-2xl mx-auto">
                <h2 className="text-2xl font-bold font-sans mb-6">
                  {t({
                    de: "KI für dieses Buch",
                    en: "Book & AI settings",
                  })}
                </h2>
                <StoryDictionary bookId={book.id} />
                <AISettingsForm
                  bookId={book.id}
                  initialSettings={book.aiSettings}
                  onSave={(settings) =>
                    setBook((prev) => ({ ...prev, aiSettings: settings }))
                  }
                />
              </div>
            )}
          </div>
        </div>
      </main>

      {/* Modals */}
      {discover && (
        <DiscoverEntries
          bookId={book.id}
          chapters={book.chapters}
          close={() => setDiscover(false)}
          showMatrix={() => {
            setDiscover(false);
            setActiveTab("matrix");
          }}
          openProfile={(tab, id) => {
            setDiscover(false);
            setActiveTab(tab);
            openProfile(tab, id);
          }}
          onSave={({ characters, worldElements }) => {
            setBook(prev => ({
              ...prev,
              characters: [...prev.characters, ...characters],
              worldElements: [...prev.worldElements, ...worldElements],
            }));
          }}
        />
      )}
      {showCharacterForm && (
        <CharacterForm
          initialDescription={draft}
          bookId={book.id}
          character={editingCharacter || undefined}
          onSave={handleCharacterSave}
          onCancel={() => {
            setDraft("");
            setShowCharacterForm(false);
            setEditingCharacter(null);
          }}
        />
      )}

      {showRelationModal && editingRelationsCharacter && (
        <CharacterRelationModal
          character={editingRelationsCharacter}
          allCharacters={book.characters}
          bookId={book.id}
          onClose={() => {
            setShowRelationModal(false);
          }}
          onSave={(relations) => {
            setBook((prev) => ({
              ...prev,
              characters: prev.characters.map((c) => {
                if (c.id !== editingRelationsCharacter.id) return c;
                const relationsFrom = relations.flatMap((r) => {
                  const target = prev.characters.find(
                    (other) => other.id === r.relatedCharacterId,
                  );
                  if (!target) return [];
                  const { id, name, role, imageUrl } = target;
                  return [
                    { ...r, id: r.id ?? id, relatedCharacter: { id, name, role, imageUrl } },
                  ];
                });
                return { ...c, relationsFrom };
              }),
            }));
          }}
        />
      )}

      {showPlotForm && (
        <PlotPointForm
          initialDescription={draft}
          bookId={book.id}
          plotPoint={editingPlotPoint || undefined}
          onSave={handlePlotPointSave}
          onCancel={() => {
            setDraft("");
            setShowPlotForm(false);
            setEditingPlotPoint(null);
          }}
        />
      )}

      {showWorldForm && (
        <WorldElementForm
          initialDescription={draft}
          bookId={book.id}
          worldElement={editingWorldElement || undefined}
          onSave={handleWorldElementSave}
          onCancel={() => {
            setDraft("");
            setShowWorldForm(false);
            setEditingWorldElement(null);
          }}
        />
      )}
    </div>
  );
}
