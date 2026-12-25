#!/bin/bash
# Render the whole film: pictures in parallel pieces, then sound, then one encode.
#   video/render.sh            final, 60 frames a second -> video/out/alive-on-paper.mp4
#   video/render.sh draft      half size, 30 frames a second -> video/out/draft.mp4
# Needs Chrome, ffmpeg, node, python3 with numpy, and the motionmaxxing skill (its render.mjs).
set -euo pipefail
cd "$(dirname "$0")"
export CHROME_PATH=${CHROME_PATH:-/usr/bin/google-chrome-stable}
RENDER=${MOTION_RENDER:-$HOME/.claude/skills/motionmaxxing/scripts/render.mjs}
MUSIC=${MUSIC:-out/music/Scott_Buckley_-_Affirmations.oga}
JOBS=${JOBS:-5}
if [ "${1:-}" = draft ]; then FPS=30 SCALE=0.5 OUT=out/draft.mp4 GRAIN=null; else FPS=60 SCALE=1 OUT=out/alive-on-paper.mp4 GRAIN="noise=alls=2:allf=t"; fi

python3 timing.py
LENGTH=$(sed -n 's/^ "duration": \([0-9.]*\),/\1/p' timing.js)
PARTS=out/parts; rm -rf "$PARTS"; mkdir -p "$PARTS"
python3 - "$LENGTH" "$FPS" > "$PARTS/ranges" <<'PY'
import sys
length, fps = float(sys.argv[1]), int(sys.argv[2])
frames, step = round(length * fps), 5 * fps
for i, a in enumerate(range(0, frames, step)):
    print(f"{i:03} {a / fps} {min(a + step, frames) / fps}")
PY
xargs -P "$JOBS" -L 1 bash -c 'node "$0" index.html "$1/$3.mp4" --fps "$2" --scale '"$SCALE"' --crf 14 --from "$4" --to "$5" > "$1/$3.log" 2>&1 || { echo "piece $3 failed"; tail -5 "$1/$3.log"; exit 255; }' "$RENDER" "$PARTS" "$FPS" < "$PARTS/ranges"
grep -l "page console errors" "$PARTS"/*.log && { echo "the page reported errors"; exit 1; }
for f in "$PARTS"/0*.mp4; do echo "file '$(basename "$f")'"; done > "$PARTS/list"
python3 audio/mix.py "$PARTS/000.mp4.events.json" out/mix.wav "$MUSIC"
ffmpeg -v error -y -f concat -safe 0 -i "$PARTS/list" -i out/mix.wav -map 0:v -map 1:a -vf "$GRAIN" -c:v libx264 -preset medium -crf 18 -maxrate 12M -bufsize 24M -pix_fmt yuv420p -c:a aac -b:a 256k -movflags +faststart "$OUT"
cp "$PARTS/000.mp4.events.json" "$OUT.events.json"
if [ "$FPS" = 60 ]; then ffmpeg -v error -y -sseof -2.7 -i "$OUT" -frames:v 1 out/poster.png; fi   # the end card
rm -rf "$PARTS"
ffprobe -v error -show_entries format=duration,size:stream=codec_name,width,height,r_frame_rate -of compact "$OUT"
