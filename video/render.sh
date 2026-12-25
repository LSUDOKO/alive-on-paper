#!/bin/bash
# Render the whole film: pictures in parallel pieces, then sound, then one encode.
#   video/render.sh            final, 60 frames a second -> video/out/alive-on-paper.mp4
#   video/render.sh draft      half size, 30 frames a second -> video/out/draft.mp4
#   FPS=30 video/render.sh     half the frames, half the time
#   RESUME=1 video/render.sh   keep the pieces that are already finished, after a stop
# Needs Chrome, ffmpeg, node, python3 with numpy, and the motionmaxxing skill (its render.mjs).
set -euo pipefail
cd "$(dirname "$0")"
export CHROME_PATH=${CHROME_PATH:-/usr/bin/google-chrome-stable}
RENDER=${MOTION_RENDER:-$HOME/.claude/skills/motionmaxxing/scripts/render.mjs}
MUSIC=${MUSIC:-out/music/Inspired.mp3}
JOBS=${JOBS:-3}               # each one is a whole Chrome, about 600 MB; more than three only fight each other
if [ "${1:-}" = draft ]; then FPS=30 SCALE=0.5 OUT=out/draft.mp4 GRAIN=null; else FPS=${FPS:-60} SCALE=1 OUT=out/alive-on-paper.mp4 GRAIN="noise=alls=2:allf=t"; fi

python3 timing.py
LENGTH=$(sed -n 's/^ "duration": \([0-9.]*\),/\1/p' timing.js)
PARTS=out/parts-$FPS-$SCALE; [ -n "${RESUME:-}" ] || rm -rf "$PARTS"; mkdir -p "$PARTS"
export TMPDIR="$PWD/out/tmp"; mkdir -p "$TMPDIR"          # Chrome profiles can fill a small /tmp
python3 - "$LENGTH" "$FPS" > "$PARTS/ranges" <<'PY'
import sys
length, fps = float(sys.argv[1]), int(sys.argv[2])
frames, step = round(length * fps), 5 * fps
for i, a in enumerate(range(0, frames, step)):
    print(f"{i:03} {a / fps} {min(a + step, frames) / fps}")
PY
piece() {   # number from to
  local out="$PARTS/$1"
  if [ -s "$out.done" ]; then return; fi
  while [ "$(awk '/MemAvailable/ {print int($2 / 1024)}' /proc/meminfo)" -lt 2500 ]; do sleep 10; done
  node "$RENDER" index.html "$out.mp4" --fps "$FPS" --scale "$SCALE" --crf 14 --from "$2" --to "$3" > "$out.log" 2>&1 || { echo "piece $1 failed"; tail -5 "$out.log"; exit 255; }
  date > "$out.done"
}
export -f piece; export RENDER PARTS FPS SCALE
xargs -P "$JOBS" -L 1 bash -c 'piece "$@"' _ < "$PARTS/ranges"
grep -l "page console errors" "$PARTS"/*.log && { echo "the page reported errors"; exit 1; }
for f in "$PARTS"/0*.mp4; do echo "file '$(basename "$f")'"; done > "$PARTS/list"
python3 audio/mix.py "$PARTS/000.mp4.events.json" out/mix.wav "$MUSIC"
ffmpeg -v error -y -f concat -safe 0 -i "$PARTS/list" -i out/mix.wav -map 0:v -map 1:a -vf "$GRAIN" -c:v libx264 -preset medium -crf 18 -maxrate 12M -bufsize 24M -pix_fmt yuv420p -c:a aac -b:a 256k -movflags +faststart "$OUT"
cp "$PARTS/000.mp4.events.json" "$OUT.events.json"
if [ "$SCALE" = 1 ]; then ffmpeg -v error -y -sseof -2.7 -i "$OUT" -frames:v 1 out/poster.png; fi   # the end card
rm -rf "$PARTS" "$TMPDIR"
ffprobe -v error -show_entries format=duration,size:stream=codec_name,width,height,r_frame_rate -of compact "$OUT"
