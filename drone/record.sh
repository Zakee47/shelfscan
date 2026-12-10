#!/usr/bin/env bash
# Mirror DJI Fly from the USB phone and record it for Shelfscan. View-only: --no-control sends no input.
set -euo pipefail
cd "$(dirname "$0")/.."
command -v adb >/dev/null || { echo "Install adb (Android platform tools) first." >&2; exit 1; }
command -v scrcpy >/dev/null || { echo "Install scrcpy first (apt install scrcpy / brew install scrcpy)." >&2; exit 1; }
mkdir -p captures
out="captures/neo-$(date +%Y%m%d-%H%M%S).mp4"
adb devices
echo "Recording to $out. Fly your orbit, then press Ctrl+C (or close the window) to stop."
exec scrcpy --no-control --no-audio --max-size=1280 --max-fps=30 \
  --window-title="Shelfscan Neo 2 (view only)" --record="$out" "$@"
