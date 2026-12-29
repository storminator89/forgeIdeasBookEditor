"use client";

import { useState, useMemo, useRef, useEffect } from "react";
import AISetup from "@/components/AISetup";
import type { Evidence } from "@/lib/ai/continuity";
import {
    AlertTriangle,
    CheckCircle2,
    ChevronDown,
    ChevronRight,
    FileSearch,
    Loader2,
    RefreshCw,
    User,
    Clock,
    Package,
    MapPin,
    GitBranch,
    HelpCircle,
    X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { useI18n } from "@/components/locale-provider";

interface ConsistencyIssue {
    id: string;
    type: "character" | "timeline" | "object" | "location" | "plot" | "other";
    severity: "warning" | "error";
    title: string;
    description: string;
    chapters: number[];
    suggestion: string;
    evidence: Evidence[];
}

interface ConsistencyCheckResult {
    issues: ConsistencyIssue[];
    summary: string;
    checkedAt: string;
    coverage: { sent: number; total: number; chapters: number };
}

type Props = {
    bookId: string;
    chapters: { id: string; title: string; orderIndex: number }[];
    connected: boolean;
    onNavigateToChapter?: (chapterIndex: number) => void;
};

export default function ConsistencyCheckPanel({ bookId, chapters, connected, onNavigateToChapter }: Props) {
    const { t, intlLocale, locale } = useI18n();
    const tr = (de: string, en: string) => t({ de, en });
    const [selection, setSelection] = useState<string[]>(() => chapters.slice(0, 100).map((ch) => ch.id));
    const active = useRef<AbortController | null>(null);
    useEffect(() => () => active.current?.abort(), []);
    const [isChecking, setIsChecking] = useState(false);
    const [result, setResult] = useState<ConsistencyCheckResult | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [expandedIssues, setExpandedIssues] = useState<Set<string>>(new Set());

    const issueTypeConfig = useMemo(
        () => ({
            character: {
                icon: User,
                label: t({ de: "Charakter", en: "Character" }),
                color: "text-purple-500",
            },
            timeline: { icon: Clock, label: t({ de: "Timeline", en: "Timeline" }), color: "text-blue-500" },
            object: { icon: Package, label: t({ de: "Objekt", en: "Object" }), color: "text-orange-500" },
            location: { icon: MapPin, label: t({ de: "Ort", en: "Location" }), color: "text-green-500" },
            plot: { icon: GitBranch, label: t({ de: "Handlung", en: "Plot" }), color: "text-pink-500" },
            other: { icon: HelpCircle, label: t({ de: "Sonstiges", en: "Other" }), color: "text-gray-500" },
        }),
        [t],
    );

    const runCheck = async () => {
        if (active.current || !selection.length) return;
        const controller = new AbortController();
        active.current = controller;
        setResult(null);
        setIsChecking(true);
        setError(null);

        try {
            const response = await fetch(`/api/books/${bookId}/ai/consistency-check`, {
                method: "POST",
                signal: controller.signal,
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ chapterIds: selection, locale }),
            });

            if (!response.ok) {
                throw new Error(
                    response.status === 422
                        ? tr(
                              "Ergänze zuerst Text oder eine Kapitelzusammenfassung.",
                              "Add chapter text or a summary first.",
                          )
                        : tr(
                              "Kein auswertbarer Bericht. Prüfe Modellzugriff und Tokenlimit.",
                              "No valid report. Check model access and token limit.",
                          ),
                );
            }

            const data = await response.json();
            setResult(data);

            // Auto-expand all issues on first load
            setExpandedIssues(new Set(data.issues.map((i: ConsistencyIssue) => i.id)));
        } catch (err) {
            if (!controller.signal.aborted)
                setError(
                    err instanceof Error ? err.message : t({ de: "Unbekannter Fehler", en: "Unknown error" }),
                );
        } finally {
            active.current = null;
            setIsChecking(false);
        }
    };

    const toggleIssue = (id: string) => {
        setExpandedIssues((prev) => {
            const next = new Set(prev);
            if (next.has(id)) {
                next.delete(id);
            } else {
                next.add(id);
            }
            return next;
        });
    };

    const formatDate = (isoString: string) => {
        return new Date(isoString).toLocaleString(intlLocale, {
            day: "2-digit",
            month: "2-digit",
            year: "numeric",
            hour: "2-digit",
            minute: "2-digit",
        });
    };

    const errorCount = result?.issues.filter((i) => i.severity === "error").length || 0;
    const warningCount = result?.issues.filter((i) => i.severity === "warning").length || 0;

    const criticalLabel =
        errorCount === 1
            ? t({ de: "1 kritisch", en: "1 critical" })
            : t({ de: "{{count}} kritisch", en: "{{count}} critical" }, { count: errorCount });

    const warningLabel =
        warningCount === 1
            ? t({ de: "1 Warnung", en: "1 warning" })
            : t({ de: "{{count}} Warnungen", en: "{{count}} warnings" }, { count: warningCount });

    return (
        <Card className="border-dashed">
            <CardHeader>
                <div className="flex items-center justify-between flex-wrap gap-3">
                    <div className="flex items-center gap-3">
                        <div className="p-2 rounded-lg bg-chart-3/10">
                            <FileSearch className="h-5 w-5 text-chart-3" />
                        </div>
                        <div>
                            <CardTitle className="text-lg">
                                {t({ de: "Konsistenzprüfung", en: "Consistency check" })}
                            </CardTitle>
                        </div>
                    </div>
                    {connected ? (
                        <Button
                            onClick={() => (isChecking ? active.current?.abort() : void runCheck())}
                            disabled={!selection.length}
                            variant={result || isChecking ? "outline" : "default"}
                        >
                            {isChecking ? (
                                <>
                                    <Loader2 className="animate-spin" />
                                    {tr("Stoppen", "Stop")}
                                </>
                            ) : result ? (
                                <>
                                    <RefreshCw />
                                    {tr("Erneut prüfen", "Check again")}
                                </>
                            ) : (
                                <>
                                    <FileSearch />
                                    {tr("Jetzt prüfen", "Check now")}
                                </>
                            )}
                        </Button>
                    ) : (
                        <AISetup />
                    )}
                </div>
            </CardHeader>

            <CardContent className="space-y-4">
                <div className="continuity-scope">
                    <p>
                        {tr(
                            "Prüft Zeitfolge, Figuren und Handlung in einer Anfrage. Sendet die ausgewählten Kapitel mit Zusammenfassungen und Buchdaten. Bei langen Texten werden Auszüge vom Anfang, aus der Mitte und vom Ende verwendet. Kosten möglich.",
                            "Checks timeline, characters and plot in one request. Sends selected chapters, summaries and book details. Longer texts use passages from the start, middle and end. Charges may apply.",
                        )}
                    </p>
                    {!chapters.length ? (
                        <small>{tr("Lege zuerst ein Kapitel an.", "Create a chapter first.")}</small>
                    ) : (
                        <details>
                            <summary>
                                {tr("Kapitel auswählen", "Choose chapters")} · {selection.length} /{" "}
                                {chapters.length}
                            </summary>
                            <fieldset disabled={isChecking}>
                                <button
                                    type="button"
                                    onClick={() => {
                                        setSelection(
                                            selection.length ? [] : chapters.slice(0, 100).map((c) => c.id),
                                        );
                                        setResult(null);
                                    }}
                                >
                                    {selection.length
                                        ? tr("Auswahl aufheben", "Clear selection")
                                        : tr("Alle auswählen", "Select all")}
                                </button>
                                {chapters.length > 100 && (
                                    <small>
                                        {tr(
                                            "Bis zu 100 Kapitel pro Prüfung.",
                                            "Up to 100 chapters per check.",
                                        )}
                                    </small>
                                )}
                                {chapters.map((c) => (
                                    <label key={c.id}>
                                        <input
                                            type="checkbox"
                                            checked={selection.includes(c.id)}
                                            disabled={selection.length >= 100 && !selection.includes(c.id)}
                                            onChange={(e) => {
                                                setSelection(
                                                    e.target.checked
                                                        ? [...selection, c.id]
                                                        : selection.filter((id) => id !== c.id),
                                                );
                                                setResult(null);
                                            }}
                                        />
                                        {c.orderIndex + 1} · {c.title}
                                    </label>
                                ))}
                            </fieldset>
                        </details>
                    )}
                </div>
                {/* Error State */}
                {error && (
                    <div className="flex items-center gap-3 p-4 rounded-lg bg-destructive/10 text-destructive">
                        <AlertTriangle className="h-5 w-5 flex-shrink-0" />
                        <div className="flex-1">
                            <p className="font-medium">
                                {t({ de: "Fehler bei der Prüfung", en: "Error during check" })}
                            </p>
                            <p className="text-sm opacity-90">{error}</p>
                        </div>
                        <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => setError(null)}
                            className="text-destructive hover:text-destructive"
                        >
                            <X className="h-4 w-4" />
                        </Button>
                    </div>
                )}

                {/* Loading State */}
                {isChecking && (
                    <div className="flex flex-col items-center justify-center py-12 text-muted-foreground">
                        <Loader2 className="h-8 w-8 animate-spin mb-4" />
                        <p className="font-medium">
                            {t({ de: "Analysiere dein Buch...", en: "Analyzing your book..." })}
                        </p>
                    </div>
                )}

                {/* Results */}
                {result && !isChecking && (
                    <div className="space-y-4">
                        <p className="text-sm text-muted-foreground">
                            {result.coverage.chapters} {tr("Kapitel", "chapters")} ·{" "}
                            {result.coverage.sent.toLocaleString(intlLocale)} /{" "}
                            {result.coverage.total.toLocaleString(intlLocale)}{" "}
                            {tr("Textzeichen übermittelt", "manuscript characters sent")}
                        </p>
                        <div
                            className={cn(
                                "flex items-center gap-3 p-4 rounded-lg",
                                result.issues.length === 0
                                    ? "bg-green-500/10 text-green-700 dark:text-green-400"
                                    : errorCount > 0
                                      ? "bg-destructive/10 text-destructive"
                                      : "bg-yellow-500/10 text-yellow-700 dark:text-yellow-400",
                            )}
                        >
                            {result.issues.length === 0 ? (
                                <CheckCircle2 className="h-5 w-5" />
                            ) : (
                                <AlertTriangle className="h-5 w-5" />
                            )}
                            <div className="flex-1">
                                <p className="font-medium">{result.summary}</p>
                                {result.issues.length > 0 && (
                                    <p className="text-sm opacity-90">
                                        {errorCount > 0 && criticalLabel}
                                        {errorCount > 0 && warningCount > 0 && ", "}
                                        {warningCount > 0 && warningLabel}
                                    </p>
                                )}
                            </div>
                            <span className="text-xs opacity-70">{formatDate(result.checkedAt)}</span>
                        </div>

                        {/* Issues List */}
                        {result.issues.length > 0 && (
                            <div className="space-y-2">
                                {result.issues.map((issue) => {
                                    const config = issueTypeConfig[issue.type] || issueTypeConfig.other;
                                    const Icon = config.icon;
                                    const isExpanded = expandedIssues.has(issue.id);

                                    return (
                                        <div
                                            key={issue.id}
                                            className={cn(
                                                "border rounded-lg overflow-hidden transition-colors",
                                                issue.severity === "error"
                                                    ? "border-destructive/50"
                                                    : "border-yellow-500/50",
                                            )}
                                        >
                                            {/* Issue Header */}
                                            <button
                                                onClick={() => toggleIssue(issue.id)}
                                                className="w-full flex items-center gap-3 p-3 hover:bg-muted/50 transition-colors text-left"
                                            >
                                                <div
                                                    className={cn(
                                                        "p-1.5 rounded",
                                                        issue.severity === "error"
                                                            ? "bg-destructive/10"
                                                            : "bg-yellow-500/10",
                                                    )}
                                                >
                                                    <Icon className={cn("h-4 w-4", config.color)} />
                                                </div>
                                                <div className="flex-1 min-w-0">
                                                    <p className="font-medium truncate">{issue.title}</p>
                                                    <div className="flex items-center gap-2 text-xs text-muted-foreground">
                                                        <span
                                                            className={cn(
                                                                "px-1.5 py-0.5 rounded text-xs font-medium",
                                                                issue.severity === "error"
                                                                    ? "bg-destructive/10 text-destructive"
                                                                    : "bg-yellow-500/10 text-yellow-700 dark:text-yellow-400",
                                                            )}
                                                        >
                                                            {issue.severity === "error"
                                                                ? t({ de: "Kritisch", en: "Critical" })
                                                                : t({ de: "Warnung", en: "Warning" })}
                                                        </span>
                                                        <span>{config.label}</span>
                                                        {issue.chapters.length > 0 && (
                                                            <span>
                                                                •{" "}
                                                                {issue.chapters.length === 1
                                                                    ? t({ de: "Kapitel", en: "Chapter" })
                                                                    : t({
                                                                          de: "Kapitel",
                                                                          en: "Chapters",
                                                                      })}{" "}
                                                                {issue.chapters.join(", ")}
                                                            </span>
                                                        )}
                                                    </div>
                                                </div>
                                                {isExpanded ? (
                                                    <ChevronDown className="h-4 w-4 text-muted-foreground" />
                                                ) : (
                                                    <ChevronRight className="h-4 w-4 text-muted-foreground" />
                                                )}
                                            </button>

                                            {/* Issue Details */}
                                            {isExpanded && (
                                                <div className="px-3 pb-3 pt-0 space-y-3 border-t bg-muted/30">
                                                    <div className="pt-3">
                                                        <p className="text-sm text-muted-foreground mb-1">
                                                            {t({ de: "Beschreibung", en: "Description" })}
                                                        </p>
                                                        <p className="text-sm">{issue.description}</p>
                                                    </div>

                                                    {issue.evidence.map(({ chapter, quote }, i) => (
                                                        <blockquote className="continuity-quote" key={i}>
                                                            <small>
                                                                {tr(
                                                                    "Textstelle in Kapitel",
                                                                    "Quote from chapter",
                                                                )}{" "}
                                                                {chapter}
                                                            </small>
                                                            {quote}
                                                        </blockquote>
                                                    ))}
                                                    {issue.suggestion && (
                                                        <div>
                                                            <p className="text-sm text-muted-foreground mb-1">
                                                                {t({ de: "Vorschlag", en: "Suggestion" })}
                                                            </p>
                                                            <p className="text-sm bg-background p-2 rounded border">
                                                                {issue.suggestion}
                                                            </p>
                                                        </div>
                                                    )}

                                                    {issue.chapters.length > 0 && (
                                                        <div className="flex flex-wrap gap-2">
                                                            {issue.chapters.map((chapterNum) => (
                                                                <Button
                                                                    key={chapterNum}
                                                                    variant="outline"
                                                                    size="sm"
                                                                    onClick={() =>
                                                                        onNavigateToChapter?.(chapterNum - 1)
                                                                    }
                                                                    className="text-xs"
                                                                >
                                                                    {t({
                                                                        de: "Zu Kapitel",
                                                                        en: "Go to chapter",
                                                                    })}{" "}
                                                                    {chapterNum}
                                                                </Button>
                                                            ))}
                                                        </div>
                                                    )}
                                                </div>
                                            )}
                                        </div>
                                    );
                                })}
                            </div>
                        )}

                        {/* No Issues */}
                        {result.issues.length === 0 && (
                            <div className="flex flex-col items-center justify-center py-8 text-center">
                                <CheckCircle2 className="h-12 w-12 text-green-500 mb-4" />
                                <h3 className="font-semibold text-lg mb-1">
                                    {t({ de: "Keine weiteren Hinweise", en: "No issues found!" })}
                                </h3>
                                <p className="text-muted-foreground text-sm max-w-md">
                                    {t({
                                        de: "Die KI hat keine offensichtlichen Widersprüche oder Inkonsistenzen im geprüften Material gefunden.",
                                        en: "The AI found no obvious inconsistencies or contradictions in the reviewed material.",
                                    })}
                                </p>
                            </div>
                        )}
                    </div>
                )}
            </CardContent>
        </Card>
    );
}
