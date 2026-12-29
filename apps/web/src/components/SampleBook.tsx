"use client";
import { useState } from "react";
import { BookOpen, Loader2 } from "lucide-react";
import { useRouter } from "next/navigation";
import type { Route } from "next";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogTitle, DialogDescription, DialogFooter } from "./ui/dialog";
import { Button } from "./ui/button";
import { SampleAudio } from "./use-listening";
import { useI18n } from "./locale-provider";
export default function SampleBook() {
  const { t, locale } = useI18n();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  async function create() {
    setBusy(true);
    try {
      const response = await fetch("/api/books/example", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ locale }),
      });
      if (!response.ok) throw Error();
      const { id } = await response.json();
      router.push(("/books/" + id) as Route);
    } catch {
      toast.error(
        t({ de: "Beispielbuch konnte nicht angelegt werden.", en: "Could not create sample book." }),
      );
      setBusy(false);
    }
  }
  return (
    <>
      <button className="sample-trigger" onClick={() => setOpen(true)}>
        <BookOpen size={17} />
        {t({ de: "Beispielbuch entdecken", en: "Explore sample book" })}
      </button>
      <Dialog
        open={open}
        onOpenChange={(v) => {
          if (!busy) setOpen(v);
        }}
      >
        <DialogContent className="sample-dialog">
          <div data-edition={3} className="sample-landscape" />
          <div className="sample-cast" aria-hidden="true">
            {["mara", "jonas", "inez"].map((c) => (
              <img key={c} src={"/atelier/" + c + ".webp"} alt="" />
            ))}
          </div>
          <DialogTitle>{t({ de: "Das letzte Leuchtfeuer", en: "The Last Beacon" })}</DialogTitle>
          <blockquote>
            {t({
              de: "„Am Morgen, als das Licht erlosch, lag der Hafen still. Kein Schlagen der Fallen an den Masten, kein Schrei der Möwen.“",
              en: "“The morning the light went out, the harbour fell still. No halyards tapping against masts, no gulls crying.”",
            })}
          </blockquote>
          <SampleAudio />
          <DialogDescription>
            {t({
              de: "Lege ein bearbeitbares Beispiel mit einer Szene, fünf geplanten Kapiteln und drei verknüpften Figuren in deiner Bibliothek an. Du kannst es jederzeit löschen.",
              en: "Add an editable sample with an opening scene, five planned chapters and three connected characters to your library. Delete it at any time.",
            })}
          </DialogDescription>
          <DialogFooter>
            <Button disabled={busy} onClick={create}>
              {busy && <Loader2 className="animate-spin" />}
              {t({ de: "Beispielbuch anlegen", en: "Create sample book" })}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
