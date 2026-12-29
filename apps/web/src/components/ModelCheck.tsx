"use client";
import { useState } from "react";
import { useI18n } from "./locale-provider";
import { Button } from "./ui/button";
import { Activity, Loader2 } from "lucide-react";

export default function ModelCheck({ bookId, ready }: { bookId?: string; ready: boolean }) {
  const { t } = useI18n();
  const [loading, setLoading] = useState(false);
  const [feedback, setFeedback] = useState("");
  async function check() {
    setLoading(true);
    setFeedback("");
    try {
      const result = await fetch("/api/settings/check", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ bookId }),
      });
      if (!result.ok) {
        if ([401, 403].includes(result.status))
          setFeedback(
            t({
              de: "Zugriff verweigert. Prüfe deinen Schlüssel.",
              en: "Access denied. Check your key.",
            }),
          );
        else if (result.status === 429)
          setFeedback(t({ de: "Anfragelimit erreicht.", en: "Rate limit reached." }));
        else
          setFeedback(
            t({
              de: "Keine gültige Antwort. Prüfe Endpunkt und Modell.",
              en: "No valid reply. Check endpoint and model.",
            }) +
              " (" +
              result.status +
              ")",
          );
        return;
      }
      const { duration } = await result.json();
      setFeedback(t({ de: "Modell antwortet", en: "Model responded" }) + " · " + duration + " ms");
    } catch {
      setFeedback(t({ de: "Verbindung fehlgeschlagen", en: "Connection failed" }));
    } finally {
      setLoading(false);
    }
  }
  return (
    <div className="model-check">
      <Button type="button" variant="outline" disabled={!ready || loading} onClick={check}>
        {loading ? <Loader2 size={16} className="animate-spin" /> : <Activity size={16} />}
        {t({ de: "Modell testen", en: "Test model" })}
      </Button>
      <span role="status">
        {ready
          ? feedback ||
            t({
              de: "Sendet eine kurze Testfrage ohne Buchdaten. Kosten möglich.",
              en: "Sends one short test without book data. Charges may apply.",
            })
          : t({
              de: "Speichere zuerst Modell und Zugangsdaten.",
              en: "Save model and credentials first.",
            })}
      </span>
    </div>
  );
}
