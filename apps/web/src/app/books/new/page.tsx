"use client";
import ManuscriptImport from "@/components/ManuscriptImport";
import { draftHeaders } from "@/lib/draft-history";

import { useProviderUpdates } from "@/components/use-provider-updates";
import AISetup from "@/components/AISetup";
import IdeaStarter from "@/components/IdeaStarter";
import MediaStudio from "@/components/MediaStudio";
import Muse from "@/components/Muse";

import { useState, useEffect, useRef } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
    ArrowLeft,
    Loader2,
    Sparkles,
    PenTool,
    Upload,
    ArrowUpRight,
    Check,
} from "lucide-react";
import Link from "next/link";
import type { Route } from "next";

import { toast } from "sonner";
import { genres } from "@/lib/library";
import { BookCover } from "@/components/book-cover";
import { Button } from "@/components/ui/button";
import {
    Card,
    CardContent,
    CardHeader,
    CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import StoryWizard from "@/components/wizard/StoryWizard";
import { useI18n } from "@/components/locale-provider";

type CreationMode = "select" | "manual" | "wizard" | "import";

export default function NewBookPage() {
    const { t } = useI18n();
    const router = useRouter();
    const params = useSearchParams();
    const template = genres.find((_, index) => String(index) === params.get("template"));
    const [revision, setRevision] = useState(0);
    const [proposal, setProposal] = useState<object>({});
    const assets = useRef(new Set<string>());
    const [idea, setIdea] = useState("");
    const [mode, setMode] = useState<CreationMode>(
        template ? "manual" : params.get("mode") === "import" ? "import" : "select",
    );
    const [isLoading, setIsLoading] = useState(false);
    const [hasApiKey, setHasApiKey] = useState(false);
    const [aiModel, setAiModel] = useState<string>("");
    useProviderUpdates<{ hasApiKey: boolean; model: string }>(undefined, (settings) => {
        setHasApiKey(settings.hasApiKey);
        setAiModel(settings.model);
    });
    const [loadingSettings, setLoadingSettings] = useState(true);
    const [formData, setFormData] = useState({
        title: "",
        description: "",
        coverUrl: "",
        genre: template ? t(template) : "",
        targetAudience: "",
        writingStyle: "",
    });

    // Check if global AI settings are configured
    useEffect(() => {
        async function checkAISettings() {
            try {
                const response = await fetch("/api/settings");
                if (response.ok) {
                    const settings = await response.json();
                    setHasApiKey(!!settings.hasApiKey);
                    setAiModel(settings.model || "");
                    if (settings.hasApiKey && params.get("mode") === "idea") {
                        const pending = sessionStorage.getItem("forge-wizard-idea");
                        if (pending) {
                            setIdea(pending);
                            setMode("wizard");
                            sessionStorage.removeItem("forge-wizard-idea");
                        }
                    }
                }
            } catch (error) {
                console.error("Error loading global settings:", error);
            } finally {
                setLoadingSettings(false);
            }
        }
        checkAISettings();
    }, [revision]);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!formData.title.trim()) return;

        setIsLoading(true);
        try {
            const response = await fetch("/api/books", {
                method: "POST",
                headers: draftHeaders(proposal, formData),
                body: JSON.stringify({ ...formData, assetIds: [...assets.current] }),
            });

            if (!response.ok) throw new Error("Failed to create book");

            const book = await response.json();
            router.push(`/books/${book.id}` as Route);
        } catch (error) {
            console.error("Error creating book:", error);
            toast.error(
                t({
                    de: "Das Buch konnte nicht erstellt werden. Bitte versuche es erneut.",
                    en: "Could not create your book. Please try again.",
                }),
            );
            setIsLoading(false);
        }
    };

    // Mode selection screen
    if (mode === "select") {
        return (
            <main className="creation-page">
                <Link href="/books" className="creation-back">
                    <ArrowLeft size={15} />
                    {t({ de: "Zur Bibliothek", en: "Back to library" })}
                </Link>
                <div className="creation-intro">
                    <Muse
                        area="library"
                        onIdea={(answer) => {
                            setIdea(answer);
                            setHasApiKey(true);
                            setMode("wizard");
                        }}
                    />
                    <h1>{t({ de: "Neues Buch", en: "New book" })}</h1>
                    <p>{t({ de: "Wie möchtest du anfangen?", en: "How would you like to start?" })}</p>
                </div>
                <div className="creation-options">
                    <button
                        type="button"
                        className="creation-option creation-manual"
                        data-edition="0"
                        onClick={() => setMode("manual")}
                    >
                        <span className="creation-option-icon">
                            <PenTool size={28} />
                        </span>
                        <h2>
                            {t({
                                de: "Leeres Buch",
                                en: "Blank book",
                            })}
                        </h2>

                        <span className="creation-description">
                            {t({
                                de: "Vergib einen Titel und beginne mit deinem ersten Kapitel.",
                                en: "Choose a title and start writing your first chapter.",
                            })}
                        </span>
                        <span className="creation-option-footer">
                            <span className="creation-option-action">
                                {t({ de: "Buch anlegen", en: "Create book" })}
                                <ArrowUpRight size={17} />
                            </span>
                        </span>
                    </button>
                    <section className="creation-option creation-ai" data-edition="2">
                        <span className="creation-option-icon">
                            <Sparkles size={28} />
                        </span>
                        <h2>
                            {t({
                                de: "KI-Story-Wizard",
                                en: "AI story wizard",
                            })}
                        </h2>

                        <p>
                            {t({
                                de: "Entwickle Figuren, Welt und Handlung aus deiner Idee.",
                                en: "Build characters, a world and a plot from your idea.",
                            })}
                        </p>
                        <div className="creation-option-footer">
                            {loadingSettings ? (
                                <span className="flex items-center gap-2 text-xs">
                                    <Loader2 size={15} className="animate-spin" />
                                    {t({
                                        de: "KI-Verbindung prüfen …",
                                        en: "Checking AI connection …",
                                    })}
                                </span>
                            ) : hasApiKey ? (
                                <>
                                    <span className="creation-ready">
                                        <Check size={13} />
                                        {aiModel}
                                    </span>
                                    <Button onClick={() => setMode("wizard")} className="w-full">
                                        {t({
                                            de: "Mit KI entwickeln",
                                            en: "Create with AI",
                                        })}
                                        <ArrowUpRight size={16} />
                                    </Button>
                                </>
                            ) : (
                                <>
                                    <AISetup onClose={() => setRevision((n) => n + 1)} />
                                </>
                            )}
                        </div>
                    </section>
                    <button
                        type="button"
                        className="creation-option creation-import"
                        data-edition="1"
                        onClick={() => setMode("import")}
                    >
                        <span className="creation-option-icon">
                            <Upload size={28} />
                        </span>
                        <h2>
                            {t({
                                de: "Manuskript",
                                en: "Manuscript",
                            })}
                        </h2>

                        <span className="creation-description">
                            {t({
                                de: "Öffne ein Forge-Projekt oder ein Manuskript aus DOCX, TXT oder Markdown.",
                                en: "Open a Forge project or an existing DOCX, TXT or Markdown manuscript.",
                            })}
                        </span>
                        <span className="creation-option-footer">
                            <span className="creation-option-action">
                                {t({ de: "Importieren", en: "Import" })}
                                <ArrowUpRight size={17} />
                            </span>
                        </span>
                    </button>
                </div>
            </main>
        );
    }

    // AI Wizard mode
    if (mode === "wizard" && hasApiKey) {
        return <StoryWizard initialIdea={idea} model={aiModel} onCancel={() => setMode("select")} />;
    }

    if (mode === "import") return <ManuscriptImport back={() => setMode("select")} />;

    // Manual creation mode
    return (
        <div className="creation-form-page creation-manual-form">
            <button
                onClick={() => setMode("select")}
                className="inline-flex items-center gap-2 text-muted-foreground hover:text-foreground mb-6 transition-colors"
            >
                <ArrowLeft className="h-4 w-4" />
                {t({ de: "Zurück zur Auswahl", en: "Back to selection" })}
            </button>

            <div className="creation-preview">
                <BookCover
                    title={formData.title.trim() || t({ de: "Dein Titel", en: "Your title" })}
                    genre={formData.genre}
                    coverUrl={formData.coverUrl || null}
                    decorative
                />
                <MediaStudio
                    label={t({ de: "Cover & Ton", en: "Cover & voice" })}
                    context={() => ({
                        area: "cover",
                        title: formData.title,
                        text: formData.description || formData.title,
                        description: [formData.genre, formData.description, formData.writingStyle]
                            .filter(Boolean)
                            .join("\n"),
                        onCreated: (asset) => assets.current.add(asset.id),
                        apply: (url, origin) => {
                            setProposal((prev) => ({ ...prev, coverUrl: origin === "ai" ? url : undefined }));
                            setFormData((prev) => ({ ...prev, coverUrl: url }));
                            return true;
                        },
                    })}
                />
                <p>
                    {t({
                        de: "Du kannst das Cover später im Buch ändern.",
                        en: "You can change the cover later in the book.",
                    })}
                </p>
            </div>
            <Card>
                <CardHeader>
                    <div className="manual-header">
                        <CardTitle className="text-2xl">
                            {t({
                                de: "Neues Buch erstellen",
                                en: "Create a new book",
                            })}
                        </CardTitle>
                        <Muse
                            area="library"
                            initialPrompt={() =>
                                t({
                                    de: "Entwickle daraus einen prägnanten Klappentext: ",
                                    en: "Develop this into a compelling blurb: ",
                                }) +
                                [formData.title, formData.genre, formData.description]
                                    .filter(Boolean)
                                    .join(" · ")
                            }
                            onDescription={(answer) => {
                                setProposal((prev) => ({ ...prev, description: answer }));
                                setFormData((prev) => ({
                                    ...prev,
                                    description: [prev.description, answer].filter(Boolean).join("\n\n"),
                                }));
                            }}
                        />
                    </div>
                </CardHeader>
                <CardContent>
                    <form onSubmit={handleSubmit} className="space-y-6">
                        <div className="space-y-2">
                            <Label htmlFor="title">{t({ de: "Titel *", en: "Title *" })}</Label>
                            <Input
                                id="title"
                                placeholder={t({
                                    de: "Der Titel deines Buches",
                                    en: "Your book's title",
                                })}
                                value={formData.title}
                                onChange={(e) =>
                                    setFormData({
                                        ...formData,
                                        title: e.target.value,
                                    })
                                }
                                required
                            />
                        </div>

                        <div className="space-y-2">
                            <Label htmlFor="description">
                                {t({ de: "Beschreibung", en: "Description" })}
                            </Label>
                            <textarea
                                id="description"
                                placeholder={t({
                                    de: "Worum geht es in deinem Buch?",
                                    en: "What is your book about?",
                                })}
                                value={formData.description}
                                onChange={(e) =>
                                    setFormData({
                                        ...formData,
                                        description: e.target.value,
                                    })
                                }
                                className="w-full min-h-24 px-3 py-2 rounded-md border border-input bg-background text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
                            />
                        </div>

                        <IdeaStarter
                            genre={formData.genre}
                            onUse={(text) =>
                                setFormData((prev) => ({
                                    ...prev,
                                    description: [prev.description, text].filter(Boolean).join("\n\n"),
                                }))
                            }
                        />
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            <div className="space-y-2">
                                <Label htmlFor="genre">{t({ de: "Genre", en: "Genre" })}</Label>
                                <Input
                                    id="genre"
                                    placeholder={t({
                                        de: "z.B. Fantasy, Krimi, Roman",
                                        en: "e.g. Fantasy, Mystery, Novel",
                                    })}
                                    value={formData.genre}
                                    onChange={(e) =>
                                        setFormData({
                                            ...formData,
                                            genre: e.target.value,
                                        })
                                    }
                                />
                            </div>

                            <div className="space-y-2">
                                <Label htmlFor="targetAudience">
                                    {t({
                                        de: "Zielgruppe",
                                        en: "Target audience",
                                    })}
                                </Label>
                                <Input
                                    id="targetAudience"
                                    placeholder={t({
                                        de: "z.B. Jugendliche, Erwachsene",
                                        en: "e.g. Teens, adults",
                                    })}
                                    value={formData.targetAudience}
                                    onChange={(e) =>
                                        setFormData({
                                            ...formData,
                                            targetAudience: e.target.value,
                                        })
                                    }
                                />
                            </div>
                        </div>

                        <div className="space-y-2">
                            <Label htmlFor="writingStyle">
                                {t({ de: "Schreibstil", en: "Writing style" })}
                            </Label>
                            <Input
                                id="writingStyle"
                                placeholder={t({
                                    de: "z.B. Humorvoll, Spannend, Poetisch",
                                    en: "e.g. Humorous, Suspenseful, Poetic",
                                })}
                                value={formData.writingStyle}
                                onChange={(e) =>
                                    setFormData({
                                        ...formData,
                                        writingStyle: e.target.value,
                                    })
                                }
                            />
                        </div>

                        <div className="flex justify-end gap-4 pt-4">
                            <Button type="button" variant="outline" onClick={() => setMode("select")}>
                                {t({ de: "Abbrechen", en: "Cancel" })}
                            </Button>
                            <Button type="submit" disabled={isLoading || !formData.title.trim()}>
                                {isLoading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                                {t({ de: "Buch erstellen", en: "Create book" })}
                            </Button>
                        </div>
                    </form>
                </CardContent>
            </Card>
        </div>
    );
}
