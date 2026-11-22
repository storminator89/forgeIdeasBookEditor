# Docker Deployment / Docker-Bereitstellung

[**Deutsch**](#de-deutsch) | [**English**](#en-english)

---

<a name="de-deutsch"></a>

## Deutsch

### Schnellstart

```bash
docker compose up -d
```

Die App ist dann auf dem Docker-Host unter `http://127.0.0.1:3002` oder `http://localhost:3002` erreichbar. Compose veröffentlicht Port 3002 nur auf der Host-Loopback-Adresse.

Die App ist ein lokales Einzelplatzwerkzeug ohne Benutzeranmeldung. Nicht über eine öffentliche Portfreigabe, einen Reverse-Proxy, einen Tunnel oder ein gemeinsam genutztes Docker-Netz zugänglich machen. Andere Programme mit Zugriff auf die lokale App liegen innerhalb ihrer Vertrauensgrenze.

### Image bauen

```bash
docker compose build
```

### Umgebungsvariablen

| Variable | Pflicht | Beschreibung | Standardwert |
|----------|---------|--------------|--------------|
| `DATABASE_URL` | Ja | Pfad zur SQLite-Datei | `file:/app/data/dev.db` |
| `ENCRYPTION_KEY` | Ja | Verschluesselungs-Key fuer API-Keys (64 Hex-Zeichen) | - |
| `NODE_ENV` | Nein | Umgebung | `production` |
| `PORT` | Nein | Server-Port | `3000` |
| `HOSTNAME` | Nein | Interne Bind-Adresse im Container; nicht die Host-Portfreigabe | `0.0.0.0` |

**Key generieren:**
```bash
openssl rand -hex 32
```

In `.env`-Datei speichern oder als Umgebungsvariable setzen:
```bash
export ENCRYPTION_KEY=$(openssl rand -hex 32)
docker compose up -d
```

### Persistente Daten

| Volume | Container-Pfad | Zweck |
|--------|---------------|-------|
| `app-data` | `/app/data` | SQLite-Datenbank |
| `app-uploads` | `/app/public/uploads` | Hochgeladene Bilder |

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

```bash
# Datenbank sichern
docker compose exec web cat /app/data/dev.db > backup.db

# Uploads sichern
docker run --rm -v forgeIdeasBookEditor_app-uploads:/data -v $(pwd):/backup alpine tar czf /backup/uploads-backup.tar.gz -C /data .
```

### Fehlerbehebung

**Container startet nicht:**
```bash
docker compose logs web
```

**Datenbank zurücksetzen:**
```bash
docker compose down
docker volume rm forgeIdeasBookEditor_app-data
docker compose up -d
```

---

<a name="en-english"></a>

## English

### Quick Start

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

**Generate key:**
```bash
openssl rand -hex 32
```

Store in `.env` file or set as environment variable:
```bash
export ENCRYPTION_KEY=$(openssl rand -hex 32)
docker compose up -d
```

### Persistent Data

| Volume | Container Path | Purpose |
|--------|---------------|---------|
| `app-data` | `/app/data` | SQLite database |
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

```bash
# Backup database
docker compose exec web cat /app/data/dev.db > backup.db

# Backup uploads
docker run --rm -v forgeIdeasBookEditor_app-uploads:/data -v $(pwd):/backup alpine tar czf /backup/uploads-backup.tar.gz -C /data .
```

### Troubleshooting

**Container won't start:**
```bash
docker compose logs web
```

**Reset database:**
```bash
docker compose down
docker volume rm forgeIdeasBookEditor_app-data
docker compose up -d
```
