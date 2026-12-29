# Schreiben mit Forge Studio

Ein Rundgang für ein erstes Kapitel, ein Figurenporträt und eine Lesung. Du kannst dein Buch jederzeit ohne KI weiterschreiben. Die Beispiele stammen aus dem fiktiven Projekt *Das letzte Leuchtfeuer*. Die Abbildungen zeigen die App mit einem lokalen Testanbieter. Sie belegen die Bedienung und sagen nichts über die Ergebnisqualität eines konkreten Modells aus.

[Einrichtung](../README.md#installation) · [KI](#openai-einrichten) · [Muse](#mit-muse-arbeiten) · [Feedback](#rückmeldungen-zu-einer-word-datei) · [Bilder](#ein-porträt-und-eine-szene) · [Vertonung](#eine-szene-hörbar-machen) · [Verlauf](#git-und-urheberschaft) · [Sicherung](#sichern-und-umziehen)

## In fünf Minuten ausprobieren

**Wo wird mein Buch gespeichert?** In der Desktop-App bleiben Buch und Medien auf deinem Rechner. Die private Fassung auf ChatGPT Sites speichert sie im Cloudspeicher deines angemeldeten Kontos. Beide Bibliotheken sind unabhängig. Mit einer [Projektsicherung](#ein-einzelnes-buch-übertragen) kannst du ein Buch samt Verlauf und Medien in die andere Bibliothek übertragen.

1. Wähle in einer leeren Bibliothek **Beispielbuch entdecken** und anschließend **Beispielbuch anlegen**. Das Buch gehört jetzt zu deiner Bibliothek. Der Einstieg benötigt keinen Schlüssel.
2. Öffne **Charaktere** und das Beziehungsnetz. Welche Verbindung könnte erklären, warum Mara zum Nordturm fährt? Ändere einen Eintrag und speichere die Figur.
3. Gehe über die Übersicht ins erste Kapitel. Öffne **Versionsverlauf** und wähle **Stand markieren**. Gib dem Stand den Namen *Vor dem zweiten Ende*.
4. Schreibe einen anderen Schlusssatz, speichere mit `Strg/⌘ + S` und vergleiche die Fassungen im Verlauf. Über **Kapitel wiederherstellen** kannst du den ersten Schluss zurückholen. Die Alternative bleibt erreichbar.
5. Öffne die **Vorschau** und gehe zum ersten Kapitel. Spiele die mitgelieferte Hörkulisse *Hafen bei Ebbe* ab und probiere beim Lesen den Seitenwechsel. PDF, EPUB und DOCX stehen für den Export zur Verfügung. Ein automatisch gezeigtes Genre-Motiv in der App ersetzt kein eigenes Buchcover im Export.

![Beispielbuch mit drei Figuren und ihren Porträts](screenshots/characters-desktop.webp)

Für einen eigenen Roman kannst du einen vorhandenen Text importieren, mit einem Genre beginnen oder im Assistenten eine Idee ausarbeiten. Prüfe seine Rückfragen und ändere im Konzept die Kapitelreihenfolge, Figuren und Schauplätze. Erst mit dem Anlegen des Projekts werden die Buchdaten gemeinsam gespeichert. Bilder und Aufnahmen aus der Vorbereitung liegen bis dahin in der persönlichen Mediathek.

## Ein neues Kapitel öffnen

Wähle im Buch **Neues Kapitel** oder in der Kapitelplanung **Kapitel hinzufügen**. Gib dem Kapitel oben einen Titel. Die erste Zeile unter der Werkzeugleiste ist sofort beschreibbar.

- **Zuvor** zeigt bei einem leeren Kapitel bis zu 310 Zeichen vom Schluss des letzten Kapitels mit Text vor dieser Stelle. Dazwischenliegende leere Kapitel werden übersprungen.
- **Planung** erscheint, wenn das Kapitel bereits eine Zusammenfassung, verknüpfte Figuren oder Handlungspunkte hat. **Impuls** bietet kurze Schreibübungen, die ohne KI funktionieren.
- **Selbst schreiben** setzt den Cursor in den Text. Sobald du schreibst, verschwindet der Hinweis. Der frühere Absatz wird nicht ins neue Kapitel übernommen.
- **Einstieg mit Muse** bereitet aus der sichtbaren Vorgabe und dem Titel eine bearbeitbare Frage vor. Prüfe wie bei jeder Muse-Frage die Auswahl unter **Quellen prüfen**. Du kannst abbrechen, ohne einen Modellaufruf auszulösen.

![Die letzten Zeilen im neuen Kapitel](screenshots/chapter-start-desktop.webp)

## Ein Manuskript einlesen

Öffne **Neues Buch → Importieren**. Wähle eine DOCX-, Markdown- oder TXT-Datei bis 12 MB. Der Importer liest die Datei zur Vorschau ein. An dieser Stelle entsteht kein Buch und es gibt keinen KI-Aufruf. In der privaten Site wird die Datei dafür an den Server der Site übertragen.

- **Alle Überschriften** übernimmt die ersten beiden Überschriftenebenen. Die Textversion erkennt auch eigene Zeilen wie „Kapitel 1“ und „Kapitel 2“.
- **Nur Hauptebene** behält Unterüberschriften im vorigen Kapitel. Entferne den Haken einer einzelnen Überschrift, um genau diese Stelle zu verbinden. Die Überschrift bleibt im Text.
- **Ein Kapitel** fasst die Abschnitte zusammen. Ändere bei Bedarf die Titel in der Liste. Ein Vorspann vor der ersten Überschrift bleibt enthalten.

![Vor dem Import drei Kapitel festlegen](screenshots/import-desktop.webp)

Der Import übernimmt Text und unterstützte Formatierungen. Prüfe bei DOCX besonders Tabellen, Bilder, Titel, Fußnoten und komplexe Layouts am Original. Für eine Forge-Sicherung gilt der [Projekttransfer](#sichern-und-umziehen).

## Figuren, Orte und Handlung finden

Wähle **Aus Text erkennen**. In der Vorschau siehst du die Ausschnitte der ausgewählten Kapitel. Die KI erhält sie erst auf **Mit KI untersuchen**. Die App prüft, ob Name und Beleg im gewählten Text vorkommen. Eine Übereinstimmung verbürgt weder die Bedeutung noch die Richtigkeit der Beschreibung. Korrigiere den Entwurf und übernimm nur passende Einträge. Das Manuskript bleibt unverändert.

![Vorschläge mit wörtlichen Belegen](screenshots/discovery-desktop.webp)

Die **Kapitelmatrix** verbindet Planung und tatsächliche Namensnennungen. Wähle eine Zelle, prüfe die Textstelle und ändere bei Bedarf den geplanten Auftritt einer Figur oder die Zuordnung eines Handlungspunkts. **Zur Textstelle** öffnet das Kapitel bei einer passenden Nennung. Eine Erwähnung beweist keinen Auftritt. Pronomen, mehrdeutige Kurzformen und ungespeicherte Eingaben können fehlen.

![Kapitelmatrix mit geplanter und gefundener Figur](screenshots/map-desktop.webp)

Unter **Namen & Aussprache** kannst du einen zweiten Namen einer Figur oder eines Weltbegriffs zuordnen. Ohne Zuordnung bleibt der Eintrag eine reine Aussprachehilfe. Bei einer Lesung kannst du die Ersetzungen für den Sprechtext prüfen, übernehmen oder rückgängig machen. Die Schreibweise im Kapitel bleibt erhalten.

![Wörterbuch für Figuren und Schauplätze](screenshots/dictionary-desktop.webp)

![Vor der Aufnahme die Aussprache anwenden](screenshots/pronunciation-desktop.webp)

## OpenAI einrichten

- Unter **KI-Einstellungen** speicherst du einen [OpenAI-API-Schlüssel](https://platform.openai.com/api-keys) mit passendem Kontingent. Der voreingestellte Endpunkt lautet `https://api.openai.com/v1`. Ein ChatGPT-Abonnement deckt API-Aufrufe nicht ab.
- Die App fragt die Modellliste beim Einrichten und beim Öffnen der Modellauswahl neu ab. Die Liste lässt sich auch aktualisieren. Dafür wird kein Buchtext übertragen. Wähle ein freigeschaltetes Textmodell und speichere die Einstellung. Für eine neue OpenAI-Verbindung ist `gpt-6-luna` voreingestellt. Bereits gespeicherte Textmodelle werden nicht automatisch ausgetauscht. Über **Modell testen** kannst du eine kurze, möglicherweise kostenpflichtige Testfrage ohne Manuskript senden.
- Die Auswahl für Bild und Stimme wird pro Endpunkt im Browserprofil gespeichert. Du kannst das Modell bei einer einzelnen Erstellung ändern. Bei fehlender Verbindung kannst du den Zugang auch aus dem geöffneten Entwurf heraus einrichten.
- Neue und ältere Bücher ohne eigenen Schlüssel verwenden die zentralen Einstellungen. Ein **eigener Buchschlüssel** hat Vorrang. Mit **Zentrale KI verwenden** entfernst du den abweichenden Zugang für dieses Buch. Ein geänderter Endpunkt bekommt den alten Schlüssel nie automatisch.
- In der privaten Site ist nur OpenAI verfügbar. Die Site verschlüsselt deinen API-Schlüssel auf dem Server. In der Desktop-App wird die lokale Konfiguration beim ersten Start angelegt. Wer die Webversion selbst betreibt, benötigt dafür `ENCRYPTION_KEY` und muss diesen Wert sicher aufbewahren.

![Mit dem Testanbieter verfügbare Modellgruppen](screenshots/models-desktop.webp)

### Welche Modelle erscheinen?

[GET /v1/models](https://developers.openai.com/api/reference/resources/models/methods/list) liefert freigeschaltete IDs, jedoch keine komplette Liste der Fähigkeiten jedes Modells. Forge gruppiert die IDs anhand bekannter Modellfamilien und berücksichtigt datierte Versionen. Neu benannte Familien können eine Anpassung benötigen. Die Liste garantiert weder Kontingent noch Zugriff auf einen bestimmten Endpunkt.

| Einsatz | Verfahren |
| --- | --- |
| Text, Muse und Konzept | [Responses API](https://developers.openai.com/api/docs/guides/migrate-to-responses/) für aktuelle GPT-5- und GPT-6-Familien sowie ausgewählte Pro-Modelle. Chat Completions für andere kompatible Verbindungen. Fortlaufende Vorschau bei Streaming, strukturierte Ausgaben und lokale Prüfung. Pro-Modelle liefern die vollständige Antwort am Ende. |
| [Bilder](https://developers.openai.com/api/docs/guides/image-generation/) | GPT Image mit Bildbeschreibung oder Referenzen. Bei älteren DALL·E-Modellen sind die Optionen eingeschränkt. |
| [Sprachausgabe](https://developers.openai.com/api/docs/guides/text-to-speech/) | Wenn freigeschaltet, wird ein aktuelles GPT-Realtime-Mini-Modell bevorzugt. Für jeden Abschnitt sendet der Server den Sprechtext über einen eigenen WebSocket. Es wird kein Mikrofon benötigt. Die früheren TTS-Modelle bleiben bei entsprechender Verfügbarkeit nutzbar. |
| [Audio-Chat](https://developers.openai.com/api/docs/guides/audio/) | Kurze Interpretationen mit passenden GPT-Audio-Modellen. Diese können den Wortlaut ändern. |
| Andere IDs | Live-Übersetzung, Transkription, Moderation und Embeddings haben andere Aufgaben. Sie werden bei der Auswahl einer Vorlesestimme ausgeblendet. |

> **Modellwechsel im Januar 2027.** OpenAI [kündigt die Abschaltung](https://developers.openai.com/api/docs/deprecations/) von `tts-1`, `tts-1-hd` und `gpt-4o-mini-tts` für den 6. Januar an. Für Lesungen empfiehlt OpenAI `gpt-realtime-2.1-mini`. Wenn bei einem Wechsel die bisherige Stimme oder das Tempo nicht verfügbar ist, prüfe die Besetzung und speichere die geänderte Figur. Prüfe bei älteren Textmodellen ebenfalls die verfügbare Modellliste.

Bei Anfragen an die direkte OpenAI-Text-API verwendet die App `store: false`. Es gelten die [Datenverarbeitungsregeln des Anbieters](https://developers.openai.com/api/docs/guides/your-data/). Eine Verbindung zu einem anderen Anbieter leitet die ausgewählten Inhalte an diesen Dienst. Das Tokenlimit umfasst bei Reasoning-Modellen auch die interne Verarbeitung. Bei langen Konzepten kann ein höheres Limit nötig sein.

Bei kompatiblen Anbietern müssen die benötigten Endpunkte und Parameter verfügbar sein. Prüfe bei Fehlern zunächst den Schlüssel, Modellnamen, API-Zugriff, Abrechnung und Tokenlimit. Die [Preise](https://openai.com/api/pricing/) hängen vom Modell und der Nutzung ab. Bereits gesendete Aufträge können auch bei einem Abbruch Kosten verursachen.

## Mit Muse arbeiten

Markiere einen Satz und öffne **Muse** mit `Strg/⌘ + J`. Eine konkrete Aufgabe hilft. Zum Beispiel „Lass Mara ausweichen, ohne dass sie lügt. Behalte Perspektive und Zeitform bei.“

- Mit **Quellen prüfen** siehst du vor dem Senden, welche Auszüge die Suche im Buch vorschlägt. Entferne einzelne Fundstellen oder schalte den Buchkontext aus. Die Auswahl der Auszüge basiert auf Begriffen, Kapitel und Arbeitsbereich.
- Je nach aktivierter Funktion gehen die Frage, die Textauswahl und ihr Umfeld, Buchdaten, gewählte Auszüge und bis zu vier vorherige Frage-Antwort-Paare an den Anbieter. Der laufende Muse-Dialog wird nicht in den Git-Verlauf geschrieben. Persönliche Notizfelder gehören nicht zur automatischen Quellensuche.
- Prüfe den Wortvergleich, bevor du Text ersetzt. Du kannst auch eine Variante anfordern, eine Idee in die Notizen übernehmen oder aus einer Antwort ein Bild oder eine Lesung vorbereiten. Eine zwischenzeitlich geänderte Textstelle wird vor einer veralteten Übernahme geschützt.
- In den Formularen für Figuren, Handlung und Welt lassen sich einzelne Felder des Vorschlags auswählen und vor dem Speichern überarbeiten.
- Die **Konsistenzprüfung** der Buchübersicht arbeitet mit ausgewählten Kapiteln. Bei langen Texten verwendet sie Ausschnitte. Sie zeigt die berücksichtigte Textmenge und überprüft angezeigte Belegzitate gegen das Manuskript. Ein unauffälliger Bericht garantiert keine fehlerfreie Handlung.
- Die Stapelerstellung für leere Kapitel fragt vor dem Start nach. Sie kann mehrere kostenpflichtige Aufrufe auslösen und schreibt abgeschlossene Ergebnisse direkt in die vorgesehenen unveränderten Kapitel.

Im Kapitel kannst du **Bis zum Cursor** wählen. Dann stehen Muse nur die Frage, deine Auswahl, bis zu 4.500 Zeichen vor der Auswahl und eine Auswahl früherer Manuskriptstellen zur Verfügung. Figurenprofile, Buchplanung, Kapitelzusammenfassungen, spätere Texte, vorherige Antworten und die eigene KI-Grundanweisung werden in diesem Modus weggelassen. Er verhindert keine Vermutungen des Modells. Für andere Funktionen wie die Kapitelerstellung gelten eigene Kontextregeln.

Antworten mit einer Quellenangabe wie `[1]` öffnen den mitgesendeten Text auf Klick. Stimmen Aussage und Fundstelle wirklich überein? Wenn sich der Buchstand seit der Quellenvorschau ändert, lade die Quellen erneut.

![Ausschnitt einer zitierten Quelle aus einem früheren Kapitel](screenshots/citations-desktop.webp)

![Markierte Stelle und Vorschlag im Wortvergleich](screenshots/muse-desktop.webp)

### Satzrhythmus prüfen

Über **Lektorat → Rhythmus** zeigt Forge die Länge einzelner Sätze. Wähle eine Schwelle für lange Sätze oder prüfe Füllwörter und wiederholte Satzanfänge. Die Markierungen sind Hinweise. **Im Text öffnen** wählt die Passage im Entwurf aus. **Satz vertonen** und **Mit Muse prüfen** öffnen zuerst einen bearbeitbaren Entwurf. Die Analyse selbst läuft ohne Modell.

![Satzrhythmus und markierte Wörter](screenshots/rhythm-desktop.webp)

### Rückmeldungen zu einer Word-Datei

1. Öffne im Kapitel **Lektorat → Feedback → Lesekopie laden**. Die DOCX enthält den Kapiteltitel und den Fließtext ohne Notizen, Bilder und Zusammenfassung. Du kannst sie selbst an Testlesende weitergeben.
2. Bitte darum, einzelne Textstellen in Word zu markieren und die Kommentarfunktion zu verwenden. Änderungen im Modus „Änderungen nachverfolgen“ werden nicht übernommen.
3. Über **Kommentare öffnen** liest der Browser die zurückgeschickte DOCX ein. Die Datei bleibt dabei auf dem Gerät. Eine Datei darf bis zu 16 MB und 500 Kommentare haben. Die Texte und Markierungen der Kommentare müssen in den üblichen Word-Dokumentteilen enthalten sein.
4. Bei einem eindeutigen Treffer markiert **Im Text öffnen** die Passage im Manuskript. Fehlende, mehrdeutige oder unmarkierte Bezüge bleiben als Rückmeldung lesbar. Ein Sprung zu einer geratenen Textstelle ist ausgeschlossen.
5. Mit **Als Notiz übernehmen** speicherst du einen Kommentar mit Namen und Zitat in den Kapitelnotizen. Das ist eine eigene Änderung im Versionsverlauf. **Mit Muse prüfen** bereitet bei geeigneten Treffern eine Frage mit dem Kommentartext vor. Prüfe Auswahl und Kontext, bevor du sie sendest. Die übrigen Kommentare verschwinden beim Verlassen des Kapitels. Bewahre die Word-Datei auf, um sie später wieder zu öffnen.

![Kommentar und passender Satz aus einer zurückgeschickten Lesekopie](screenshots/feedback-desktop.webp)

## Ein Porträt und eine Szene

1. Öffne **Porträt & Stimme** im Figurenformular. Der Bildentwurf nutzt auch die gerade eingegebenen Angaben. Prüfe den Text und ergänze etwa „Spätes Winterlicht, vom Wind gerötete Wangen, eine Messingpfeife am Kragen“.
2. Optional kannst du mit **Bildidee ausarbeiten** einen Textvorschlag einholen. Das ist eine eigene Anfrage an das Textmodell. Prüfe den Vorschlag oder verwirf ihn. Der Bildauftrag erfolgt separat.
3. Wähle Stil, Format und Qualität. Importiere bei Bedarf eigene PNG-, JPEG- oder WebP-Dateien. Der Import speichert die Vorlage in deiner Mediathek, bei ChatGPT Sites also in der privaten Cloud. Beim Generieren werden die sichtbare Beschreibung und die ausgewählten Referenzen an den Anbieter gesendet. Es sind bis zu vier Bilder mit jeweils höchstens 12 MiB und zusammen höchstens 32 MiB möglich.
4. Klicke **Bild erstellen**. Das Ergebnis liegt in der Mediathek. Mit **Als Porträt verwenden** setzt du es ins Formular ein. Speichere die Figur anschließend.
5. Öffne im Kapitel eine Szene und füge über **Figur zur Beschreibung hinzufügen** Mara hinzu. Das Atelier kann ihr vorhandenes Porträt aus der Mediathek als Referenz auswählen. Kontrolliere die angehängten Bilder. Antippen entfernt eine Referenz. Ähnlichkeit über verschiedene Szenen hinweg ist nicht garantiert.

![Maras Porträt im Medienatelier zur Übernahme bereit](screenshots/portrait-desktop.webp)

![Szenenbeschreibung mit zwei sichtbaren Bildvorlagen](screenshots/illustration-desktop.webp)

Du erreichst das Atelier auch aus der Bibliothek, dem Buchkonzept, der Übersicht, Figuren, Handlung, Welt, Vorschau und Muse. Was du mit einem Bild direkt tun kannst, richtet sich nach dem geöffneten Bereich. Im Editor kannst du es ins Kapitel einsetzen. In der Übersicht lässt es sich als Cover wählen.

## Eine Szene hörbar machen

Öffne im Profil einer Figur die Vertonung. Schreibe einen Satz in ihrer Stimme oder nutze **Stimmprobe schreiben**. Der Textvorschlag löst noch keinen Audioauftrag aus. Prüfe den Sprechtext, wähle Stimme und Tempo, ergänze bei passenden Modellen eine Regieanweisung und hör dir das Ergebnis an. Realtime erlaubt ein Tempo von 0,5 bis 1,5. Mit **Stimme für Figur übernehmen** überträgst du die Einstellungen ins Formular. Speichere die Figur.

Für eine Lesung eignen sich etwa zwei deutlich gekennzeichnete Dialogzeilen.

> »Hast du es auch gesehen?«, fragte Mara.
>
> »Nur das zweite Licht«, antwortete Inez.

Wähle im Kapitel ein Realtime- oder TTS-Modell und **Mit verteilten Rollen**. Forge erkennt einfache Sprecherangaben lokal. Prüfe die Zuordnung für jede Zeile. Uneindeutige Stellen bleiben bei der Grundstimme. Wenn du den Sprechtext bearbeitest, wird die Rollenverteilung neu vorbereitet.

![Zuordnung von Dialog und Erzählstimme vor dem Vertonen](screenshots/voices-desktop.webp)

Die App zeigt die geplante Zahl an Aufrufen an. Aufeinanderfolgende Passagen mit derselben Besetzung können gemeinsam vertont werden. Realtime erzeugt WAV mit 24 kHz. Die ältere Speech API und Audio-Chat liefern bei einem einzelnen Aufruf MP3. Mehrere Abschnitte werden lokal zu einer WAV-Datei zusammengefügt. Eine Lesung ist auf 60.000 Zeichen und 32 Aufrufe begrenzt, die Rollenansicht auf 80 Textabschnitte. Für den Audio-Chat gelten 1.500 Zeichen und eine Stimme. Lade Aufnahmen separat aus der Mediathek herunter. Weise beim Veröffentlichen darauf hin, dass die Stimme KI-generiert ist.

Wenn der Anbieter ein Modelltranskript liefert, vergleicht Forge dessen Wörter mit dem Sprechtext. Satzzeichen und Großschreibung werden dabei ignoriert. Prüfe markierte Stellen durch Anhören, denn das Modelltranskript kann selbst fehlerhaft sein. Der Abgleich bleibt nur im offenen Atelier sichtbar. In der Mediathek kannst du Aufnahmen und Bilder ab vier Einträgen nach Titel, Stimme und Modell durchsuchen.

Im folgenden Beispiel hat der lokale Testanbieter im Transkript absichtlich „Zwei“ durch „Drei“ ersetzt. So wird sichtbar, wo sich der Wortlaut ändert.

![Vergleich des Sprechtextes mit dem Transkript in der Mediathek](screenshots/media-desktop.webp)

### Beim Lesen zuhören

In der **Vorschau** erscheinen die gespeicherten Aufnahmen der aufgeschlagenen Kapitel. Bei mehreren Aufnahmen kannst du zwischen ihnen wählen. Starte die Wiedergabe mit der Dreiecktaste. Das Buch lässt sich weiterblättern und ins Vollbild schalten. Der Seitenumbruch richtet sich nach der verfügbaren Fläche und der geladenen Schrift. Die App merkt sich die Textstelle beim Wechsel der Ansicht. Sehr große unteilbare Inhalte wie Tabellen lassen sich innerhalb einer Seite scrollen. Wenn das Kapitel den sichtbaren Bereich verlässt, endet seine Wiedergabe. Die Aufnahmen behalten den Text vom Aufnahmezeitpunkt. Sie aktualisieren sich bei späteren Änderungen nicht von selbst. PDF, EPUB und DOCX enthalten keine Audiospur.

![Buchvorschau mit Hörkulisse im Vollbild](screenshots/listening-desktop.webp)

## Git und Urheberschaft

Jedes Buch hat einen eigenen Git-Verlauf auf dem Zweig `main`. In der Desktop-Version liegen die Daten auf deinem Gerät. In der privaten Site werden die Versionen in der Datenbank des angemeldeten Kontos gespeichert und für den Git-Export rekonstruiert. Es gibt keinen automatischen Upload zu GitHub. In der lokalen Version werden eine Änderung und ihr Eintrag im SQLite-Journal gemeinsam gespeichert. Wenn das Git-Verzeichnis vorübergehend nicht beschreibbar ist, zeigt der Verlauf einen Hinweis. Beim erneuten Öffnen versucht die App, ausstehende Einträge nachzuholen.

| Kennzeichnung | Bedeutung |
| --- | --- |
| Ich | Manuell eingegebener oder von außen eingefügter Inhalt |
| KI | In der App erzeugter und übernommener Vorschlag |
| Ich + KI | Gemeinsame Änderungen, etwa ein übernommenes Aussehen und eine eigene Motivation |
| Markierung oder Wiederherstellung | Benannter Stand oder Sprung zu einer früheren Fassung |
| Beispiel, Import oder Ausgangsstand | Herkunft der ersten erfassten Fassung |

Die Kennzeichnung dokumentiert Aktionen innerhalb von Forge. Sie ist kein Nachweis der tatsächlichen Urheberschaft. Extern kopierter Text zählt als eigene Eingabe. Bei der Übernahme einzelner Profilfelder wird die Herkunft der geänderten Felder mitgeführt.

![Zuordnung von Änderungen an einem Figurenprofil](screenshots/credits-desktop.webp)

### Wer hat diesen Satz bearbeitet?

Wähle im **Versionsverlauf** eine Kapitelfassung und dann **Herkunft**. Die Ansicht zeigt die letzte erfasste Änderung je Wort in dieser Fassung. Tippe auf **Ich** oder **KI**, um die jeweilige Gruppe hervorzuheben. Unter **Beteiligte Stände** öffnest du den zugehörigen Git-Vergleich. Das funktioniert auch bei einer Wiederherstellung aus dem Git-Verlauf. Die Zuordnung folgt dann der gewählten Ausgangsfassung.

![Herkunft der Wörter im Kapitel](screenshots/attribution-desktop.webp)

Forge vergleicht die gespeicherten Fassungen ohne KI. Die Berechnung ignoriert reine Formatierung, Leerraum und Satzzeichen. Wiederholungen und verschobene Passagen können eine Zuordnung verfälschen. Bei langen Verläufen berücksichtigt Forge maximal 640 gespeicherte Fassungen mit zusammen 32 Millionen Zeichen. Ein Kapitel über einer Million Zeichen lässt sich weiterhin in der Änderungsansicht vergleichen. Unaufgelöste Abschnitte bleiben als **Unklar** markiert.

**Ein Kapitel zurückholen.** Suche etwa nach einem Namen oder den ersten Zeichen einer Git-ID. Der Urheberfilter gilt auch für die Suche. Wähle einen früheren Eintrag und prüfe den Vergleich. Bestätige **Kapitel wiederherstellen**. Die aktuelle Reihenfolge bleibt erhalten, ein gelöschtes Kapitel wird angehängt. Verbindungen zu inzwischen gelöschten Figuren oder Handlungspunkten erfordern die Buchwiederherstellung.

**Ein Buch zurückholen.** Über **Versionsverlauf** im Buch kannst du auch Kapitel, Figuren, Stimmen, Beziehungen, Handlung und Welt gemeinsam wiederherstellen. Zugangsdaten und Mediathek bleiben erhalten. Bei einer zwischenzeitlichen Änderung im anderen Tab musst du den Verlauf neu laden. Die vorherige Fassung bleibt erreichbar.

**Ein Feld zurückholen.** Öffne den Verlauf eines Profils und wähle den gewünschten Stand. Mit **Figur wiederherstellen** kannst du zum Beispiel nur die Stimme auswählen. Ein gelöschter Eintrag muss vollständig wiederhergestellt werden. Diese Auswahl gibt es auch für Buchdaten, Handlungspunkte und Weltbegriffe.

![Einzelne Felder eines früheren Figurenprofils auswählen](screenshots/restore-fields-desktop.webp)

**In Git ansehen.** Lade das **Git-Bundle** herunter. Verwende im folgenden Beispiel für die erste Zeile den Dateinamen deines Downloads.

```bash
git clone ./forge-BUCHID.bundle mein-roman
cd mein-roman
git log --format="%h %ad %an %s" --date=short
git show HEAD -- "*.txt"
```

Die JSON-Dateien enthalten strukturierte Daten. Zusätzlich erhält jedes Kapitel eine lesbare Textdatei. Das Bundle umfasst auch ältere, inzwischen gelöschte Texte und persönliche Notizen des gesamten Buchs. Es enthält keine Anbieterzugänge. Bilder werden über Pfade referenziert. Bewahre den Download vertraulich auf. Änderungen an einem externen Klon werden nicht zurück in die App synchronisiert.

## Sichern und umziehen

### Wenn sich ein Kapitel nicht öffnen lässt

Warte kurz, ob der Editor noch lädt. In der Ausweichansicht kannst du das Kapitel neu laden oder in das Buch zurückgehen. Lege kein zweites Kapitel an. Unter **Text sichern** erhältst du je nach Verfügbarkeit die gespeicherte Fassung, den ungespeicherten Entwurf auf diesem Gerät und den letzten abweichenden lokalen Textstand. Jede TXT-Datei enthält nur Titel und Text. Das Herunterladen ändert den Entwurf nicht.

Ist das Kapitel gelöscht, prüfe **Versionsverlauf** im Buch. Dort lassen sich frühere Stände öffnen. Sichere bei einer bevorstehenden vollständigen Wiederherstellung zuerst den aktuellen Projektstand. Lösche den Browserspeicher erst, wenn du alle benötigten lokalen Entwürfe gesichert hast.

### Ein einzelnes Buch übertragen

1. Warte auf die Speicherbestätigung. Öffne **Versionsverlauf → Projekt sichern → ZIP herunterladen**.
2. Wähle **Mit Bildern und Audio** für die in Forge gespeicherten Medien der Buchwelt und des Verlaufs. Die Alternative ohne Mediendateien lässt Bilder und Audiodateien beim Import weg. Externe Bilder werden nicht nachgeladen.
3. Öffne am Ziel **Neues Buch → Importieren** und wähle die unveränderte `.forge.zip`. Die Kopie erhält neue IDs und einen unabhängigen Git-Verlauf. Die Beziehungen, Aussprache, Ursprungsmarkierungen und Wiederherstellungspunkte werden neu zugeordnet. Die früheren Git-IDs sind im separaten Git-Bundle verfügbar.
4. Überprüfe die Kopie, bevor du das Original löschst. Prüfe insbesondere eine ältere Fassung, die Figurenstimmen und ein Bild in einem Kapitel.

![Export mit und ohne Medien](screenshots/backup-desktop.webp)

Die ZIP-Datei ist **unverschlüsselt**. Sie enthält auch private Notizen, verworfene Texte und gegebenenfalls frühere Bilder. Die Prüfsummen erkennen Übertragungsfehler. Sie bestätigen keine Urheberschaft. Öffne nur vertrauenswürdige Sicherungen. Anbieterzugänge, persönliche Mediathek außerhalb des Buches und Browserdaten werden nicht übertragen. Die Kopie nutzt die KI-Einstellungen am Ziel.

Es gelten Grenzen von 96 MB für das ZIP, 12 MB für das Projektverzeichnis in der ZIP-Datei, 5.000 Ständen und 1.000 Medien. Bei umfangreichen lokalen Bibliotheken empfiehlt sich zusätzlich die folgende vollständige Dateisicherung.

### Eine Leseprobe gestalten

Öffne **Vorschau → Export → Leseprobe gestalten**. Forge wählt Kapitel mit Text oder Bildern vor. Du kannst einzelne Kapitel abwählen. Die Kapitelnummern bleiben erhalten. Die Angaben zu Titel und Name gelten nur für die Datei. Lass den Namen für eine anonyme Fassung leer und prüfe auch den Text und die Bilder auf persönliche Angaben. Schrift im Cover ist Teil des Bildes. Du kannst das Cover und die Illustrationen getrennt weglassen.

Wähle **PDF · A5** zum Lesen, **PDF · A4** für ein Manuskript, **EPUB** für den E-Reader oder **DOCX** zum Kommentieren. Notizen, Versionsverlauf und interne Projektkennung bleiben im Studio. Die Datei wird lokal erstellt. Du entscheidest selbst, wem du sie schickst.

![Drei Kapitel als Leseprobe mit eigenem Namen und Cover auswählen](screenshots/excerpt-desktop.webp)

### Die lokale Installation sichern

Schließe die App oder stoppe den Server vor einer Dateikopie. Sichere die Daten an einem geschützten Ort.

- **Desktop** – Kopiere das gesamte Electron-Benutzerverzeichnis der App einschließlich der versteckten Datei `.env`. Bewahre den Schlüssel auch separat sicher auf.
- **Web** – Sichere die SQLite-Datei aus `DATABASE_URL`, das benachbarte Verzeichnis mit der Endung `.studio`, das Upload-Verzeichnis und den Wert von `ENCRYPTION_KEY`. Bei der Standardkonfiguration liegen sie unter `packages/db/dev.db`, `packages/db/dev.db.studio/`, `apps/web/public/uploads/` und `apps/web/.env`.
- **Docker** – Folge der [Anleitung für Daten und Uploads](../DOCKER.md). Die Git-Verzeichnisse liegen beim Standardpfad im Daten-Volume.
- **Browserprofil** – Favoriten, Ansichtsoptionen, Textstände und lokale Wiederherstellungsentwürfe bleiben gerätegebunden. Sichere ungespeicherte Texte vor einem Wechsel über den Textexport.

Das Git-Bundle allein ist keine vollständige Sicherung. Beim Löschen eines Buchs wird auch sein Verlauf gelöscht. Vor einem Update der Webversion nach der Sicherung `pnpm db:generate` und `pnpm db:push` ausführen. Für bestehende Desktop-Datenbanken ergänzt die App die vier neuen Tabellen selbst. Frühere Bearbeitungen aus der Zeit vor dem Update können nicht nachträglich rekonstruiert werden.
