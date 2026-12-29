#!/bin/bash
# Keeps Paperclip running: the container's main process is not Paperclip, so nothing else restarts it.
cd "$APP_ROOT" || exit 1
. scripts/run-lib.sh || exit 1
own_team
rm -f /tmp/paperclip-stops
# Before anything answers: what is known of a memory from StackRun's door is from before this start.
[ -f .paperclip/memory-door.json ] && node scripts/memory-state.js start
(while true; do
  # With a team it also asks the database.
  has_team && . scripts/env.sh
  node scripts/front.js; echo "[starter] the front page stopped, again in 2 s"; sleep 2
done) &
bash scripts/owner-link.sh &
# Only for an app that has, or had, a memory, or can get one from StackRun: the others pay nothing for it.
# The 30 s before it is started again is chosen, not measured.
if [ -n "$PAPERCLIP_MEMORY_URL$PAPERCLIP_MEMORY_TOKEN$PAPERCLIP_OWNER_TOKEN_SHA256" ] || [ -f .memory.json ]; then
  (while true; do bash scripts/memory.sh; echo "[starter] the memory setup stopped, again in 30 s"; sleep 30; done) &
fi
if uses_app_key; then
  (while true; do bash scripts/ai-key.sh; echo "[starter] the AI key's setup stopped, again in 30 s"; sleep 30; done) &
fi
# Looks whether that key is used up, in an app that StackRun made. What was found counts no more once Claude works on another.
if uses_app_key && [ -n "$PAPERCLIP_OWNER_TOKEN_SHA256" ]; then
  (while true; do bash scripts/used-up.sh; echo "[starter] the look at the included budget stopped, again in 30 s"; sleep 30; done) &
else
  rm -f .paperclip/used-up.json
fi
if has_team; then
  # The 30 s are chosen, not measured.
  (until bash scripts/team.sh; do echo "[starter] team: tried again in 30 s"; sleep 30; done) &
fi
# Paperclip can run for weeks without a restart, so the log is also kept small while it runs.
(while true; do sleep 300; trim_log .logs/paperclip.log; done) &
stops=0
while true; do
  trim_log .logs/paperclip.log
  echo "[starter] $(date -u +%FT%TZ) starting"
  began=$SECONDS
  bash scripts/start.sh
  code=$?
  # Only stops soon after a start count: they mean that it cannot start.
  if [ $((SECONDS - began)) -lt 300 ]; then stops=$((stops + 1)); else stops=1; fi
  echo "$stops" > /tmp/paperclip-stops
  wait_s=$(retry_wait "$stops")
  echo "[starter] $(date -u +%FT%TZ) stopped with code $code, again in $wait_s s"
  # A part of it that is still running would keep the port, and Paperclip would move to one nobody looks at.
  pkill -f node_modules/.bin/paperclipai
  sleep "${wait_s:-10}"
done
