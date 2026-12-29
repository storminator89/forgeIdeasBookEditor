"use client";

import { createPortal } from "react-dom";
import { manuscriptText } from "@/lib/text-statistics";
import MediaStudio from "@/components/MediaStudio";
import { useListening } from "@/components/use-listening";
import type { StudioAsset } from "@/lib/ai/media";
import { useState, useEffect, useMemo, useRef } from "react";
import { paginateChapter, type ReadingPage } from "@/lib/reading-pages";
import {
    ChevronLeft,
    ChevronRight,
    Maximize2,
    Minimize2,
    Loader2,
    Download,
    Book,
    FileText,
    BookOpenCheck,
    ChevronDown,
    X,
} from "lucide-react";
import { coverEdition } from "@/lib/library";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import {
    DropdownMenu,
    DropdownMenuTrigger,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";
import EditionDialog from "./EditionDialog";
import { prepareChapter, MissingArtwork, MissingGlyph } from "@/lib/export/shared";
import { toast } from "sonner";
import { useI18n } from "@/components/locale-provider";
import type { Manuscript } from "@/lib/export/shared";

const exporters = {
    pdf: () => import("@/lib/export/pdf"),
    docx: () => import("@/lib/export/docx"),
    epub: () => import("@/lib/export/epub"),
};

interface Chapter {
    id: string;
    title: string;
    content: string;
    orderIndex: number;
}

interface BookPreviewProps {
    bookId: string;
    bookTitle: string;
    genre?: string | null;
    author?: string;
    language?: string;
    coverUrl?: string | null;
    hideCoverText?: boolean;
    className?: string;
    onClose?: () => void;
}

export default function BookPreview({
    bookId,
    bookTitle,
    genre,
    author = "",
    language = "de",
    coverUrl,
    hideCoverText = false,
    className,
    onClose,
}: BookPreviewProps) {
    const [position, setPosition] = useState<{ chapterId: string; offset: number }>();
    const measure = useRef<HTMLDivElement>(null);
    const [sheets, setSheets] = useState<ReadingPage[][]>([]);
    const [ready, setReady] = useState(false);
    const [isFullscreen, setIsFullscreen] = useState(false);
    const { t } = useI18n();
    const [chapters, setChapters] = useState<Chapter[]>([]);
    const [loadError, setLoadError] = useState(false);
    const [attempt, setAttempt] = useState(0);
    const [isLoading, setLoading] = useState(true);
    const [format, setFormat] = useState<keyof typeof exporters | null>(null);
    const [excerptOpen, setExcerptOpen] = useState(false);
    const isExporting = format === "pdf";
    const [preferredView, setViewMode] = useState<"single" | "book">("book");
    const [wide, setWide] = useState(false);
    const frame = useRef<HTMLDivElement>(null);
    const touch = useRef<{ x: number; y: number } | null>(null);
    const viewMode = wide ? preferredView : "single";

    // Preview and all three exporters share one ordered snapshot. Do not
    // silently substitute blank pages if the manuscript cannot be loaded.
    useEffect(() => {
        const controller = new AbortController();
        const { signal } = controller;
        setLoading(true);
        setLoadError(false);
        setChapters([]);
        setPosition(undefined);
        setSheets([]);
        fetch(`/api/books/${bookId}/chapters?view=manuscript`, { signal })
            .then(async (response) => {
                if (!response.ok) throw new Error("Cannot load manuscript");
                const rows: Chapter[] = await response.json();
                if (signal.aborted) return;
                setChapters(
                    rows.map((chapter) => ({
                        ...chapter,
                        content: prepareChapter(chapter.content),
                    })),
                );
            })
            .catch(() => {
                if (!signal.aborted) setLoadError(true);
            })
            .finally(() => {
                if (!signal.aborted) setLoading(false);
            });
        return () => controller.abort();
    }, [bookId, attempt]);

    // A book may share space with a sidebar, a narrow window or a split screen.
    useEffect(() => {
        if (!frame.current) return;
        const observer = new ResizeObserver(([entry]) => setWide(entry.contentRect.width >= 820));
        observer.observe(frame.current);
        return () => observer.disconnect();
    }, [isFullscreen, loadError]);

    // A hidden leaf follows the same container queries as the book. Measure
    // after the font is ready and repeat only when the usable dimensions change.
    useEffect(() => {
        const area = measure.current;
        if (!area || !chapters.length) return;
        let running: AbortController | undefined;
        let frameId = 0;
        const observer = new ResizeObserver(() => {
            running?.abort();
            cancelAnimationFrame(frameId);
            const next = new AbortController();
            running = next;
            setReady(false);
            frameId = requestAnimationFrame(async () => {
                if (!area.clientWidth || !area.clientHeight) return;
                try {
                    const fonts = getComputedStyle(area).fontFamily;
                    await document.fonts.load("15px " + fonts);
                    await document.fonts.ready;
                    const pages: ReadingPage[][] = [];
                    for (const chapter of chapters) {
                        next.signal.throwIfAborted();
                        pages.push(await paginateChapter(chapter.content, area, next.signal));
                    }
                    if (!next.signal.aborted) {
                        setSheets(pages);
                        setReady(true);
                    }
                } catch {
                    // In a browser without font measurement, retain scrollable
                    // chapters. The export source is always the full manuscript.
                    if (!next.signal.aborted) {
                        setSheets([]);
                        setReady(true);
                    }
                }
            });
        });
        observer.observe(area);
        return () => {
            observer.disconnect();
            running?.abort();
            cancelAnimationFrame(frameId);
        };
    }, [chapters, isFullscreen, viewMode]);

    // Create pages from chapters
    const allPages = useMemo(() => {
        const pages = chapters.flatMap((chapter, chapterIndex) => {
            // Chapter title page
            const titlePage = {
                type: "title" as const,
                chapterId: chapter.id,
                chapterNumber: chapterIndex + 1,
                title: chapter.title,
                content: "",
                contentPageIndex: 0,
                offset: -1,
            };

            const contentChunks = sheets[chapterIndex] ?? [{ content: chapter.content, offset: 0 }];
            const contentPages = contentChunks.map((chunk, pageIndex) => ({
                type: "content" as const,
                chapterId: chapter.id,
                chapterNumber: chapterIndex + 1,
                title: chapter.title,
                content: chunk.content,
                contentPageIndex: pageIndex,
                offset: chunk.offset,
            }));

            return [titlePage, ...contentPages];
        });

        return [
            {
                type: "cover" as const,
                chapterId: "",
                chapterNumber: 0,
                title: bookTitle,
                content: "",
                contentPageIndex: 0,
                offset: -1,
            },
            ...pages,
        ];
    }, [chapters, bookTitle, sheets]);

    const titlePages = useMemo(
        () => allPages.flatMap((page, index) => (page.type === "title" ? [index] : [])),
        [allPages],
    );
    // Keep the passage in view when the number of pages changes on resize.
    const currentPage = position
        ? Math.max(
              0,
              allPages.findLastIndex(
                  (page) => page.chapterId === position.chapterId && page.offset <= position.offset,
              ),
          )
        : 0;
    const setCurrentPage = (index: number) => {
        const page = allPages[index];
        setPosition(page?.chapterId ? { chapterId: page.chapterId, offset: page.offset } : undefined);
    };
    const currentPageData = allPages[currentPage];

    // Left and Right page calculations for double page view
    const leftPageData = currentPageData;
    const rightPageData =
        viewMode === "book" && currentPage > 0 && currentPage + 1 < allPages.length
            ? allPages[currentPage + 1]
            : null;

    // Only attach recordings made in the chapter or spread being read.
    // These are saved takes, independent of subsequent manuscript edits.
    const [recordings, setRecordings] = useState<StudioAsset[]>([]);
    const [mediaVersion, setMediaVersion] = useState(0);
    useEffect(() => {
        const control = new AbortController();
        const refresh = () => {
            if (document.visibilityState === "visible") setMediaVersion((value) => value + 1);
        };
        document.addEventListener("visibilitychange", refresh);
        fetch(`/api/books/${bookId}/media?recordings=1`, { signal: control.signal, cache: "no-store" })
            .then(async (response) => {
                if (!response.ok) return;
                const items: StudioAsset[] = await response.json();
                if (!control.signal.aborted) setRecordings(items);
            })
            .catch(() => {
                /* An unavailable recording must not interrupt reading. */
            });
        return () => {
            document.removeEventListener("visibilitychange", refresh);
            control.abort();
        };
    }, [bookId, mediaVersion]);
    const listening = useListening(
        recordings.filter(
            (item) =>
                item.source &&
                (item.source === leftPageData?.chapterId || item.source === rightPageData?.chapterId),
        ),
    );

    // Navigation bounds
    const hasNext =
        viewMode === "single"
            ? currentPage < allPages.length - 1
            : currentPage === 0
              ? allPages.length > 1
              : currentPage + 2 < allPages.length;

    const hasPrev = currentPage > 0;

    const goToNextPage = () => {
        if (!hasNext) return;
        if (viewMode === "single") {
            setCurrentPage(currentPage + 1);
        } else {
            if (currentPage === 0) {
                setCurrentPage(1);
            } else {
                setCurrentPage(currentPage + 2);
            }
        }
    };

    const goToPrevPage = () => {
        if (!hasPrev) return;
        if (viewMode === "single") {
            setCurrentPage(currentPage - 1);
        } else {
            if (currentPage === 1) {
                setCurrentPage(0);
            } else {
                setCurrentPage(Math.max(currentPage - 2, 1));
            }
        }
    };

    useEffect(() => {
        function navigate(event: KeyboardEvent) {
            if (
                event.defaultPrevented ||
                event.ctrlKey ||
                event.metaKey ||
                event.shiftKey ||
                event.altKey ||
                document.querySelector('[role="menu"],[role="dialog"]') ||
                (event.target instanceof Element &&
                    event.target.closest("input,textarea,select,audio,[contenteditable=true]"))
            )
                return;
            if (event.key === "Escape" && isFullscreen) setIsFullscreen(false);
            if (event.key === "ArrowRight") goToNextPage();
            if (event.key === "ArrowLeft") goToPrevPage();
        }
        window.addEventListener("keydown", navigate);
        return () => window.removeEventListener("keydown", navigate);
    });
    const fullBook: Manuscript = { bookTitle, author, language, coverUrl, hideCoverText, chapters };
    const download = async (target: keyof typeof exporters, manuscript = fullBook) => {
        if (format || !manuscript.chapters.length) return;
        setFormat(target);
        try {
            const { exportBook } = await exporters[target]();
            await exportBook(manuscript);
            return null;
        } catch (error) {
            const reason = error instanceof MissingArtwork
                ? t({
                    de: "Ein Bild fehlt oder ist extern verlinkt. Prüfe die Bilder oder erstelle eine Leseprobe ohne Bilder.",
                    en: "An image is missing or external. Check the artwork or make a sample without images.",
                })
                : error instanceof MissingGlyph
                  ? t({
                      de: "Die PDF-Schrift unterstützt „" + error.message + "“ nicht. Wähle EPUB oder DOCX.",
                      en: "The PDF typeface cannot display “" + error.message + "”. Choose EPUB or DOCX.",
                  })
                  : t({ de: "Export fehlgeschlagen.", en: "Export failed." });
            if (!manuscript.excerpt) toast.error(reason);
            return reason;
        } finally {
            setFormat(null);
        }
    };

    if (loadError)
        return (
            <div role="alert">
                {t({
                    de: "Das Manuskript konnte nicht geladen werden.",
                    en: "Could not load the manuscript.",
                })}
                <Button onClick={() => setAttempt((n) => n + 1)}>
                    {t({ de: "Erneut versuchen", en: "Retry" })}
                </Button>
            </div>
        );

    const preview = (
        <div
            ref={frame}
            data-fullscreen={isFullscreen}
            data-paginated={ready}
            className={cn("reading-preview", className)}
        >
            <div className="reading-measure" aria-hidden="true" inert>
                <div className="reading-template" data-spread={viewMode === "book"}>
                    <div className="book-leaf h-full p-10 pt-6 pb-8">
                        <div />
                        <div ref={measure} className="reading-text-area" />
                        <div />
                    </div>
                </div>
            </div>
            <div className="reading-actions">
                {/* Top-right controls */}
                <div className="reading-controls">
                    {onClose && (
                        <Button
                            variant="secondary"
                            size="sm"
                            aria-label={t({ de: "Vorschau schließen", en: "Close preview" })}
                            onClick={onClose}
                            className="gap-1.5 h-9"
                        >
                            <X className="h-4 w-4" />
                            <span>{t({ de: "Schließen", en: "Close" })}</span>
                        </Button>
                    )}

                    {/* View Mode Toggle (only visible on wide desktops) */}
                    <div
                        hidden={!wide}
                        className="flex items-center bg-stone-200/60 dark:bg-stone-850/60 rounded-lg p-0.5 border border-stone-300/40 dark:border-stone-700/40 mr-1 select-none"
                    >
                        <Button
                            variant={viewMode === "single" ? "secondary" : "ghost"}
                            size="sm"
                            className="px-3.5 h-8 text-[11px] font-semibold gap-1.5 cursor-pointer rounded-md transition-all"
                            onClick={() => setViewMode("single")}
                            disabled={currentPageData?.type === "cover"}
                        >
                            <FileText className="h-3.5 w-3.5" />
                            {t({ de: "Einzelseite", en: "Single page" })}
                        </Button>
                        <Button
                            variant={viewMode === "book" ? "secondary" : "ghost"}
                            size="sm"
                            className="px-3.5 h-8 text-[11px] font-semibold gap-1.5 cursor-pointer rounded-md transition-all"
                            onClick={() => setViewMode("book")}
                            disabled={currentPageData?.type === "cover"}
                        >
                            <Book className="h-3.5 w-3.5" />
                            {t({ de: "Buchansicht", en: "Spread" })}
                        </Button>
                    </div>

                    <Button
                        variant="ghost"
                        size="icon"
                        className="h-9 w-9"
                        aria-label={t({ de: "Vollbild umschalten", en: "Toggle fullscreen" })}
                        onClick={() => setIsFullscreen(!isFullscreen)}
                    >
                        {isFullscreen ? <Minimize2 className="h-5 w-5" /> : <Maximize2 className="h-5 w-5" />}
                    </Button>
                </div>

                {/* Export Dropdown Menu */}
                <div className="reading-export">
                    <DropdownMenu>
                        <DropdownMenuTrigger
                            className={cn(
                                "inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium h-9",
                                "bg-primary text-primary-foreground shadow-md hover:bg-primary/90 cursor-pointer",
                                "transition-colors focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2",
                                "disabled:pointer-events-none disabled:opacity-50",
                            )}
                            disabled={!!format || !chapters.length}
                        >
                            {format ? (
                                <Loader2 className="h-4 w-4 animate-spin" />
                            ) : (
                                <Download className="h-4 w-4" />
                            )}
                            Export
                            <ChevronDown className="h-4 w-4 opacity-70" />
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" sideOffset={4} className="z-[60]">
                            <DropdownMenuItem onClick={() => download("pdf")} className="cursor-pointer">
                                <Download className="h-4 w-4 mr-2" />
                                PDF (A4)
                            </DropdownMenuItem>
                            <DropdownMenuItem onClick={() => download("epub")} className="cursor-pointer">
                                <Book className="h-4 w-4 mr-2" />
                                EPUB
                            </DropdownMenuItem>
                            <DropdownMenuItem onClick={() => download("docx")} className="cursor-pointer">
                                <FileText className="h-4 w-4 mr-2" />
                                DOCX
                            </DropdownMenuItem>
                            <DropdownMenuSeparator />
                            <DropdownMenuItem onClick={() => setExcerptOpen(true)} className="cursor-pointer">
                                <BookOpenCheck className="h-4 w-4 mr-2" />
                                {t({ de: "Leseprobe gestalten", en: "Create a sample" })}
                            </DropdownMenuItem>
                        </DropdownMenuContent>
                    </DropdownMenu>
                    {currentPage > 0 && (
                        <MediaStudio
                            bookId={bookId}
                            compact
                            context={() => ({
                                area: "chapter",
                                title: currentPageData.title,
                                source: currentPageData.chapterId,
                                onCreated: (asset) => {
                                    if (asset.kind === "speech") setMediaVersion((value) => value + 1);
                                },
                                text: manuscriptText(
                                    chapters.find((c) => c.id === currentPageData.chapterId)?.content || "",
                                ),
                                description: manuscriptText(currentPageData.content || ""),
                            })}
                        />
                    )}
                </div>
                {listening.controls}
            </div>
            {/* Book Box Container */}
            <div
                className={cn(
                    "relative bg-white dark:bg-stone-950 shadow-2xl transition-colors duration-300 select-none",
                    "border border-stone-300 dark:border-stone-700 rounded-xl",
                    isExporting && "pdf-export-mode",
                    "reading-page",
                )}
                data-spread={viewMode === "book" && currentPageData.type !== "cover"}
                onTouchStart={(e) => {
                    touch.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
                }}
                onTouchEnd={(e) => {
                    if (!touch.current) return;
                    const x = e.changedTouches[0].clientX - touch.current.x;
                    const y = e.changedTouches[0].clientY - touch.current.y;
                    touch.current = null;
                    if (Math.abs(x) > 62 && Math.abs(x) > 2 * Math.abs(y))
                        x > 0 ? goToPrevPage() : goToNextPage();
                }}
                style={{
                    boxShadow: isFullscreen
                        ? "0 0 0 1px rgba(0,0,0,0.05), 0 25px 60px -10px rgba(0,0,0,0.35)"
                        : "0 0 0 1px rgba(0,0,0,0.05), -1px 3px 6px -1px rgba(0,0,0,0.1), 0 12px 45px -5px rgba(0,0,0,0.28)",
                }}
            >
                {/* 3D Page Stack layers behind the book for tactile realism */}
                {currentPageData?.type !== "cover" && viewMode === "book" && (
                    <>
                        <div className="absolute inset-0 top-[2px] bottom-[2px] left-[2px] right-[2px] bg-white/80 dark:bg-stone-900/80 border border-stone-200 dark:border-stone-800 rounded-[inherit] shadow-md -z-10 translate-x-[3px] translate-y-[2px] pointer-events-none" />
                        <div className="absolute inset-0 top-[4px] bottom-[4px] left-[4px] right-[4px] bg-white/60 dark:bg-stone-950/60 border border-stone-300 dark:border-stone-900 rounded-[inherit] shadow-sm -z-20 translate-x-[6px] translate-y-[4px] pointer-events-none" />
                    </>
                )}

                {/* Paper texture overlay (hide for cover) */}
                {currentPageData?.type !== "cover" && (
                    <div className="absolute inset-0 pointer-events-none z-[5] opacity-[0.35] mix-blend-multiply paper-texture rounded-[inherit]" />
                )}

                {/* ── RENDERING VIEWS ── */}
                {currentPageData?.type === "cover" ? (
                    /* Cover view - single page */
                    <div className="absolute inset-0 overflow-hidden rounded-[inherit]">
                        <CoverPage
                            genre={genre}
                            title={currentPageData.title}
                            author={author}
                            coverUrl={coverUrl}
                            hideCoverText={hideCoverText}
                        />
                    </div>
                ) : (
                    /* Content and chapter title views */
                    <div className="w-full h-full relative">
                        {viewMode === "book" ? (
                            /* DOUBLE PAGE BOOK SPREAD */
                            <div className="flex w-full h-full relative">
                                {/* LEFT PAGE (Even page) */}
                                <div className="flex-1 h-full relative overflow-hidden bg-[#fffdf8] dark:bg-[#1c1c1c] rounded-l-[inherit] border-r border-stone-200 dark:border-stone-800">
                                    {isLoading ? (
                                        <div className="h-full flex items-center justify-center">
                                            <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
                                        </div>
                                    ) : (
                                        renderPage(leftPageData, currentPage, false)
                                    )}

                                    {/* spine shadow wrapping right edge */}
                                    <div className="absolute top-0 right-0 bottom-0 w-8 pointer-events-none z-10 bg-gradient-to-r from-transparent to-black/[0.06] dark:to-black/[0.22]" />
                                </div>

                                {/* RIGHT PAGE (Odd page) */}
                                <div className="flex-1 h-full relative overflow-hidden bg-[#fffdf8] dark:bg-[#1c1c1c] rounded-r-[inherit]">
                                    {isLoading ? (
                                        <div className="h-full flex items-center justify-center">
                                            <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
                                        </div>
                                    ) : (
                                        renderPage(rightPageData, currentPage + 1, true)
                                    )}

                                    {/* spine shadow wrapping left edge */}
                                    <div className="absolute top-0 left-0 bottom-0 w-8 pointer-events-none z-10 bg-gradient-to-l from-transparent to-black/[0.06] dark:to-black/[0.22]" />
                                </div>

                                {/* Decorative book spine divider line */}
                                <div className="absolute top-0 bottom-0 left-1/2 -translate-x-1/2 w-[1px] bg-black/10 dark:bg-white/5 z-20 pointer-events-none" />
                            </div>
                        ) : (
                            /* SINGLE PAGE SCROLL */
                            <div className="absolute inset-0 overflow-hidden bg-[#fffdf8] dark:bg-[#1c1c1c] rounded-r-[inherit]">
                                {isLoading ? (
                                    <div className="h-full flex items-center justify-center">
                                        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
                                    </div>
                                ) : (
                                    renderPage(leftPageData, currentPage, false)
                                )}
                                <div
                                    className="absolute left-0 top-0 bottom-0 w-4 bg-gradient-to-r from-stone-300 via-stone-100 to-stone-50 dark:from-stone-800 dark:via-stone-700 dark:to-stone-900 z-[6] rounded-l-[inherit]"
                                    style={{ boxShadow: "inset -1px 0 2px rgba(0,0,0,0.1)" }}
                                />
                                <div className="absolute left-4 top-0 bottom-0 w-[1px] bg-black/5 z-[6]" />
                            </div>
                        )}
                    </div>
                )}
            </div>

            {/* Navigation buttons */}
            <div className="reading-pager">
                <Button
                    variant="outline"
                    size="icon"
                    aria-label={t({ de: "Vorherige Seite", en: "Previous page" })}
                    onClick={goToPrevPage}
                    disabled={!hasPrev}
                >
                    <ChevronLeft className="h-5 w-5" />
                </Button>

                <span className="text-sm text-muted-foreground min-w-[120px] text-center font-serif">
                    {viewMode === "single" || currentPage === 0
                        ? `${t({ de: "Seite", en: "Page" })} ${currentPage + 1} ${t({ de: "von", en: "of" })} ${allPages.length}`
                        : `${t({ de: "Seiten", en: "Pages" })} ${currentPage + 1}–${Math.min(currentPage + 2, allPages.length)} ${t({ de: "von", en: "of" })} ${allPages.length}`}
                </span>

                <Button
                    variant="outline"
                    size="icon"
                    aria-label={t({ de: "Nächste Seite", en: "Next page" })}
                    onClick={goToNextPage}
                    disabled={!hasNext}
                >
                    <ChevronRight className="h-5 w-5" />
                </Button>
            </div>

            {/* Chapter navigation dots */}
            <div className="reading-chapters">
                {chapters.map((chapter, idx) => {
                    const chapterPageIndex = titlePages[idx];
                    const isActive =
                        leftPageData?.chapterId === chapter.id || rightPageData?.chapterId === chapter.id;

                    return (
                        <button
                            key={chapter.id}
                            onClick={() => setCurrentPage(chapterPageIndex)}
                            className={cn(
                                "px-3.5 py-1 text-xs rounded-full transition-colors cursor-pointer select-none font-serif",
                                isActive
                                    ? "bg-primary text-primary-foreground font-semibold shadow-sm"
                                    : "bg-secondary text-secondary-foreground hover:bg-secondary/80",
                            )}
                        >
                            {t({ de: "Kap.", en: "Ch." })} {idx + 1}
                        </button>
                    );
                })}
            </div>
        </div>
    );

    return (
        <>
            {listening.element}
            {excerptOpen && (
                <EditionDialog
                    source={fullBook}
                    busy={!!format}
                    download={download}
                    close={() => setExcerptOpen(false)}
                />
            )}
            {isFullscreen ? createPortal(preview, document.body) : preview}
        </>
    );

    // Dynamic page layout renderer
    function renderPage(pageData: (typeof allPages)[0] | null, pageIndex: number, isRightPage: boolean) {
        if (!pageData) {
            return (
                <div className="h-full w-full bg-[#fffdf8] dark:bg-[#1c1c1c] flex flex-col items-center justify-center p-12 select-none relative rounded-[inherit]">
                    <div className="text-sm font-serif italic text-stone-300 dark:text-stone-700">
                        {t({ de: "Ende des Buches", en: "End of book" })}
                    </div>
                </div>
            );
        }

        const showPageNumber = pageData.type === "content";
        const runningHeader = pageData.type === "content" ? (isRightPage ? pageData.title : bookTitle) : null;

        return (
            <div
                key={pageIndex}
                className="book-leaf h-full w-full flex flex-col p-10 pt-6 pb-8 overflow-hidden select-none relative rounded-[inherit] bg-transparent"
            >
                {/* Running Header */}
                {runningHeader && (
                    <div className="flex justify-center items-center text-[10px] text-stone-400 dark:text-stone-500 font-serif tracking-[0.2em] uppercase mb-4 border-b border-stone-200/40 dark:border-stone-850/40 pb-2 z-10 select-none">
                        {runningHeader}
                    </div>
                )}
                {!runningHeader && <div className="h-[21px] mb-4" />}

                {/* Page Content */}
                <div className="reading-text-area overflow-y-auto select-text z-10">
                    {pageData.type === "title" && (
                        <ChapterTitlePage
                            chapterNumber={pageData.chapterNumber}
                            title={pageData.title}
                            isExporting={isExporting}
                        />
                    )}
                    {pageData.type === "content" && (
                        <div
                            className={cn(
                                "book-content book-typeset",
                                pageData.contentPageIndex === 0 && "has-drop-cap",
                            )}
                            dangerouslySetInnerHTML={{ __html: pageData.content }}
                        />
                    )}
                </div>

                {/* Centered Footers / Page Numbers */}
                {showPageNumber && (
                    <div className="text-[11px] text-stone-400 dark:text-stone-500 font-serif z-10 mt-auto pt-3 flex justify-center select-none">
                        {pageIndex}
                    </div>
                )}
                {!showPageNumber && <div className="h-4 mt-auto pt-3" />}
            </div>
        );
    }
}

// Cover Page Component
function CoverPage({
    title,
    author,
    coverUrl,
    hideCoverText,
    genre,
}: {
    genre?: string | null;
    title: string;
    author: string;
    coverUrl?: string | null;
    hideCoverText?: boolean;
}) {
    if (coverUrl) {
        return (
            <div className="h-full w-full relative">
                <img src={coverUrl} alt={title} className="w-full h-full object-cover" />
                {!hideCoverText && (
                    <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent flex flex-col justify-end p-8">
                        <h1 className="text-3xl font-serif font-bold text-white leading-tight mb-2 drop-shadow-lg">
                            {title}
                        </h1>
                        <p className="text-lg font-serif italic text-white/80">{author}</p>
                    </div>
                )}
            </div>
        );
    }

    return (
        <div className="preview-edition" data-edition={coverEdition(title, genre)}>
            <p>{author}</p>
            <h1>{title}</h1>
            <i aria-hidden="true">✦</i>
        </div>
    );
}

// Chapter Title Page Component
function ChapterTitlePage({
    chapterNumber,
    title,
    isExporting,
}: {
    chapterNumber: number;
    title: string;
    isExporting?: boolean;
}) {
    const { t } = useI18n();
    const forcedStyle = isExporting ? { color: "#000000", borderColor: "#000000" } : {};
    const forcedTextStyle = isExporting ? { color: "#000000" } : {};

    return (
        <div className="h-full flex flex-col items-center justify-center p-12 text-center select-none bg-transparent">
            {/* Top vertical space offset */}
            <div className="h-[15%] mb-4" />

            <div
                className="mb-6 mx-auto w-16 border-t border-stone-300 dark:border-stone-800 chapter-line"
                style={forcedStyle}
            />

            <p
                className="text-[11px] font-bold uppercase tracking-[0.3em] text-stone-400 dark:text-stone-500 mb-8 font-serif chapter-number"
                style={forcedTextStyle}
            >
                {t({ de: "KAPITEL", en: "CHAPTER" })} {toRomanNumerals(chapterNumber)}
            </p>

            <h2
                className="text-3xl font-serif font-bold text-stone-850 dark:text-stone-100 leading-tight mb-12 max-w-lg chapter-title"
                style={forcedTextStyle}
            >
                {title}
            </h2>

            <div
                className="text-2xl text-stone-300 dark:text-stone-700 chapter-ornament mb-6"
                style={forcedTextStyle}
            >
                ❦
            </div>

            <div
                className="mx-auto w-16 border-t border-stone-300 dark:border-stone-800 chapter-line"
                style={forcedStyle}
            />
        </div>
    );
}

// Utility function to convert numbers to Roman numerals
function toRomanNumerals(num: number): string {
    const romanNumerals: [number, string][] = [
        [1000, "M"],
        [900, "CM"],
        [500, "D"],
        [400, "CD"],
        [100, "C"],
        [90, "XC"],
        [50, "L"],
        [40, "XL"],
        [10, "X"],
        [9, "IX"],
        [5, "V"],
        [4, "IV"],
        [1, "I"],
    ];

    let result = "";
    let remaining = num;

    for (const [value, numeral] of romanNumerals) {
        while (remaining >= value) {
            result += numeral;
            remaining -= value;
        }
    }

    return result;
}
