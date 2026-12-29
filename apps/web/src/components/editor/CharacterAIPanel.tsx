"use client";
import { draftHeaders } from "@/lib/draft-history";

import type { VoiceProfile } from "@/lib/ai/media";
import MediaStudio from "@/components/MediaStudio";
import { useState, useRef, useMemo } from "react";
import { Loader2, Sparkles, Check, X, UserPlus, Image as ImageIcon } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useI18n } from "@/components/locale-provider";

type Character = {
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
    voiceProfile?: VoiceProfile | null;
};

type GeneratedCharacter = {
    name: string;
    role: string;
    description: string;
    personality: string;
    backstory: string;
    appearance: string;
    motivation: string;
    arc: string;
    imageUrl?: string;
    voiceProfile?: VoiceProfile | null;
};

function ProfileFields({
    preview,
    update,
}: {
    preview: GeneratedCharacter;
    update: (key: keyof GeneratedCharacter, value: string) => void;
}) {
    const { t } = useI18n();
    const fields = [
        ["description", t({ de: "Beschreibung", en: "Description" })],
        ["appearance", t({ de: "Aussehen", en: "Appearance" })],
        ["personality", t({ de: "Persönlichkeit", en: "Personality" })],
        ["motivation", "Motivation"],
        ["backstory", t({ de: "Vorgeschichte", en: "Backstory" })],
        ["arc", t({ de: "Entwicklung", en: "Character arc" })],
    ] as const;
    return (
        <div className="grid gap-3 sm:grid-cols-2 text-sm">
            {fields.map(([key, label]) => (
                <label key={key} className="grid gap-1">
                    {label}
                    <textarea
                        rows={3}
                        value={preview[key]}
                        onChange={(e) => update(key, e.target.value)}
                        className="w-full p-3 rounded-lg border border-input bg-background resize-y"
                    />
                </label>
            ))}
        </div>
    );
}

interface CharacterAIPanelProps {
    bookId: string;
    onCharacterCreated: (character: Character) => void;
}

export default function CharacterAIPanel({
    bookId,
    onCharacterCreated,
}: CharacterAIPanelProps) {
    const { t } = useI18n();
    const [proposal, setProposal] = useState<object>({});
    const [prompt, setPrompt] = useState("");
    const [isLoading, setIsLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [preview, setPreview] = useState<GeneratedCharacter | null>(null);
    const [isSaving, setIsSaving] = useState(false);
    const [isUploading, setIsUploading] = useState(false);
    const fileInputRef = useRef<HTMLInputElement>(null);

    const roles = useMemo(() => ([
        { value: "protagonist", label: t({ de: "Protagonist", en: "Protagonist" }) },
        { value: "antagonist", label: t({ de: "Antagonist", en: "Antagonist" }) },
        { value: "supporting", label: t({ de: "Nebenrolle", en: "Supporting" }) },
        { value: "minor", label: t({ de: "Kleine Rolle", en: "Minor" }) },
    ]), [t]);

    const handleGenerate = async () => {
        if (!prompt.trim()) {
            setError(t({ de: "Bitte gib eine Beschreibung ein", en: "Please enter a description" }));
            return;
        }

        setIsLoading(true);
        setError(null);
        setPreview(null);
        setProposal({});

        try {
            const response = await fetch(`/api/books/${bookId}/characters/ai`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    action: "generate",
                    prompt,
                }),
            });

            if (!response.ok) {
                const data = await response.json();
                throw new Error(data.error || t({ de: "Fehler bei der Generierung", en: "Generation failed" }));
            }

            const data = await response.json();
            setProposal(data.character);
            setPreview(data.character);
        } catch (err) {
            setError(err instanceof Error ? err.message : t({ de: "Unbekannter Fehler", en: "Unknown error" }));
        } finally {
            setIsLoading(false);
        }
    };

    const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file || !preview) return;

        setIsUploading(true);
        try {
            const formData = new FormData();
            formData.append("file", file);
            if (
                ["image/jpeg", "image/png", "image/webp"].includes(file.type) &&
                file.size <= 12 * 1024 * 1024
            ) {
                formData.append("studio", "1");
                formData.append("bookId", bookId);
                formData.append("title", preview.name || file.name);
            }

            const response = await fetch("/api/upload", {
                method: "POST",
                body: formData,
            });

            if (!response.ok) {
                throw new Error(t({ de: "Upload fehlgeschlagen", en: "Upload failed" }));
            }

            const data = await response.json();

            setPreview({ ...preview, imageUrl: data.url });
        } catch (err) {
            setError(err instanceof Error ? err.message : t({ de: "Upload-Fehler", en: "Upload error" }));
        } finally {
            setIsUploading(false);
        }
    };

    const handleSave = async () => {
        if (!preview) return;

        setIsSaving(true);
        setError(null);

        try {
            const response = await fetch(`/api/books/${bookId}/characters`, {
                method: "POST",
                headers: draftHeaders(proposal, preview),
                body: JSON.stringify(preview),
            });

            if (!response.ok) {
                throw new Error(t({ de: "Fehler beim Speichern", en: "Failed to save" }));
            }

            const savedCharacter = await response.json();
            onCharacterCreated(savedCharacter);
            setPreview(null);
            setPrompt("");
        } catch (err) {
            setError(err instanceof Error ? err.message : t({ de: "Fehler beim Speichern", en: "Failed to save" }));
        } finally {
            setIsSaving(false);
        }
    };

    const handleCancel = () => {
        setPreview(null);
        setError(null);
    };

    const updatePreview = (field: keyof GeneratedCharacter, value: string) => {
        if (preview) {

            setPreview({ ...preview, [field]: value });
        }
    };

    return (
        <Card className="story-assistant bg-gradient-to-br from-violet-500/5 to-purple-500/5 border-violet-500/20">
            <CardHeader className="pb-3">
                <CardTitle className="flex items-center gap-2 text-lg">
                    <Sparkles className="h-5 w-5 text-violet-500" />
                    {t({ de: "KI-Charakter-Assistent", en: "AI character assistant" })}
                </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
                {!preview ? (
                    <>
                        <div className="flex gap-2">
                            <Input
                                aria-label={t({ de: "Idee für eine Figur", en: "Character idea" })}
                                value={prompt}
                                onChange={(e) => setPrompt(e.target.value)}
                                placeholder={t({
                                    de: "z.B. 'Erstelle einen mysteriösen Antagonisten' oder 'Füge eine weise Mentorin hinzu'",
                                    en: "e.g. 'Create a mysterious antagonist' or 'Add a wise mentor'",
                                })}
                                onKeyDown={(e) => e.key === "Enter" && handleGenerate()}
                                disabled={isLoading}
                            />
                            <Button
                                aria-label={t({ de: "Figur vorschlagen", en: "Suggest character" })}
                                onClick={handleGenerate}
                                disabled={isLoading || !prompt.trim()}
                            >
                                {isLoading ? (
                                    <Loader2 className="h-4 w-4 animate-spin" />
                                ) : (
                                    <UserPlus className="h-4 w-4" />
                                )}
                            </Button>
                        </div>

                        {error && (
                            <div className="p-2 rounded bg-destructive/10 text-destructive text-sm">
                                {error}
                            </div>
                        )}
                    </>
                ) : (
                    <div className="space-y-4">
                        {/* Editable Preview */}
                        <div className="p-4 rounded-lg border bg-card space-y-3">
                            <MediaStudio
                                bookId={bookId}
                                label={t({ de: "Porträt & Stimme", en: "Portrait & voice" })}
                                context={() => ({
                                    area: "character",
                                    title: preview.name,
                                    text: preview.description,
                                    description: [
                                        preview.appearance,
                                        preview.description,
                                        preview.backstory,
                                        preview.personality,
                                    ]
                                        .filter(Boolean)
                                        .join("\n"),
                                    voiceProfile: preview.voiceProfile,
                                    setVoiceProfile: (profile) => {
                                        setPreview({ ...preview, voiceProfile: profile });
                                    },
                                    delivery: preview.personality,
                                    apply: (url, origin) => {
                                        setProposal((prev) => ({
                                            ...prev,
                                            imageUrl: origin === "ai" ? url : undefined,
                                        }));
                                        setPreview({ ...preview, imageUrl: url });
                                        return true;
                                    },
                                })}
                            />
                            {/* Image Upload */}
                            <div className="flex items-start gap-4">
                                <div
                                    className="relative h-20 w-20 rounded-full bg-gradient-to-br from-chart-1 to-chart-3 flex items-center justify-center cursor-pointer hover:opacity-80 transition-opacity overflow-hidden"
                                    onClick={() => fileInputRef.current?.click()}
                                >
                                    {preview.imageUrl ? (
                                        <img
                                            src={preview.imageUrl}
                                            alt={preview.name}
                                            className="h-full w-full object-cover"
                                        />
                                    ) : isUploading ? (
                                        <Loader2 className="h-6 w-6 text-white animate-spin" />
                                    ) : (
                                        <div className="text-center">
                                            <ImageIcon className="h-6 w-6 text-white mx-auto" />
                                            <span className="text-[10px] text-white/80">
                                                {t({ de: "Foto", en: "Photo" })}
                                            </span>
                                        </div>
                                    )}
                                    <input
                                        ref={fileInputRef}
                                        type="file"
                                        accept="image/*"
                                        className="hidden"
                                        onChange={handleImageUpload}
                                    />
                                </div>

                                <div className="flex-1 space-y-2">
                                    <div>
                                        <label className="text-xs text-muted-foreground">
                                            {t({ de: "Name", en: "Name" })}
                                        </label>
                                        <Input
                                            value={preview.name}
                                            onChange={(e) => updatePreview("name", e.target.value)}
                                            className="h-8"
                                        />
                                    </div>
                                    <div>
                                        <label className="text-xs text-muted-foreground">
                                            {t({ de: "Rolle", en: "Role" })}
                                        </label>
                                        <select
                                            value={preview.role}
                                            onChange={(e) => updatePreview("role", e.target.value)}
                                            className="w-full h-8 px-2 rounded-md border border-input bg-background text-sm"
                                        >
                                            {roles.map((roleOption) => (
                                                <option key={roleOption.value} value={roleOption.value}>
                                                    {roleOption.label}
                                                </option>
                                            ))}
                                        </select>
                                    </div>
                                </div>
                            </div>

                            {/* Other editable fields */}
                            <ProfileFields preview={preview} update={updatePreview} />
                        </div>

                        {error && (
                            <div className="p-2 rounded bg-destructive/10 text-destructive text-sm">
                                {error}
                            </div>
                        )}

                        <div className="flex gap-2">
                            <Button
                                variant="outline"
                                onClick={handleCancel}
                                disabled={isSaving}
                                className="flex-1"
                            >
                                <X className="h-4 w-4 mr-2" />
                                {t({ de: "Verwerfen", en: "Discard" })}
                            </Button>
                            <Button onClick={handleSave} disabled={isSaving} className="flex-1">
                                {isSaving ? (
                                    <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                                ) : (
                                    <Check className="h-4 w-4 mr-2" />
                                )}
                                {t({ de: "Speichern", en: "Save" })}
                            </Button>
                        </div>
                    </div>
                )}
            </CardContent>
        </Card>
    );
}
