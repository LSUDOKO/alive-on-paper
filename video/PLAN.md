# Alive on Paper: launch film plan

## Brief

- Length 1:45 to 1:55. Hard limit 2:00 (the hackathon rejects longer films). 1920x1080, 60 fps if the render allows, else 30.
- Audience: hackathon judges who score technology, design, impact and idea. They must understand the problem in 20 seconds, see the real product working, and remember one line.
- Tone: calm, serious, humane. A man was declared dead by a typing error. No jokes, no mascot.
- The one idea only this film owns: **the rubber stamp**. DECEASED is stamped once and copies itself from card to card. The film ends when every stamp says ALIVE, and stays ALIVE a month later.
- Line to remember: "Death travels by itself. Being alive does not."

## Brand

- Ground: ink black `#05060a`. Accent: cobalt `#2B50FF`, highlight `#7F98FF`, pale `#C9D4FF`. Stamp red `#FF5A5F` (deep `#B3261E`). Paper cream `#F1EEE6`. Amber `#F2B04A` for "under review".
- Type: Outfit (UI and headlines, weight 600, tight tracking), Instrument Serif italic (the quoted line and emphasis), JetBrains Mono (small labels). Files in `assets/fonts/`.
- Texture: fine film grain, torn paper edges (`sites/desk/media/tear-*.svg`, `fringe-*.svg`), liquid-glass pills, chrome-gradient wordmark. See `sites/desk/styles.css` for the exact tokens.
- Logo: `sites/desk/media/mark.svg` (may be replaced by a new mark before the render: read the file at build time, do not hard-code its shape).
- Photographic plates (made for this project): `assets/generated/letter.png`, `stamp.png`, `cards.png`, `wendell.png`.

## What to take from the reference film

Full notes: `video/reference/REFERENCE.md`. Use its craft, not its brand, copy, mascot or colours.

1. Leave fast with blur, land soft and sharpen (4 to 8 frames out, about 0.2 s in).
2. A shape in the headline grows to become the next scene (their pill; ours is the red stamp rectangle and the paper card).
3. Cursor order: cursor arrives and waits, camera pushes in about 1.25x, cursor lands, the button answers, the picture changes on the click.
4. Jump zoom to a click, 1.8x to 2.4x, with a large cursor (black arrow, thick white outline).
5. Carry one object across scenes: the stamp, and the five record cards.
6. Whip scroll between product sections.
7. New text arrives in cobalt and settles to cream in 0.2 to 0.4 s. One idea on screen at a time, 2 to 5 words.
8. End card: line first, then button, then logo, a click, a sheen, then 1.5 s still.

With narration, hold each idea 2.5 to 4 s. Do not copy the reference's 1.7 s pace.

## Narration

`video/script.json` has 15 lines. `video/audio/vo/<id>.wav` holds one local synthetic voice file per line (Chatterbox). Read each file's real duration and build the timeline from them, with 0.25 to 0.6 s of air between lines. If the total passes 1:55, tighten the air first, then shorten holds; do not speed up the voice beyond 1.06x.

Narration must be swappable: keep one audio file per line and one timing table, so a recorded human voice can replace the files and the film re-times from durations.

## Shots

Times are targets; the voice files decide.

| # | Line | Picture | Move |
|---|---|---|---|
| 1 | 01-hook | Black. `wendell.png` fades up, slow push. Cut to `letter.png`: camera drifts along "To the estate of the late Mr W. Arkwright". | Slow drift. On "dead": a red DECEASED stamp slams onto frame (scale 2.4 to 1, 5 frames, 1-frame shake). |
| 2 | 02-chain | The stamp rectangle becomes a cream record card "Calderbrook Vital Records Office". Four more cards fan in: Windrose Pension Fund, Mellifera Health Plan, Harrowgate Savings, Trianon Credit Bureau. A stamp lands on each as it is named, in the order the error travelled, with a cobalt line drawing from the card it was copied from. | 3D card stack in perspective, one hit per name. |
| 3 | 03-line | All cards drop away. Serif italic line, centred: "Death travels by itself." in stamp red, then "Being alive does not." in cream. | Per-word reveal. Hold. |
| 4 | 04-stat | Big rolling counter to **12,504**. Small mono label: "deaths Social Security posted in 2025 and later found were wrong (its Inspector General)". | Rolling digits, 0.8 s. |
| 5 | 05-product | Logo animation: the mark draws on, wordmark "alive on paper" rises per letter in chrome gradient. Then the real site: hero, then the case board with five cards all stamped Deceased. | Logo 1.5 s. Pull back to reveal the product in a rounded window on black. |
| 6 | 06-today | Real UI: the "Today, do this one thing" card. Cursor arrives, camera pushes in, click on the one button. | Cursor order from the reference. |
| 7 | 07-notice | The records office's own window opens (real capture). Then a designed close-up of the correction notice as a paper slip: issuer, one record, one receiver, "works once", a 15:00 countdown ticking, a signature line drawn in cobalt. | Jump zoom. Countdown ticks. |
| 8 | 08-window | Real capture: the bank's own window with its identity check; status goes "Under review" (amber, dashed stamp) and then "Alive" (cobalt stamp lands). | Stamp motif again, now cobalt. |
| 9 | 09-order | Diagram from the real trace: bank to credit bureau. Credit card flips to Alive, a calendar page turns to "next month", the bank's file arrives and the red stamp slams back on. Card shakes. | The relapse must be clear with the sound off. |
| 10 | 10-recheck | Real UI: all five cards Alive; cursor clicks "Let a month pass, then check again"; tally reads "All 5 records say you are alive". | Whip scroll in, hold. |
| 11 | 11-agents | Architecture, animated: six sites as six separate rounded tiles, each with its own small assistant dot and its own database cylinder. The main site's assistant sends a request line to one organisation's assistant; a consent card pops; a sealed envelope labelled "private context: case number, notice" travels beside the line and never passes through the box labelled "model". | Lines draw, envelope travels on a curve. This is the architecture scene: keep it readable. |
| 12 | 12-cheat | Real UI: the cheat lab. Four fast hits, one per word: "Forged", "Replayed", "Redirected", then a big red "Refused" verdict with the organisation's own words. Use `stamp.png` as the lead-in plate. | Volley cuts, 0.45 s each. |
| 13 | 13-measured | Three bars from the real Measured section: 120, 26, 0 of 150. The 0 bar in cobalt. Small label: "simulation on sample organisations". | Bars grow, counter rolls. |
| 14 | 14-real | Real UI: the real-rules list (Social Security first) and the letter filling in. | Whip scroll, typed letter. |
| 15 | 15-close | Five cards in a row, each takes a cobalt ALIVE stamp in turn. A small "one month later" tick, they stay ALIVE. Then end card: wordmark, the line "Every record corrected. Still corrected next month.", a glass button that widens to `alive-on-paper.pages.dev`, one click, a sheen. Hold 1.5 s. | End card pattern from the reference. |

## Real product footage

Capture from the live site with Playwright at device scale 2: `https://alive-on-paper.pages.dev`. `tests/e2e/case.e2e.mjs` shows how to drive a whole case, including the organisations' windows. Capture stills of each state (and short frame sequences where the UI itself animates), then move the camera and the cursor in the composition. Do not fake UI that exists; mock only the designed scenes (notice close-up, architecture, relapse diagram).

## Sound

- Voice: the files above.
- Music: one calm, modern bed, about 100 to 120 BPM, low at the start, lifts at shot 5 and at the close. No vocals. Duck 8 to 10 dB under the voice.
- Effects: a stamp thud on every stamp hit (the signature sound), paper slides for cards, a soft tick for the countdown, short whooshes on whips, a soft click for cursor clicks.
- Loudness: about -14 LUFS, true peak under -1 dB.

## Review gates before hand-over

1. Stills of every shot checked for overflow, overlap, tiny text (nothing under 28 px at 1080p) and spelling.
2. Every number and quoted line matches the product and the README.
3. The film makes sense with the sound off (captions optional, on-screen text carries it).
4. `ffprobe`: under 2:00, 1920x1080, audio present.
5. The organisations are named as made-up samples at least once on screen.

## Output

- `video/out/alive-on-paper.mp4` (git-ignored), plus `video/out/poster.png`.
- Source of the film under `video/` in the repo, with a short `video/README.md` saying how to re-render and how to swap the narration.
