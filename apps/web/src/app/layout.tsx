import type { Metadata } from "next";

import localFont from "next/font/local";

import "../index.css";
import "../styles/atelier.css";
import "../styles/muse.css";
import "../styles/media.css";
import "../styles/history.css";
import "../styles/import.css";
import "../styles/story.css";
import "../styles/story-map.css";
import "../styles/edition.css";
import Header from "@/components/header";
import WorkspaceShell from "@/components/workspace-shell";
import Providers from "@/components/providers";
import { getRequestLocale } from "@/lib/locale";

const sans = localFont({
  src: "../assets/fonts/dm-sans-latin-wght-normal.woff2",
  weight: "100 900",
  variable: "--font-studio",
  display: "swap",
});

const serif = localFont({
  src: [
    {
      path: "../assets/fonts/source-serif-4-latin-wght-normal.woff2",
      weight: "200 900",
      style: "normal",
    },
    {
      path: "../assets/fonts/source-serif-4-latin-wght-italic.woff2",
      weight: "200 900",
      style: "italic",
    },
  ],
  variable: "--font-literary",
  display: "swap",
  adjustFontFallback: "Times New Roman",
});

export const metadata: Metadata = {
  title: {
    default: "Forge Studio · Dein Schreibstudio",
    template: "%s · Forge Studio",
  },
  description:
    "Von der ersten Idee zum fertigen Manuskript. Dein kreatives Schreibstudio für Bücher, Charaktere und Welten – mit KI an deiner Seite.",
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const locale = await getRequestLocale();

  return (
    <html
      lang={locale}
      className={`${sans.variable} ${serif.variable}`}
      suppressHydrationWarning
    >
      <body className="antialiased" suppressHydrationWarning>
        <Providers initialLocale={locale}>
          <div className="studio-app">
            <Header />
            <WorkspaceShell>{children}</WorkspaceShell>
          </div>
        </Providers>
      </body>
    </html>
  );
}
