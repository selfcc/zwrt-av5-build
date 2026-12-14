#!/bin/sh
# AV5 PON auto-reregister: if not O5, trigger reregister, retry.
# Lock prevents duplicate runs (init service + any legacy rc.local line).
LOCK=/tmp/pon-auto.lock
mkdir "$LOCK" 2>/dev/null || exit 0
trap 'rmdir "$LOCK" 2>/dev/null' EXIT INT TERM
for i in $(seq 1 30); do
  sleep 10
  S=$(zte-ponctl status 2>/dev/null | grep -o 'O[0-9]' | head -1)
  [ "$S" = "O5" ] && exit 0
  logger -t pon-auto "state=$S try=$i reregister"
  zte-ponctl reregister >/dev/null 2>&1
done
