#!/usr/bin/env bash
# Quick dev cycle: clean/build, install, set emulator time (optional), screenshot.
#
# Usage:
#   ./scripts/dev.sh                         # live time, screenshot to /tmp/dev.png
#   ./scripts/dev.sh --time 10:09:47         # set emulator to that time, screenshot
#   ./scripts/dev.sh --clean                 # pebble clean first (needed after font regex changes)
#   ./scripts/dev.sh --clean --time 23:59:58 # combo
#
# Pass --open to also open the screenshot after saving.

set -e

CLEAN=0
OPEN=0
TIME=""
OUT="/tmp/dev.png"

while [[ $# -gt 0 ]]; do
    case "$1" in
        --clean) CLEAN=1; shift ;;
        --open) OPEN=1; shift ;;
        --time) TIME="$2"; shift 2 ;;
        --out) OUT="$2"; shift 2 ;;
        *) echo "unknown flag: $1"; exit 1 ;;
    esac
done

if [[ "$CLEAN" == "1" ]]; then
    pebble clean >/dev/null
fi

pebble build >/dev/null
pebble install --emulator gabbro >/dev/null

if [[ -n "$TIME" ]]; then
    pebble emu-set-time "$TIME" >/dev/null
fi

sleep 2
pebble screenshot "$OUT" >/dev/null
echo "screenshot: $OUT"

if [[ "$OPEN" == "1" ]]; then
    open "$OUT"
fi
