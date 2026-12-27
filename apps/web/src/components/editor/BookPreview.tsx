"use client";

import { useState, useEffect, useMemo, useCallback } from "react";
import { ChevronLeft, ChevronRight, Maximize2, Minimize2, Loader2, Download, Book, FileText, ChevronDown, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import {
    DropdownMenu,
    DropdownMenuTrigger,
    DropdownMenuContent,
    DropdownMenuItem,
} from "@/components/ui/dropdown-menu";
import { prepareChapter } from "@/lib/export/shared";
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
    author = "Autor",
    language = "de",
    coverUrl,
    hideCoverText = false,
    className,
    onClose,
}: BookPreviewProps) {
    const [currentPage, setCurrentPage] = useState(0);
    const [isFullscreen, setIsFullscreen] = useState(false);
    const { t } = useI18n();
    const [chapters, setChapters] = useState<Chapter[]>([]);
    const [loadError, setLoadError] = useState(false);
    const [attempt, setAttempt] = useState(0);
    const [isLoading, setLoading] = useState(true);
    const [format, setFormat] = useState<keyof typeof exporters | null>(null);
    const isExporting = format === "pdf";
    const [viewMode, setViewMode] = useState<"single" | "book">("book");

    // Preview and all three exporters share one ordered snapshot. Do not
    // silently substitute blank pages if the manuscript cannot be loaded.
    useEffect(() => {
        const controller = new AbortController();
        const { signal } = controller;
        setLoading(true);
        setLoadError(false);
        setChapters([]);
        setCurrentPage(0);
        fetch(`/api/books/${bookId}/chapters?view=manuscript`, { signal })
            .then(async response => {
                if (!response.ok) throw new Error("Cannot load manuscript");
                const rows: Chapter[] = await response.json();
                if (signal.aborted) return;
                setChapters(rows.map(chapter => ({
                    ...chapter,
                    content: prepareChapter(chapter.content),
                })));
            })
            .catch(() => { if (!signal.aborted) setLoadError(true); })
            .finally(() => { if (!signal.aborted) setLoading(false); });
        return () => controller.abort();
    }, [bookId, attempt]);

    // Automatically fall back to single page view on narrow screens
    useEffect(() => {
        const handleResize = () => {
            if (window.innerWidth < 1024) {
                setViewMode("single");
            } else {
                setViewMode("book");
            }
        };
        handleResize();
        window.addEventListener("resize", handleResize);
        return () => window.removeEventListener("resize", handleResize);
    }, []);

    // Helper function to split HTML content into pages
    const splitContentIntoPages = useCallback((html: string, charsPerPage: number = 1800): string[] => {
        if (!html || html.trim() === "") return [""];

        const tempDiv = document.createElement("div");
        tempDiv.innerHTML = html;
        const children = Array.from(tempDiv.children);
        const pages: string[] = [];
        let currentPage = "";
        let currentLength = 0;
        let pageHasImage = false;

        for (const child of children) {
            const childHtml = (child as HTMLElement).outerHTML;
            const childText = (child as HTMLElement).textContent || "";
            const childLength = childText.length;

            const hasImg = child.tagName.toLowerCase() === "img" || child.querySelector("img") !== null;
            let imgPenalty = 0;
            if (hasImg || pageHasImage) {
                const imgEl = child.tagName.toLowerCase() === "img" ? child : child.querySelector("img");
                const isBlock = imgEl?.classList.contains("block") || imgEl?.classList.contains("mx-auto") || !imgEl?.className;
                imgPenalty = isBlock ? 950 : 650;
            }
            const limit = Math.max(300, charsPerPage - imgPenalty);

            if (currentLength + childLength > limit && currentPage !== "") {
                pages.push(currentPage);
                currentPage = "";
                currentLength = 0;
                pageHasImage = false;
            }

            currentPage += childHtml;
            currentLength += childLength;
            if (hasImg) {
                pageHasImage = true;
            }
        }

        if (currentPage) {
            pages.push(currentPage);
        }

        return pages.length > 0 ? pages : [""];
    }, []);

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
                totalContentPages: 1,
            };

            // Split content into multiple pages
            const chapterContent = chapter.content;
            const contentChunks = splitContentIntoPages(chapterContent, 1500);

            const contentPages = contentChunks.map((chunk, pageIndex) => ({
                type: "content" as const,
                chapterId: chapter.id,
                chapterNumber: chapterIndex + 1,
                title: chapter.title,
                content: chunk,
                contentPageIndex: pageIndex,
                totalContentPages: contentChunks.length,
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
                totalContentPages: 1,
            },
            ...pages,
        ];
    }, [chapters, bookTitle, splitContentIntoPages]);

    const titlePages = useMemo(() => allPages.flatMap((page, index) => page.type === "title" ? [index] : []), [allPages]);
    const currentPageData = allPages[currentPage];

    // Left and Right page calculations for double page view
    const leftPageData = currentPageData;
    const rightPageData = (viewMode === "book" && currentPage > 0 && currentPage + 1 < allPages.length)
        ? allPages[currentPage + 1]
        : null;

    // Navigation bounds
    const hasNext = viewMode === "single"
        ? currentPage < allPages.length - 1
        : (currentPage === 0 ? allPages.length > 1 : currentPage + 2 < allPages.length);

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

    const download = async (target: keyof typeof exporters) => {
        if (format || !chapters.length) return;
        setFormat(target);
        try {
            const { exportBook } = await exporters[target]();
            const manuscript: Manuscript = { bookId, bookTitle, author, language, coverUrl, hideCoverText, chapters };
            await exportBook(manuscript);
        } catch (error) {
            console.error("Export failed", error);
            toast.error(t({ de: "Export fehlgeschlagen.", en: "Export failed." }));
        } finally {
            setFormat(null);
        }
    };

    if (loadError) return (
        <div role="alert">
            {t({ de: "Das Manuskript konnte nicht geladen werden.", en: "Could not load the manuscript." })}
            <Button onClick={() => setAttempt(n => n + 1)}>{t({ de: "Erneut versuchen", en: "Retry" })}</Button>
        </div>
    );

    return (
        <div
            className={cn(
                "relative flex flex-col items-center justify-center bg-gradient-to-br from-stone-100 to-stone-200 dark:from-stone-900 dark:to-stone-800 rounded-xl p-8 transition-all duration-300",
                isFullscreen && "fixed inset-0 z-50 rounded-none",
                className
            )}
        >
            {/* Top-right controls */}
            <div className="absolute top-4 right-4 z-10 flex items-center gap-2">
                {onClose && (
                    <Button
                        variant="secondary"
                        size="sm"
                        onClick={onClose}
                        className="gap-1.5 h-9"
                    >
                        <X className="h-4 w-4" />
                        Schließen
                    </Button>
                )}

                {/* View Mode Toggle (only visible on wide desktops) */}
                <div className="hidden lg:flex items-center bg-stone-200/60 dark:bg-stone-850/60 rounded-lg p-0.5 border border-stone-300/40 dark:border-stone-700/40 mr-1 select-none">
                    <Button
                        variant={viewMode === "single" ? "secondary" : "ghost"}
                        size="sm"
                        className="px-3.5 h-8 text-[11px] font-semibold gap-1.5 cursor-pointer rounded-md transition-all"
                        onClick={() => setViewMode("single")}
                        disabled={currentPageData?.type === "cover"}
                    >
                        <FileText className="h-3.5 w-3.5" />
                        Einzelseite
                    </Button>
                    <Button
                        variant={viewMode === "book" ? "secondary" : "ghost"}
                        size="sm"
                        className="px-3.5 h-8 text-[11px] font-semibold gap-1.5 cursor-pointer rounded-md transition-all"
                        onClick={() => setViewMode("book")}
                        disabled={currentPageData?.type === "cover"}
                    >
                        <Book className="h-3.5 w-3.5" />
                        Buchansicht
                    </Button>
                </div>

                <Button
                    variant="ghost"
                    size="icon"
                    className="h-9 w-9"
                    aria-label={t({ de: "Vollbild umschalten", en: "Toggle fullscreen" })}
                    onClick={() => setIsFullscreen(!isFullscreen)}
                >
                    {isFullscreen ? (
                        <Minimize2 className="h-5 w-5" />
                    ) : (
                        <Maximize2 className="h-5 w-5" />
                    )}
                </Button>
            </div>

            {/* Export Dropdown Menu */}
            <div className="absolute top-4 right-14 lg:right-72 z-10 flex items-center gap-2">
                <DropdownMenu>
                    <DropdownMenuTrigger
                        className={cn(
                            "inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium h-9",
                            "bg-primary text-primary-foreground shadow-md hover:bg-primary/90 cursor-pointer",
                            "transition-colors focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2",
                            "disabled:pointer-events-none disabled:opacity-50"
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
                    </DropdownMenuContent>
                </DropdownMenu>
            </div>

            {/* Book Box Container */}
            <div
                className={cn(
                    "relative bg-white dark:bg-stone-950 shadow-2xl transition-all duration-300 select-none",
                    "border border-stone-300 dark:border-stone-700 rounded-xl",
                    isExporting && "pdf-export-mode",
                    // Dynamically double the width when double-page view is active and we are not on the cover
                    viewMode === "book" && currentPageData?.type !== "cover"
                        ? (isFullscreen ? "w-[1300px] h-[850px]" : "w-[960px] h-[640px]")
                        : (isFullscreen ? "w-[650px] h-[850px]" : "w-[480px] h-[640px]")
                )}
                style={{
                    boxShadow: isFullscreen
                        ? '0 0 0 1px rgba(0,0,0,0.05), 0 25px 60px -10px rgba(0,0,0,0.35)'
                        : '0 0 0 1px rgba(0,0,0,0.05), -1px 3px 6px -1px rgba(0,0,0,0.1), 0 12px 45px -5px rgba(0,0,0,0.28)',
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
                        <CoverPage title={currentPageData.title} author={author} coverUrl={coverUrl} hideCoverText={hideCoverText} />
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
                            <div className="absolute inset-0 left-6 overflow-hidden bg-[#fffdf8] dark:bg-[#1c1c1c] rounded-r-[inherit]">
                                {isLoading ? (
                                    <div className="h-full flex items-center justify-center">
                                        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
                                    </div>
                                ) : (
                                    renderPage(leftPageData, currentPage, false)
                                )}
                                <div className="absolute left-0 top-0 bottom-0 w-4 bg-gradient-to-r from-stone-300 via-stone-100 to-stone-50 dark:from-stone-800 dark:via-stone-700 dark:to-stone-900 z-[6] rounded-l-[inherit]" style={{ boxShadow: 'inset -1px 0 2px rgba(0,0,0,0.1)' }} />
                                <div className="absolute left-4 top-0 bottom-0 w-[1px] bg-black/5 z-[6]" />
                            </div>
                        )}
                    </div>
                )}
            </div>

            {/* Navigation buttons */}
            <div className="flex items-center gap-4 mt-6">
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
                    {viewMode === "single" || currentPage === 0 ? (
                        `Seite ${currentPage + 1} von ${allPages.length}`
                    ) : (
                        `Seiten ${currentPage}–${Math.min(currentPage + 1, allPages.length - 1)} von ${allPages.length - 1}`
                    )}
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
            <div className="flex gap-2 mt-4 flex-wrap justify-center max-w-lg">
                {chapters.map((chapter, idx) => {
                    const chapterPageIndex = titlePages[idx];
                    const isActive = leftPageData?.chapterId === chapter.id || rightPageData?.chapterId === chapter.id;

                    return (
                        <button
                            key={chapter.id}
                            onClick={() => setCurrentPage(chapterPageIndex)}
                            className={cn(
                                "px-3.5 py-1 text-xs rounded-full transition-colors cursor-pointer select-none font-serif",
                                isActive
                                    ? "bg-primary text-primary-foreground font-semibold shadow-sm"
                                    : "bg-secondary text-secondary-foreground hover:bg-secondary/80"
                            )}
                        >
                            Kap. {idx + 1}
                        </button>
                    );
                })}
            </div>
        </div>
    );

    // Dynamic page layout renderer
    function renderPage(pageData: typeof allPages[0] | null, pageIndex: number, isRightPage: boolean) {
        if (!pageData) {
            return (
                <div className="h-full w-full bg-[#fffdf8] dark:bg-[#1c1c1c] flex flex-col items-center justify-center p-12 select-none relative rounded-[inherit]">
                    <div className="text-sm font-serif italic text-stone-300 dark:text-stone-700">Ende des Buches</div>
                </div>
            );
        }

        const showPageNumber = pageData.type === "content";
        const runningHeader = pageData.type === "content"
            ? (isRightPage ? pageData.title : bookTitle)
            : null;

        return (
            <div className="h-full w-full flex flex-col p-10 pt-6 pb-8 overflow-hidden select-none relative rounded-[inherit] bg-transparent">
                {/* Running Header */}
                {runningHeader && (
                    <div className="flex justify-center items-center text-[10px] text-stone-400 dark:text-stone-500 font-serif tracking-[0.2em] uppercase mb-4 border-b border-stone-200/40 dark:border-stone-850/40 pb-2 z-10 select-none">
                        {runningHeader}
                    </div>
                )}
                {!runningHeader && <div className="h-[21px] mb-4" />}

                {/* Page Content */}
                <div className="flex-1 overflow-y-auto select-text z-10">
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
                                "flex-1 overflow-hidden book-content pb-8",
                                pageData.contentPageIndex === 0 && "has-drop-cap"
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

                {/* Inject high-fidelity typography styles */}
                <style jsx global>{`
                    .book-content {
                        font-family: var(--font-literary), "Georgia", "Times New Roman", serif;
                        font-size: 14.5px;
                        line-height: 1.85;
                        color: #2d3748;
                        text-align: justify;
                        hyphens: auto;
                        letter-spacing: 0.01em;
                    }

                    html.dark .book-content {
                        color: #e2e8f0;
                    }

                    .book-content p {
                        margin-bottom: 0.85em; /* Spacious, elegant vertical margin between block paragraphs */
                        text-indent: 0; /* Remove indents completely for clean modern block paragraphs */
                        text-align: justify;
                    }

                    /* Elite indentation rules */
                    .book-content > p:first-of-type,
                    .book-content h1 + p,
                    .book-content h2 + p,
                    .book-content h3 + p,
                    .book-content hr + p,
                    .book-content blockquote + p {
                        text-indent: 0 !important;
                    }

                    /* State-of-the-art copper drop cap only on chapter starts */
                    .book-content.has-drop-cap > p:first-of-type::first-letter {
                        float: left;
                        font-size: 3.6em;
                        line-height: 0.82;
                        padding-right: 0.08em;
                        margin-top: 0.05em;
                        font-weight: 700;
                        color: #b45309;
                        font-family: var(--font-literary), serif;
                    }

                    html.dark .book-content.has-drop-cap > p:first-of-type::first-letter {
                        color: #f59e0b;
                    }

                    .book-content h1,
                    .book-content h2,
                    .book-content h3 {
                        font-family: var(--font-literary), serif;
                        font-weight: 700;
                        margin-top: 1.2em;
                        margin-bottom: 0.4em;
                        text-indent: 0;
                    }

                    .book-content h1 { font-size: 1.6em; }
                    .book-content h2 { font-size: 1.4em; }
                    .book-content h3 { font-size: 1.2em; }

                    .book-content blockquote {
                        margin: 1.5em 2em;
                        padding-left: 1.2em;
                        border-left: 3px solid #b45309;
                        font-style: italic;
                        color: #5d6778;
                    }

                    html.dark .book-content blockquote {
                        color: #9ca3af;
                    }

                    .book-content img {
                        height: auto;
                        border-radius: 3px;
                        box-shadow: 0 2px 8px rgba(0, 0, 0, 0.12);
                    }

                    .book-content img[class*="w-[30%]"] {
                        float: right;
                        clear: right;
                        width: 30% !important;
                        margin: 0.5em 0 0.8em 1.2em;
                    }

                    .book-content img[class*="w-[45%]"] {
                        float: right;
                        clear: right;
                        width: 45% !important;
                        margin: 0.5em 0 0.8em 1.2em;
                    }

                    .book-content img.block,
                    .book-content img[class*="mx-auto"] {
                        float: none !important;
                        clear: both !important;
                        display: block !important;
                        width: 100%;
                        margin: 1.2em auto !important;
                    }

                    .book-content img:not([class]) {
                        max-width: 100%;
                        height: auto;
                        display: block;
                        margin: 1.5em auto;
                    }

                    .book-content::after {
                        content: "";
                        display: table;
                        clear: both;
                    }

                    .book-content img + p {
                        text-indent: 0;
                    }

                    .book-content ul {
                        margin: 1em 0;
                        padding-left: 2em;
                        text-indent: 0;
                        list-style-type: disc;
                    }

                    .book-content ol {
                        margin: 1em 0;
                        padding-left: 2em;
                        text-indent: 0;
                        list-style-type: decimal;
                    }

                    .book-content li {
                        margin-bottom: 0.5em;
                    }

                    .book-content hr {
                        border: none;
                        text-align: center;
                        margin: 2em 0;
                    }

                    .book-content hr::before {
                        content: "❦";
                        font-size: 1.5em;
                        color: #b45309;
                    }
                `}</style>
            </div>
        );
    }
}

// Cover Page Component
function CoverPage({ title, author, coverUrl, hideCoverText }: { title: string; author: string; coverUrl?: string | null; hideCoverText?: boolean }) {
    if (coverUrl) {
        return (
            <div className="h-full w-full relative">
                <img
                    src={coverUrl}
                    alt={title}
                    className="w-full h-full object-cover"
                />
                {!hideCoverText && (
                    <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent flex flex-col justify-end p-8">
                        <h1 className="text-3xl font-serif font-bold text-white leading-tight mb-2 drop-shadow-lg">
                            {title}
                        </h1>
                        <p className="text-lg font-serif italic text-white/80">
                            {author}
                        </p>
                    </div>
                )}
            </div>
        );
    }

    return (
        <div className="h-full flex flex-col items-center justify-center p-12 bg-gradient-to-br from-amber-50 to-orange-50 dark:from-stone-900 dark:to-stone-950 relative select-none">
            {/* Elegant double-border */}
            <div className="absolute inset-8 border-2 border-amber-300/40 dark:border-amber-700/25 rounded" />
            <div className="absolute inset-10 border border-amber-200/30 dark:border-amber-800/15 rounded" />

            <div className="text-4xl text-amber-500/50 dark:text-amber-600/30 mb-8 select-none">❦</div>

            <h1 className="text-4xl font-serif font-bold text-center text-stone-850 dark:text-stone-150 leading-tight mb-6">
                {title}
            </h1>

            <div className="w-32 h-0.5 bg-gradient-to-r from-transparent via-amber-400 to-transparent mb-6" />

            <p className="text-lg font-serif italic text-stone-600 dark:text-stone-400">
                {author}
            </p>

            <div className="text-4xl text-amber-500/50 dark:text-amber-600/30 mt-auto mb-8 select-none">❧</div>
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
    const forcedStyle = isExporting ? { color: '#000000', borderColor: '#000000' } : {};
    const forcedTextStyle = isExporting ? { color: '#000000' } : {};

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
                KAPITEL {toRomanNumerals(chapterNumber)}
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
