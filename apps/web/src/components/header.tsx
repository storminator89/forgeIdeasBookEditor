"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { Clock3, Heart, LibraryBig, Settings2 } from "lucide-react";
import { useI18n } from "@/components/locale-provider";
import MediaStudio from "./MediaStudio";
import LanguageToggle from "@/components/language-toggle";
import { ModeToggle } from "./mode-toggle";

export default function Header() {
  const pathname = usePathname();
  const filter = useSearchParams().get("shelf");
  const { t } = useI18n();
  const sections = [
    {
      href: "/books",
      label: t({ de: "Bibliothek", en: "Library" }),
      icon: LibraryBig,
      id: null,
    },
    {
      href: "/books?shelf=favorites",
      label: t({ de: "Favoriten", en: "Favorites" }),
      icon: Heart,
      id: "favorites",
    },
    {
      href: "/books?shelf=recent",
      label: t({ de: "Zuletzt geöffnet", en: "Recently opened" }),
      icon: Clock3,
      id: "recent",
    },
  ] as const;
  const settings = t({ de: "Einstellungen", en: "Settings" });
  // Inside a chapter all navigation must use the editor's save-aware links.
  if (pathname.includes("/chapter/")) return null;

  return (
    <>
      <a href="#main-content" className="skip-link">
        {t({ de: "Zum Inhalt", en: "Skip to content" })}
      </a>
      <header className="studio-header">
        <div className="studio-masthead">
          <Link href="/books" className="studio-brand" aria-label="Forge Studio">
            <svg
              width="37"
              height="37"
              viewBox="0 0 42 42"
              fill="currentColor"
              aria-hidden="true"
            >
              <path d="M2 10.8c7.5 0 13 3.4 17.4 10.2v14C14.3 29.6 9 27.1 2 27.1zM40 10.8C32.5 10.8 27 14.2 22.6 21v14c5.1-5.4 10.4-7.9 17.4-7.9z" />
              <path d="M1 30q10-.6 18.4 8Q9.2 33.2 1 34.1zm40 0q-10-.6-18.4 8 10.2-4.8 18.4-3.9z" />
              <path
                d="M21 1c1.2 6.4 2.4 7.6 8.5 8.8C23.4 11 22.2 12.2 21 18.6 19.8 12.2 18.6 11 12.5 9.8 18.6 8.6 19.8 7.4 21 1Z"
                fill="var(--gold)"
              />
            </svg>
            Forge Studio
          </Link>
          <nav
            className="studio-nav"
            aria-label={t({ de: "Hauptnavigation", en: "Main navigation" })}
          >
            {sections.map(({ href, label, icon: Icon, id }) => (
              <Link
                key={href}
                href={href}
                aria-label={label}
                title={label}
                aria-current={pathname === "/books" && filter === id ? "page" : undefined}
              >
                <Icon size={17} />
                <span>{label}</span>
              </Link>
            ))}
          </nav>
          <div className="header-actions">
            {pathname === "/books" && (
              <MediaStudio
                compact
                label={t({ de: "Persönliche Mediathek", en: "Personal media library" })}
                context={() => ({
                  area: "idea",
                  text: "",
                  title: t({ de: "Freier Entwurf", en: "Free draft" }),
                })}
              />
            )}
            <LanguageToggle />
            <ModeToggle />
            <Link
              href="/settings"
              aria-label={settings}
              title={settings}
              aria-current={pathname === "/settings" ? "page" : undefined}
            >
              <Settings2 size={19} />
            </Link>
          </div>
        </div>
      </header>
    </>
  );
}
