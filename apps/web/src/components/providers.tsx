"use client";

import { MotionConfig } from "framer-motion";
import { ThemeProvider } from "./theme-provider";
import { Toaster } from "./ui/sonner";
import LocaleProvider from "@/components/locale-provider";
import type { Locale } from "@/lib/i18n";

type ProvidersProps = {
  children: React.ReactNode;
  initialLocale: Locale;
};

export default function Providers({ children, initialLocale }: ProvidersProps) {
  return (
    <ThemeProvider
      attribute="class"
      defaultTheme="system"
      enableSystem
      disableTransitionOnChange
      scriptProps={{ "data-suppress-hydration-warning": true }}
    >
      <LocaleProvider initialLocale={initialLocale}>
        <MotionConfig reducedMotion="user">{children}</MotionConfig>
        <Toaster richColors />
      </LocaleProvider>
    </ThemeProvider>
  );
}
