"use client";

import SectionHeading from "./SectionHeading";

import { useState, useMemo } from "react";
import {
    Globe,
    MapPin,
    Box,
    Lightbulb,
    Users,
    Zap,
    Cpu,
    Plus,
    Search,
    Trash2,
    GitBranch,
    Edit2,
    MoreVertical,
} from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import { useI18n } from "@/components/locale-provider";

// Types (should ideally be shared)
type WorldElement = {
    id: string;
    name: string;
    type: string;
    description: string | null;
    imageUrl: string | null;
};

type WorldTabProps = {
    worldElements: WorldElement[];
    onEdit: (element: WorldElement) => void;
    onHistory: (target: {item: { file: string; label: string }}) => void;
    onDelete: (id: string) => void;
    onCreate: () => void;
};

export default function WorldTab({
    worldElements,
    onEdit,
    onHistory,
    onDelete,
    onCreate,
}: WorldTabProps) {
    const { t } = useI18n();
    const [searchQuery, setSearchQuery] = useState("");
    const [activeFilter, setActiveFilter] = useState("all");

    const worldTypes = useMemo(
        () => [
            { value: "all", label: t({ de: "Alle", en: "All" }), icon: Globe },
            {
                value: "location",
                label: t({ de: "Orte", en: "Locations" }),
                icon: MapPin,
            },
            {
                value: "item",
                label: t({ de: "Gegenstände", en: "Items" }),
                icon: Box,
            },
            {
                value: "concept",
                label: t({ de: "Konzepte", en: "Concepts" }),
                icon: Lightbulb,
            },
            {
                value: "organization",
                label: t({ de: "Gruppen", en: "Groups" }),
                icon: Users,
            },
            {
                value: "magic_system",
                label: t({ de: "Magie", en: "Magic" }),
                icon: Zap,
            },
            {
                value: "technology",
                label: t({ de: "Technik", en: "Technology" }),
                icon: Cpu,
            },
        ],
        [t],
    );

    const filteredElements = worldElements.filter((element) => {
        const matchesSearch =
            element.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
            (element.description
                ?.toLowerCase()
                .includes(searchQuery.toLowerCase()) ??
                false);
        const matchesFilter =
            activeFilter === "all" || element.type === activeFilter;
        return matchesSearch && matchesFilter;
    });

    const getTypeIcon = (type: string) => {
        const found = worldTypes.find((worldType) => worldType.value === type);
        return found ? found.icon : Globe;
    };

    const getTypeLabel = (type: string) => {
        const found = worldTypes.find((worldType) => worldType.value === type);
        return found ? found.label : type;
    };
    return (
        <div className="space-y-6 animate-in fade-in duration-500">
            {/* Header / Stats */}
            <SectionHeading
                edition={0}
                title={t({ de: "Erzählwelt", en: "Story world" })}
                subtitle={t({
                    de: "Orte, Objekte und die Regeln deiner Welt",
                    en: "Locations, objects and the rules of your world",
                })}
            >
                <Button onClick={onCreate}>
                    <Plus size={16} />
                    {t({ de: "Neues Element", en: "New element" })}
                </Button>
            </SectionHeading>
            {/* Controls */}
            <div className="flex flex-col md:flex-row gap-4 items-start md:items-center justify-between sticky top-0 z-20 bg-background/95 backdrop-blur py-2.5">
                <div className="flex items-center gap-2 overflow-x-auto pb-2 md:pb-0 w-full md:w-auto no-scrollbar">
                    {worldTypes.map((worldType) => {
                        const Icon = worldType.icon;
                        const isActive = activeFilter === worldType.value;
                        return (
                            <button
                                key={worldType.value}
                                onClick={() => setActiveFilter(worldType.value)}
                                className={cn(
                                    "flex items-center gap-2 px-3.5 py-1.5 rounded-full text-xs font-sans font-semibold tracking-wide transition-all whitespace-nowrap cursor-pointer",
                                    isActive
                                        ? "bg-primary text-primary-foreground shadow-md"
                                        : "bg-secondary/65 text-muted-foreground hover:bg-secondary hover:text-foreground border border-border/20",
                                )}
                            >
                                <Icon className="h-3.5 w-3.5" />
                                {worldType.label}
                            </button>
                        );
                    })}
                </div>

                <div className="relative w-full md:w-64">
                    <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
                    <Input
                        placeholder={t({ de: "Suche...", en: "Search..." })}
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        className="pl-9 h-9.5 bg-secondary/35 border-border/40 focus:border-primary/50 focus:bg-background/90 rounded-xl text-xs font-sans shadow-inner"
                    />
                </div>
            </div>

            {/* Grid */}
            <AnimatePresence initial={false} mode="popLayout">
                {filteredElements.length === 0 ? (
                    <motion.div
                        initial={{ opacity: 0, scale: 0.95 }}
                        animate={{ opacity: 1, scale: 1 }}
                        exit={{ opacity: 0, scale: 0.95 }}
                        className="flex flex-col items-center justify-center py-16 text-center"
                    >
                        <div className="bg-secondary/50 p-6 rounded-full border border-border/30 mb-4 shadow-inner">
                            <Globe className="h-8 w-8 text-muted-foreground/40" />
                        </div>
                        <h3 className="text-base font-sans font-black text-foreground">
                            {t({
                                de: "Keine Elemente gefunden",
                                en: "No elements found",
                            })}
                        </h3>

                        {activeFilter !== "all" || searchQuery ? (
                            <Button
                                variant="outline"
                                className="rounded-xl h-10 text-xs font-sans uppercase tracking-wider border-border/50"
                                onClick={() => {
                                    setActiveFilter("all");
                                    setSearchQuery("");
                                }}
                            >
                                {t({
                                    de: "Filter zurücksetzen",
                                    en: "Reset filters",
                                })}
                            </Button>
                        ) : (
                            <Button
                                className="rounded-xl h-10 text-xs font-sans uppercase tracking-wider bg-primary"
                                onClick={onCreate}
                            >
                                {t({
                                    de: "Erstes Element erstellen",
                                    en: "Create the first element",
                                })}
                            </Button>
                        )}
                    </motion.div>
                ) : (
                    <motion.div
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6"
                    >
                        {filteredElements.map((element) => {
                            const TypeIcon = getTypeIcon(element.type);
                            return (
                                <motion.div
                                    key={element.id}
                                    layoutId={element.id}
                                    initial={{ opacity: 0, y: 20 }}
                                    animate={{ opacity: 1, y: 0 }}
                                    exit={{ opacity: 0, scale: 0.95 }}
                                    className="group"
                                >
                                    <div
                                        onClick={() => onEdit(element)}
                                        className="story-tile relative h-full bg-card/45 hover:bg-card/85 backdrop-blur-md border border-border/40 hover:border-primary/50 rounded-xl overflow-hidden shadow-sm hover:shadow-lg transition-all duration-300 cursor-pointer flex flex-col group "
                                    >
                                        {/* Image Header */}
                                        <div className="h-32 bg-secondary/50 relative overflow-hidden transition-all duration-500 ease-in-out">
                                            {element.imageUrl ? (
                                                <img
                                                    src={element.imageUrl}
                                                    alt={element.name}
                                                    className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-105"
                                                />
                                            ) : (
                                                <div
                                                    className="world-art"
                                                    data-world-kind={element.type}
                                                    data-edition={
                                                        element.type === "location"
                                                            ? 3
                                                            : element.type === "magic_system"
                                                              ? 5
                                                              : element.type === "organization"
                                                                ? 1
                                                                : 2
                                                    }
                                                />
                                            )}

                                            {/* Gradient Overlay */}
                                            <div className="absolute inset-0 bg-gradient-to-t from-black/35 to-transparent" />

                                            <div className="absolute bottom-3 left-4 right-4 flex justify-between items-end z-10">
                                                <div className="bg-background/85 backdrop-blur-md px-2 py-0.5 rounded-lg text-[9px] font-sans font-black uppercase tracking-wider text-muted-foreground flex items-center gap-1.5 shadow-inner border border-border/25">
                                                    <TypeIcon className="h-3 w-3 text-primary" />
                                                    {getTypeLabel(element.type)}
                                                </div>
                                            </div>

                                            {/* Action Menu (Top Right) */}
                                            <div className="absolute top-2 right-2 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100 transition-opacity z-20">
                                                <DropdownMenu>
                                                    <DropdownMenuTrigger
                                                        aria-label={t(
                                                            {de:"Aktionen für {{name}}",en:"Actions for {{name}}"},
                                                            {name:element.name},
                                                        )}
                                                        render={
                                                            <Button
                                                                variant="secondary"
                                                                size="icon"
                                                                className="h-7 w-7 rounded-full shadow-md bg-background/85 backdrop-blur border border-border/30 hover:bg-background"
                                                                onClick={(e) => e.stopPropagation()}
                                                            />
                                                        }
                                                    >
                                                        <MoreVertical className="h-3.5 w-3.5" />
                                                    </DropdownMenuTrigger>
                                                    <DropdownMenuContent
                                                        align="end"
                                                        className="rounded-xl border border-border/40 shadow-xl"
                                                    >
                                                        <DropdownMenuItem
                                                            className="text-xs font-sans"
                                                            onClick={(e) => {
                                                                e.stopPropagation();
                                                                onEdit(element);
                                                            }}
                                                        >
                                                            <Edit2 className="mr-2 h-3.5 w-3.5 text-primary" />{" "}
                                                            {t({
                                                                de: "Bearbeiten",
                                                                en: "Edit",
                                                            })}
                                                        </DropdownMenuItem>
                                                        <DropdownMenuItem
                                                            className="text-xs font-sans"
                                                            onClick={(event) => {
                                                                event.stopPropagation();
                                                                onHistory({item: {file: "world-" + element.id + ".json", label: element.name}});
                                                            }}
                                                        >
                                                            <GitBranch className="mr-2 h-3.5 w-3.5" />
                                                            {t({de: "Versionsverlauf", en: "Version history"})}
                                                        </DropdownMenuItem>
                                                        <DropdownMenuItem
                                                            className="text-xs font-sans text-destructive focus:text-destructive"
                                                            onClick={(e) => {
                                                                e.stopPropagation();
                                                                onDelete(element.id);
                                                            }}
                                                        >
                                                            <Trash2 className="mr-2 h-3.5 w-3.5" />{" "}
                                                            {t({
                                                                de: "Löschen",
                                                                en: "Delete",
                                                            })}
                                                        </DropdownMenuItem>
                                                    </DropdownMenuContent>
                                                </DropdownMenu>
                                            </div>
                                        </div>

                                        <div className="p-4 flex-1 flex flex-col pl-6 relative">
                                            <div className="absolute left-0 top-0 bottom-0 w-0.5 bg-transparent group-hover:bg-primary/50 transition-colors duration-300" />
                                            <h3 className="text-base font-bold font-sans mb-2 text-foreground group-hover:text-primary transition-colors">
                                                <button type="button" className="cursor-pointer text-left">
                                                    {element.name}
                                                </button>
                                            </h3>
                                            <p className="text-xs font-sans text-muted-foreground line-clamp-3 leading-relaxed italic">
                                                {element.description || (
                                                    <span className="opacity-40">
                                                        {t({
                                                            de: "Keine Beschreibung...",
                                                            en: "No description...",
                                                        })}
                                                    </span>
                                                )}
                                            </p>
                                        </div>
                                    </div>
                                </motion.div>
                            );
                        })}
                    </motion.div>
                )}
            </AnimatePresence>
        </div>
    );
}
