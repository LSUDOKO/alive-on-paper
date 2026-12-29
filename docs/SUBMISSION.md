# Submission for the Open Agentic Web Challenge

Everything the Devpost form needs. The story is in [`devpost/story.md`](devpost/story.md);
its pictures are served from this repository, so they show on Devpost as long as the
repository is public.

## Fields

| Field | Value |
| --- | --- |
| Project name | Alive on Paper |
| Tagline (199 of 200 characters) | One typo records a living person as dead, and five organisations copy it. Six agentic websites trace the error, correct each record where it lives, and check again a month later: 0 of 150 left wrong. |
| Story | [`devpost/story.md`](devpost/story.md), about 1,700 words and 15 pictures |
| URL to your (public) open agentic web site | https://alive-on-paper.pages.dev |
| Screenshot of your website (required file) | `docs/proof/01-hero.jpg` |
| Video | your YouTube link, public |
| Thumbnail | `docs/devpost/thumbnail.jpg` |
| Additional tools: URL | https://github.com/LSUDOKO/alive-on-paper/tree/main/packages/correction-notice |
| Employee of Cognizant, Mozilla or AWS | your answer |

Additional tools, description:

> Four things we built for this project and share under Apache 2.0. (1) correction-notice:
> one file with no dependencies that lets a site take back a fact it gave another site. A
> notice is signed by the site that made the entry, names one record and one receiver,
> lasts 15 minutes and works once; 18 tests. (2) institution: a template that builds
> a complete agentic site from a config entry and its page texts: its page, agent network,
> page actions, bridge and server. Our five sample organisations are built from it. (3) A stand-in
> model server for tests: it answers the runtime's model requests by rules and records every
> request, so a test can assert what an agentic site sent to a model. (4) site-model: one file
> that lets a site pay for its visitors' model calls, with a daily limit and a limit for each
> visitor that hold when many calls arrive at once.

Built with: `javascript`, `html`, `css`, `open-agentic-web`, `agentify-website`,
`web-crypto`, `cloudflare-pages`, `cloudflare-d1`, `gsap`, `playwright`, `node.js`

Links on the project page:

- https://alive-on-paper.pages.dev
- https://github.com/LSUDOKO/alive-on-paper
- https://calderbrook-records.pages.dev
- https://harrowgate-bank.pages.dev
- https://mellifera-health.pages.dev
- https://trianon-credit.pages.dev
- https://windrose-pension.pages.dev
- https://github.com/LSUDOKO/alive-on-paper/tree/main/packages/correction-notice

## Gallery, in order

All 15 are in `docs/devpost/gallery/`, 2400 x 1600.

| File | Caption |
| --- | --- |
| `01-landing-page.jpg` | Alive on Paper: wrongly recorded as dead? Get every record corrected, and check that it stayed corrected. |
| `02-before-and-after.jpg` | One sample case on the live sites: five records say deceased, then five say alive. |
| `03-who-told-whom.jpg` | Each record names where it learned of the death, so the chain leads back to one office. |
| `04-their-own-windows.jpg` | Every change happens in the organisation's own window, with its own identity check. |
| `05-signed-notices.jpg` | The records office signs one notice for each organisation: one record, 15 minutes, single use. |
| `06-accepted-is-not-alive.jpg` | Accepted is not alive: the bank is under review, and the card says so. |
| `07-a-month-later.jpg` | A month of files has arrived, and every record still says alive. |
| `08-six-attacks-refused.jpg` | Six attacks on the notice, each refused by the organisation's own server. |
| `09-measured.jpg` | Wrong records left after a month in 30 simulated cases: 120, 26, 13 and 0 of 150. |
| `10-architecture.jpg` | Six websites on six addresses. Each one corrects its own record. |
| `11-challenge-requirements.jpg` | Each requirement of the challenge and where it is. Stage 1 passes on 6 of 6 sites. |
| `12-correction-notice.jpg` | The correction notice: what the office signs and what a receiver checks. |
| `13-real-rules-and-letter.jpg` | For a real case: seven US organisations in their own words, and a letter for each. India and the UK have their own lists. |
| `14-five-organisation-sites.jpg` | The five sample organisations are agentic websites of their own, each with its assistant. |
| `15-what-leaves-your-browser.jpg` | No account, no analytics. Your model key stays in your browser. |

## Before you submit

- [ ] **Deploy.** The key-free assistant, the MCP endpoint, WebMCP and the rules for India and
      the United Kingdom go live only when you run `node scripts/deploy.mjs --setup` with
      your Cloudflare login. It creates one more D1 database, `aop-desk`, and writes its id
      to `sites.config.json`: commit that change. Then open the main site, ask the
      assistant something with no key, and run the organisers' check on all six sites again.
- [ ] **Directory.** The organisers list agentic websites in `docs/agentic_websites.md` of
      their repository, and this project is not in the copy read on 2026-12-29. To add it,
      open a pull request there with this row, and put your team's name in the fourth column:

      `|https://alive-on-paper.pages.dev/|Alive on Paper| Helps a living person who was recorded as dead: finds the office that made the error, gets each organisation to correct its own record, and checks that it stayed corrected. Real rules for the US, India and the UK, also over MCP.| - | [Link](https://alive-on-paper.pages.dev/alive_on_paper.network.json)|`

- [ ] **Video.** Upload one film to YouTube as Public and paste the link into Devpost and
      the README. The rules say the video "should be less than two (2) minutes. Judges are
      not required to watch beyond two minutes". There are two files in `video/out/`:
      `alive-on-paper-short.mp4` fits that limit, and `alive-on-paper.mp4` (3:46) goes
      through every feature. Put the music credit from `video/README.md` in the description.
- [ ] **Voice.** The rules say the video "must include the Entrant explaining the Project
      (not AI generated)". The film's narration is a synthetic voice. To use your own,
      replace the line files in `video/audio/vo/` as `video/README.md` describes.
- [ ] **Otari.** A visitor who adds an Otari key uses Otari. With no key, the site's own model
      answers. The form asks for your Otari account email and one problem you faced with it
      only "if your project uses Mozilla Otari". We never ran it with an Otari key, so
      answer this yourself.
- [ ] **Gallery picture 8.** The picture on Devpost was taken while the connection was down
      and shows four attacks as "not run". In the Devpost editor, delete it and upload
      `docs/devpost/gallery/08-six-attacks-refused.jpg`, then drag it back to place 8.
      Pictures 10, 11, 12 and 15 had small wording fixes; replace them the same way if
      you have a minute. Devpost's connector cannot replace a picture, so this is by hand.
- [ ] **Employee question** and the rules agreement: yours to answer.
- [ ] Open each of the six sites once, and keep them live until the judging ends.
- [ ] Press Submit. Nothing is submitted until you do.
