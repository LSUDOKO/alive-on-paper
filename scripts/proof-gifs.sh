#!/bin/sh
# Cut the recording made by `FILM=1 node scripts/proof.mjs` into the GIFs in docs/media.
# Times come from docs/proof/raw/film/marks.json, so a new recording needs no edits here.
set -e
raw=docs/proof/raw/film
out=docs/media
mark() { python3 -c "import json,sys; d=json.load(open('$raw/marks.json')); print(dict(d['marks'])[sys.argv[1]])" "$1"; }
video() { python3 -c "import json,sys; print(json.load(open('$raw/marks.json'))['videos'][sys.argv[1]])" "$1"; }
# gif <source> <start> <end> <speed> <width> <name>
gif() {
  ffmpeg -v error -y -ss "$2" -to "$3" -i "$1" \
    -vf "setpts=PTS/$4,fps=8,scale=$5:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=128[p];[b][p]paletteuse=dither=bayer:bayer_scale=4" \
    "$out/$6.gif"
  ls -la "$out/$6.gif" | awk '{print $5, $9}'
}
main=$(video main)
start=$(mark case-start); dead=$(mark all-deceased); alive=$(mark all-alive); month=$(mark month-later)
cheat=$(mark cheat-start); cheated=$(mark cheat-end)
gif "$main" "$(echo "$start - 0.5" | bc)" "$(echo "$dead + 2.5" | bc)" 1 960 open-the-case
gif "$main" "$(echo "$dead + 1" | bc)" "$(echo "$month + 1.2" | bc)" 5 800 corrected-in-order
gif "$main" "$cheat" "$(echo "$cheated + 0.6" | bc)" 1 960 cheat-lab
gif "$(video records-office-window)" 0 60 1 520 records-office-window
gif "$(video organisation-window)" 0 60 1 520 organisation-window
