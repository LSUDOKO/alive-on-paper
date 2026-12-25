# Submission text for the Open Agentic Web Challenge

Ready to paste into the Devpost form. Check every link once more before you submit.

## Fields

| Field | Value |
| --- | --- |
| Project name | Alive on Paper |
| Tagline | Death travels by itself. Being alive does not. |
| Agentic website URL | https://alive-on-paper.pages.dev |
| Source code | https://github.com/LSUDOKO/alive-on-paper |
| Video | *your YouTube link* (the film is `video/out/alive-on-paper.mp4`, 1:42) |
| Tool shared with the community | https://github.com/LSUDOKO/alive-on-paper/tree/main/packages/correction-notice |

The five sample organisations, each its own agentic website on its own address:

- https://calderbrook-records.pages.dev
- https://harrowgate-bank.pages.dev
- https://mellifera-health.pages.dev
- https://trianon-credit.pages.dev
- https://windrose-pension.pages.dev

Screenshots for the gallery are in `docs/screenshots/`.

## Short description (one paragraph)

Every year thousands of living people are recorded as dead by a typing error. The wrong
entry is copied from office to office in days, and the person spends months carrying
letters between counters to undo it. Alive on Paper is an agentic website that finds
where the error started, works out the order to fix each record, has each organisation
correct its own record on its own site, and checks a month later that it stayed
corrected. It is six agentic sites on six addresses: ours, and five sample organisations
that each run their own rules, their own assistant and their own page actions.

## Inspiration

Social Security's own inspector general counted 12,504 wrong death entries posted in one
year. When it happens, a bank freezes the account, a health plan cancels cover, a credit
bureau marks the file, and a pension stops. Correcting the source does not correct the
copies. The person becomes the messenger between offices that never talk to each other,
and a record fixed today can go back to "deceased" next month when an old file is loaded
again. A problem made of websites that each hold one piece is the problem the open
agentic web is for.

## What it does

- **Trace.** The site reads what each organisation records about the case and draws who
  told whom, back to the one office that made the error.
- **Plan.** Code works out the order. Order matters: the sample credit bureau loads the
  bank's file, so a credit file corrected before the bank goes back to "deceased".
- **Correct.** Only the office that made the error may sign a correction notice. The
  notice is for one record and one receiver, lasts fifteen minutes, works once and can
  be withdrawn. Each organisation checks it on its own site, in its own window, and runs
  its own identity check and its own review. A notice never unlocks money.
- **Re-check.** "Accepted" is never shown as "alive". The site reads every record again
  after the review and after a month, and shows a record that went back.
- **Ask.** The assistant explains the next step, reads a letter you paste, and asks
  another organisation's assistant why it refused, or asks it to correct its record. The
  case reference and the notices travel as private context. No model request contains
  them, and a test proves it.
- **Try to cheat it.** Six buttons forge, re-address, extend and replay notices against
  the live organisations. Each is refused by the organisation's own server.
- **For a real case.** The published rules of seven real offices in the United States,
  in their own words with links, in working order, with a letter for each and a tracker
  that keeps your dates and reminds you to look again. It stays in your browser.

## How we built it

- The organisers' browser runtime, unchanged, on all six sites. Each site publishes
  `agent-manifest.json`, its network, `links.json` and an action bridge.
- Seven page actions on the main site and five on each organisation, including actions
  that open the organisation's own window for the visitor to confirm a change.
- Partner networks linked by address. Consent is asked before the first contact and
  before each assistant-to-assistant call.
- Private context (`sly_data`) with named fields carries the case reference and the
  notices, so they never enter a prompt.
- A small open package, `correction-notice`: ES256 signed notices with Web Crypto, no
  dependencies, 18 tests.
- Cloudflare Pages for the six sites, one D1 database per organisation.
- No accounts, no analytics, no script loaded from another site. The visitor's model key
  stays in the browser and goes only to the model provider they choose.

## How it was checked

- The organisers' Stage 1 check passes on all six live sites with no warnings. The
  output of each run is in `docs/conformance/`.
- 51 unit tests, including the attacks on the notice, three simultaneous uses of one
  notice, and a change posted from another site.
- A browser test of a whole case on the live sites: every record from deceased to alive,
  still alive a month later, and all six attacks refused.
- An assistant test with a scripted model on the live sites: our assistant asks the
  records office's assistant to correct its entry and issue the notices, then asks the
  bank's assistant to accept its notice. Each opens its own window, and none of the 18
  model requests contains the case reference or a notice.
- A measured comparison on thirty sample cases: wrong records left after a month were
  120 of 150 when only the source is corrected, 26 with letters in any order, 13 with
  letters and one retry, and 0 with Alive on Paper. This is a simulation on our own
  sample rules, and the page says so.

## Challenges

- Keeping the agents honest. Code decides every status, checks every signature and picks
  the next step. The agents explain, read and ask. A model that says "you are alive"
  when a review has only started would do real harm.
- A tool that revives the dead is a gift to thieves. The notice had to be useless when
  stolen, and no site may change another site's record: every change happens in the
  organisation's own window.
- Catching the relapse. A record that is corrected and then silently reverts is the part
  of the real problem that advice pages miss.

## What we are proud of

The order of work and the re-check turn a months-long errand into one thing to do today.
The notice format is small enough for a real office to adopt, and the site says plainly
that no real office accepts one yet.

## What we learned

The open agentic web fits problems where no single site holds the whole answer. The
hard part is not making agents talk. It is deciding what an agent may never decide.

## What is next

A pilot between one source of records and one receiver, more countries in the real-rules
section, and a check that re-reads each quoted rule and flags when an office changes its
page. `docs/ADOPTING.md` lists what a real office would have to do.

## Tools shared with the community

- `packages/correction-notice`: a signed, single-use way for one site to take back a
  fact it gave another. One file, no dependencies, with its own README.
- `institution/`: a template that turns one entry in a config file into a complete
  agentic site for an organisation.
- The stand-in model server in `tests/e2e/assistant.e2e.mjs`, for testing what an
  agentic site sends to a model.

## Built with

Open agentic web runtime (agentify-website), JavaScript, Web Crypto, Cloudflare Pages,
Cloudflare D1, GSAP, Playwright.

## Before you submit

- [ ] Upload the film, `video/out/alive-on-paper.mp4` (1:42, 1080p), to YouTube and paste
      the link above and in the README. Put this line in the video's description, since
      the music's licence asks for it:
      `Music: "Affirmations" by Scott Buckley, CC BY 4.0, www.scottbuckley.com.au`
- [ ] The event rules ask that the video include the entrant explaining the project and
      say it must not be AI generated. The film's narration is a synthetic voice. Decide
      whether to record the narration yourself: each line is a separate file in
      `video/audio/vo/`, so your own recording can replace it without re-editing.
- [ ] Open each of the six sites once.
- [ ] Keep the sites live until the judging ends.
