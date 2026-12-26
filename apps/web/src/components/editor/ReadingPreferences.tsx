"use client";

import { useEffect, useState } from "react";
import { Popover } from "@base-ui/react/popover";
import { Minus, Plus, RotateCcw, Type } from "lucide-react";
import { useI18n } from "@/components/locale-provider";

type Preferences = {
  font: "serif" | "sans";
  size: number;
  width: "narrow" | "normal" | "wide";
};

const key = "forge-editor-typography";
const initial: Preferences = { font: "serif", size: 19, width: "normal" };

export function useReadingPreferences() {
  const [values, setValues] = useState(initial);
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(key) || "null");
      if (
        saved &&
        ["serif", "sans"].includes(saved.font) &&
        ["narrow", "normal", "wide"].includes(saved.width) &&
        Number.isInteger(saved.size) &&
        saved.size >= 15 &&
        saved.size <= 26
      ) {
        setValues({ font: saved.font, size: saved.size, width: saved.width });
      }
    } catch {
      /* Retain defaults when storage isn't available. */
    }
  }, []);
  const change = (patch: Partial<Preferences>) => {
    const next = { ...values, ...patch };
    setValues(next);
    try {
      localStorage.setItem(key, JSON.stringify(next));
    } catch {
      /* Current session only. */
    }
  };
  return { values, change };
}

export function ReadingPreferences({
  values,
  change,
}: ReturnType<typeof useReadingPreferences>) {
  const { t } = useI18n();
  const label = t({ de: "Schreibansicht", en: "Writing view" });
  return (
    <Popover.Root>
      <Popover.Trigger
        className="reading-button"
        title={label}
        aria-label={label}
      >
        <Type size={18} />
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Positioner align="end" sideOffset={10} className="z-50">
          <Popover.Popup className="reading-settings">
            <Popover.Title>{label}</Popover.Title>
            <Popover.Description>
              {t({
                de: "Nur auf diesem Gerät. Der Export bleibt unverändert.",
                en: "On this device only. Exports stay unchanged.",
              })}
            </Popover.Description>
            <fieldset>
              <legend>{t({ de: "Schrift", en: "Typeface" })}</legend>
              <div>
                {(["serif", "sans"] as const).map((font) => (
                  <button
                    key={font}
                    aria-pressed={values.font === font}
                    onClick={() => change({ font })}
                    className={font === "serif" ? "font-serif" : "font-sans"}
                  >
                    {font === "serif" ? "Source Serif" : "DM Sans"}
                  </button>
                ))}
              </div>
            </fieldset>
            <fieldset>
              <legend>{t({ de: "Schriftgröße", en: "Font size" })}</legend>
              <div>
                <button
                  aria-label={t({ de: "Kleiner", en: "Smaller" })}
                  disabled={values.size <= 15}
                  onClick={() => change({ size: values.size - 1 })}
                >
                  <Minus size={16} />
                </button>
                <output>{values.size} px</output>
                <button
                  aria-label={t({ de: "Größer", en: "Larger" })}
                  disabled={values.size >= 26}
                  onClick={() => change({ size: values.size + 1 })}
                >
                  <Plus size={16} />
                </button>
              </div>
            </fieldset>
            <fieldset>
              <legend>{t({ de: "Satzbreite", en: "Line width" })}</legend>
              <div>
                {(
                  [
                    ["narrow", t({ de: "Schmal", en: "Narrow" })],
                    ["normal", "Normal"],
                    ["wide", t({ de: "Breit", en: "Wide" })],
                  ] as const
                ).map(([width, name]) => (
                  <button
                    key={width}
                    aria-pressed={values.width === width}
                    onClick={() => change({ width })}
                  >
                    {name}
                  </button>
                ))}
              </div>
            </fieldset>
            <button onClick={() => change(initial)}>
              <RotateCcw size={14} /> {t({ de: "Zurücksetzen", en: "Reset" })}
            </button>
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}
