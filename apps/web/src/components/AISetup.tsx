"use client";
import { useState } from "react";
import { ArrowRight } from "lucide-react";
import { useI18n } from "./locale-provider";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import AISettingsForm from "./editor/AISettingsForm";

// A nested dialog keeps the calling editor mounted, including unsaved fields.
export default function AISetup({ bookId, onClose }: { bookId?: string; onClose?: () => void }) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const title = t({ de: "KI einrichten", en: "Set up AI" });
  const close = () => {
    setOpen(false);
    onClose?.();
  };
  return (
    <>
      <button
        type="button"
        className="setup-trigger"
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
      >
        {title}
        <ArrowRight size={14} />
      </button>
      <Dialog
        open={open}
        onOpenChange={(v) => {
          if (!v) close();
        }}
      >
        <DialogContent className="setup-dialog">
          <DialogTitle className="sr-only">{title}</DialogTitle>
          <AISettingsForm bookId={bookId} embedded onDone={close} />
        </DialogContent>
      </Dialog>
    </>
  );
}
