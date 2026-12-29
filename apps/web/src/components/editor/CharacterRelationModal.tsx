"use client";

import { toast } from "sonner";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { useI18n } from "@/components/locale-provider";
import { useState } from "react";
import { Plus, Trash2, Users, Heart, Swords, UserPlus, Handshake, GraduationCap, Trophy } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

type Character = {
    id: string;
    name: string;
    role: string;
    imageUrl: string | null;
};

type Relation = {
    id?: string;
    relatedCharacterId: string;
    relationType: string;
    description: string | null;
};

type CharacterWithRelations = Character & {
    relationsFrom: Array<{
        id: string;
        relationType: string;
        description: string | null;
        relatedCharacter: Character;
    }>;
};

type Props = {
    character: CharacterWithRelations;
    allCharacters: Character[];
    bookId: string;
    onSave: (updatedRelations: Relation[]) => void;
    onClose: () => void;
};

export const RELATION_TYPES = [
    {
        value: "family",
        label: "Familie",
        en: "Family",
        icon: Users,
        color: "text-green-500",
        bgColor: "bg-green-500/10",
    },
    {
        value: "friend",
        label: "Freund",
        en: "Friend",
        icon: Handshake,
        color: "text-blue-500",
        bgColor: "bg-blue-500/10",
    },
    {
        value: "enemy",
        label: "Feind",
        en: "Enemy",
        icon: Swords,
        color: "text-red-500",
        bgColor: "bg-red-500/10",
    },
    {
        value: "romantic",
        label: "Romantisch",
        en: "Romantic",
        icon: Heart,
        color: "text-pink-500",
        bgColor: "bg-pink-500/10",
    },
    {
        value: "colleague",
        label: "Kollege",
        en: "Colleague",
        icon: UserPlus,
        color: "text-gray-500",
        bgColor: "bg-gray-500/10",
    },
    {
        value: "rival",
        label: "Rivale",
        en: "Rival",
        icon: Trophy,
        color: "text-orange-500",
        bgColor: "bg-orange-500/10",
    },
    {
        value: "mentor",
        label: "Mentor",
        en: "Mentor",
        icon: GraduationCap,
        color: "text-yellow-500",
        bgColor: "bg-yellow-500/10",
    },
];

export function getRelationTypeInfo(type: string) {
    return RELATION_TYPES.find((t) => t.value === type) || RELATION_TYPES[4]; // default to colleague
}

export default function CharacterRelationModal({ character, allCharacters, bookId, onSave, onClose }: Props) {
    const { t } = useI18n();
    const tr = (de: string, en: string) => t({ de, en });
    const [relations, setRelations] = useState<Relation[]>(
        character.relationsFrom.map((r) => ({
            id: r.id,
            relatedCharacterId: r.relatedCharacter.id,
            relationType: r.relationType,
            description: r.description,
        })),
    );
    const [isSaving, setIsSaving] = useState(false);

    // Available characters (exclude current character and already related)
    const relatedIds = new Set(relations.map((r) => r.relatedCharacterId));
    const availableCharacters = allCharacters.filter((c) => c.id !== character.id && !relatedIds.has(c.id));

    const addRelation = (targetId: string) => {
        setRelations([
            ...relations,
            { relatedCharacterId: targetId, relationType: "friend", description: null },
        ]);
    };

    const updateRelationType = (index: number, type: string) => {
        const updated = [...relations];
        updated[index].relationType = type;
        setRelations(updated);
    };

    const updateRelationDescription = (index: number, description: string) => {
        const updated = [...relations];
        updated[index].description = description || null;
        setRelations(updated);
    };

    const removeRelation = (index: number) => {
        setRelations(relations.filter((_, i) => i !== index));
    };

    const handleSave = async () => {
        setIsSaving(true);
        try {
            const response = await fetch(`/api/books/${bookId}/characters/${character.id}`, {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ relations }),
            });

            if (!response.ok) throw Error();
            onSave(relations);
            onClose();
        } catch (error) {
            toast.error(tr("Beziehungen konnten nicht gespeichert werden.", "Could not save relationships."));
        } finally {
            setIsSaving(false);
        }
    };

    const getCharacterName = (id: string) => {
        return allCharacters.find((c) => c.id === id)?.name || tr("Unbekannt", "Unknown");
    };

    return (
        <Dialog
            open
            onOpenChange={(open) => {
                if (!open && !isSaving) onClose();
            }}
        >
            <DialogContent className="relation-dialog flex flex-col gap-0 overflow-hidden p-0">
                {/* Header */}
                <div className="flex items-center justify-between py-5 pl-5 pr-12 border-b">
                    <div className="flex items-center gap-3">
                        <div className="h-12 w-12 rounded-full bg-gradient-to-br from-chart-1 to-chart-3 flex items-center justify-center text-white font-bold overflow-hidden">
                            {character.imageUrl ? (
                                <img
                                    src={character.imageUrl}
                                    alt={character.name}
                                    className="h-full w-full object-cover"
                                />
                            ) : (
                                character.name.charAt(0).toUpperCase()
                            )}
                        </div>
                        <div>
                            <h2 className="text-xl font-semibold wrap-anywhere">{character.name}</h2>
                            <DialogTitle className="text-sm text-muted-foreground">
                                {tr("Beziehungen verwalten", "Manage relationships")}
                            </DialogTitle>
                        </div>
                    </div>
                </div>

                {/* Content */}
                <div className="flex-1 overflow-auto p-4 sm:p-6 space-y-6">
                    {/* Current Relations */}
                    {relations.length > 0 && (
                        <div className="space-y-3">
                            <Label className="text-base font-medium">
                                {tr("Aktuelle Beziehungen", "Current relationships")}
                            </Label>
                            {relations.map((relation, index) => {
                                const typeInfo = getRelationTypeInfo(relation.relationType);
                                const TypeIcon = typeInfo.icon;
                                return (
                                    <Card key={relation.relatedCharacterId} className="border py-0">
                                        <CardContent className="p-4">
                                            <div className="flex flex-wrap items-center gap-3">
                                                {/* Target Character */}
                                                <div className="grow basis-28 wrap-anywhere">
                                                    <p className="font-medium">
                                                        {getCharacterName(relation.relatedCharacterId)}
                                                    </p>
                                                </div>

                                                {/* Relation Type Selector */}
                                                <select
                                                    aria-label={
                                                        tr("Beziehung zu ", "Relationship to ") +
                                                        getCharacterName(relation.relatedCharacterId)
                                                    }
                                                    value={relation.relationType}
                                                    onChange={(e) =>
                                                        updateRelationType(index, e.target.value)
                                                    }
                                                    className="h-9 rounded-md border border-input bg-background px-3 py-1 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                                                >
                                                    {RELATION_TYPES.map((type) => (
                                                        <option key={type.value} value={type.value}>
                                                            {tr(type.label, type.en)}
                                                        </option>
                                                    ))}
                                                </select>

                                                {/* Type Badge */}
                                                <div className={`p-2 rounded-full ${typeInfo.bgColor}`}>
                                                    <TypeIcon className={`h-4 w-4 ${typeInfo.color}`} />
                                                </div>

                                                {/* Remove Button */}
                                                <Button
                                                    variant="ghost"
                                                    size="icon"
                                                    className="text-destructive hover:text-destructive"
                                                    aria-label={
                                                        tr("Beziehung entfernen", "Remove relationship") +
                                                        " · " +
                                                        getCharacterName(relation.relatedCharacterId)
                                                    }
                                                    onClick={() => removeRelation(index)}
                                                >
                                                    <Trash2 className="h-4 w-4" />
                                                </Button>
                                            </div>

                                            {/* Description */}
                                            <Input
                                                value={relation.description || ""}
                                                onChange={(e) =>
                                                    updateRelationDescription(index, e.target.value)
                                                }
                                                placeholder={tr(
                                                    "Beschreibung (optional)...",
                                                    "Description (optional)…",
                                                )}
                                                className="mt-3"
                                            />
                                        </CardContent>
                                    </Card>
                                );
                            })}
                        </div>
                    )}

                    {/* Add New Relation */}
                    {availableCharacters.length > 0 && (
                        <div className="space-y-3">
                            <Label className="text-base font-medium">
                                {tr("Neue Beziehung hinzufügen", "Add relationship")}
                            </Label>
                            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                                {availableCharacters.map((char) => (
                                    <Button
                                        key={char.id}
                                        variant="outline"
                                        className="justify-start gap-2"
                                        onClick={() => addRelation(char.id)}
                                    >
                                        <div className="h-6 w-6 rounded-full bg-muted flex items-center justify-center text-xs font-medium overflow-hidden">
                                            {char.imageUrl ? (
                                                <img
                                                    src={char.imageUrl}
                                                    alt={char.name}
                                                    className="h-full w-full object-cover"
                                                />
                                            ) : (
                                                char.name.charAt(0).toUpperCase()
                                            )}
                                        </div>
                                        <span className="truncate">{char.name}</span>
                                        <Plus className="h-4 w-4 ml-auto" />
                                    </Button>
                                ))}
                            </div>
                        </div>
                    )}

                    {/* Empty State */}
                    {relations.length === 0 && availableCharacters.length === 0 && (
                        <div className="text-center py-8 text-muted-foreground">
                            <Users className="h-12 w-12 mx-auto mb-3 opacity-50" />
                            <p>
                                {tr("Keine anderen Charaktere verfügbar.", "No other characters available.")}
                            </p>
                        </div>
                    )}

                    {/* Legend */}
                    <Card className="bg-muted/50 py-4 gap-1">
                        <CardHeader className="pb-2">
                            <CardTitle className="text-sm font-medium">
                                {tr("Beziehungstypen", "Relationship types")}
                            </CardTitle>
                        </CardHeader>
                        <CardContent className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                            {RELATION_TYPES.map((type) => {
                                const Icon = type.icon;
                                return (
                                    <div key={type.value} className="flex items-center gap-2">
                                        <div className={`p-1.5 rounded-full ${type.bgColor}`}>
                                            <Icon className={`h-3 w-3 ${type.color}`} />
                                        </div>
                                        <span>{tr(type.label, type.en)}</span>
                                    </div>
                                );
                            })}
                        </CardContent>
                    </Card>
                </div>

                {/* Footer */}
                <div className="flex items-center justify-end gap-3 p-6 border-t bg-muted/30">
                    <Button variant="outline" onClick={onClose}>
                        {tr("Abbrechen", "Cancel")}
                    </Button>
                    <Button onClick={handleSave} disabled={isSaving}>
                        {isSaving ? tr("Speichern …", "Saving…") : tr("Speichern", "Save")}
                    </Button>
                </div>
            </DialogContent>
        </Dialog>
    );
}
