# Forge Studio

### Von der ersten Idee zum fertigen Manuskript

Forge Studio bündelt Manuskript, Figuren, Handlung und Weltenbau. Die Bibliothek bringt dich direkt zum letzten Kapitel. Für neue Projekte kannst du mit einem Genre starten, ein Manuskript importieren oder den optionalen KI-Assistenten nutzen.

![Forge Studio Bibliothek](docs/screenshots/library-desktop.webp)

| Schreiben | Planen | Dranbleiben |
| --- | --- | --- |
| Rich-Text-Editor, Fokusmodus, automatisches Speichern | Kapitel, Figurenbeziehungen, Handlung und Weltenbau | Tagesziele, Manuskriptziel und schneller Wiedereinstieg |
| Lokale Entwürfe mit Wiederherstellung nach Speicherfehlern | Story-Wizard und KI-Assistenz mit deinem Anbieter | Favoriten, Genre-Filter, Karten- und Listenansicht |

<details>
<summary>Ein Blick ins Schreibstudio</summary>

![Bibliothek im Dunkelmodus](docs/screenshots/library-dark-desktop.webp)

![Bucharbeitsbereich](docs/screenshots/overview-desktop.webp)

![Neues Buchprojekt](docs/screenshots/creation-desktop.webp)

![Editor mit anpassbarer Schreibansicht](docs/screenshots/editor-desktop.webp)

![Ruhiger Fokusmodus](docs/screenshots/focus-desktop.webp)

![Lokale Textstände mit Vorschau](docs/screenshots/history-desktop.webp)

![Lektorat mit Versionsvergleich](docs/screenshots/review-desktop.webp)

</details>

**Schreibansicht:** Im Kapitel oder direkt im Fokusmodus kannst du über das T-Symbol Schriftart, Größe und Satzbreite wählen. Diese Einstellungen betreffen nur die Ansicht, nicht die exportierte Datei. Die Schriften DM Sans und Source Serif 4 werden lokal mitgeliefert (Lizenzen in `apps/web/src/assets/fonts/`).

> Favoriten, Schreibansicht, Schreibziele, zuletzt geöffnete Kapitel, Wiederherstellungsentwürfe und Textstände werden im Browser auf dem jeweiligen Gerät gespeichert. Das Manuskript wird weiterhin in der Datenbank gespeichert. Lokale Entwürfe ersetzen kein regelmäßiges Backup.

**Shortcuts:** `Strg/⌘ + S` speichert das Kapitel, `Strg/⌘ + K` öffnet in der Bibliothek und im Buch die Suche und im Editor die Kapitelwahl, `Strg/⌘ + Shift + F` schaltet den Fokusmodus um, `Strg/⌘ + Shift + E` öffnet das Lektorat. `Esc` beendet den Fokusmodus und schließt Dialoge.

### Lektorat

Öffne **Kapitelaktionen → Lektorat** oder wähle in den **Textständen** eine Fassung und dann **Im Lektorat vergleichen**.

- **Textprüfung:** Lokale Regeln schlagen Korrekturen bei Wortwiederholungen, Abständen und Auslassungszeichen vor. Sie benötigen keinen KI-Dienst und ersetzen keine umfassende Rechtschreib- oder Grammatikprüfung. Code und verlinkter Text werden übersprungen.
- **Versionsvergleich:** Wähle eine lokale Referenz und vergleiche sie mit dem aktuellen Entwurf oder einem zweiten gespeicherten Stand. Zwei gespeicherte Fassungen lassen sich nur ansehen. Für Änderungen am Manuskript muss das Vergleichsziel der aktuelle Entwurf sein.
- **Vormerken** wählt eine einzelne Stelle aus. Mit **Anpassen** gibst du eine eigene Formulierung ein. Struktur- und Formatänderungen werden als zusammenhängende Blöcke behandelt. Das Schließen des Dialogs speichert keine Auswahl.
- Erst **Auswahl übernehmen** ändert den Kapiteltext. Der aktuelle Entwurf wird vorher lokal gesichert. Schlägt das fehl oder hat sich der Text inzwischen geändert, bleibt er unangetastet. Titel, Status, Notizen und Zusammenfassung bleiben erhalten. Die Speicherung in der Datenbank übernimmt der normale Editor.

### Textstände und Navigation

Im Kapitelmenü findest du **Textstände** und den **Textexport** des aktuellen Kapitels. Vor dem Speichern wird der vorherige Textstand lokal gesichert, höchstens alle fünf Minuten. Bis zu zehn Stände je Kapitel (zusätzlich durch ein Speicherlimit begrenzt) lassen sich mit Titel, Zusammenfassung, Notizen und Status wiederherstellen. Vorher wird der aktuelle Entwurf gesichert. Manuelle Stände kannst du jederzeit anlegen. Der Verlauf ist gerätegebunden und geht beim Löschen der Browserdaten verloren.

Die Kapitelwahl sowie die Links zum vorherigen/nächsten Kapitel und zurück ins Buch warten auf ausstehende Speicheranfragen. Bei einem Fehler bleibt der Editor geöffnet. Im Fokusmodus verschwinden Navigation und Formatierungsleiste; Wortzahl und Speicherstatus bleiben dezent sichtbar. Die gewohnten Formatierungstasten funktionieren weiterhin.

[![Next.js](https://img.shields.io/badge/Next.js-16-black?style=for-the-badge&logo=next.js)](https://nextjs.org/)
[![React](https://img.shields.io/badge/React-19-blue?style=for-the-badge&logo=react)](https://reactjs.org/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4-38B2AC?style=for-the-badge&logo=tailwind-css)](https://tailwindcss.com/)
[![pnpm](https://img.shields.io/badge/pnpm-12.31.0-E82443?style=for-the-badge&logo=pnpm)](https://pnpm.io/)

[**Deutsch**](#de-deutsch) | [**English**](#en-english)

---

<a name="de-deutsch"></a>

## Deutsch

Ein KI-gestütztes Tool zur Planung, Erstellung und Verwaltung literarischer Projekte. Von der ersten Idee bis zum druckfertigen Manuskript.

### Hauptmerkmale

- **KI Story Wizard** -- Verwandle eine Idee in ein Konzept. Die KI stellt Fragen, um Plot-Löcher zu schließen.
- **Charakter-Management** -- Erstelle komplexe Charaktere mit KI-Unterstützung.
- **Premium Editor** -- Ablenkungsfreier Schreibbereich basierend auf TipTap.
- **Welterstellung** -- Verwalte Handlungspunkte und Welt-Elemente.
- **PDF-Export** -- Exportiere dein Buch in professionellem A4-Format.

---

<a name="en-english"></a>

## English

An AI-powered toolkit for planning, creating, and managing literary projects. From the first idea to a polished manuscript.

### Key Features

- **AI Story Wizard** -- Transform an idea into a concept. The AI asks questions to fill plot holes.
- **Character Management** -- Create complex characters with AI assistance.
- **Premium Editor** -- Distraction-free writing environment powered by TipTap.
- **World Building** -- Manage plot points and world elements.
- **PDF Export** -- Export your book in professional A4 format.

---

## Voraussetzungen / Prerequisites

- **Node.js** ab 24.14 (empfohlen wird die aktuelle 24.x-LTS-Version)
- **pnpm** 12.31.0 (siehe `packageManager` in `package.json`)
- **Turso CLI** (optional, für lokale Datenbank-Entwicklung)

pnpm installieren (falls nicht vorhanden):
```bash
npm install -g pnpm@12.31.0
```

---

## Installation

### 1. Repository klonen

```bash
git clone --branch main https://github.com/storminator89/forgeIdeasBookEditor.git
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

Falls keine `.env.example` vorhanden ist, erstelle `apps/web/.env` mit folgendem Inhalt:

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

```bash
pnpm db:generate
pnpm db:push
```

Der erste Befehl erzeugt den Prisma-Client. Der zweite erstellt die SQLite-Datei bei Bedarf und synchronisiert das Schema. Das Upgrade auf Prisma 7.10.1 ändert das Schema nicht. CLI, Client und libSQL-Adapter werden im Workspace gemeinsam versioniert.

### 5. Entwicklungsserver starten

```bash
pnpm dev
```

Die App ist unter `http://localhost:3001` erreichbar. Sie ist für den lokalen Einzelplatzbetrieb ausgelegt. Schreibzugriffe erfordern dieselbe HTTP-Origin (Host und Port).

---

## KI-Konfiguration / AI Configuration

Die KI-Funktionen benötigen einen OpenAI-kompatiblen API-Endpunkt. Konfiguriere diesen in der App unter **Einstellungen** (`/settings`):

1. **API Endpoint** -- URL des KI-Providers (z.B. `https://api.openai.com/v1` oder `http://localhost:11434/v1` für Ollama)
2. **API Key** -- Dein API-Schlüssel
3. **Modell** -- Klicke auf "Modelle laden" um verfügbare Modelle vom Endpunkt abzurufen, oder gib einen Modellnamen manuell ein

### Unterstützte Provider

| Provider | Endpoint-URL | Beispiel-Modelle |
|----------|-------------|------------------|
| OpenAI | `https://api.openai.com/v1` | gpt-4o, gpt-4o-mini |
| Anthropic (via Proxy) | `https://api.anthropic.com/v1` | claude-3-5-sonnet |
| Ollama (lokal) | `http://localhost:11434/v1` | llama3, mistral |
| LM Studio (lokal) | `http://localhost:1234/v1` | beliebige GGUF-Modelle |
| OpenRouter | `https://openrouter.ai/api/v1` | diverse Modelle |

---

## Speichern und Export

Wenn zwei Tabs dasselbe Kapitel bearbeiten, weist der Server das Speichern einer veralteten Fassung zurück. Lade deinen Text im Konflikthinweis herunter, bevor du die Seite aktualisierst. Das lokale Entwurfsangebot bleibt verfügbar, sofern der Browser das Speichern zulässt.

Die KI-Antwort erscheint zuerst als Vorschau. Erst eine abgeschlossene Antwort wird am ursprünglichen Einfügepunkt übernommen, sofern sich der Text inzwischen nicht geändert hat. Bei einem Abbruch bleibt die bisherige Antwort in der Vorschau.

Die Buchvorschau lädt einen gemeinsamen Stand für PDF, EPUB und DOCX. Öffne sie nach Änderungen in einem anderen Tab erneut, um den aktuellen Stand zu exportieren.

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
| `pnpm test:browser` | Nach dem Build den Editor und Exporte in Chromium testen |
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

Erstellt mit Liebe für die Autoren von Morgen.

### Lokaler Zugriff und KI-Zugangsdaten

Die Web-App ist für einen einzelnen lokalen Benutzer bestimmt. Entwicklung und Produktionsstart binden an Loopback; Docker veröffentlicht Port 3002 nur lokal. Öffne die Anwendung über `127.0.0.1` oder `localhost`. Nicht ins LAN oder Internet weiterleiten: Die lokale Host-/Origin-Prüfung ersetzt keine Anmeldung. Auch andere Programme auf demselben Rechner gehören zur lokalen Vertrauensgrenze.

KI-Schlüssel werden serverseitig verwendet. Speichere zuerst URL und Schlüssel, bevor du die Modellliste abrufst. Beim Ändern der Provider-URL ohne neuen Schlüssel wird der alte Schlüssel entfernt. HTTP ist nur für einen lokalen Loopback-Provider zulässig. Provider-Weiterleitungen werden nicht verfolgt.
