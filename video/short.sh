#!/bin/bash
# The version under two minutes: part one, the organisers' check, the last card.
#   video/short.sh [film] [out]      after video/render.sh
set -euo pipefail
cd "$(dirname "$0")"
IN=${1:-out/alive-on-paper.mp4} OUT=${2:-out/alive-on-paper-short.mp4}
# In and out points, in seconds: ends of spoken lines and starts of scenes in timing.js.
ffmpeg -v error -y -i "$IN" -filter_complex "
[0:v]trim=0:95.6,setpts=PTS-STARTPTS[v0];[0:v]trim=151.15:155.85,setpts=PTS-STARTPTS[v1];[0:v]trim=215.6,setpts=PTS-STARTPTS[v2];
[0:a]atrim=0:95.6,asetpts=PTS-STARTPTS[a0];[0:a]atrim=151.15:155.85,asetpts=PTS-STARTPTS[a1];[0:a]atrim=215.6,asetpts=PTS-STARTPTS[a2];
[v0][v1]xfade=duration=0.35:offset=95.25[x];[x][v2]xfade=duration=0.35:offset=99.6[v];
[a0][a1]acrossfade=d=0.35[y];[y][a2]acrossfade=d=0.35[a]" -map "[v]" -map "[a]" -c:v libx264 -preset medium -crf 18 -maxrate 12M -bufsize 24M -pix_fmt yuv420p -c:a aac -b:a 256k -movflags +faststart "$OUT"
ffprobe -v error -show_entries format=duration,size -of compact "$OUT"
