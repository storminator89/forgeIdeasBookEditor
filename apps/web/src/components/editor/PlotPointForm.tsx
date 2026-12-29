"use client";
import { draftHeaders } from "@/lib/draft-history";
import RefineDraft from "./RefineDraft";
import MediaStudio from "@/components/MediaStudio";

import { useState, useMemo } from "react";
import { Loader2, Save, X } from "lucide-react";

import {
    Dialog,
    DialogContent,
    DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
    Card,
    CardContent,
    CardHeader,
} from "@/components/ui/card";
import { useI18n } from "@/components/locale-provider";

type PlotPoint = {
    id: string;
    title: string;
    description: string | null;
    type: string;
    orderIndex: number;
};

type PlotPointInput = Omit<PlotPoint, "id" | "orderIndex">;

interface PlotPointFormProps {
    initialDescription?: string;
    bookId: string;
    plotPoint?: PlotPoint;
    onSave?: (plotPoint: PlotPoint) => void;
    onCancel?: () => void;
}

export default function PlotPointForm({ initialDescription, bookId, plotPoint, onSave, onCancel }: PlotPointFormProps) {
    const { t } = useI18n();
    const [proposal, setProposal] = useState<object>(
        initialDescription ? { description: initialDescription } : {},
    );
    const isEditing = !!plotPoint;

    const plotTypes = useMemo(
        () => [
            {
                value: "hook",
                label: t({ de: "Hook / Einstieg", en: "Hook / opening" }),
            },
            {
                value: "rising_action",
                label: t({ de: "Steigende Handlung", en: "Rising action" }),
            },
            { value: "climax", label: t({ de: "Höhepunkt", en: "Climax" }) },
            {
                value: "falling_action",
                label: t({ de: "Fallende Handlung", en: "Falling action" }),
            },
            {
                value: "resolution",
                label: t({ de: "Auflösung", en: "Resolution" }),
            },
            {
                value: "subplot",
                label: t({ de: "Nebenhandlung", en: "Subplot" }),
            },
            { value: "event", label: t({ de: "Ereignis", en: "Event" }) },
        ],
        [t],
    );

    const [title, setTitle] = useState(plotPoint?.title || "");
    const [description, setDescription] = useState(plotPoint?.description || initialDescription || "");
    const [type, setType] = useState(plotPoint?.type || "event");
    const [isSaving, setIsSaving] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const handleSave = async () => {
        if (!title.trim()) {
            setError(t({ de: "Titel ist erforderlich", en: "Title is required" }));
            return;
        }

        setIsSaving(true);
        setError(null);

        try {
            const body: PlotPointInput = {
                title: title.trim(),
                description: description || null,
                type,
            };

            const url = isEditing ? `/api/books/${bookId}/plot/${plotPoint.id}` : `/api/books/${bookId}/plot`;

            const response = await fetch(url, {
                method: isEditing ? "PATCH" : "POST",
                headers: draftHeaders(proposal, body),
                body: JSON.stringify(body),
            });

            if (!response.ok) {
                throw new Error(t({ de: "Fehler beim Speichern", en: "Failed to save" }));
            }

            const savedPlotPoint = await response.json();
            onSave?.(savedPlotPoint);
        } catch (err) {
            setError(
                err instanceof Error ? err.message : t({ de: "Unbekannter Fehler", en: "Unknown error" }),
            );
        } finally {
            setIsSaving(false);
        }
    };

    return (
        <Dialog
            open
            onOpenChange={(open) => {
                if (!open && !isSaving) onCancel?.();
            }}
        >
            <DialogContent
                showCloseButton={false}
                className="sm:max-w-lg p-0 gap-0 bg-card"
                aria-describedby={undefined}
            >
                <Card className="w-full ring-0">
                    <CardHeader>
                        <div className="flex items-center justify-between">
                            <div>
                                <DialogTitle>
                                    {isEditing
                                        ? t({
                                              de: "Handlungspunkt bearbeiten",
                                              en: "Edit plot point",
                                          })
                                        : t({
                                              de: "Neuer Handlungspunkt",
                                              en: "New plot point",
                                          })}
                                </DialogTitle>
                            </div>
                            <Button
                                variant="ghost"
                                size="sm"
                                onClick={onCancel}
                                disabled={isSaving}
                                aria-label={t({ de: "Schließen", en: "Close" })}
                            >
                                <X className="h-4 w-4" />
                            </Button>
                        </div>
                    </CardHeader>
                    <CardContent className="space-y-4">
                        <MediaStudio
                            bookId={bookId}
                            context={() => ({
                                area: "plot",
                                source: plotPoint?.id,
                                title,
                                text: description || title,
                                description: [plotTypes.find((p) => p.value === type)?.label, description]
                                    .filter(Boolean)
                                    .join("\n"),
                            })}
                        />
                        <RefineDraft
                            bookId={bookId}
                            kind="plotPoint"
                            id={plotPoint?.id}
                            current={{ title, description, type }}
                            apply={(patch) => {
                                setProposal((prev) => ({ ...prev, ...patch }));
                                if (patch.title !== undefined) setTitle(patch.title);
                                if (patch.description !== undefined) setDescription(patch.description);
                                if (patch.type !== undefined) setType(patch.type);
                            }}
                        />
                        {/* Title */}
                        <div className="space-y-2">
                            <label className="text-sm font-medium">
                                {t({ de: "Titel *", en: "Title *" })}
                            </label>
                            <Input
                                value={title}
                                onChange={(e) => setTitle(e.target.value)}
                                placeholder={t({
                                    de: "z.B. Der Held verlässt sein Dorf",
                                    en: "e.g. The hero leaves their village",
                                })}
                            />
                        </div>

                        {/* Type */}
                        <div className="space-y-2">
                            <label className="text-sm font-medium">{t({ de: "Typ", en: "Type" })}</label>
                            <select
                                aria-label={t({ de: "Typ", en: "Type" })}
                                value={type}
                                onChange={(e) => setType(e.target.value)}
                                className="w-full h-10 px-3 rounded-md border border-input bg-background text-sm"
                            >
                                {plotTypes.map((plotType) => (
                                    <option key={plotType.value} value={plotType.value}>
                                        {plotType.label}
                                    </option>
                                ))}
                            </select>
                        </div>

                        {/* Description */}
                        <div className="space-y-2">
                            <label className="text-sm font-medium">
                                {t({ de: "Beschreibung", en: "Description" })}
                            </label>
                            <textarea
                                value={description}
                                onChange={(e) => setDescription(e.target.value)}
                                placeholder={t({
                                    de: "Was passiert in diesem Handlungspunkt? Welche Charaktere sind beteiligt?",
                                    en: "What happens at this plot point? Which characters are involved?",
                                })}
                                className="w-full min-h-[120px] px-3 py-2 rounded-md border border-input bg-background text-sm resize-none focus:outline-none focus:ring-2 focus:ring-ring"
                            />
                        </div>

                        {/* Error */}
                        {error && (
                            <div className="p-3 rounded-md bg-destructive/10 text-destructive text-sm">
                                {error}
                            </div>
                        )}

                        {/* Actions */}
                        <div className="flex justify-end gap-2 pt-4">
                            <Button
                                variant="outline"
                                onClick={onCancel}
                                disabled={isSaving}
                                aria-label={t({ de: "Schließen", en: "Close" })}
                            >
                                {t({ de: "Abbrechen", en: "Cancel" })}
                            </Button>
                            <Button onClick={handleSave} disabled={isSaving}>
                                {isSaving ? (
                                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                                ) : (
                                    <Save className="mr-2 h-4 w-4" />
                                )}
                                {isEditing
                                    ? t({ de: "Speichern", en: "Save" })
                                    : t({ de: "Erstellen", en: "Create" })}
                            </Button>
                        </div>
                    </CardContent>
                </Card>
            </DialogContent>
        </Dialog>
    );
}
