"use client";

import { useLayoutEffect, useRef, type ReactNode } from "react";

type Props = {
  label: string;
  onDismiss: () => void;
  triggerId: string;
  children: ReactNode;
};

// Keep the same child tree on resize so a draft prompt or generated text survives.
export default function ChapterToolPanel({
  label,
  onDismiss,
  triggerId,
  children,
}: Props) {
  const panel = useRef<HTMLDialogElement>(null);

  useLayoutEffect(() => {
    const node = panel.current!;
    const compact = window.matchMedia("(max-width: 1000px)");
    const returnTo = document.getElementById(triggerId);
    const show = () => {
      if (node.open) node.close();
      if (compact.matches) node.showModal();
      else node.show();
    };
    show();
    compact.addEventListener("change", show);
    return () => {
      compact.removeEventListener("change", show);
      node.close();
      returnTo?.focus({ preventScroll: true });
    };
  }, [triggerId]);

  return (
    <dialog
      ref={panel}
      className="chapter-tool-panel"
      aria-label={label}
      onCancel={(event) => {
        event.preventDefault();
        onDismiss();
      }}
      onKeyDown={(event) => {
        if (
          event.key === "Escape" &&
          !event.defaultPrevented &&
          !event.currentTarget.matches(":modal")
        ) {
          event.preventDefault();
          onDismiss();
        }
      }}
    >
      {children}
    </dialog>
  );
}
