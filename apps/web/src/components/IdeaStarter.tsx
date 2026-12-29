"use client";
import { useState } from "react";
import { Dices, Plus } from "lucide-react";
import { useI18n } from "./locale-provider";
import { genres } from "@/lib/library";

const seeds = [
  {
    de: "Die Karte endet an einem Wasserfall. Dahinter hat jemand den Weg mit frischer Kreide markiert.",
    en: "The map ends at a waterfall. Someone marked the trail beyond it in fresh chalk.",
  },
  {
    de: "Venedig, 1512. Eine Setzerin entdeckt im Druckstock eines Gebetbuchs den Grundriss eines geheimen Gefängnisses.",
    en: "Venice, 1512. A typesetter finds a plan of a secret prison hidden in the printing block of a prayer book.",
  },
  {
    de: "Am letzten Tag der Mission meldet sich die Erde zum ersten Mal seit dreißig Jahren. Sie bittet die Crew, nicht zurückzukehren.",
    en: "On the last day of the mission, Earth breaks thirty years of silence. It asks the crew never to return.",
  },
  {
    de: "Jeden Montag geht eine neue Vermisstenanzeige ein. Die Vermisste ist immer dieselbe Frau. Heute steht sie am Empfang.",
    en: "Every Monday, a new missing person report arrives for the same woman. Today she walks into the station.",
  },
  {
    de: "Zwei Fremde erben ein altes Kino. Beide kennen das Ende des Films, der dort nie gezeigt werden durfte.",
    en: "Two strangers inherit an old cinema. Both know the ending of the film that was never allowed to screen there.",
  },
  {
    de: "Die königliche Kartografin zeichnet aus Versehen eine Insel ein. Am nächsten Morgen liegt ein Schiff von dort im Hafen.",
    en: "The royal cartographer draws an island by mistake. The next morning a ship from that island is in the harbor.",
  },
];

export default function IdeaStarter({ genre, onUse }: { genre: string; onUse: (text: string) => void }) {
  const { t } = useI18n();
  const [index, setIndex] = useState<number>();
  const match = genres.findIndex((g) => g.de === genre || g.en === genre);
  const current = index ?? (match < 0 ? 0 : match);
  return (
    <aside className="idea-starter">
      <button type="button" onClick={() => setIndex((current + 1) % seeds.length)}>
        <Dices size={16} /> {t({ de: "Anderer Impuls", en: "Another idea" })}
      </button>
      <p>{t(seeds[current])}</p>
      <button type="button" onClick={() => onUse(t(seeds[current]))}>
        <Plus size={14} />
        {t({ de: "Zur Beschreibung hinzufügen", en: "Append to description" })}
      </button>
    </aside>
  );
}
