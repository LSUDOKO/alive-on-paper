# The film

A launch film of about 3:46 for Alive on Paper, 1920x1080 at 30 frames a second (`render.sh` can also make 60), with narration, music and effects. Part one, about the first 1:35, tells the whole story on its own. Part two goes through what the Open Agentic Web Challenge asks for, piece by piece. The film is one HTML page (`index.html`, `film.js` and the `part*.js` scenes) that shows any moment when asked for it, so every render is the same.

The finished files are not in git: `out/alive-on-paper.mp4`, `out/alive-on-paper-short.mp4`, `out/poster.png` and `out/captions.srt`. The short one, under two minutes, is part one, the organisers' check and the last card, cut from the same render by `short.sh`.

## What is real in it

- Every window with an address bar is a recording of the live sites in Chrome, made by `record.mjs`. Records change in the organisations' own databases while it films. Waiting time is cut, and the film draws its own larger cursor at the places where the real one was.
- **No real model key was used.** Where an assistant speaks, its words and its choice of tool are written in `record.mjs`. The page's own runtime, the calls between sites, the consent cards, the organisations' windows, the signatures and the refusals are the live product. The film says this on screen.
- The bank's letter, the objects, the architecture, the bars and the check table are drawn or generated. The numbers come from `docs/measured.json` and `docs/conformance`.
- Wendell Arkwright and the five organisations are made up.

## Make it again

You need Node 22, Chrome, ffmpeg, Xvfb, Python 3 with numpy and Pillow, `whisper-ctranslate2` for the word timing, and `render.mjs` from the motionmaxxing skill (set `MOTION_RENDER` if it is somewhere else). Run these from the repo root.

```sh
Xvfb :77 -screen 0 2880x1620x24 -nolisten tcp &
node video/record.mjs hero case board cheat relapse assistant first partner letter settings files tour real
python3 video/assets.py         # only after a change to the logo or the generated pictures
video/render.sh draft           # half size, writes video/out/draft.mp4
video/render.sh                 # the film, writes video/out/alive-on-paper.mp4
video/short.sh                  # the version under two minutes, cut from it
```

`record.mjs` films through VAAPI, so it needs a graphics card at `/dev/dri/renderD128`. The film also uses a take called `month`, which is a full recording of `case` kept under a second name. The recordings are large and are not in git. `record.mjs` writes down when each thing happened and where each button was, and the scenes ask for those moments by name. If one is missing, the film stops with its name. On a busy machine the picture runs a few seconds behind those notes, so a few scenes use times read off the recording instead. After a new recording of `relapse` or `first`, check those times in `part2.js` and `part2b.js`.

Put the music file in `video/out/music/` first (see below), or set `MUSIC` to its path.

## Use a recorded voice

1. Record each line of `script.json` as its own file.
2. Save it as `video/audio/vo/<id>.wav`, with the same names as now (`01-hook.wav` to `35-close.wav`). Any sample rate works.
3. Run `video/render.sh`.

`timing.py` measures each file, finds when each word is said, and moves the pictures, stamps, captions and music to fit. The words must stay the same, because some pictures wait for a certain word. If you change the words in `script.json`, the film stops with the name of any word it can no longer find. The pause before each line is its `air` in `script.json`.

The voice now is Kokoro (Apache 2.0), a synthetic voice that ran on this computer. `audio/voice.py` says how to make one line again.

## Music and sounds

- Music: "Inspired" by Kevin MacLeod, incompetech.com, licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Cut, filtered and lowered under the voice for this film. **The licence asks for credit wherever the film is published.** The film's last card has it. Put this in the video description too: `Music: "Inspired" by Kevin MacLeod (incompetech.com), licensed under CC BY 4.0, https://creativecommons.org/licenses/by/4.0/`
- Stamp, paper, pen and tick, from Freesound, all CC0: [448474](https://freesound.org/people/eddies2000/sounds/448474), [683031](https://freesound.org/people/mpuffenbarger/sounds/683031), [442857](https://freesound.org/people/qubodup/sounds/442857), [611719](https://freesound.org/people/UnderASpell/sounds/611719), [668355](https://freesound.org/people/DeltaCode/sounds/668355).
- Click, key, pop, ping, chime, whoosh and bass hit: the sound set that comes with the media-use skill, from Pixabay under the Pixabay Content License. That licence does not allow passing the sounds on as loose files, so these seven are not in git. To render the film again, copy `chime.mp3`, `click.mp3`, `impact-bass-1.mp3`, `key-press.mp3`, `ping.mp3`, `pop.mp3` and `whoosh.mp3` from that set into `video/audio/sfx/`.
- `audio/mix.py` adds a low tone under the stamp and the swell before the last card.
