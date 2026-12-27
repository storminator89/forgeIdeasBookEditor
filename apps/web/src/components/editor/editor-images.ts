import Image from "@tiptap/extension-image";
import type { Editor } from "@tiptap/react";
import { useEffect, useState } from "react";

const layout = {
  large: "block mx-auto my-6 w-full max-w-full clear-both",
  medium: "float-right clear-right ml-6 mb-4 mt-1 w-[45%] max-w-[280px]",
  small: "float-right clear-right ml-6 mb-4 mt-1 w-[30%] max-w-[180px]",
};
export type ImageSize = keyof typeof layout;

function imageClass(size: ImageSize) {
  return `rounded-lg h-auto shadow-md ${layout[size]}`;
}

export const EditorImage = Image.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      class: {
        default: imageClass("large"),
        parseHTML: (element) => element.getAttribute("class"),
      },
    };
  },
}).configure({ allowBase64: true });

// Store the layout in the document so saving, undoing and reopening retain it.
export function insertImage(editor: Editor | null, src: string, size: ImageSize) {
  if (!editor || editor.isDestroyed || !src.trim()) return false;
  return editor
    .chain()
    .focus()
    .insertContent({ type: "image", attrs: { src: src.trim(), alt: "", class: imageClass(size) } })
    .run();
}

type Selection = { image: HTMLImageElement; top: number; left: number };

export function useImageSelection(editor: Editor | null) {
  const [selection, setSelection] = useState<Selection | null>(null);
  useEffect(() => {
    if (!editor) return;
    function select(event: MouseEvent) {
      const image = event.target;
      if (!(image instanceof Element) || image.closest(".image-edit-toolbar")) return;
      if (
        !editor ||
        editor.isDestroyed ||
        !(image instanceof HTMLImageElement) ||
        !editor.view.dom.contains(image)
      ) {
        setSelection(null);
        return;
      }
      const rect = image.getBoundingClientRect();
      const bounds = (image.offsetParent ?? editor.view.dom).getBoundingClientRect();
      setSelection({
        image,
        top: Math.max(0, rect.top - bounds.top - 50),
        left: Math.max(0, rect.left - bounds.left + rect.width / 2 - 100),
      });
    }
    document.addEventListener("click", select);
    return () => document.removeEventListener("click", select);
  }, [editor]);

  function editImage(size?: ImageSize) {
    setSelection(null);
    if (!editor || editor.isDestroyed || !selection) return;
    const { image } = selection;
    if (!editor.view.dom.contains(image)) return;
    // The same illustration may occur more than once. Resolve the clicked node
    // at action time, even if preceding text has changed since selection.
    const pos = editor.view.posAtDOM(image, 0);
    if (editor.view.nodeDOM(pos) !== image || editor.state.doc.nodeAt(pos)?.type.name !== "image") return;
    const chain = editor.chain().focus().setNodeSelection(pos);
    if (size) chain.updateAttributes("image", { class: imageClass(size) }).run();
    else chain.deleteSelection().run();
  }

  return { selection, editImage };
}
