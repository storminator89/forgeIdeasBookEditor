"use client";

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
import { readGeneration } from "@/lib/ai/events";
import { toast } from "sonner";
import { useI18n } from "@/components/locale-provider";
import { Label } from "@/components/ui/label";

interface RichTextEditorProps {
    content: string;
    onChange: (content: string) => void;
    placeholder?: string;
    className?: string;
    editorClassName?: string;
    bookId?: string;
    aiContext?: string;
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
    manuscript: JSONContent;
    parse: (html: string) => JSONContent;
    isCurrent: () => boolean;
    apply: (next: JSONContent) => boolean;
};

export interface RichTextEditorRef {
    beginReview: () => EditorialSession | null;
    beginInsertion: () => ((html: string) => boolean) | null;
    focus: () => void;
}

const RichTextEditor = forwardRef<RichTextEditorRef, RichTextEditorProps>(
    function RichTextEditor({
        content,
        onChange,
        placeholder = "Beginne mit dem Schreiben...",
        className,
        editorClassName,
        bookId,
        aiContext,
        hideToolbar = false,
    }, ref) {
        const { t } = useI18n();
        const [showImageDialog, setShowImageDialog] = useState(false);
        const [imageUrl, setImageUrl] = useState("");
        const [imageSize, setImageSize] = useState<ImageSize>("large");
        const [isUploading, setIsUploading] = useState(false);
        const [uploadError, setUploadError] = useState<string | null>(null);
        const fileInputRef = useRef<HTMLInputElement>(null);
        const [, setSelectionUpdateTrigger] = useState(0); // Used to force re-render on selection change

        // Inline AI states
        const [isAILoading, setIsAILoading] = useState(false);
        const [aiAction, setAiAction] = useState<string | null>(null);
        const abortControllerRef = useRef<AbortController | null>(null);
        const [aiMenuPos, setAiMenuPos] = useState<{ top: number; left: number } | null>(null);
        const [hasSelection, setHasSelection] = useState(false);

    // Memoize extensions to prevent duplicate extension warnings
    const extensions = useMemo(() => [
        StarterKit.configure({
            heading: {
                levels: [1, 2, 3],
            },
        }),
        Placeholder.configure({
            placeholder,
            emptyEditorClass: "before:content-[attr(data-placeholder)] before:text-muted-foreground before:float-left before:h-0 before:pointer-events-none",
        }),
        Highlight,
        Typography,
        EditorImage,
    ], [placeholder]);

    const editor = useEditor({
        immediatelyRender: false,
        extensions,
        content,
        editorProps: {
            attributes: {
                class: cn(
                    "prose dark:prose-invert max-w-none focus:outline-none min-h-[420px] p-6 pl-2 py-8 font-serif leading-[1.8] tracking-[0.01em]",
                    "prose-headings:font-bold prose-headings:font-serif prose-h1:text-3xl prose-h2:text-2xl prose-h3:text-xl",
                    "prose-p:my-5 prose-p:leading-[1.85] prose-ul:my-4 prose-ol:my-4 prose-blockquote:my-6",
                    "prose-blockquote:border-l-2 prose-blockquote:border-primary/40 prose-blockquote:pl-5 prose-blockquote:italic prose-blockquote:bg-secondary/10 prose-blockquote:py-1",
                    "prose-strong:font-bold prose-em:italic",
                    "prose-img:rounded-lg prose-img:shadow-md prose-img:mx-auto",
                    editorClassName
                ),
            },
            handleDrop: (view, event, slice, moved) => {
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
            handlePaste: (view, event) => {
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
        onUpdate: ({ editor }) => {
            onChange(editor.getHTML());
        },
        onSelectionUpdate: ({ editor }) => {
            // Force re-render to update toolbar active states
            setSelectionUpdateTrigger(Date.now());

            // Update AI menu position based on selection
            if (bookId) {
                const { from, to } = editor.state.selection;
                const hasTextSelection = from !== to;
                setHasSelection(hasTextSelection);

                if (hasTextSelection) {
                    // Get the position of the selection end
                    const endCoords = editor.view.coordsAtPos(to);
                    const editorRect = editor.view.dom.closest('.ProseMirror')?.getBoundingClientRect();

                    if (editorRect && endCoords) {
                        setAiMenuPos({
                            top: endCoords.bottom - editorRect.top + 8,
                            left: Math.max(0, endCoords.left - editorRect.left - 50),
                        });
                    }
                } else {
                    setAiMenuPos(null);
                }
            }
        },
    });

    const { selection: imageToolbarPos, editImage } = useImageSelection(editor);

    useImperativeHandle(ref, () => ({
        beginReview: () => {
            if (!editor || editor.isDestroyed || isAILoading || isUploading) return null;
            const original = editor.state.doc;
            const isCurrent = () => !editor.isDestroyed && editor.state.doc.eq(original);
            return {
                manuscript: original.toJSON(),
                parse: (html) => createDocument(html, editor.schema).toJSON(),
                isCurrent,
                // One undoable transaction, using the editor schema rather than raw HTML.
                apply: (next) => isCurrent() && editor.commands.setContent(next, { errorOnInvalidContent: true }),
            };
        },
        beginInsertion: () => {
            if (!editor || editor.isDestroyed || isAILoading || isUploading) return null;
            const { doc, selection } = editor.state;
            // Do not replace selected prose or user edits made during generation.
            return html => !editor.isDestroyed && editor.state.doc.eq(doc)
                && editor.chain().focus().insertContentAt(selection.to, html).run();
        },
        focus: () => editor?.commands.focus(),
    }), [editor, isAILoading, isUploading]);

    // Inline AI handler
    const handleInlineAI = useCallback(async (action: string) => {
        if (!editor || !bookId) return;

        const { from, to } = editor.state.selection;
        const original = editor.state.doc;
        const selectedText = original.textBetween(from, to, "\n");

        if (!selectedText && action !== "continue") return;

        setIsAILoading(true);
        setAiAction(action);

        const abortController = new AbortController();
        abortControllerRef.current = abortController;

        try {
            const response = await fetch(`/api/books/${bookId}/ai/inline`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    action,
                    text: selectedText,
                    context: aiContext || editor.getHTML(),
                }),
                signal: abortController.signal,
            });

            const result = await readGeneration(response, () => {});
            if (editor.isDestroyed || !editor.state.doc.eq(original)) {
                toast.error(t({ de: "Der Text hat sich geändert. Bitte versuche es erneut.", en: "Text changed. Please try again." }));
                return;
            }
            const target = action === "continue" ? to : { from, to };
            editor.chain().focus().insertContentAt(target, result).run();
        } catch (error: unknown) {
            if (!abortController.signal.aborted) {
                toast.error(t({ de: "KI-Generierung fehlgeschlagen.", en: "AI generation failed." }));
            }
        } finally {
            setIsAILoading(false);
            setAiAction(null);
            abortControllerRef.current = null;
        }
    }, [editor, bookId, aiContext, t]);

    // Abort inline AI
    const handleAbortAI = useCallback(() => {
        abortControllerRef.current?.abort();
    }, []);

    const handleFileUpload = useCallback(async (file: File) => {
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
                throw new Error(t({ de: "Bild konnte nicht eingefügt werden.", en: "Could not insert image." }));
            }
            setShowImageDialog(false);
            setImageUrl("");
        } catch (error) {
            setUploadError(error instanceof Error ? error.message : "Upload fehlgeschlagen");
        } finally {
            setIsUploading(false);
        }
    }, [editor, imageSize, t]);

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
                {bookId && !hideToolbar && hasSelection && aiMenuPos && (
                    <div
                        className="ai-floating-menu absolute z-50 bg-background border rounded-lg shadow-lg p-1 flex items-center gap-1"
                        style={{
                            top: `${aiMenuPos.top}px`,
                            left: `${aiMenuPos.left}px`,
                        }}
                    >
                        {isAILoading ? (
                            <div className="flex items-center gap-2 px-2 py-1">
                                <Loader2 className="h-4 w-4 animate-spin text-primary" />
                                <span className="text-sm text-muted-foreground">
                                    {aiAction === "rewrite" && "Wird umgeschrieben..."}
                                    {aiAction === "expand" && "Wird erweitert..."}
                                    {aiAction === "shorten" && "Wird gekürzt..."}
                                    {aiAction === "continue" && "Wird geschrieben..."}
                                </span>
                                <Button
                                    type="button"
                                    variant="ghost"
                                    size="sm"
                                    onClick={handleAbortAI}
                                    className="h-7 px-2 text-xs text-destructive hover:text-destructive"
                                >
                                    Stop
                                </Button>
                            </div>
                        ) : (
                            <>
                                <Button
                                    type="button"
                                    variant="ghost"
                                    size="sm"
                                    onClick={() => handleInlineAI("rewrite")}
                                    className="h-8 px-2 text-xs"
                                    title="Text umschreiben"
                                >
                                    <Wand2 className="h-3 w-3 mr-1" />
                                    Umschreiben
                                </Button>
                                <Button
                                    type="button"
                                    variant="ghost"
                                    size="sm"
                                    onClick={() => handleInlineAI("expand")}
                                    className="h-8 px-2 text-xs"
                                    title="Text ausführlicher machen"
                                >
                                    <Expand className="h-3 w-3 mr-1" />
                                    Ausführlicher
                                </Button>
                                <Button
                                    type="button"
                                    variant="ghost"
                                    size="sm"
                                    onClick={() => handleInlineAI("shorten")}
                                    className="h-8 px-2 text-xs"
                                    title="Text kürzen"
                                >
                                    <Shrink className="h-3 w-3 mr-1" />
                                    Kürzen
                                </Button>
                                <div className="w-px h-6 bg-border mx-0.5" />
                                <Button
                                    type="button"
                                    variant="ghost"
                                    size="sm"
                                    onClick={() => handleInlineAI("continue")}
                                    className="h-8 px-2 text-xs"
                                    title="Ab hier weiterschreiben"
                                >
                                    <ArrowRight className="h-3 w-3 mr-1" />
                                    Weiter schreiben
                                </Button>
                            </>
                        )}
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
                                        <span className="text-sm text-muted-foreground">Wird hochgeladen...</span>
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
                            {uploadError && (
                                <p className="text-sm text-destructive">{uploadError}</p>
                            )}
                        </div>

                        <div className="relative">
                            <div className="absolute inset-0 flex items-center">
                                <span className="w-full border-t" />
                            </div>
                            <div className="relative flex justify-center text-xs uppercase">
                                <span className="bg-background px-2 text-muted-foreground">
                                    Oder
                                </span>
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
                                <Button
                                    onClick={handleInsertImageUrl}
                                    disabled={!imageUrl.trim()}
                                >
                                    <LinkIcon className="h-4 w-4 mr-2" />
                                    Einfügen
                                </Button>
                            </div>
                        </div>
                    </div>
                </DialogContent>
            </Dialog>

            <style jsx global>{`
                .ProseMirror h1 { font-size: 2rem; font-weight: 700; margin-top: 1.5rem; margin-bottom: 0.75rem; line-height: 1.2; }
                .ProseMirror h2 { font-size: 1.5rem; font-weight: 600; margin-top: 1.25rem; margin-bottom: 0.5rem; line-height: 1.3; }
                .ProseMirror h3 { font-size: 1.25rem; font-weight: 600; margin-top: 1rem; margin-bottom: 0.5rem; line-height: 1.4; }
                .ProseMirror ul { list-style-type: disc; padding-left: 1.5rem; margin-top: 0.5rem; margin-bottom: 0.5rem; }
                .ProseMirror ol { list-style-type: decimal; padding-left: 1.5rem; margin-top: 0.5rem; margin-bottom: 0.5rem; }
                .ProseMirror blockquote { border-left: 2px solid var(--primary); padding-left: 1rem; font-style: italic; margin-top: 1rem; margin-bottom: 1rem; }
                .ProseMirror p { margin-top: 0.5rem; margin-bottom: 0.5rem; line-height: 1.6; }
            `}</style>
        </>
    );
});

export default RichTextEditor;

export { getTextStatistics, type TextStatistics } from "@/lib/text-statistics";
