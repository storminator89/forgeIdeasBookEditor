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
import { Globe, MapPin, Box, Lightbulb, Users, Zap, Cpu } from "lucide-react";
import { cn } from "@/lib/utils";
import { useI18n } from "@/components/locale-provider";

type WorldElement = {
    id: string;
    name: string;
    type: string;
    description: string | null;
    imageUrl: string | null;
};

type WorldElementInput = Omit<WorldElement, "id">;

interface WorldElementFormProps {
    initialDescription?: string;
    bookId: string;
    worldElement?: WorldElement;
    onSave?: (worldElement: WorldElement) => void;
    onCancel?: () => void;
}

export default function WorldElementForm({
    initialDescription,
    bookId,
    worldElement,
    onSave,
    onCancel,
}: WorldElementFormProps) {
    const { t } = useI18n();
    const [proposal, setProposal] = useState<object>(
        initialDescription ? { description: initialDescription } : {},
    );
    const isEditing = !!worldElement;

    const worldTypes = useMemo(
        () => [
            {
                value: "location",
                label: t({ de: "Ort", en: "Location" }),
                icon: MapPin,
            },
            {
                value: "item",
                label: t({ de: "Gegenstand", en: "Item" }),
                icon: Box,
            },
            {
                value: "concept",
                label: t({ de: "Konzept", en: "Concept" }),
                icon: Lightbulb,
            },
            {
                value: "organization",
                label: t({ de: "Gruppe", en: "Group" }),
                icon: Users,
            },
            {
                value: "magic_system",
                label: t({ de: "Magie", en: "Magic" }),
                icon: Zap,
            },
            {
                value: "technology",
                label: t({ de: "Tech", en: "Technology" }),
                icon: Cpu,
            },
        ],
        [t],
    );

    const [name, setName] = useState(worldElement?.name || "");
    const [type, setType] = useState(worldElement?.type || "location");
    const [description, setDescription] = useState(worldElement?.description || initialDescription || "");
    const [imageUrl, setImageUrl] = useState(worldElement?.imageUrl || "");
    const [isSaving, setIsSaving] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const typeLabel = worldTypes.find((worldType) => worldType.value === type)?.label || type;

    // Filtered types for selection to ensure icon lookup works
    const SelectedIcon = worldTypes.find((t) => t.value === type)?.icon || Globe;

    const handleSave = async () => {
        if (!name.trim()) {
            setError(t({ de: "Name ist erforderlich", en: "Name is required" }));
            return;
        }

        setIsSaving(true);
        setError(null);

        try {
            const body: WorldElementInput = {
                name: name.trim(),
                type,
                description: description || null,
                imageUrl: imageUrl || null,
            };

            const url = isEditing
                ? `/api/books/${bookId}/world/${worldElement.id}`
                : `/api/books/${bookId}/world`;

            const response = await fetch(url, {
                method: isEditing ? "PATCH" : "POST",
                headers: draftHeaders(proposal, body),
                body: JSON.stringify(body),
            });

            if (!response.ok) {
                throw new Error(t({ de: "Fehler beim Speichern", en: "Failed to save" }));
            }

            const savedWorldElement = await response.json();
            onSave?.(savedWorldElement);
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
                                <DialogTitle className="flex items-center gap-2">
                                    {isEditing
                                        ? t({
                                              de: "Element bearbeiten",
                                              en: "Edit element",
                                          })
                                        : t({
                                              de: "Neues Weltelement",
                                              en: "New world element",
                                          })}
                                </DialogTitle>
                            </div>
                            <Button
                                variant="ghost"
                                size="icon"
                                onClick={onCancel}
                                className="rounded-full hover:bg-white/10"
                            >
                                <X className="h-4 w-4" />
                            </Button>
                        </div>
                    </CardHeader>
                    <CardContent className="space-y-6">
                        <MediaStudio
                            bookId={bookId}
                            context={() => ({
                                area: "world",
                                source: worldElement?.id,
                                title: name,
                                text: description || name,
                                description: [typeLabel, description].filter(Boolean).join("\n"),
                                apply: (url, origin) => {
                                    setProposal((prev) => ({
                                        ...prev,
                                        imageUrl: origin === "ai" ? url : undefined,
                                    }));
                                    setImageUrl(url);
                                    return true;
                                },
                            })}
                        />
                        {imageUrl && (
                            <div>
                                <img className="media-preview-world" alt={name} src={imageUrl} />
                                <Button variant="ghost" type="button" onClick={() => setImageUrl("")}>
                                    {t({ de: "Bild entfernen", en: "Remove image" })}
                                </Button>
                            </div>
                        )}
                        <RefineDraft
                            bookId={bookId}
                            kind="worldElement"
                            id={worldElement?.id}
                            current={{ name, type, description }}
                            apply={(patch) => {
                                setProposal((prev) => ({ ...prev, ...patch }));
                                if (patch.name !== undefined) setName(patch.name);
                                if (patch.type !== undefined) setType(patch.type);
                                if (patch.description !== undefined) setDescription(patch.description);
                            }}
                        />
                        <div className="space-y-4">
                            {/* Type Selection */}
                            <div className="grid grid-cols-3 gap-2">
                                {worldTypes.map((worldType) => {
                                    const Icon = worldType.icon;
                                    const isSelected = type === worldType.value;
                                    return (
                                        <div
                                            key={worldType.value}
                                            onClick={() => setType(worldType.value)}
                                            className={cn(
                                                "cursor-pointer rounded-lg border p-3 flex flex-col items-center justify-center gap-2 transition-all duration-200",
                                                isSelected
                                                    ? "bg-primary/10 border-primary text-primary shadow-sm"
                                                    : "bg-background hover:bg-secondary/50 border-border text-muted-foreground hover:text-foreground",
                                            )}
                                        >
                                            <Icon className="h-5 w-5" />
                                            <span className="text-xs font-medium">{worldType.label}</span>
                                        </div>
                                    );
                                })}
                            </div>

                            {/* Name */}
                            <div className="space-y-2">
                                <label className="text-sm font-medium">{t({ de: "Name", en: "Name" })}</label>
                                <div className="relative">
                                    <SelectedIcon className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                                    <Input
                                        value={name}
                                        onChange={(e) => setName(e.target.value)}
                                        placeholder={t({
                                            de: "Name des Elements",
                                            en: "Element name",
                                        })}
                                        className="pl-9"
                                    />
                                </div>
                            </div>

                            {/* Description */}
                            <div className="space-y-2">
                                <label className="text-sm font-medium">
                                    {t({
                                        de: "Beschreibung",
                                        en: "Description",
                                    })}
                                </label>
                                <textarea
                                    value={description}
                                    onChange={(e) => setDescription(e.target.value)}
                                    placeholder={t({
                                        de: "Detaillierte Beschreibung...",
                                        en: "Detailed description...",
                                    })}
                                    className="w-full min-h-[150px] px-3 py-2 rounded-md border border-input bg-background text-sm resize-none focus:outline-none focus:ring-2 focus:ring-ring"
                                />
                            </div>

                            {error && (
                                <div className="p-3 rounded-md bg-destructive/10 text-destructive text-sm flex items-center gap-2">
                                    <X className="h-4 w-4" />
                                    {error}
                                </div>
                            )}
                        </div>

                        {/* Actions */}
                        <div className="flex justify-end gap-3 pt-4 border-t border-border/50">
                            <Button
                                variant="ghost"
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
                                {t({ de: "Speichern", en: "Save" })}
                            </Button>
                        </div>
                    </CardContent>
                </Card>
            </DialogContent>
        </Dialog>
    );
}
