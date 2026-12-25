# The film

A launch film of 1:42 for Alive on Paper, 1920x1080, with narration, music and effects. It is one HTML page (`index.html` and `film.js`) that shows any moment of the film when asked for it, so every render is the same.

The finished files are not in git: `out/alive-on-paper.mp4`, `out/poster.png` and `out/captions.srt`.

## What is real in it

- The product windows are photographs of the live site and of two sample organisations' own windows, taken by `capture.mjs` during one real run of the case. The refusals in the cheat scene are the organisations' own words.
- These parts are drawn for the film: the chain of record cards, the close-up of the correction notice, the calendar scene that shows a record going wrong again, the assistants scene, the bar chart and the titles. The chart uses the numbers in the site's Measured section.
- Wendell Arkwright and the five organisations are made up. The film says so on screen. The photographs of him, of the letter and of the stamp are generated pictures from `assets/generated`.

## Make it again

You need Node 22, Chrome, ffmpeg, Python 3 with numpy and Pillow, `whisper-ctranslate2` for the word timing, and `render.mjs` from the motionmaxxing skill (set `MOTION_RENDER` if it is somewhere else). Run these from the repo root.

```sh
node video/capture.mjs          # photograph the site again after it changes, about 4 minutes
python3 video/assets.py         # only after a change to the logo or the generated pictures
video/render.sh draft           # half size, about 6 minutes, writes video/out/draft.mp4
video/render.sh                 # the film, about 25 minutes, writes video/out/alive-on-paper.mp4
```

`capture.mjs` also writes down where every button and card is. The camera and the cursor go to those places, so a small change to the page only needs a new capture and a new render. If a button is gone, the film stops with its name. Set `DESK_ORIGIN` to photograph another copy of the site.

Put the music file in `video/out/music/` first (see below), or set `MUSIC` to its path.

## Use a recorded voice

1. Record each line of `script.json` as its own file.
2. Save it as `video/audio/vo/<id>.wav`, with the same names as now (`01-hook.wav` to `15-close.wav`). Any sample rate works.
3. Run `video/render.sh`.

`timing.py` measures each file, finds when each word is said, and moves the pictures, stamps, captions and music to fit. The words must stay the same, because some pictures wait for a certain word. If you change the words in `script.json`, the film stops with the name of any word it can no longer find. The pauses between lines are the `AIR` table at the top of `timing.py`.

The voice now is Chatterbox, run on this computer by `audio/voice.py`. To make one line again, change its take in the `TAKES` table there, then run `~/.local/share/chatterbox/.venv/bin/python video/audio/voice.py <id>`.

## Music and sounds

- Music: "Affirmations" by Scott Buckley, www.scottbuckley.com.au, licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Cut, faded and lowered under the voice for this film. File: https://commons.wikimedia.org/w/index.php?curid=108827445. **The licence asks for credit wherever the film is published.** Put this line in the video description: `Music: "Affirmations" by Scott Buckley, CC BY 4.0, www.scottbuckley.com.au`
- Stamp, paper, pen and tick, from Freesound, all CC0: [448474](https://freesound.org/people/eddies2000/sounds/448474), [683031](https://freesound.org/people/mpuffenbarger/sounds/683031), [442857](https://freesound.org/people/qubodup/sounds/442857), [611719](https://freesound.org/people/UnderASpell/sounds/611719), [668355](https://freesound.org/people/DeltaCode/sounds/668355).
- Click, key, pop, ping, chime, whoosh and bass hit: the sound set that comes with the media-use skill, from Pixabay under the Pixabay Content License. That licence does not allow passing the sounds on as loose files, so these seven are not in git. To render the film again, copy `chime.mp3`, `click.mp3`, `impact-bass-1.mp3`, `key-press.mp3`, `ping.mp3`, `pop.mp3` and `whoosh.mp3` from that set into `video/audio/sfx/`.
- `audio/mix.py` adds a low tone under the stamp and a low held note before the music starts.
