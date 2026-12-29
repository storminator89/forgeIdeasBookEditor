"use client";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { useI18n } from "@/components/locale-provider";
import AISettingsForm from "@/components/editor/AISettingsForm";

export default function SettingsPage() {
  const { t } = useI18n();
  return (
    <div className="settings-page py-8 px-4 md:px-8">
      <div className="container mx-auto max-w-3xl">
        <Link
          href="/books"
          className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-primary mb-6"
        >
          <ArrowLeft size={16} /> {t({ de: "Zurück zur Bibliothek", en: "Back to library" })}
        </Link>
        <AISettingsForm />
      </div>
    </div>
  );
}
