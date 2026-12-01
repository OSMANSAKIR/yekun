#!/bin/sh
set -e

npx prisma migrate deploy

if [ "$SEED_DEMO_DATA" = "true" ]; then
  npx prisma db execute --file prisma/seed.sql --schema prisma/schema.prisma
fi

# exec so node becomes PID 1 and receives SIGTERM for graceful shutdown
exec node dist/main.js
