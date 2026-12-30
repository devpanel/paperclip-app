#!/bin/bash
# Runs scripts/team-load.js once npm has installed what is in package.json: it needs the "postgres" package from there.
cd "$APP_ROOT" || exit 1
# Asked every 5 s: chosen, not measured.
until [ -f .installed ]; do sleep 5; done
. scripts/env.sh
[ -n "$DATABASE_URL" ] || exit 1
node scripts/team-load.js
