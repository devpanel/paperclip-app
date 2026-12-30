#!/bin/bash
# Runs scripts/memory.js once npm has installed what is in package.json: it needs the "postgres" package from there.
cd "$APP_ROOT" || exit 1
# An app that StackRun made may get a memory while it runs, through the door in scripts/enter.js: until then it costs no
# more than this. Asked every second: chosen, not measured.
until [ -n "$PAPERCLIP_MEMORY_URL$PAPERCLIP_MEMORY_TOKEN" ] || [ -f .memory.json ] || [ -f .paperclip/memory-door.json ]; do sleep 1; done
# First, so that /api/health does not say "off" when what follows never gets to write.
node scripts/memory-state.js
# Asked every 5 s: chosen, not measured.
until [ -f .installed ]; do sleep 5; done
. scripts/env.sh
[ -n "$DATABASE_URL" ] || exit 1
node scripts/memory.js
