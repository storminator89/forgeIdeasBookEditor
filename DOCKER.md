# Docker Deployment / Docker-Bereitstellung

[**Deutsch**](#de-deutsch) | [**English**](#en-english)

---

<a name="de-deutsch"></a>

## Deutsch

### Schnellstart

Lege beim ersten Start einmalig `ENCRYPTION_KEY` mit 64 Hex-Zeichen in der `.env` im Projektverzeichnis ab. Erzeuge den Wert mit `openssl rand -hex 32`. Behalte bei Updates den bisherigen Schlüssel, damit sich die gespeicherten KI-Zugangsdaten weiterhin lesen lassen.

```bash
docker compose up -d
```

Die App ist dann auf dem Docker-Host unter `http://127.0.0.1:3002` oder `http://localhost:3002` erreichbar. Compose veröffentlicht Port 3002 nur auf der Host-Loopback-Adresse.

Die App ist ein lokales Einzelplatzwerkzeug ohne Benutzeranmeldung. Nicht über eine öffentliche Portfreigabe, einen Reverse-Proxy, einen Tunnel oder ein gemeinsam genutztes Docker-Netz zugänglich machen. Andere Programme mit Zugriff auf die lokale App liegen innerhalb ihrer Vertrauensgrenze.

### Image bauen

```bash
docker compose build
```

Nur falls der Build ein zusätzliches CA-Zertifikat benötigt, etwa hinter einem TLS-Proxy, bindest du es für die Paketinstallation als BuildKit-Secret ein. Es gelangt nicht in das fertige Image.

```bash
docker build --secret id=build-ca,src=/pfad/zur/ca.pem -f docker/Dockerfile -t forge-studio:local .
```

### Umgebungsvariablen

| Variable | Pflicht | Beschreibung | Standardwert |
|----------|---------|--------------|--------------|
| `DATABASE_URL` | Ja | Pfad zur SQLite-Datei | `file:/app/data/dev.db` |
| `ENCRYPTION_KEY` | Ja | Verschluesselungs-Key fuer API-Keys (64 Hex-Zeichen) | - |
| `NODE_ENV` | Nein | Umgebung | `production` |
| `PORT` | Nein | Server-Port | `3000` |
| `HOSTNAME` | Nein | Interne Bind-Adresse im Container; nicht die Host-Portfreigabe | `0.0.0.0` |

### Persistente Daten

| Volume | Container-Pfad | Zweck |
|--------|---------------|-------|
| `app-data` | `/app/data` | SQLite-Datenbank und lokale Git-Verläufe |
| `app-uploads` | `/app/public/uploads` | Hochgeladene und erzeugte Bilder sowie Vertonungen |

### Befehle

```bash
# Starten
docker compose up -d

# Stoppen
docker compose down

# Logs anzeigen
docker compose logs -f web

# Nach Code-Änderungen neu bauen
docker compose build --no-cache
docker compose up -d

# Shell-Zugang
docker compose exec web sh
```

### Sicherung (Backup)

Sichere den Schlüssel separat. Der folgende Ablauf stoppt die App kurz für eine konsistente Kopie.

```bash
backup="backup-$(date +%Y%m%d-%H%M%S)"
mkdir -m 700 "$backup"
docker compose stop web
docker compose cp web:/app/data "$backup/data"
docker compose cp web:/app/public/uploads "$backup/uploads"
docker compose start web
```

### Fehlerbehebung

**Container startet nicht:**
```bash
docker compose logs web
```

**Datenbank prüfen**

`docker compose ps` zeigt den Gesundheitsstatus. `/api/health` prüft den Datenbankzugriff. Eine vorhandene Datenbank wird beim Start nicht ersetzt.

---

<a name="en-english"></a>

## English

### Quick Start

Before the first start, generate a 64-digit hex value with `openssl rand -hex 32` and save it as `ENCRYPTION_KEY` in the project root `.env`. Keep the same key across updates to retain access to saved provider credentials.

```bash
docker compose up -d
```

Use `http://127.0.0.1:3002` or `http://localhost:3002` on the Docker host. Compose publishes port 3002 on the host's loopback address only.

The app is a local, single-user tool without account authentication. Do not expose it through public port publishing, a reverse proxy, a tunnel, or a shared Docker network. Other processes able to reach the local app are inside its trust boundary.

### Build the Image

```bash
docker compose build
```

### Environment Variables

| Variable | Required | Description | Default |
|----------|----------|-------------|---------|
| `DATABASE_URL` | Yes | SQLite file path | `file:/app/data/dev.db` |
| `ENCRYPTION_KEY` | Yes | Encryption key for API keys (64 hex chars) | - |
| `NODE_ENV` | No | Environment mode | `production` |
| `PORT` | No | Server port | `3000` |
| `HOSTNAME` | No | Listener inside the container, not the host port-publishing address | `0.0.0.0` |

### Persistent Data

| Volume | Container Path | Purpose |
|--------|---------------|---------|
| `app-data` | `/app/data` | SQLite database and local Git repositories |
| `app-uploads` | `/app/public/uploads` | User-uploaded images |

### Commands

```bash
# Start
docker compose up -d

# Stop
docker compose down

# View logs
docker compose logs -f web

# Rebuild after code changes
docker compose build --no-cache
docker compose up -d

# Shell access
docker compose exec web sh
```

### Backup

Back up the key separately. Stop the app briefly to make a consistent copy.

```bash
backup="backup-$(date +%Y%m%d-%H%M%S)"
mkdir -m 700 "$backup"
docker compose stop web
docker compose cp web:/app/data "$backup/data"
docker compose cp web:/app/public/uploads "$backup/uploads"
docker compose start web
```

### Troubleshooting

**Container won't start:**
```bash
docker compose logs web
```

**Check database access**

Use `docker compose ps` to see the health status. `/api/health` checks database access. Startup preserves the existing database.
