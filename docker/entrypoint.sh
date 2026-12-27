#!/bin/sh
set -eu

if [ "$DATABASE_URL" = "file:/app/data/dev.db" ] && [ ! -e /app/data/dev.db ]; then
    cp -n /app/empty.db /app/data/dev.db
    chmod 600 /app/data/dev.db
fi

exec "$@"
