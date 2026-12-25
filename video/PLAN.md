# Alive on Paper, the film: version 2

Length 3:46. The first 1:35 stands alone, because the event says judges need not watch past two minutes. The rest goes deeper: what the challenge asks for, the architecture, every other feature.

## What changes from version 1

| Version 1 | Version 2 |
|---|---|
| Still captures in boxes | Real Chrome windows recorded on the live sites, address bar visible, cursor moving |
| Dark from start to end | Three grounds that alternate: cream paper, cobalt, ink |
| Slow holds | Every shot carries a shape into the next: a stamp, a torn sheet, a button that opens into a world |
| Music too quiet to notice | Music from the first frame, full level between lines, dipped but present under the voice |
| One line about agents | The challenge named on screen, each requirement tied to live footage |

## Look

- Type: Outfit for statements, Instrument Serif italic for the human line, JetBrains Mono for addresses and labels. Nothing under 28 px.
- Colour: paper `#F1EEE6`, cobalt `#2B50FF`, ink `#05060A`, red only for "deceased".
- Objects: photoreal 3D renders made with Codex image generation. Each organisation has one: register (records office), coins and passbook (pension fund), vault door (bank), folders (credit bureau), pill bottle (health plan). Also a stamp, a sealed envelope (the notice), a database, a key, a glass window, a torn sheet.
- Footage sits in large windows and the camera goes to the part being talked about.

## Renderer

The existing one (HTML, GSAP, headless Chrome, ffmpeg). It already takes its timing from the words of the narration and it can hold recorded video frame by frame. Remotion would render at the same speed and would mean rebuilding the timing, the sound events and the checks for no visible gain.

## Beats

Times are targets. The narration sets the real ones (`timing.py`).

### Part one, 0:00 to 1:55

| Time | Beat | Picture | Ground | Sound |
|---|---|---|---|---|
| 0:00 | Wendell, 71, alive | Portrait, large; name and age arrive as words | paper | music, muffled as if from another room |
| 0:05 | The bank writes to his estate | Folded letter rises, stamp comes down: DECEASED | paper | stamp, music dips |
| 0:09 | One wrong digit, copied | Register, then coins, vault, folders and pills; the red mark jumps from each to the next | ink | a hit per copy |
| 0:16 | Death travels by itself. Being alive does not. | Two lines of type | red, then paper | silence before the second line |
| 0:20 | 12,504 in one year | Number counts up, fills the frame | cobalt | ticks |
| 0:26 | Alive on Paper, for the Open Agentic Web Challenge | Logo draws itself, chrome wordmark, then the site opens behind it | cobalt to ink | music opens fully here |
| 0:32 | Five organisations say deceased | Live: open the case, allow, five cards | window | clicks, five stamps |
| 0:40 | One thing to do today | Live: trace, then the Today card | window | |
| 0:46 | Ask the assistant | Live: "Do the next step for me", the records office's assistant is called | window, label "scripted model" | keys, ping |
| 0:55 | You say yes, the office corrects | Live: consent card, the office's own window, the card flips to corrected | window | click, chime |
| 1:01 | The signed notice | Envelope with cobalt seal; four facts snap on: one record, one receiver, 15 minutes, one use | cobalt | four hits |
| 1:09 | Each decides for itself | Live: the bank's window, identity, review, alive | window | |
| 1:17 | A month later | Live: clock forward, still alive | window | |
| 1:22 | Forged, refused | Live: the cheat lab, the verdict in close-up | window, red flash | hit |
| 1:28 | Measured | Bars: 120, 26, 13, 0 of 150, labelled simulation | paper | |
| 1:37 | Architecture, short | Six glass windows on a ring, database under each, one line at a time | ink | |
| 1:49 | Being alive can travel too | Red marks turn cobalt along the same chain | cobalt | music resolves |

### Part two, 1:55 to 4:15

| Time | Beat | Picture |
|---|---|---|
| 1:55 | What the challenge asks for | Title, then five requirement tiles; each one opens into footage and gets its tick |
| 2:01 | 1. Public agent network | Live: `alive_on_paper.network.json`, `agent-manifest.json`, `links.json` by address |
| 2:08 | 2. Runtime in the browser | Live: `runtime/index.js` |
| 2:13 | 3. Your own model and key | Live: the settings; drawn path from browser to provider |
| 2:20 | 4. Agents that use the website | Live: "What do my records say, and what should I do first?"; a pasted letter |
| 2:31 | 5. Agents that call other sites | Live: consent card, the pension fund's own window, its refusal and reason |
| 2:41 | The five partner sites | Live tabs, one after another: page, assistant, manifest, network, each with its address |
| 2:56 | Stage 1 check | Six rows, PASS, 0 warnings, from `docs/conformance` |
| 3:01 | Architecture, inside | Case desk, letter reader, rules guide; private context on its own lane that never touches the model; the organisation's window writing to its own database |
| 3:22 | Order matters | Live: credit corrected too early, a month passes, deceased again |
| 3:29 | What left this page | Live: the receipt |
| 3:33 | Real rules | Live: seven offices, the letter, the dates |
| 3:41 | Six attacks | Live: the cheat lab, one refusal per phrase |
| 3:52 | Reuse | One file, one template, a seventh window joins the ring |
| 4:00 | Volley and close | Fast cuts of everything seen, then logo, promise, address |

## Sound

- Music: "Inspired" by Kevin MacLeod, incompetech.com, CC BY 4.0. 120 beats a minute, steady from the first second, longer than the film. A low-pass filter holds it back until the logo and then opens.
- Voice: the local synthetic voice. Music about 9 dB under it, never lower than audible.
- Effects on cuts, clicks and stamps, placed by the film itself.
- Target: -14 LUFS, true peak under -1 dB.

## What is real

- Every window with an address bar is a recording of the live sites (`record.mjs`). The cursor is redrawn larger at the recorded positions. Waiting time is cut.
- No real model key was used. In the assistant footage the words come from a stand-in model; the calls, consent cards, windows, signatures and record changes are the live product. This is labelled on screen.
- Portrait, objects, architecture, bars and check table are drawn or generated. The numbers come from `docs/measured.json` and `docs/conformance`.
