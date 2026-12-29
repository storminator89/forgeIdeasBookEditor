# Forge Studio

### Von der ersten Idee zum fertigen Manuskript

Forge Studio ist ein lokaler Arbeitsplatz für Autorinnen und Autoren. Verbinde Kapitel, Figuren und Schauplätze, illustriere eine Szene und hör dir ihren Dialog mit verteilten Rollen an. Im Git-Verlauf siehst du, was du geschrieben und welche KI-Vorschläge du übernommen hast.

**[Rundgang durch das Studio](docs/STUDIO.md)** · [Einrichtung](#installation) · [KI und Modelle](#ki-konfiguration--ai-configuration) · [Sicherung](docs/STUDIO.md#sichern-und-umziehen) · [Wettbewerbsvergleich](docs/WETTBEWERB.md)

In einer leeren Bibliothek kannst du über **Beispielbuch entdecken** den Krimi *Das letzte Leuchtfeuer* anlegen. Er enthält fünf geplante Kapitel, eine erste Szene und drei miteinander verbundene Figuren. Dafür brauchst du keinen API-Schlüssel. Öffne in der Vorschau das erste Kapitel, um die Hafenkulisse zu hören. In eigenen Büchern spielt die Vorschau die Vertonungen der aufgeschlagenen Kapitel ab.

![Forge Studio Bibliothek](docs/screenshots/library-desktop.webp)

| Schreiben | Planen | Dranbleiben |
| --- | --- | --- |
| Rich-Text-Editor, Fokusmodus, automatisches Speichern | Kapitel, Figurenbeziehungen, Handlung und Weltenbau | Tagesziele, Manuskriptziel und schneller Wiedereinstieg |
| Muse mit auswählbaren Quellen und Textvergleich | Editierbares Konzept, Bildreferenzen und Figurenstimmen | Git-Verlauf, benannte Stände und Wiederherstellung |

<details>
<summary>Ein Blick ins Schreibstudio</summary>

![Bibliothek im Dunkelmodus](docs/screenshots/library-dark-desktop.webp)

![Bucharbeitsbereich](docs/screenshots/overview-desktop.webp)

![Neues Buchprojekt](docs/screenshots/creation-desktop.webp)

![Editor mit anpassbarer Schreibansicht](docs/screenshots/editor-desktop.webp)

![Ruhiger Fokusmodus](docs/screenshots/focus-desktop.webp)

![Versionsverlauf mit KI-Änderungen](docs/screenshots/history-desktop.webp)

![Figuren und Porträts im Beispielprojekt](docs/screenshots/characters-desktop.webp)

![Dialog mit verteilten Rollen](docs/screenshots/voices-desktop.webp)

Die Aufnahmen zeigen das lokale Beispielprojekt und weitere Testbücher. Für KI-Antworten und Modelllisten wurde ein lokaler Testanbieter verwendet. Die Illustration des aufgeschlagenen Buchs, die drei Figurenporträts und das Logbuch im Beispielprojekt wurden mit KI gestaltet. Die 23 Sekunden lange Hafenkulisse stammt aus OpenAI Sound. Ihr Pegel wurde angepasst, Anfang und Ende wurden sanft ein- und ausgeblendet.

![Lektorat mit Versionsvergleich](docs/screenshots/review-desktop.webp)

</details>

Im Kapitel und im Fokusmodus stellst du über das T-Symbol Schriftart, Größe und Satzbreite ein. Das verändert ausschließlich die Ansicht. DM Sans und Source Serif 4 liegen mit ihren Lizenzen in `apps/web/src/assets/fonts/`.

| Tasten | Funktion |
| --- | --- |
| `Strg/⌘ + S` | Kapitel speichern |
| `Strg/⌘ + J` | Muse öffnen |
| `Strg/⌘ + K` | Bibliothek oder Buch durchsuchen, im Editor die Kapitelwahl öffnen |
| `Strg/⌘ + Shift + F` | Fokusmodus wechseln |
| `Strg/⌘ + Shift + E` | Lektorat öffnen |
| `Esc` | Dialog schließen oder Fokusmodus beenden |

### Mit einem vorhandenen Buch beginnen

Unter **Neues Buch → Importieren** lassen sich DOCX, Markdown und TXT einlesen. Überprüfe die Kapitelfolge, passe Titel an und lege fest, welche Zwischenüberschriften im vorigen Kapitel bleiben. Für ein bereits in Forge geschriebenes Buch kannst du eine `.forge.zip` wählen. Sie wird als Kopie mit eigenem Verlauf angelegt.

![Ein Manuskript vor dem Import gliedern](docs/screenshots/import-desktop.webp)

In der **Kapitelmatrix** kannst du geplante Auftritte, tatsächlich erwähnte Namen und Handlungspunkte vergleichen. **Aus Text erkennen** schlägt nach deiner Bestätigung Figuren und Orte mit wörtlichen Belegen vor. Im **Wörterbuch** hinterlegst du Spitznamen und die gewünschte Aussprache.

![Kapitel, Verknüpfungen und Textstellen](docs/screenshots/map-desktop.webp)

### Git-Verlauf

Öffne den **Versionsverlauf** im Buch oder im Kapitel. Über die Suche findest du auch ältere Stände nach Name oder Git-ID. **Herkunft** zeigt die letzte Textänderung pro Wort im Kapitel. Über **Beteiligte Stände** gelangst du zum zugehörigen Vergleich. Über **Stand markieren** kannst du einer Fassung einen Namen geben. Vergleiche einen Eintrag mit seiner Vorgängerfassung, dem jetzigen Stand oder einem weiteren geladenen Eintrag. Beim Wiederherstellen eines Buchs oder Kapitels bleibt die bisherige Fassung im Verlauf. Bei älteren Büchern beginnt der Verlauf ab dem ersten erfassten Stand.

> **Vertraulich behandeln.** Ein Git-Bundle enthält auch Notizen und gelöschte Texte des ganzen Buchs im Klartext. Mit **Projekt sichern** erhältst du eine in Forge importierbare ZIP-Datei mit den Fassungen und auf Wunsch den zugehörigen Medien. Beide Downloads enthalten private Manuskriptdaten. Der Verlauf bleibt lokal. Beim Löschen eines Buchs wird auch sein Verlauf gelöscht. [Mehr zu Herkunft und Sicherung](docs/STUDIO.md#git-und-urheberschaft)

### Lektorat

Öffne **Kapitelaktionen → Lektorat** oder wähle in den **Textständen** eine Fassung und dann **Im Lektorat vergleichen**.

- **Textprüfung** – Lokale Regeln schlagen Korrekturen bei Wortwiederholungen, Abständen und Auslassungszeichen vor. Sie benötigen keinen KI-Dienst und ersetzen keine umfassende Rechtschreib- oder Grammatikprüfung. Code und verlinkter Text werden übersprungen.
- **Rhythmus** – Vergleiche Satzlängen, ähnliche Anfänge und Füllwörter. Springe zur Stelle, lass sie dir vorlesen oder frage Muse nach einer Variante.
- **Feedback** – Lade eine Lesekopie als DOCX und öffne später die [Rückmeldungen zu einer Word-Datei](docs/STUDIO.md#rückmeldungen-zu-einer-word-datei) direkt an der passenden Textstelle. Der Browser wertet die Kommentare auf dem Gerät aus.
- **Versionsvergleich** – Wähle eine lokale Referenz und vergleiche sie mit dem aktuellen Entwurf oder einem zweiten gespeicherten Stand. Zwei gespeicherte Fassungen lassen sich nur ansehen. Für Änderungen am Manuskript muss das Vergleichsziel der aktuelle Entwurf sein.
- **Vormerken** wählt eine einzelne Stelle aus. Mit **Anpassen** gibst du eine eigene Formulierung ein. Struktur- und Formatänderungen werden als zusammenhängende Blöcke behandelt. Das Schließen des Dialogs speichert keine Auswahl.
- Erst **Auswahl übernehmen** ändert den Kapiteltext. Der aktuelle Entwurf wird vorher lokal gesichert. Schlägt das fehl oder hat sich der Text inzwischen geändert, bleibt er unangetastet. Titel, Status, Notizen und Zusammenfassung bleiben erhalten. Die Speicherung in der Datenbank übernimmt der normale Editor.

### Textstände und Navigation

[Ein neues Kapitel öffnen](docs/STUDIO.md#ein-neues-kapitel-öffnen) und direkt losschreiben. Bei Bedarf stehen die letzten Zeilen des vorherigen Kapitels, die Planung oder ein Schreibimpuls bereit.

Falls der Editor nicht startet, bietet die [Ausweichansicht](docs/STUDIO.md#wenn-ein-kapitel-nicht-öffnet) verfügbare Entwürfe als TXT-Datei an. Bewahre die Browserdaten bis zur Sicherung auf.

Im Kapitelmenü findest du **Textstände** und den **Textexport** des aktuellen Kapitels. Vor dem Speichern wird der vorherige Textstand lokal gesichert, höchstens alle fünf Minuten. Bis zu zehn Stände je Kapitel (zusätzlich durch ein Speicherlimit begrenzt) lassen sich mit Titel, Zusammenfassung, Notizen und Status wiederherstellen. Vorher wird der aktuelle Entwurf gesichert. Manuelle Stände kannst du jederzeit anlegen. Diese zusätzlichen Textstände sind wie Favoriten, Schreibziele, Schreibansicht und Wiederherstellungsentwürfe an das Browserprofil gebunden. Beim Löschen der Browserdaten bleiben die gespeicherten Kapitel und der Git-Verlauf in der Datenbank erhalten.

Die Kapitelwahl sowie die Links zum vorherigen/nächsten Kapitel und zurück ins Buch warten auf ausstehende Speicheranfragen. Bei einem Fehler bleibt der Editor geöffnet. Im Fokusmodus bleiben Wortzahl und Speicherstatus dezent sichtbar. Navigation und Formatierungsleiste werden ausgeblendet. Die gewohnten Formatierungstasten funktionieren weiterhin.

[![Next.js](https://img.shields.io/badge/Next.js-16-black?style=for-the-badge&logo=next.js)](https://nextjs.org/)
[![React](https://img.shields.io/badge/React-19-blue?style=for-the-badge&logo=react)](https://reactjs.org/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4-38B2AC?style=for-the-badge&logo=tailwind-css)](https://tailwindcss.com/)
[![pnpm](https://img.shields.io/badge/pnpm-12.31.0-E82443?style=for-the-badge&logo=pnpm)](https://pnpm.io/)

[**Deutsch**](#de-deutsch) | [**English**](#en-english)

---

<a name="de-deutsch"></a>

## Deutsch

### Hauptmerkmale

- **Schreiben** – TipTap mit Fokusmodus, lokalem Lektorat, automatischem Speichern und Wiederherstellung.
- **Planen** – Ein bearbeitbares Konzept, Figuren mit Beziehungen, Handlungspunkte, Welt und Kapitelkarten.
- **Muse** – Fragen mit ausgewählten Quellen stellen, Varianten vergleichen und Änderungen gezielt übernehmen.
- **Bild & Ton** – Porträts und Szenen aus dem aktuellen Entwurf, Referenzbilder, Stimmproben und mehrstimmige Lesungen.
- **Verlauf** – Git pro Buch, Herkunft von Wörtern und Feldern, Vergleich und gezieltes Wiederherstellen einzelner Eigenschaften.
- **Export** – Vorschau, PDF, EPUB, DOCX, Git-Bundle und ein transportables Forge-Projekt.

---

<a name="en-english"></a>

## English

Forge Studio is a local writing app for one person. Try **Explore sample book** in an empty library to start without an API key.

### Key Features

- Plan a book with an editable outline, chapter cards, character relationships and world notes.
- Draft and revise in a distraction-free TipTap editor with autosave and local proofreading.
- Choose sources or limit Muse to the text before the cursor, compare variants and review suggested changes before applying them.
- Use one shared OpenAI key for text, reference-based illustration and narrated scenes with saved character voices. Available model families are grouped from the provider’s model list.
- Review your edits and accepted AI contributions in each book’s local Git history. Restore a chapter or the full book while keeping later revisions.
- Export PDF, EPUB, DOCX or a separate Git bundle. Keep bundles private as they include past drafts and notes. Use **Back up project** to move an independent copy including revisions and media to another Forge installation.

---

## Voraussetzungen / Prerequisites

- **Node.js** ab 24.14 (empfohlen wird die aktuelle 24.x-LTS-Version)
- **pnpm** 12.31.0 (siehe `packageManager` in `package.json`)
- **Git** für das Klonen und die Integrationstests. Die laufende App bringt ihre eigene Git-Bibliothek mit.
- **Turso CLI** (optional, für lokale Datenbank-Entwicklung)

pnpm installieren (falls nicht vorhanden):
```bash
npm install -g pnpm@12.31.0
```

---

## Installation

### 1. Repository klonen

```bash
git clone https://github.com/storminator89/forgeIdeasBookEditor.git
cd forgeIdeasBookEditor
```

### 2. Dependencies installieren

```bash
pnpm install --frozen-lockfile
```

### 3. Umgebungsvariablen einrichten

Die App benötigt eine `.env`-Datei im Verzeichnis `apps/web/`. Erstelle diese aus der Vorlage:

```bash
cp -n apps/web/.env.example apps/web/.env
```

Erzeuge für eine neue Installation einmalig mit `openssl rand -hex 32` einen Schlüssel. Trage den Wert als `ENCRYPTION_KEY` in `apps/web/.env` ein, bevor du einen API-Schlüssel speicherst. Bei einem Update den vorhandenen Wert beibehalten. Die Vorlage enthält bereits den Datenbankpfad.

```env
# Datenbankpfad (relativ zum packages/db Verzeichnis)
DATABASE_URL="file:../../packages/db/dev.db"
```

#### Verfügbare Umgebungsvariablen

| Variable | Pflicht | Beschreibung | Standardwert |
|----------|---------|--------------|--------------|
| `DATABASE_URL` | Ja | Pfad zur SQLite-Datenbank | -- |
| `ENCRYPTION_KEY` | Für gespeicherte KI-Schlüssel | 64 Hex-Zeichen, einmal mit `openssl rand -hex 32` erzeugen und sicher aufbewahren | – |
| `NODE_ENV` | Nein | Umgebung (`development`, `production`, `test`) | `development` |

### 4. Datenbank einrichten

Bei bestehenden Installationen zuerst [Daten und Schlüssel sichern](docs/STUDIO.md#sichern-und-umziehen).

```bash
pnpm db:generate
pnpm db:push
```

Der erste Befehl erzeugt den Prisma-Client. Der zweite erstellt die SQLite-Datei bei Bedarf und synchronisiert das Schema. Neu sind die Tabellen `draft_revisions`, `studio_assets`, `character_voices` und `book_terms`. In bestehenden Desktop-Installationen legt die App fehlende Tabellen bei Bedarf selbst an.

### 5. Entwicklungsserver starten

```bash
pnpm dev
```

Die App ist unter `http://localhost:3001` erreichbar. Sie ist für den lokalen Einzelplatzbetrieb ausgelegt. Schreibzugriffe erfordern dieselbe HTTP-Origin (Host und Port).

---

## KI-Konfiguration / AI Configuration

1. Öffne **KI-Einstellungen** unter `/settings`. Speichere den OpenAI-API-Schlüssel für `https://api.openai.com/v1`. Bestehende und neue Bücher ohne eigenen Zugang nutzen die zentrale Verbindung.
2. Forge lädt die freigeschalteten Modell-IDs über [List models](https://developers.openai.com/api/reference/resources/models/methods/list) und gruppiert bekannte Familien für Text, Bilder und Sprache. Die Liste enthält keine vollständige Auskunft über unterstützte Endpunkte. Modellzugriff, Organisation und Kontingent können die tatsächliche Nutzung begrenzen.
3. Wähle ein Textmodell und speichere die Auswahl. Je nach Modell verwendet Forge die Responses API oder Chat Completions. **Modell testen** sendet eine kurze, möglicherweise kostenpflichtige Testfrage ohne Manuskript. Die Vorauswahl für Bilder und Vertonung wird auf dem Gerät gespeichert. Bei der Vertonung werden freigeschaltete GPT-Realtime-Mini-Modelle bevorzugt. Im Medienatelier kannst du sie pro Anfrage ändern.
4. Über **Einstellungen** im Buch kannst du eine eigene Verbindung wählen oder die zentrale wieder aktivieren. Ein Wechsel der Anbieter-URL ohne neuen Schlüssel entfernt die bisherigen Zugangsdaten.

Beim Laden der Modellliste geht kein Manuskript an OpenAI. Die Verwendung von KI sendet die für die Funktion nötigen Inhalte an den eingestellten Anbieter und kann Kosten verursachen. [Funktionsumfang, Grenzen und Datenschutz](docs/STUDIO.md#openai-einrichten)

---

## Speichern und Export

Wenn zwei Tabs dasselbe Kapitel bearbeiten, weist der Server das Speichern einer veralteten Fassung zurück. Lade deinen Text im Konflikthinweis herunter, bevor du die Seite aktualisierst. Das lokale Entwurfsangebot bleibt verfügbar, sofern der Browser das Speichern zulässt.

Im Editor prüfst du eine KI-Antwort vor dem Einfügen. Ändert sich der Text während der Anfrage, verhindert der Editor das Ersetzen der ursprünglichen Stelle. Die gesonderte Stapelverarbeitung schreibt nach Bestätigung direkt in leere, unveränderte Kapitel.

Die Buchvorschau lädt einen gemeinsamen Stand für PDF, EPUB und DOCX. Öffne sie nach Änderungen in einem anderen Tab erneut, um den aktuellen Stand zu exportieren.

Unter **Vorschau → Export → Leseprobe gestalten** wählst du Kapitel, Titel, Name und Bilder für eine einzelne Datei. Der Export unterstützt PDF in A5 oder A4, EPUB und DOCX. Die für den PDF-Satz mitgelieferten Schriften [Source Serif 4](https://github.com/adobe-fonts/source-serif/tree/release/TTF) stehen unter der [SIL Open Font License](apps/web/public/atelier/SourceSerif4-OFL.txt).

## Desktop und Docker

Die installierte Desktop-App nutzt standardmäßig `127.0.0.1:3000`. Bei einem Portkonflikt kann `PORT` geändert werden. Lokale Entwürfe sind an die jeweilige Browser-Origin gebunden. Die Desktop-App speichert Datenbank, Uploads und Schlüssel im Electron-Benutzerverzeichnis. Beim ersten Start kopiert sie eine leere Datenbank aus dem Build. Das vorhandene Benutzerverzeichnis bleibt bei Updates erhalten. Für Backups die App schließen und das gesamte Verzeichnis einschließlich `.env` sichern.

Die Anleitung für Container steht in [DOCKER.md](DOCKER.md).

## Befehle / Commands

| Befehl | Beschreibung |
|--------|--------------|
| `pnpm install` | Alle Dependencies installieren |
| `pnpm dev` | Web-App auf Port 3001 starten |
| `pnpm dev:web` | Nur die Next.js App starten |
| `pnpm build` | Prisma-Client, Next.js-Standalone-Bundle und Electron-Anwendung bauen |
| `pnpm test` | Lokale Tests inklusive Sicherheitsprüfungen, Editor und KI-Streams |
| `pnpm test:integration` | Nach dem Build die Produktions-API mit isolierter SQLite-Datenbank und lokalem KI-Testserver prüfen |
| `pnpm verify` | Build, Typprüfung, lokale Tests und API-Integrationstests |
| `pnpm test:browser` | Nach dem Build Schreibabläufe, KI, Medien, Git und Exporte in Chromium testen |
| `SCREENSHOTS_DIR=/tmp/forge-shots pnpm screenshots` | Nach dem Build Ansichten mit isolierten Testdaten aufnehmen |
| `pnpm desktop:dev` | Electron mit dem lokalen Next.js-Entwicklungsserver starten |
| `pnpm desktop:pack` | Anwendung für die aktuelle Plattform unter `dist-installers/` entpackt bereitstellen |
| `pnpm desktop:dist` | Installationspakete für die aktuelle Plattform erzeugen |
| `pnpm check-types` | TypeScript-Prüfung |
| `pnpm db:push` | Prisma-Schema auf DB anwenden |
| `pnpm db:generate` | Prisma-Client generieren |
| `pnpm db:studio` | Prisma Studio öffnen |
| `pnpm db:local` | Lokale SQLite via Turso dev starten |

---

## Projektstruktur / Project Structure

```text
.
├── apps/
│   ├── desktop/              # Electron und Packaging
│   └── web/                  # Next.js Web App (App Router)
│       ├── src/
│       │   ├── app/          # Seiten & API-Routen
│       │   ├── components/   # UI-Komponenten
│       │   └── lib/          # Hilfsfunktionen
│       ├── public/           # Statische Assets
│       └── .env              # Umgebungsvariablen (wird hier gespeichert!)
├── packages/
│   ├── db/                   # Prisma Schema & Datenbank-Client
│   │   ├── prisma/
│   │   │   ├── schema/       # Prisma-Schema-Dateien
│   │   │   └── generated/    # Generierter Prisma-Client
│   │   └── dev.db            # SQLite-Datenbank (lokal)
│   ├── env/                  # Zentrale Env-Validierung
│   └── config/               # Shared TypeScript-Konfiguration
└── pnpm-workspace.yaml       # Workspace-Konfiguration
```

---

## Häufige Probleme / Troubleshooting

### Editor und Exporte testen

```bash
pnpm verify
pnpm --filter web exec playwright install chromium
pnpm test:browser
```

Alternativ kannst du mit `CHROMIUM_PATH` auf eine vorhandene Chromium-Installation verweisen. Die Browser- und API-Tests starten jeweils einen eigenen Server mit einer temporären Datenbank. Die KI-Tests verwenden ausschließlich einen lokalen Testserver.

### Lektorat testen

```bash
node --test apps/web/tests/editorial-review.test.cjs apps/web/tests/editorial-rules.test.cjs
```

### Sicherheitsprüfungen / Security checks

```bash
pnpm audit
pnpm test:security
```

Die Sicherheitstests prüfen unter anderem DOCX-Import, fehlerhafte XML-Daten, Cache-Regeln und das HTTP-/HTTPS-Proxyverhalten des Desktop-Downloaders. Das Lockfile darf die entfernten Pakete `braces`, `sprintf-js` und `shadcn` nicht erneut einführen.

Die UI verwendet die lokal übernommene CSS-Datei `apps/web/src/styles/ui-primitives.css` mit beiliegender MIT-Lizenz. Das vollständige shadcn-CLI-Paket ist dafür nicht erforderlich. Die noch nötigen Versionsvorgaben für transitive Abhängigkeiten stehen in `pnpm-workspace.yaml`.

Die über pnpm verwalteten Dateien in `patches/` sichern die Cache-Regeln und passen Mammoth an die aktuelle XML-Parser-API an. Bei Paketupdates diese Patches und die Regressionstests gemeinsam prüfen; die sichere XML-Parser-Version beibehalten.

### "no such table: global_settings"

Die Datenbank existiert noch nicht oder ist leer. Führe aus:
```bash
pnpm db:push
```

### Prisma Client Fehler nach Schema-Änderung

```bash
pnpm db:generate
```

### "Invalid environment variables"

Stelle sicher, dass `apps/web/.env` existiert und `DATABASE_URL` gesetzt ist. Siehe Abschnitt [Umgebungsvariablen einrichten](#3-umgebungsvariablen-einrichten).

### Port 3001 bereits beendet

Ändere den Port in `apps/web/package.json` im `dev`-Script oder stoppe den anderen Prozess.

---

### Lokaler Zugriff und KI-Zugangsdaten

Die Web-App ist für einen einzelnen lokalen Benutzer bestimmt. Entwicklung und Produktionsstart binden an Loopback. Docker veröffentlicht Port 3002 nur lokal. Öffne die Anwendung über `127.0.0.1` oder `localhost`. Leite den Zugriff weder ins LAN noch ins Internet weiter. Die lokale Host-/Origin-Prüfung ersetzt keine Anmeldung. Auch andere Programme auf demselben Rechner gehören zur lokalen Vertrauensgrenze.

KI-Schlüssel werden serverseitig verwendet. Nach dem Speichern der Zugangsdaten ruft die App die Modellliste automatisch ab. Beim Ändern der Provider-URL ohne neuen Schlüssel wird der alte Schlüssel entfernt. HTTP ist nur für einen lokalen Loopback-Provider zulässig. Provider-Weiterleitungen werden nicht verfolgt.
