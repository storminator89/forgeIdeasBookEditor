"use client";

import SectionHeading from "./SectionHeading";

import {
    DragDropContext,
    Droppable,
    Draggable,
    type DropResult,
} from "@hello-pangea/dnd";
import { useState } from "react";
import { LayoutGrid, List } from "lucide-react";
import { cn } from "@/lib/utils";
import {
    BookOpen,
    Plus,
    GripVertical,
    ArrowRight,
    Pencil,
    Clock,
    AlignLeft,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import Link from "next/link";
import { useI18n } from "@/components/locale-provider";

type Chapter = {
    id: string;
    title: string;
    orderIndex: number;
    status: string;
    wordCount: number;
    summary?: string | null;
};

interface ChapterTabProps {
    bookId: string;
    chapters: Chapter[];
    onReorder: (result: DropResult) => void;
    onCreate: () => void;
    isCreating: boolean;
}

export default function ChapterTab({
    bookId,
    chapters,
    onReorder,
    onCreate,
    isCreating,
}: ChapterTabProps) {
    const { t, intlLocale } = useI18n();

    const [board, setBoard] = useState(false);
    const [filter, setFilter] = useState("");
    const [query, setQuery] = useState("");
    const visible = chapters.filter(
        (c) =>
            (!filter || filter === c.status) &&
            [c.title, c.summary].some((value) =>
                value?.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()),
            ),
    );
    const getStatusColor = (status: string) => {
        switch (status) {
            case "completed":
                return "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-500/20";
            case "in_progress":
                return "bg-amber-500/15 text-amber-800 dark:text-amber-400 border-amber-500/20";
            case "review":
                return "bg-blue-500/15 text-blue-700 dark:text-blue-400 border-blue-500/20";
            default:
                return "bg-zinc-500/15 text-zinc-700 dark:text-zinc-400 border-zinc-500/20";
        }
    };

    const getStatusLabel = (status: string) => {
        switch (status) {
            case "completed":
                return t({ de: "Abgeschlossen", en: "Completed" });
            case "in_progress":
                return t({ de: "In Arbeit", en: "In progress" });
            case "review":
                return t({ de: "In Überarbeitung", en: "In review" });
            default:
                return t({ de: "Entwurf", en: "Draft" });
        }
    };

    // Calculate estimated reading time (approx 250 wpm)
    const getReadingTime = (words: number) =>
        Math.max(1, Math.ceil(words / 250));

    return (
        <div className="space-y-8 max-w-5xl mx-auto">
            <SectionHeading
                edition={3}
                title={t({ de: "Kapitelplanung", en: "Chapter planning" })}
                subtitle={t(
                    {
                        de: "{{count}} Kapitel · {{words}} Wörter",
                        en: "{{count}} chapters · {{words}} words",
                    },
                    {
                        count: chapters.length,
                        words: chapters.reduce((n, c) => n + c.wordCount, 0).toLocaleString(intlLocale),
                    },
                )}
            >
                <button className="board-toggle" onClick={() => setBoard(!board)}>
                    {board ? <List size={16} /> : <LayoutGrid size={16} />}
                    {board ? t({ de: "Liste", en: "List" }) : t({ de: "Karten", en: "Cards" })}
                </button>
                <Button onClick={onCreate} disabled={isCreating} className="h-10 px-5">
                    {isCreating ? (
                        <div className="h-4 w-4 border-2 border-current border-t-transparent rounded-full animate-spin mr-2" />
                    ) : (
                        <Plus className="mr-2 h-4 w-4" />
                    )}
                    {t({ de: "Kapitel hinzufügen", en: "Add chapter" })}
                </Button>
            </SectionHeading>
            {board ? (
                <section>
                    <div className="board-filter">
                        <input
                            type="search"
                            aria-label={t({ de: "Kapitel suchen", en: "Search chapters" })}
                            placeholder={t({ de: "Titel oder Zusammenfassung …", en: "Title or summary …" })}
                            value={query}
                            onChange={(e) => setQuery(e.target.value)}
                        />
                        <select
                            aria-label="Status"
                            value={filter}
                            onChange={(e) => setFilter(e.target.value)}
                        >
                            <option value="">{t({ de: "Alle Status", en: "All statuses" })}</option>
                            {["draft", "in_progress", "review", "completed"].map((status) => (
                                <option key={status} value={status}>
                                    {getStatusLabel(status)}
                                </option>
                            ))}
                        </select>
                    </div>
                    <div className="chapter-board">
                        {visible.map((chapter) => (
                            <Link key={chapter.id} href={`/books/${bookId}/chapter/${chapter.id}`}>
                                <small>
                                    {String(chapter.orderIndex + 1).padStart(2, "0")} ·{" "}
                                    {getStatusLabel(chapter.status)}
                                </small>
                                <h3>{chapter.title}</h3>
                                <p>
                                    {chapter.summary ||
                                        t({ de: "Noch keine Zusammenfassung", en: "No summary yet" })}
                                </p>
                                <footer>
                                    {chapter.wordCount.toLocaleString(intlLocale)}{" "}
                                    {t({ de: "Wörter", en: "words" })}
                                    <ArrowRight size={16} />
                                </footer>
                            </Link>
                        ))}
                        {!visible.length && (
                            <p>{t({ de: "Keine passenden Kapitel.", en: "No matching chapters." })}</p>
                        )}
                    </div>
                </section>
            ) : (
                <div className="bg-card rounded-2xl border border-border shadow-xs overflow-hidden">
                    {/* Table Header */}
                    <div className="chapter-row border-b border-border/40 bg-muted/30 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                        <div className="col-span-1 text-center">#</div>
                        <div className="col-span-6 md:col-span-5">{t({ de: "Titel", en: "Title" })}</div>
                        <div className="col-span-2 hidden md:block">{t({ de: "Status", en: "Status" })}</div>
                        <div className="col-span-3 md:col-span-3 text-right pr-4">
                            {t({ de: "Umfang", en: "Length" })}
                        </div>
                        <div className="col-span-1"></div>
                    </div>

                    <DragDropContext onDragEnd={onReorder}>
                        <Droppable droppableId="chapters">
                            {(provided) => (
                                <div
                                    {...provided.droppableProps}
                                    ref={provided.innerRef}
                                    className="divide-y divide-border/30 min-h-[200px]"
                                >
                                    {chapters.length === 0 ? (
                                        <div className="py-20 flex flex-col items-center justify-center text-center p-8">
                                            <div className="h-20 w-20 rounded-full bg-primary/5 flex items-center justify-center mb-6 ring-1 ring-primary/20">
                                                <BookOpen className="h-10 w-10 text-primary/40" />
                                            </div>
                                            <h3 className="text-lg font-sans font-bold text-foreground mb-2">
                                                {t({
                                                    de: "Dein Buch ist noch leer",
                                                    en: "Your book is still empty",
                                                })}
                                            </h3>

                                            <Button variant="outline" onClick={onCreate}>
                                                {t({
                                                    de: "Jetzt beginnen",
                                                    en: "Start now",
                                                })}
                                            </Button>
                                        </div>
                                    ) : (
                                        chapters.map((chapter, index) => (
                                            <Draggable
                                                key={chapter.id}
                                                draggableId={chapter.id}
                                                index={index}
                                            >
                                                {(provided, snapshot) => (
                                                    <div
                                                        ref={provided.innerRef}
                                                        {...provided.draggableProps}
                                                        className={cn(
                                                            "chapter-row items-center group transition-all duration-200",
                                                            snapshot.isDragging
                                                                ? "bg-background shadow-lg scale-[1.02] border border-primary/20 rounded-lg z-50"
                                                                : "hover:bg-primary/5",
                                                        )}
                                                    >
                                                        {/* Drag Handle & Number */}
                                                        <div className="col-span-1 flex items-center gap-3">
                                                            <div
                                                                {...provided.dragHandleProps}
                                                                aria-label={t(
                                                                    {de:"Kapitel {{number}} verschieben", en:"Move chapter {{number}}"},
                                                                    {number:index+1},
                                                                )}
                                                                className="p-1.5 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted/50 cursor-grab active:cursor-grabbing transition-colors"
                                                            >
                                                                <GripVertical className="h-4 w-4" />
                                                            </div>
                                                            <span className="font-mono text-sm font-medium text-muted-foreground w-6 text-center">
                                                                {(index + 1).toString().padStart(2, "0")}
                                                            </span>
                                                        </div>

                                                        {/* Title & Link */}
                                                        <div className="col-span-6 md:col-span-5">
                                                            <Link
                                                                href={`/books/${bookId}/chapter/${chapter.id}`}
                                                                className="flex items-center group/link w-full"
                                                            >
                                                                <span className="font-medium text-base text-foreground group-hover/link:text-primary transition-colors line-clamp-1">
                                                                    {chapter.title ||
                                                                        t({
                                                                            de: "Unbenanntes Kapitel",
                                                                            en: "Untitled chapter",
                                                                        })}
                                                                </span>
                                                                <ArrowRight className="h-3.5 w-3.5 ml-2 opacity-0 -translate-x-2 group-hover/link:opacity-100 group-hover/link:translate-x-0 transition-all text-primary" />
                                                            </Link>
                                                        </div>

                                                        {/* Status Badge */}
                                                        <div className="col-span-2 hidden md:block">
                                                            <span
                                                                className={cn(
                                                                    "inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-medium border uppercase tracking-wider",
                                                                    getStatusColor(chapter.status),
                                                                )}
                                                            >
                                                                {getStatusLabel(chapter.status)}
                                                            </span>
                                                        </div>

                                                        {/* Stats */}
                                                        <div className="col-span-3 md:col-span-3 text-right">
                                                            <div className="flex flex-col items-end pr-4">
                                                                <div className="flex items-center gap-1.5 text-sm font-medium text-foreground">
                                                                    <AlignLeft className="h-3.5 w-3.5 text-muted-foreground" />
                                                                    {chapter.wordCount.toLocaleString(
                                                                        intlLocale,
                                                                    )}
                                                                </div>
                                                                <div className="flex items-center gap-1.5 text-[10px] text-muted-foreground">
                                                                    <Clock className="h-3 w-3" />~
                                                                    {getReadingTime(chapter.wordCount)} min
                                                                </div>
                                                            </div>
                                                        </div>

                                                        {/* Actions */}
                                                        <div className="col-span-1 flex justify-end">
                                                            <Link
                                                                className="p-2 rounded-md text-muted-foreground hover:bg-secondary"
                                                                aria-label={
                                                                    t({
                                                                        de: "Kapitel bearbeiten",
                                                                        en: "Edit chapter",
                                                                    }) +
                                                                    ": " +
                                                                    chapter.title
                                                                }
                                                                href={`/books/${bookId}/chapter/${chapter.id}`}
                                                            >
                                                                <Pencil size={16} />
                                                            </Link>
                                                        </div>
                                                    </div>
                                                )}
                                            </Draggable>
                                        ))
                                    )}
                                    {provided.placeholder}
                                </div>
                            )}
                        </Droppable>
                    </DragDropContext>
                </div>
            )}
        </div>
    );
}
