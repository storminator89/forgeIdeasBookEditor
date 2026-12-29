"use client";
import { takePassage } from "@/lib/passage-hop";

import { useEditor, EditorContent, Editor, createDocument, type JSONContent } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import Placeholder from "@tiptap/extension-placeholder";
import Highlight from "@tiptap/extension-highlight";
import Typography from "@tiptap/extension-typography";
import { EditorImage, insertImage, useImageSelection, type ImageSize } from "./editor-images";
import {
    Bold,
    Italic,
    Underline as UnderlineIcon,
    Strikethrough,
    Heading1,
    Heading2,
    Heading3,
    List,
    ListOrdered,
    Quote,
    Undo,
    Redo,
    Highlighter,
    Minus,
    ImagePlus,
    Loader2,
    Link as LinkIcon,
    Trash2,
    Maximize,
    Minimize,
    Expand,
    Shrink,
    ArrowRight,
    Wand2,
} from "lucide-react";
import { useEffect, useState, useRef, useCallback, useMemo, forwardRef, useImperativeHandle } from "react";

import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";


import { useI18n } from "@/components/locale-provider";
import { Label } from "@/components/ui/label";

interface RichTextEditorProps {
    chapterId?: string;
    content: string;
    onChange: (content: string, origin?: "ai" | "manual") => void;
    placeholder?: string;
    className?: string;
    editorClassName?: string;
    askMuse: (question?: string) => void;
    hideToolbar?: boolean;
}

interface ToolbarButtonProps {
    onClick: () => void;
    isActive?: boolean;
    disabled?: boolean;
    children: React.ReactNode;
    title: string;
}

function ToolbarButton({ onClick, isActive, disabled, children, title }: ToolbarButtonProps) {
    return (
        <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={onClick}
            disabled={disabled}
            title={title}
            aria-label={title}
            aria-pressed={isActive}
            className={cn(
                "h-8 w-8 p-0 rounded-lg hover:bg-secondary/45 transition-colors cursor-pointer",
                isActive && "bg-primary/10 text-primary border border-primary/10 hover:bg-primary/20 shadow-sm"
            )}
        >
            {children}
        </Button>
    );
}

interface ToolbarProps {
    editor: Editor | null;
    onImageClick: () => void;
}

function Toolbar({ editor, onImageClick }: ToolbarProps) {
    const { t } = useI18n();
    if (!editor) return null;

    return (
        <div role="group" aria-label={t({ de: "Formatierung", en: "Formatting" })} className="format-tools flex flex-wrap items-center gap-1 border-b border-border/40 bg-secondary/15 p-2 rounded-t-2xl">
            {/* Undo/Redo */}
            <div className="flex items-center border-r pr-1 mr-1">
                <ToolbarButton
                    onClick={() => editor.chain().focus().undo().run()}
                    disabled={!editor.can().undo()}
                    title={t({ de: "Rückgängig", en: "Undo" })}
                >
                    <Undo className="h-4 w-4" />
                </ToolbarButton>
                <ToolbarButton
                    onClick={() => editor.chain().focus().redo().run()}
                    disabled={!editor.can().redo()}
                    title={t({ de: "Wiederholen", en: "Redo" })}
                >
                    <Redo className="h-4 w-4" />
                </ToolbarButton>
            </div>

            {/* Text Formatting */}
            <div className="flex items-center border-r pr-1 mr-1">
                <ToolbarButton
                    onClick={() => editor.chain().focus().toggleBold().run()}
                    isActive={editor.isActive("bold")}
                    title={t({ de: "Fett", en: "Bold" })}
                >
                    <Bold className="h-4 w-4" />
                </ToolbarButton>
                <ToolbarButton
                    onClick={() => editor.chain().focus().toggleItalic().run()}
                    isActive={editor.isActive("italic")}
                    title={t({ de: "Kursiv", en: "Italic" })}
                >
                    <Italic className="h-4 w-4" />
                </ToolbarButton>
                <ToolbarButton
                    onClick={() => editor.chain().focus().toggleUnderline().run()}
                    isActive={editor.isActive("underline")}
                    title={t({ de: "Unterstrichen", en: "Underline" })}
                >
                    <UnderlineIcon className="h-4 w-4" />
                </ToolbarButton>
                <ToolbarButton
                    onClick={() => editor.chain().focus().toggleStrike().run()}
                    isActive={editor.isActive("strike")}
                    title={t({ de: "Durchgestrichen", en: "Strikethrough" })}
                >
                    <Strikethrough className="h-4 w-4" />
                </ToolbarButton>
                <ToolbarButton
                    onClick={() => editor.chain().focus().toggleHighlight().run()}
                    isActive={editor.isActive("highlight")}
                    title={t({ de: "Hervorheben", en: "Highlight" })}
                >
                    <Highlighter className="h-4 w-4" />
                </ToolbarButton>
            </div>

            {/* Headings */}
            <div className="flex items-center border-r pr-1 mr-1">
                <ToolbarButton
                    onClick={() => editor.chain().focus().toggleHeading({ level: 1 }).run()}
                    isActive={editor.isActive("heading", { level: 1 })}
                    title={t({ de: "Überschrift 1", en: "Heading 1" })}
                >
                    <Heading1 className="h-4 w-4" />
                </ToolbarButton>
                <ToolbarButton
                    onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()}
                    isActive={editor.isActive("heading", { level: 2 })}
                    title={t({ de: "Überschrift 2", en: "Heading 2" })}
                >
                    <Heading2 className="h-4 w-4" />
                </ToolbarButton>
                <ToolbarButton
                    onClick={() => editor.chain().focus().toggleHeading({ level: 3 }).run()}
                    isActive={editor.isActive("heading", { level: 3 })}
                    title={t({ de: "Überschrift 3", en: "Heading 3" })}
                >
                    <Heading3 className="h-4 w-4" />
                </ToolbarButton>
            </div>

            {/* Lists */}
            <div className="flex items-center border-r pr-1 mr-1">
                <ToolbarButton
                    onClick={() => editor.chain().focus().toggleBulletList().run()}
                    isActive={editor.isActive("bulletList")}
                    title={t({ de: "Aufzählungsliste", en: "Bulleted list" })}
                >
                    <List className="h-4 w-4" />
                </ToolbarButton>
                <ToolbarButton
                    onClick={() => editor.chain().focus().toggleOrderedList().run()}
                    isActive={editor.isActive("orderedList")}
                    title={t({ de: "Nummerierte Liste", en: "Numbered list" })}
                >
                    <ListOrdered className="h-4 w-4" />
                </ToolbarButton>
            </div>

            {/* Block Elements */}
            <div className="flex items-center border-r pr-1 mr-1">
                <ToolbarButton
                    onClick={() => editor.chain().focus().toggleBlockquote().run()}
                    isActive={editor.isActive("blockquote")}
                    title={t({ de: "Zitat", en: "Quote" })}
                >
                    <Quote className="h-4 w-4" />
                </ToolbarButton>
                <ToolbarButton
                    onClick={() => editor.chain().focus().setHorizontalRule().run()}
                    title={t({ de: "Trennlinie", en: "Divider" })}
                >
                    <Minus className="h-4 w-4" />
                </ToolbarButton>
            </div>

            {/* Image */}
            <div className="flex items-center">
                <ToolbarButton
                    onClick={onImageClick}
                    title={t({ de: "Bild einfügen", en: "Insert image" })}
                >
                    <ImagePlus className="h-4 w-4" />
                </ToolbarButton>
            </div>
        </div>
    );
}

export type EditorialSession = {
    prose: () => { text: string; from: number }[];
    quoteBlocks: () => { text: string; from: number }[];
    select: (from: number, to: number, focus: boolean) => boolean;
    manuscript: JSONContent;
    parse: (html: string) => JSONContent;
    isCurrent: () => boolean;
    apply: (next: JSONContent) => boolean;
};

export type WritingTarget = {
    before: string;
    after: string;
    selection: string;
    canReplace: boolean;
    illustrate: (url: string, origin?: "manual" | "ai") => boolean;
    apply: (text: string, replace: boolean) => boolean;
};

export interface RichTextEditorRef {
    capture: () => WritingTarget | null;
    beginReview: () => EditorialSession | null;
    beginInsertion: () => ((html: string) => boolean) | null;
    focus: () => void;
}

const RichTextEditor = forwardRef<RichTextEditorRef, RichTextEditorProps>(function RichTextEditor(
    {
        content,
        onChange,
        placeholder = "Beginne mit dem Schreiben...",
        className,
        editorClassName,
        askMuse,
        chapterId,
        hideToolbar = false,
    },
    ref,
) {
    const { t } = useI18n();
    const [showImageDialog, setShowImageDialog] = useState(false);
    const [imageUrl, setImageUrl] = useState("");
    const [imageSize, setImageSize] = useState<ImageSize>("large");
    const [isUploading, setIsUploading] = useState(false);
    const [uploadError, setUploadError] = useState<string | null>(null);
    const fileInputRef = useRef<HTMLInputElement>(null);
    const [, setSelectionUpdateTrigger] = useState(0); // Used to force re-render on selection change

    // Inline AI states
    const [aiMenuPos, setAiMenuPos] = useState<{ top: number; left: number } | null>(null);
    const [hasSelection, setHasSelection] = useState(false);

    // Memoize extensions to prevent duplicate extension warnings
    const extensions = useMemo(
        () => [
            StarterKit.configure({
                heading: {
                    levels: [1, 2, 3],
                },
            }),
            Placeholder.configure({
                placeholder,
                emptyEditorClass:
                    "before:content-[attr(data-placeholder)] before:text-muted-foreground before:float-left before:h-0 before:pointer-events-none",
            }),
            Highlight,
            Typography,
            EditorImage,
        ],
        [placeholder],
    );

    const editor = useEditor({
        immediatelyRender: false,
        extensions,
        content,
        editorProps: {
            attributes: {
                "aria-label": t({ de: "Kapiteltext", en: "Chapter text" }),
                "aria-multiline": "true",
                class: cn(
                    "prose dark:prose-invert max-w-none focus:outline-none min-h-[420px] p-6 pl-2 py-8 font-serif leading-[1.8] tracking-[0.01em]",
                    "prose-headings:font-bold prose-headings:font-serif prose-h1:text-3xl prose-h2:text-2xl prose-h3:text-xl",
                    "prose-p:my-5 prose-p:leading-[1.85] prose-ul:my-4 prose-ol:my-4 prose-blockquote:my-6",
                    "prose-blockquote:border-l-2 prose-blockquote:border-primary/40 prose-blockquote:pl-5 prose-blockquote:italic prose-blockquote:bg-secondary/10 prose-blockquote:py-1",
                    "prose-strong:font-bold prose-em:italic",
                    "prose-img:rounded-lg prose-img:shadow-md prose-img:mx-auto",
                    editorClassName,
                ),
            },
            handleDrop: (_view, event, _slice, moved) => {
                if (!moved && event.dataTransfer && event.dataTransfer.files.length) {
                    const file = event.dataTransfer.files[0];
                    if (file && file.type.startsWith("image/")) {
                        event.preventDefault();
                        handleFileUpload(file);
                        return true;
                    }
                }
                return false;
            },
            handlePaste: (_view, event) => {
                const items = event.clipboardData?.items;
                if (items) {
                    for (const item of Array.from(items)) {
                        if (item.type.startsWith("image/")) {
                            const file = item.getAsFile();
                            if (file) {
                                event.preventDefault();
                                handleFileUpload(file);
                                return true;
                            }
                        }
                    }
                }
                return false;
            },
        },
        onCreate: ({ editor }) => {
            if (!chapterId) return;
            const phrase = takePassage(chapterId);
            if (!phrase) return;
            const { doc } = editor.state;
            let position = -1;
            doc.descendants((node, pos) => {
                if (position !== -1) return false;
                if (!node.isTextblock) return true;
                const line = node.textBetween(0, node.content.size, "", " ");
                let i = line.indexOf(phrase);
                while (i >= 0) {
                    const before = line.slice(0,i);
                    const after = line.slice(i+phrase.length);
                    if (!/[\p{L}\p{N}\p{M}’'-]$/u.test(before) && !/^[\p{L}\p{N}\p{M}’'-]/u.test(after)) {
                        position = pos + 1 + i;
                        break;
                    }
                    i = line.indexOf(phrase,i+1);
                }
                return false;
            });
            if (position >= 0 && doc.textBetween(position,position+phrase.length)===phrase)
                editor.chain().focus().setTextSelection({from:position,to:position+phrase.length}).scrollIntoView().run();
        },
        onUpdate: ({ editor, transaction }) => {
            onChange(editor.getHTML(), transaction.getMeta("forgeOrigin"));
        },
        onSelectionUpdate: ({ editor }) => {
            // Force re-render to update toolbar active states
            setSelectionUpdateTrigger(Date.now());

            // Update AI menu position based on selection
            {
                const { from, to } = editor.state.selection;
                const hasTextSelection = !!editor.state.doc.textBetween(from, to).trim();
                setHasSelection(hasTextSelection);

                if (hasTextSelection) {
                    // Get the position of the selection end
                    const endCoords = editor.view.coordsAtPos(to);
                    const editorRect = editor.view.dom.parentElement?.parentElement?.getBoundingClientRect();

                    if (editorRect && endCoords) {
                        setAiMenuPos({
                            top: endCoords.bottom - editorRect.top + 8,
                            left: Math.max(
                                0,
                                Math.min(editorRect.width - 440, endCoords.left - editorRect.left - 50),
                            ),
                        });
                    }
                } else {
                    setAiMenuPos(null);
                }
            }
        },
    });

    const { selection: imageToolbarPos, editImage } = useImageSelection(editor);

    useImperativeHandle(
        ref,
        () => ({
            capture: () => {
                if (!editor || editor.isDestroyed || isUploading) return null;
                const {
                    doc,
                    selection: { from, to },
                } = editor.state;
                const selection = doc.textBetween(from, to, "\n");
                let hasMedia = false;
                doc.nodesBetween(from, to, (node) => {
                    if (node.isAtom && !node.isText && node.type.name !== "hardBreak") hasMedia = true;
                });
                const canReplace = !!selection.trim() && !hasMedia;
                return {
                    before: doc.textBetween(Math.max(0, from - 4500), from, "\n").slice(-4500),
                    after: doc.textBetween(to, Math.min(doc.content.size, to + 1500), "\n").slice(0, 1500),
                    selection,
                    canReplace,
                    illustrate(url, origin = "ai") {
                        if (editor.isDestroyed || !editor.state.doc.eq(doc)) return false;
                        return editor
                            .chain()
                            .focus()
                            .setMeta("forgeOrigin", origin)
                            .insertContentAt(to, { type: "image", attrs: { src: url, alt: "" } })
                            .run();
                    },
                    apply(text, replace) {
                        if (editor.isDestroyed || !editor.state.doc.eq(doc) || (replace && !canReplace))
                            return false;
                        // JSON text nodes ensure provider output cannot inject HTML or media.
                        const paragraphs = text
                            .trim()
                            .split(/\n+/)
                            .map((line) => ({ type: "text", text: line }));
                        const value =
                            paragraphs.length === 1
                                ? paragraphs[0]
                                : paragraphs.map((node) => ({ type: "paragraph", content: [node] }));
                        return editor
                            .chain()
                            .focus()
                            .setMeta("forgeOrigin", "ai")
                            .insertContentAt(replace ? { from, to } : to, value)
                            .run();
                    },
                };
            },
            beginReview: () => {
                if (!editor || editor.isDestroyed || isUploading) return null;
                const original = editor.state.doc;
                const isCurrent = () => !editor.isDestroyed && editor.state.doc.eq(original);
                return {
                    manuscript: original.toJSON(),
                    quoteBlocks: () => {
                        const blocks: { text: string; from: number }[] = [];
                        original.descendants((node, pos) => {
                            if (!node.isTextblock) return true;
                            const text = node.textBetween(0, node.content.size, "", child =>
                                child.type.name === "hardBreak" ? "\n" : "\uFFFC",
                            );
                            blocks.push({ text, from: pos + 1 });
                            return false;
                        });
                        return blocks;
                    },
                    prose: () => {
                        const paragraphs: { text: string; from: number }[] = [];
                        original.descendants((node, pos) => {
                            if (!node.isTextblock) return true;
                            if (node.type.name !== "paragraph") return false;
                            let line: { text: string; from: number } | undefined;
                            node.forEach((piece, offset) => {
                                if (!piece.isText || piece.marks.some(mark => ["code", "link"].includes(mark.type.name))) {
                                    line = undefined;
                                    return;
                                }
                                if (!line) {
                                    line = { from: pos + 1 + offset, text: "" };
                                    paragraphs.push(line);
                                }
                                line.text += piece.text ?? "";
                            });
                            return false;
                        });
                        return paragraphs;
                    },
                    select: (from, to, focus) => {
                        if (!isCurrent()) return false;
                        if (focus) editor.view.focus();
                        return editor.chain().setTextSelection({ from, to }).scrollIntoView().run();
                    },
                    parse: (html) => createDocument(html, editor.schema).toJSON(),
                    isCurrent,
                    // One undoable transaction, using the editor schema rather than raw HTML.
                    apply: (next) =>
                        isCurrent() && editor.commands.setContent(next, { errorOnInvalidContent: true }),
                };
            },
            beginInsertion: () => {
                if (!editor || editor.isDestroyed || isUploading) return null;
                const { doc, selection } = editor.state;
                // Do not replace selected prose or user edits made during generation.
                return (html) =>
                    !editor.isDestroyed &&
                    editor.state.doc.eq(doc) &&
                    editor
                        .chain()
                        .focus()
                        .setMeta("forgeOrigin", "ai")
                        .insertContentAt(selection.to, html)
                        .run();
            },
            focus: () => editor?.commands.focus(),
        }),
        [editor, isUploading],
    );

    const handleFileUpload = useCallback(
        async (file: File) => {
            setIsUploading(true);
            setUploadError(null);

            const formData = new FormData();
            formData.append("file", file);

            try {
                const response = await fetch("/api/upload", {
                    method: "POST",
                    body: formData,
                });

                if (!response.ok) {
                    const error = await response.json();
                    throw new Error(error.error || "Upload fehlgeschlagen");
                }

                const data = await response.json();

                if (typeof data.url !== "string" || !insertImage(editor, data.url, imageSize)) {
                    throw new Error(
                        t({ de: "Bild konnte nicht eingefügt werden.", en: "Could not insert image." }),
                    );
                }
                setShowImageDialog(false);
                setImageUrl("");
            } catch (error) {
                setUploadError(error instanceof Error ? error.message : "Upload fehlgeschlagen");
            } finally {
                setIsUploading(false);
            }
        },
        [editor, imageSize, t],
    );

    const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (file) {
            handleFileUpload(file);
        }
    };

    const handleInsertImageUrl = () => {
        if (insertImage(editor, imageUrl, imageSize)) {
            setShowImageDialog(false);
            setImageUrl("");
        }
    };

    // Sync external content changes
    useEffect(() => {
        if (editor && content !== editor.getHTML()) {
            // Loading an imported or legacy chapter must never trigger autosave.
            editor.commands.setContent(content, { emitUpdate: false });
        }
    }, [content, editor]);

    return (
        <>
            <div className={cn("rounded-md border bg-background relative", className)}>
                {!hideToolbar && <Toolbar editor={editor} onImageClick={() => setShowImageDialog(true)} />}
                <EditorContent editor={editor} />

                {/* Inline AI Floating Menu */}
                {!hideToolbar && hasSelection && aiMenuPos && (
                    <div
                        className="ai-floating-menu absolute z-50 bg-background border rounded-lg shadow-lg p-1 flex items-center gap-1"
                        style={{
                            top: `${aiMenuPos.top}px`,
                            left: `${aiMenuPos.left}px`,
                        }}
                    >
                        {(
                            [
                                [
                                    Wand2,
                                    t({ de: "Umschreiben", en: "Rewrite" }),
                                    t({
                                        de: "Schreibe die Auswahl lebendiger um und erhalte Bedeutung und Stimme.",
                                        en: "Rewrite the selection vividly, preserving meaning and voice.",
                                    }),
                                ],
                                [
                                    Expand,
                                    t({ de: "Erweitern", en: "Expand" }),
                                    t({
                                        de: "Erweitere die Auswahl mit sinnlichen Details, ohne die Handlung zu verändern.",
                                        en: "Expand the selection with sensory details without changing the plot.",
                                    }),
                                ],
                                [
                                    Shrink,
                                    t({ de: "Kürzen", en: "Shorten" }),
                                    t({
                                        de: "Kürze die Auswahl um ein Drittel, erhalte ihren Ton.",
                                        en: "Shorten the selection by a third while preserving its voice.",
                                    }),
                                ],
                                [
                                    ArrowRight,
                                    t({ de: "Weiter", en: "Continue" }),
                                    t({
                                        de: "Schreibe nach der Auswahl zwei Absätze nahtlos weiter.",
                                        en: "Continue for two paragraphs after the selection.",
                                    }),
                                ],
                            ] as const
                        ).map(([Icon, label, prompt]) => (
                            <Button
                                key={label}
                                type="button"
                                variant="ghost"
                                size="sm"
                                onClick={() => askMuse(prompt)}
                                title={label}
                                className="h-8 px-2 text-xs"
                            >
                                <Icon size={14} />
                                {label}
                            </Button>
                        ))}
                    </div>
                )}

                {/* Floating Image Edit Toolbar */}
                {imageToolbarPos && (
                    <div
                        className="image-edit-toolbar absolute z-50 bg-background border rounded-lg shadow-lg p-1 flex items-center gap-1"
                        style={{
                            top: `${imageToolbarPos.top}px`,
                            left: `${imageToolbarPos.left}px`,
                        }}
                    >
                        <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={() => editImage("large")}
                            title="Groß"
                            className="h-8 px-2 text-xs"
                        >
                            <Maximize className="h-3 w-3 mr-1" />
                            Groß
                        </Button>
                        <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={() => editImage("medium")}
                            title="Mittel"
                            className="h-8 px-2 text-xs"
                        >
                            M
                        </Button>
                        <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={() => editImage("small")}
                            title="Klein"
                            className="h-8 px-2 text-xs"
                        >
                            <Minimize className="h-3 w-3 mr-1" />
                            Klein
                        </Button>
                        <div className="w-px h-6 bg-border mx-1" />
                        <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={() => editImage()}
                            title="Löschen"
                            className="h-8 px-2 text-xs text-destructive hover:text-destructive"
                        >
                            <Trash2 className="h-3 w-3" />
                        </Button>
                    </div>
                )}
            </div>

            <Dialog open={showImageDialog} onOpenChange={setShowImageDialog}>
                <DialogContent className="sm:max-w-md">
                    <DialogHeader>
                        <DialogTitle>Bild einfügen</DialogTitle>
                    </DialogHeader>

                    <div className="space-y-4">
                        {/* File Upload */}
                        <div className="space-y-2">
                            <Label>Bild hochladen</Label>
                            <div
                                className="border-2 border-dashed rounded-lg p-6 text-center cursor-pointer hover:border-primary transition-colors"
                                onClick={() => fileInputRef.current?.click()}
                            >
                                {isUploading ? (
                                    <div className="flex flex-col items-center gap-2">
                                        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
                                        <span className="text-sm text-muted-foreground">
                                            Wird hochgeladen...
                                        </span>
                                    </div>
                                ) : (
                                    <div className="flex flex-col items-center gap-2">
                                        <ImagePlus className="h-8 w-8 text-muted-foreground" />
                                        <span className="text-sm text-muted-foreground">
                                            Klicken oder Bild hier ablegen
                                        </span>
                                        <span className="text-xs text-muted-foreground">
                                            JPG, PNG, GIF, WebP • Max. 5MB
                                        </span>
                                    </div>
                                )}
                                <input
                                    ref={fileInputRef}
                                    type="file"
                                    accept="image/jpeg,image/png,image/gif,image/webp"
                                    onChange={handleFileSelect}
                                    className="hidden"
                                />
                            </div>
                            {uploadError && <p className="text-sm text-destructive">{uploadError}</p>}
                        </div>

                        <div className="relative">
                            <div className="absolute inset-0 flex items-center">
                                <span className="w-full border-t" />
                            </div>
                            <div className="relative flex justify-center text-xs uppercase">
                                <span className="bg-background px-2 text-muted-foreground">Oder</span>
                            </div>
                        </div>

                        {/* Size Selection */}
                        <div className="space-y-2">
                            <Label>Bildgröße</Label>
                            <div className="flex gap-2">
                                <Button
                                    type="button"
                                    variant={imageSize === "large" ? "default" : "outline"}
                                    size="sm"
                                    onClick={() => setImageSize("large")}
                                    className="flex-1"
                                >
                                    Groß
                                </Button>
                                <Button
                                    type="button"
                                    variant={imageSize === "medium" ? "default" : "outline"}
                                    size="sm"
                                    onClick={() => setImageSize("medium")}
                                    className="flex-1"
                                >
                                    Mittel
                                </Button>
                                <Button
                                    type="button"
                                    variant={imageSize === "small" ? "default" : "outline"}
                                    size="sm"
                                    onClick={() => setImageSize("small")}
                                    className="flex-1"
                                >
                                    Klein
                                </Button>
                            </div>
                            <p className="text-xs text-muted-foreground">
                                {imageSize === "large"
                                    ? "Volle Breite, kein Textumfluss"
                                    : imageSize === "medium"
                                      ? "45% Breite, Text fließt um das Bild"
                                      : "30% Breite, Text fließt um das Bild"}
                            </p>
                        </div>

                        {/* URL Input */}
                        <div className="space-y-2">
                            <Label htmlFor="imageUrl">Bild-URL</Label>
                            <div className="flex gap-2">
                                <Input
                                    id="imageUrl"
                                    placeholder="https://beispiel.de/bild.jpg"
                                    value={imageUrl}
                                    onChange={(e) => setImageUrl(e.target.value)}
                                    onKeyDown={(e) => {
                                        if (e.key === "Enter") {
                                            e.preventDefault();
                                            handleInsertImageUrl();
                                        }
                                    }}
                                />
                                <Button onClick={handleInsertImageUrl} disabled={!imageUrl.trim()}>
                                    <LinkIcon className="h-4 w-4 mr-2" />
                                    Einfügen
                                </Button>
                            </div>
                        </div>
                    </div>
                </DialogContent>
            </Dialog>

            <style jsx global>{`
                .ProseMirror h1 {
                    font-size: 2rem;
                    font-weight: 700;
                    margin-top: 1.5rem;
                    margin-bottom: 0.75rem;
                    line-height: 1.2;
                }
                .ProseMirror h2 {
                    font-size: 1.5rem;
                    font-weight: 600;
                    margin-top: 1.25rem;
                    margin-bottom: 0.5rem;
                    line-height: 1.3;
                }
                .ProseMirror h3 {
                    font-size: 1.25rem;
                    font-weight: 600;
                    margin-top: 1rem;
                    margin-bottom: 0.5rem;
                    line-height: 1.4;
                }
                .ProseMirror ul {
                    list-style-type: disc;
                    padding-left: 1.5rem;
                    margin-top: 0.5rem;
                    margin-bottom: 0.5rem;
                }
                .ProseMirror ol {
                    list-style-type: decimal;
                    padding-left: 1.5rem;
                    margin-top: 0.5rem;
                    margin-bottom: 0.5rem;
                }
                .ProseMirror blockquote {
                    border-left: 2px solid var(--primary);
                    padding-left: 1rem;
                    font-style: italic;
                    margin-top: 1rem;
                    margin-bottom: 1rem;
                }
                .ProseMirror p {
                    margin-top: 0.5rem;
                    margin-bottom: 0.5rem;
                    line-height: 1.6;
                }
            `}</style>
        </>
    );
});

export default RichTextEditor;

export { getTextStatistics, type TextStatistics } from "@/lib/text-statistics";
