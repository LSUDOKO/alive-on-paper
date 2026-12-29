<p align="center">
  <img src="docs/brand/icon.png" alt="Alive on Paper logo: a sheet of paper shaped like the letter a, with a pulse line on it" width="112">
</p>

<h1 align="center">Alive on Paper</h1>

<p align="center">
  <b>Death travels by itself. Being alive does not.</b><br>
  An agentic website for a living person who has been recorded as dead.<br>
  It finds where the error started, gets every record corrected by the organisation that owns it, and checks a month later that it stayed corrected.
</p>

<p align="center">
  <img alt="Open Agentic Web Challenge: 6 of 6 sites pass Stage 1" src="https://img.shields.io/badge/Open%20Agentic%20Web-6%20of%206%20sites%20pass%20Stage%201-2b50ff?style=for-the-badge&labelColor=05060a">
  <img alt="70 unit tests passing" src="https://img.shields.io/badge/tests-70%20passing-7f98ff?style=for-the-badge&labelColor=05060a">
  <img alt="Six attacks refused" src="https://img.shields.io/badge/attacks-6%20of%206%20refused-ff5a5f?style=for-the-badge&labelColor=05060a">
  <img alt="Live on Cloudflare Pages" src="https://img.shields.io/badge/live-6%20sites%20on%20Cloudflare%20Pages-c9d4ff?style=for-the-badge&labelColor=05060a">
  <img alt="Licence Apache 2.0" src="https://img.shields.io/badge/licence-Apache%202.0-14237a?style=for-the-badge&labelColor=05060a">
</p>

<p align="center">
  <a href="https://alive-on-paper.pages.dev"><b>Open the live site</b></a> ·
  <a href="#for-judges-start-here">For judges</a> ·
  <a href="#what-the-challenge-asks-for-and-where-it-is">Challenge requirements</a> ·
  <a href="#a-whole-case-step-by-step">A whole case</a> ·
  <a href="#architecture">Architecture</a> ·
  <a href="docs/proof/">Proof (29 screenshots, 5 recordings)</a> ·
  <a href="packages/correction-notice/">The correction notice</a>
</p>

<p align="center">
  <a href="https://alive-on-paper.pages.dev"><img src="docs/brand/banner.png" alt="Alive on Paper. Death travels by itself. Being alive does not." width="100%"></a>
</p>

Built for the [Open Agentic Web Challenge](https://cognizant-agenticweb.devpost.com/). Six agentic websites on six addresses: the main site and five sample organisations, each with its own records, rules, server and assistant. The organisers' browser runtime runs every agent network, unchanged. **No AI model decides a status, checks a signature or changes a record.**

<p align="center">
  <img src="docs/media/corrected-in-order.gif" alt="Recording of the live site: five records are corrected, one organisation at a time, and still agree a month later" width="820"><br>
  <sub><b>A whole case on the live sites, at five times the speed.</b> Each record is corrected by the organisation that owns it.</sub>
</p>

## Important links

| What | Link |
| --- | --- |
| **Main site** (the agentic website in the submission) | [alive-on-paper.pages.dev](https://alive-on-paper.pages.dev) |
| Records office, which made the error | [calderbrook-records.pages.dev](https://calderbrook-records.pages.dev) |
| Bank | [harrowgate-bank.pages.dev](https://harrowgate-bank.pages.dev) |
| Health plan | [mellifera-health.pages.dev](https://mellifera-health.pages.dev) |
| Credit bureau | [trianon-credit.pages.dev](https://trianon-credit.pages.dev) |
| Pension fund | [windrose-pension.pages.dev](https://windrose-pension.pages.dev) |
| Agent manifest of the main site | [agent-manifest.json](https://alive-on-paper.pages.dev/agent-manifest.json) |
| Agent network of the main site | [alive_on_paper.network.json](https://alive-on-paper.pages.dev/alive_on_paper.network.json) |
| The records office's published keys | [correction-notice-keys.json](https://calderbrook-records.pages.dev/.well-known/correction-notice-keys.json) |
| Output of the organisers' Stage 1 check, six sites | [docs/conformance](docs/conformance/) |
| Proof: 28 screenshots and 5 recordings of the live sites, and 1 screenshot of a local copy | [docs/proof](docs/proof/), [docs/media](docs/media/) |
| The correction notice, a package you can reuse | [packages/correction-notice](packages/correction-notice/) |
| MCP endpoint for any agent: read-only, no key | `https://alive-on-paper.pages.dev/api/mcp` ([how to connect](#for-other-agents-mcp-and-webmcp)) |
| How a real office could adopt the notice | [docs/ADOPTING.md](docs/ADOPTING.md) |
| The film's source | [video/](video/README.md) |
| Challenge page | [cognizant-agenticweb.devpost.com](https://cognizant-agenticweb.devpost.com/) |

The five organisations are made up. So is Wendell Arkwright, the person in the sample case. Nothing here changes a real record.

## In one minute

**The problem.** US Social Security posted **12,504 deaths in one year that it then found were wrong**, by its own figure in the [Inspector General's report](https://oig.ssa.gov/~assets/uploads/032311.pdf). The same report counts **24,219 people on benefits** with at least one wrong death record from 2020 through 2024. A clerk types one wrong digit. The bank freezes the account, the health plan ends the cover, the pension stops and the credit file is marked deceased. Each organisation copied the error from another, and none of them checked with the person.

Correcting the source does not correct the copies. The person carries letters from counter to counter for months, and a record fixed today can go back to *deceased* next month when an old file is loaded again.

**What Alive on Paper does.** It reads what each organisation records, on that organisation's own address. It finds the office that made the error, works out the order of work, has each organisation correct its own record in its own window, and reads every record again after each review and after a month. In the sample case the month is simulated: a button moves each sample organisation's clock forward.

| Claim | Measured result | Check it |
| --- | --- | --- |
| It conforms to the open agentic web specification | The organisers' Stage 1 check passes on all six live sites with 0 warnings and 0 failures. The check's real-model request was skipped, because no model key was set | [Six outputs](docs/conformance/) |
| Order and re-checking leave fewer wrong records | In 30 simulated cases, wrong records left after a month: 120 of 150 with the source corrected only, 26 with letters in any order, 13 with letters and a retry, **0 with Alive on Paper**. This is a simulation on our own sample rules | [Measured](#measured), `npm run measure` |
| A stolen or forged notice is useless | Six attacks run from the page against the live sample sites. All six are refused by the organisation's own server | [Try to cheat it](#try-to-cheat-it) |
| A whole case works on the live sites | A browser test takes five records from deceased to alive, checks them a month later, and runs the six attacks | `npm run test:e2e`, [recording](docs/media/corrected-in-order.gif) |
| No model sees the case reference or a notice | A test drives the assistants with a scripted model and reads all 18 model requests of the run. None contains the case reference, a notice or a signature | `npm run test:assistant` |
| The assistant needs no key, and cannot run up a bill | A browser test chats with no key and finds none in any request. Fifty calls at once stay inside the day's budget | `npm run test:open`, [`tests/site-model.test.mjs`](tests/site-model.test.mjs) |
| The code is tested | 70 of 70 unit tests pass, on every pull request and every push to `main` | [tests/](tests/), [CI](.github/workflows/ci.yml) |
| You can try it now | No account and no key are needed for the whole case | [Live site](https://alive-on-paper.pages.dev) |

## For judges: start here

Two minutes, no account, no key.

1. Open [alive-on-paper.pages.dev](https://alive-on-paper.pages.dev) and press **Open the sample case**, then **Allow, and read my records**.
2. Five cards show what each organisation records. All five say *deceased*. **Who told whom** shows how the error travelled.
3. Press the one button in the card titled **Today, do this one thing**. The records office opens in its own window. Press **Fill in the sample person's details** there, then submit.
4. Keep pressing the one button. Each change happens in the window of the organisation that owns the record.
5. When the page says **Every record agrees: you are alive**, press **Let a month pass, then check again**.
6. Scroll to **Try to cheat it** and press any of the six buttons.

To talk to the assistant, open **Ask in your own words** and ask "What do my records say right now, and what should I do first?". You need no key: the site pays for a small daily allowance of an open model. If the allowance is used up, the chat says so, and you can add your own key in the AI model settings. Your key stays in your browser.

For a real case, open **If this happened to you** and choose the United States, India or the United Kingdom.

| To check this | Look here |
| --- | --- |
| The agent network of the main site | [`sites/desk/network.hocon`](sites/desk/network.hocon), published as [alive_on_paper.network.json](https://alive-on-paper.pages.dev/alive_on_paper.network.json) |
| The actions the agents can take on the page | [`sites/desk/site-actions.js`](sites/desk/site-actions.js) |
| The order of work, decided by code | [`sites/desk/js/planner.js`](sites/desk/js/planner.js), [`tests/planner.test.mjs`](tests/planner.test.mjs) |
| The signed notice and its checks | [`packages/correction-notice/correction-notice.js`](packages/correction-notice/correction-notice.js), 18 tests beside it |
| What an organisation's server refuses | [`institution/server/core.js`](institution/server/core.js), [`tests/institution.test.mjs`](tests/institution.test.mjs) |
| One template for all five organisation sites | [`institution/template/`](institution/template/), [`sites.config.json`](sites.config.json) |
| What a model was sent | [`tests/e2e/assistant.e2e.mjs`](tests/e2e/assistant.e2e.mjs) |
| The measured comparison | [`scripts/measure.mjs`](scripts/measure.mjs), [`docs/measured.json`](docs/measured.json) |
| The model the site pays for, and its limits | [`sites/desk/server/site-model.js`](sites/desk/server/site-model.js) |
| The MCP endpoint and the WebMCP tools | [`sites/desk/server/mcp.js`](sites/desk/server/mcp.js), [`sites/desk/js/webmcp.js`](sites/desk/js/webmcp.js), [`tests/open-tools.test.mjs`](tests/open-tools.test.mjs) |
| Every decision made while building | [`docs/decisions.tsv`](docs/decisions.tsv) |

## What the challenge asks for, and where it is

<p align="center">
  <img src="docs/devpost/requirements.jpg" alt="Table: each requirement of the Open Agentic Web Challenge and the part of Alive on Paper that meets it. The Stage 1 check passes on 6 of 6 sites." width="100%">
</p>

| The challenge asks for | In Alive on Paper |
| --- | --- |
| A public, conforming `.json` file that describes an agent network | Each of the six sites publishes `agent-manifest.json`, its network file and `links.json`, readable by other sites. Example: [the main site's manifest](https://alive-on-paper.pages.dev/agent-manifest.json) |
| A runtime file that runs the network in the browser | The organisers' runtime in [`vendor/agentify-website`](vendor/agentify-website/), unchanged, on all six sites |
| An interface to talk to the agent network | **Ask in your own words** on the main site and **Ask us** on each organisation's site |
| An interface to choose a model and a key | The AI model settings in each assistant. The key stays in the browser and goes only to the model provider (check `P6` passes). A visitor with no key uses the model the site pays for |
| The network acts on the website | 7 page actions on the main site and 3 on each organisation's site. The one action that cannot be undone asks first (checks `P3`, `P4`) |
| It works with other agentic websites | The main site's network calls five partner networks on five other addresses. The page asks before it first contacts the organisations and before an assistant calls another one, unless the visitor chose to always allow it. A "no" sends nothing (check `P5`) |
| A tool shared with the community (optional) | [`packages/correction-notice`](packages/correction-notice/), the [`institution/`](institution/) site template and a stand-in model server for tests. See [Built to be reused](#built-to-be-reused) |

## The four judging criteria

### Technological implementation

- **Six agentic sites, one unchanged runtime.** Every site publishes its manifest, its network and a bridge. The main site's network has a front agent, `case_desk`, with `letter_reader` and `rules_guide`, and links the five partner networks by address.
- **Code decides, agents explain.** The planner, the trace, every status and every signature check are plain code with tests. The agents read the board, explain the next step, read a pasted letter and ask another organisation's assistant.
- **Private context for anything sensitive.** The case reference and the notices travel as `sly_data` with named fields. A test reads every model request of a run to prove no model saw them.
- **A real signature scheme.** Notices are compact JWS, ES256 on P-256, made with Web Crypto. Keys are published at `/.well-known/correction-notice-keys.json`. Single use is enforced by one atomic write on the receiver's server.
- **A free model with a hard cap.** The site's server reserves the highest cost of a call before it makes the call, in one atomic database step, for the visitor and for the day. It never reads or passes on a visitor's key, and it answers only this project's pages.
- **Three doors, one set of rules.** The page's assistant, a browser agent (WebMCP) and any MCP client read the same rules through the same module, so they cannot disagree.
- **One database per organisation.** Six Cloudflare Pages projects, five D1 databases for the records, and one that counts what the free model spends. No site can change another site's record; the only calls across sites that write anything are the sample controls that reset a case and move its clock.

### Design

- **One thing to do today.** A months-long errand becomes a single card with a single button.
- **Status has a word, not only a colour.** *Deceased*, *corrected*, *under review*, *alive*. "Accepted" is never shown as "alive".
- **Changes happen where the record lives.** Each organisation opens its own window with its own name, its own identity check and a clear way to cancel.
- **The page shows its own traffic.** "What left this page" lists the page's reads, changes and notices.
- **Checked for accessibility.** axe finds no WCAG A or AA violation on the main site with a case open, the records office or the bank, at 1280 and 390 pixels wide.
- **One look across six sites.** Ink, cobalt and stamp red; Outfit, Instrument Serif and JetBrains Mono; motion that respects the reduced-motion setting.

### Potential impact

- **A sized problem.** 12,504 wrong death entries in one year at one agency, by its own count.
- **Useful today, without any office changing.** The **If this happened to you** section gives published rules in the United States, India and the United Kingdom in the organisations' own words, in working order, with a letter for each and a tracker for your dates.
- **It is not one country's problem.** The Indian state of Haryana stopped 277,115 old-age pensions in three years because the people were recorded as dead. [Reporters found](https://pulitzercenter.org/stories/india-algorithm-declares-them-dead-they-have-prove-theyre-alive) that several thousand of them were alive.
- **Open to other people's agents.** The rules and letters are free to any MCP client, with no key and no account.
- **A path for offices.** The notice is one small open file. [docs/ADOPTING.md](docs/ADOPTING.md) lists what a real office would have to do.
- **Four parts other builders can take:** the notice package, the organisation site template, the capped free-model endpoint and the stand-in model server.

### Quality of the idea

- **A problem made of websites.** No single site holds the answer: five organisations each hold one wrong copy. That is the case the open agentic web exists for.
- **A new thing a website can say.** Sites pass facts to each other all the time. This adds the missing message: "what I told you before was wrong".
- **The relapse is part of the design.** A corrected record that silently goes back is what advice pages miss. Here it is caught and shown.
- **Built to be attacked.** A tool that revives the dead would be a gift to thieves, so the page invites you to try.

## A whole case, step by step

The pictures below are from runs of the sample case on the live sites. [`scripts/proof.mjs`](scripts/proof.mjs) takes them, and [`scripts/proof-gifs.sh`](scripts/proof-gifs.sh) cuts the recordings from a second run.

<table>
<tr>
<td width="50%"><img src="docs/proof/01-hero.jpg" alt="The landing page"><br><sub><b>1. The landing page.</b> One sentence, two buttons.</sub></td>
<td width="50%"><img src="docs/proof/03-consent.jpg" alt="The page asks before it contacts the five organisations"><br><sub><b>2. Consent first.</b> The page says what is sent and what is never sent, and names all five addresses.</sub></td>
</tr>
<tr>
<td><img src="docs/proof/04-all-deceased.jpg" alt="Five cards, all deceased"><br><sub><b>3. Every record, side by side.</b> Each card is read from the organisation's own site. All five say <i>deceased</i>.</sub></td>
<td><img src="docs/proof/06-trace.jpg" alt="Who told whom"><br><sub><b>4. Who told whom.</b> Each record names where it learned of the death, so the chain leads back to one office.</sub></td>
</tr>
<tr>
<td><img src="docs/proof/05-today-one-thing.jpg" alt="Today, do this one thing"><br><sub><b>5. One thing to do today.</b> Code works out the order. The source goes first.</sub></td>
<td><img src="docs/media/records-office-window.gif" alt="The records office's own window" width="360"><br><sub><b>6. The records office's own window.</b> Its own identity check. The main site never receives what you type there.</sub></td>
</tr>
<tr>
<td><img src="docs/proof/10-notices-issued.jpg" alt="Notices issued"><br><sub><b>7. Signed notices.</b> One for each organisation that copied the error. Each lasts 15 minutes and works once.</sub></td>
<td><img src="docs/proof/12-under-review.jpg" alt="Under review"><br><sub><b>8. Accepted is not alive.</b> The bank has accepted its notice and started its own review. The card says <i>under review</i>.</sub></td>
</tr>
<tr>
<td><img src="docs/proof/13-all-alive.jpg" alt="All five records say alive"><br><sub><b>9. Every record agrees.</b> Four say <i>alive</i>, and the records office, which made the error, says <i>corrected</i>.</sub></td>
<td><img src="docs/proof/14-month-later.jpg" alt="A month later, still alive"><br><sub><b>10. A month later.</b> The sample clock has moved a month, the monthly files have arrived, and every record still agrees.</sub></td>
</tr>
<tr>
<td><img src="docs/proof/16-what-left-this-page.jpg" alt="What left this page"><br><sub><b>11. What left this page.</b> The page's reads, changes and notices, newest first.</sub></td>
<td><img src="docs/proof/22-assistant.jpg" alt="The assistant and its settings"><br><sub><b>12. Ask in your own words.</b> The organisers' runtime, with the partner networks listed beside the chat.</sub></td>
</tr>
</table>

Opening the case, as recorded:

<p align="center"><img src="docs/media/open-the-case.gif" alt="Recording: the sample case opens, the page asks for consent, and five records load as deceased" width="820"></p>

### Why the order matters

The sample credit bureau loads the bank's file every month, so a credit file corrected before the bank goes back to *deceased*. The pension fund will not pay until the bank account is open again. The planner ([`sites/desk/js/planner.js`](sites/desk/js/planner.js)) knows these rules from what each organisation publishes, and puts the steps in an order that holds.

### The five organisations are websites of their own

<table>
<tr>
<td width="33%"><img src="docs/proof/23-site-records.jpg" alt="Calderbrook Vital Records Office"><br><sub><a href="https://calderbrook-records.pages.dev">Calderbrook Vital Records Office</a></sub></td>
<td width="33%"><img src="docs/proof/24-site-bank.jpg" alt="Harrowgate Savings"><br><sub><a href="https://harrowgate-bank.pages.dev">Harrowgate Savings</a></sub></td>
<td width="33%"><img src="docs/proof/25-site-health.jpg" alt="Mellifera Health Plan"><br><sub><a href="https://mellifera-health.pages.dev">Mellifera Health Plan</a></sub></td>
</tr>
<tr>
<td><img src="docs/proof/26-site-credit.jpg" alt="Trianon Credit Bureau"><br><sub><a href="https://trianon-credit.pages.dev">Trianon Credit Bureau</a></sub></td>
<td><img src="docs/proof/27-site-pension.jpg" alt="Windrose Pension Fund"><br><sub><a href="https://windrose-pension.pages.dev">Windrose Pension Fund</a></sub></td>
<td><img src="docs/proof/28-site-records-assistant.jpg" alt="The records office's own assistant"><br><sub>Each one has its own assistant, on its own address.</sub></td>
</tr>
</table>

All five are built from one template. Each is an entry in [`sites.config.json`](sites.config.json), with its page texts in [`scripts/build.mjs`](scripts/build.mjs) and its place in the "Who told whom" drawing.

## Architecture

<p align="center">
  <img src="docs/devpost/architecture.jpg" alt="Diagram: the visitor's browser runs the main site and its agent network. It reads each organisation's record through that organisation's bridge, changes happen in the organisation's own window, assistants ask each other after consent, and the records office signs a notice for each receiver." width="100%">
</p>

**Trace.** The main site reads each organisation's record through that organisation's own bridge. Each record says who it learned of the death from. That gives the chain: the records office made the error, the pension fund and the health plan copied it from the records office, the bank copied it from the pension fund, and the credit bureau copied it from the bank.

**Plan.** Code works out the order of work (8 tests).

**Correct.** Only the office that made the error can say it was an error. It signs a correction notice for one record and one receiver. A receiver checks the signature against the office's published keys, runs its own identity check in its own window, and starts its own review.

**Re-check.** The site reads every record again until the review ends, and again after the monthly files arrive. A record that goes back to *deceased* is caught and shown.

### What the AI agents do, and what they do not

Code decides every status, checks every signature and picks the next step. The agents explain, read and ask:

- The main site's assistant explains the next step, reads a letter you paste, asks another organisation's assistant why it refused, and answers questions about real organisations from their own published words.
- Each organisation has its own assistant on its own site. When the main site's assistant asks one to correct a record, that assistant opens its own organisation's window, and the visitor confirms there.
- The case reference and the notices travel as private context (`sly_data`) with named fields. No model request ever contains them.

```mermaid
flowchart LR
  V[Visitor] --> D[Main site: case_desk]
  D --> L[letter_reader]
  D --> G[rules_guide]
  D -->|after consent| R[calderbrook_records]
  D -->|after consent| B[harrowgate_savings]
  D -->|after consent| H[mellifera_health]
  D -->|after consent| C[trianon_credit]
  D -->|after consent| P[windrose_pension]
  R -->|signed notice| B
  R -->|signed notice| H
  R -->|signed notice| C
  R -->|signed notice| P
```

## The correction notice

<p align="center">
  <img src="docs/devpost/notice.jpg" alt="The claims of a correction notice and the checks a receiver runs before it acts" width="100%">
</p>

[`packages/correction-notice`](packages/correction-notice/) is one file with no dependencies. It runs in browsers, Node 22 and Cloudflare Workers.

```js
import { fetchIssuerKeys, issueNotice, verifyNotice } from "./correction-notice.js";

// The office that made the error signs a notice for one record and one receiver.
const { token } = await issueNotice({ privateJwk, issuer, audience, reference });

// The receiver checks it against the keys the issuer publishes.
const verdict = await verifyNotice(token, {
  audience,
  reference,
  trustedIssuers: [issuer],
  keysOf: origin => fetchIssuerKeys(origin),
  isUsed: jti => store.has(`jti:${jti}`),          // has this receiver used it before?
  isRevoked: (origin, jti) => askIssuer(origin, jti), // has the issuer withdrawn it?
});
// verdict is { ok: true, claims } or { ok: false, code, reason }

// Checking is not accepting. Before the receiver acts, it records the notice's id in one
// atomic write, so two requests with the same notice cannot both win.
if (verdict.ok && await store.claim(`jti:${verdict.claims.jti}`)) {
  startReview();
}
```

Leave out `isUsed` or `isRevoked` and the notice is still checked for signature, receiver, record and time, but single use and withdrawal are then the receiver's own job. The sample receivers do both in [`institution/server/core.js`](institution/server/core.js).

A notice never releases money. It removes the marker so the organisation's own process can run.

## Try to cheat it

<p align="center"><img src="docs/media/cheat-lab.gif" alt="Recording: six attacks on the correction notice, each refused by the organisation's own server" width="820"></p>

The main site has six buttons that attack the correction notice against the live sample sites.

| Attack | What the organisation's server answered in the recorded run |
| --- | --- |
| Forge a notice | "The signature does not match. The notice was changed or forged." |
| Vouch for yourself: sign one as the helper site | "This notice comes from a site that did not report this record, so it cannot correct it." |
| Make a real notice last longer | "The signature does not match. The notice was changed or forged." |
| Show the bank's notice to someone else | "This notice was written for a different organisation." |
| Use a notice twice | "This notice was already used once." |
| Revive someone whose death a physician certified | "This death was registered from a physician's certificate. There is no clerical error to correct, so no correction notice can be issued." |

Three buttons build a bad notice in your browser, two misuse a genuine one, and one asks about a death a physician certified. Each asks the organisation's own server. The server runs the same check it runs before it accepts a notice, answers in its own words, and changes nothing. The refusal of the change itself is tested on the server in [`tests/institution.test.mjs`](tests/institution.test.mjs), including three simultaneous uses of one notice and a change posted from another site's page.

<p align="center"><img src="docs/proof/17-cheat-lab.jpg" alt="All six attacks refused" width="820"><br><sub>A frame of the recording above, after the sixth answer arrived.</sub></p>

## Measured

<p align="center">
  <img src="docs/devpost/measured.jpg" alt="Wrong records left after a month, out of 150: 120, 26, 13 and 0" width="100%">
</p>

Thirty simulated cases, five sample organisations each, four ways of working. Wrong records left after a month:

| Way of working | Wrong records left | Records that went back |
| --- | --- | --- |
| Correct the source only | 120 of 150 | 0 |
| Letters to each organisation, in any order | 26 of 150 | 13 |
| Letters, and one more try after each refusal | 13 of 150 | 13 |
| **Alive on Paper** | **0 of 150** | **0** |

Read this as a test of the method, not as data about real offices. It is a simulation on our own five made-up organisations with their sample rules. The two letter rows depend on a random order per case: over 12 other random draws they ranged from 22 to 39 and from 11 to 20, and Alive on Paper left none wrong every time. Run it with `npm run measure`; the numbers are saved in [`docs/measured.json`](docs/measured.json).

## What leaves your browser

<p align="center">
  <img src="docs/devpost/privacy.jpg" alt="What goes to the sample organisations, what goes to the model provider you choose, and what goes nowhere" width="100%">
</p>

- **To the five sample organisations:** a random sandbox case reference, and a notice for the organisation it was written for. The page lists these messages in **What left this page**. The newest 80 entries are kept.
- **To the model the site pays for:** if you use the assistant with no key, your messages and what the assistant reads on the page pass through this site's server to Cloudflare, which runs the model. We do not store them. To share the allowance fairly, the server keeps a scrambled mark of your network address until the next day's first message, and never the address. The case reference and the notices are never sent.
- **To the model provider you choose:** your chat messages and the page's public facts, only if you add a key and use the assistant. Your key stays in your browser and goes only to that provider. It never reaches our servers.
- **Nowhere:** the name and address you type into a letter stay in the browser tab. The dates you mark for a real case are saved in your browser only. You can save a copy to a file, open it again, or forget it all with one button.

There are no accounts and no analytics, and no script is loaded from another site. The one library the page uses, GSAP for animation, is served from this site's own files.

## If this happened to you: real rules

<table>
<tr>
<td width="50%"><img src="docs/proof/19-real-rules.jpg" alt="Seven real organisations in working order"><br><sub>Seven real organisations, in working order, each quoted in its own words with a link.</sub></td>
<td width="50%"><img src="docs/proof/20-letter.jpg" alt="A letter written for Social Security"><br><sub>A letter for each one. What you type stays in the browser tab.</sub></td>
</tr>
<tr>
<td colspan="2"><img src="docs/proof/29-real-rules-india.jpg" alt="The India list: the Registrar of Births and Deaths, UIDAI, and the pension office, with a letter"><br><sub>India: the register first, then Aadhaar, then the pension, because the digital life certificate needs a working Aadhaar.</sub></td>
</tr>
</table>

The section covers three countries. Each quote has a link and the date we read it.

| Country | Who to write to, in order |
| --- | --- |
| United States | Social Security, the three credit bureaus, the IRS, Medicare and Covered California |
| India | The Registrar of Births and Deaths, UIDAI (Aadhaar), then the office that pays the pension |
| United Kingdom | The register office and the General Register Office (England and Wales), then any organisation that holds the wrong record, under the right to have data corrected |

The page starts with the country your browser is set to. Where a source has a limit, the page says so beside the quote. For example, UIDAI's own file did not open for us, so we read a copy of its circular.

 No real office accepts a signed notice from a website today, so for real cases the site gives the order, the papers and the letters. Rules change: open the link before you send anything. This is not legal advice.

A real case takes weeks, so the section also keeps your place. For each organisation you mark the day you sent your papers and the day it corrected its record. The page then shows which organisations must wait for another, the date to write again if nobody answers, and the date to look again after a correction, with a calendar reminder to download. These dates are kept in your browser only.

## For other agents: MCP and WebMCP

**MCP.** Any MCP client can connect to `https://alive-on-paper.pages.dev/api/mcp` (Streamable HTTP, no key). It has four read-only tools: `list_organisations`, `get_rules`, `write_letter` and `check_correction_notice`. No tool asks for a name, a date of birth or an identity number. To try it:

```sh
curl -s https://alive-on-paper.pages.dev/api/mcp -H 'content-type: application/json' \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"get_rules","arguments":{"organisation":"in-uidai"}}}'
```

**WebMCP.** In a browser that has the proposed `document.modelContext`, the page offers its seven actions to the visitor's own agent. That agent gets no private context, and a reset still asks the visitor in the page's own dialog. Few browsers have WebMCP yet, so our test uses a stand-in for it.

[`llms.txt`](sites/desk/llms.txt) tells an agent where all of this is.

## Built to be reused

Four parts of this repository are meant for other people's projects:

- **[`packages/correction-notice`](packages/correction-notice/)**: the notice format and its checks, in one file with its own README. Any site that passes facts to another site can use it to take one back.
- **[`institution/`](institution/)**: a template that builds a complete agentic site for an organisation from its entry in `sites.config.json` and its page texts: its page, its agent network, its page actions, its bridge and its server.
- **[`sites/desk/server/site-model.js`](sites/desk/server/site-model.js)**: a model endpoint a site can pay for safely, in one file with no dependencies. It fits the runtime's `publisher_funded` setting, and needs a Cloudflare AI binding and one D1 table.
- **[`tests/e2e/assistant.e2e.mjs`](tests/e2e/assistant.e2e.mjs)**: lines 26 to 101 are a stand-in model server. It answers the runtime's model requests by rules in place of a real model and records every request, so a test can assert what a model was sent. To use it on another site built on the organisers' runtime, keep the server and write your own rules.

## Run it yourself

Needs Node 22 or newer.

```sh
npm install            # one dev dependency, for the browser tests
npm start              # builds six sites and serves them on 127.0.0.1:8080 and localhost:8091-8095
npm test               # 70 unit tests
npm run test:e2e       # a whole case in Chrome (start the sites first)
npm run test:assistant # the assistants, driven by a scripted model
npm run test:open      # no key, WebMCP, MCP and three countries (stop the sites first)
npm run measure        # the comparison in the Measured section
```

Open http://127.0.0.1:8080. To try the assistant there with no key, run any model server that speaks the chat-completions format and start with `SITE_MODEL_URL=http://127.0.0.1:8099/v1 npm start`.

To deploy your own copy: create your own Cloudflare Pages projects and D1 databases, put their names and ids in `sites.config.json`, then run `node scripts/deploy.mjs --setup` once. `--setup` creates each database's table, the records office's signing key and the main site's spending count. The free model works only once that count exists: without a count there is no cap. The cap is 9,000 Cloudflare neurons a day, under the 10,000 a free account gets, and 2,500 for one visitor. Set `DAILY_NEURONS`, `VISITOR_NEURONS` or `SITE_MODEL` on the Pages project to change it.

## Checks

| Check | Result | How to run it |
| --- | --- | --- |
| Unit tests | 70 pass, 0 fail | `npm test` |
| A whole case in a browser | Passes locally, and passed on the live sites after the last deploy: five records corrected, still agreeing a month later, six attacks refused | `DESK_ORIGIN=https://alive-on-paper.pages.dev npm run test:e2e` |
| The assistants with a scripted model | Passes locally with 18 model requests, none with the case reference or a notice. The same test passed on the live sites after the last deploy; that run's output was not saved | `npm run test:assistant` with `DESK_ORIGIN`, `RECORDS_ORIGIN` and `BANK_ORIGIN` set to the live addresses |
| No key, WebMCP, MCP and three countries | Passes locally: the assistant answers with no key, a refusal is shown in plain words, a browser agent gets seven actions and no private context, and a page on another address reads the rules over MCP. Not yet run on the live sites | `npm run test:open` |
| A real open model, with this site's own prompts | gpt-oss-20b picked a right first tool for 6 of 6 visitor questions, and wrote one full answer from the board. The answer has the right statuses and next step, and one loose sentence: it says all five wait for a notice, but the records office does not. It ran on a 4-core CPU, not on Cloudflare. Output in [docs/real-model.json](docs/real-model.json) | `scripts/check-model.mjs` |
| Accessibility | axe: 0 WCAG A or AA violations on three of the six sites, at 1280 and 390 pixels wide | axe-core 4 in Chrome |
| The organisers' Stage 1 check | Passes on six of six live sites, 0 warnings, on 25 December 2026. After the newest changes all six pass again on a local copy, with scripted model replies | `node conformance/check_site.mjs <url>` in the organisers' repository; outputs in [docs/conformance](docs/conformance/) |

## Files

| Path | What it is |
| --- | --- |
| `sites/desk/` | The main site: page, case logic, planner, bridge client, assistant actions, agent network |
| `institution/template/` | One template for the five sample organisation sites, with their bridge actions and windows |
| `institution/server/core.js` | The server each organisation runs: records, identity check, notices, review, monthly files |
| `packages/correction-notice/` | The signed correction notice |
| `sites.config.json` | The six sites: names, addresses, rules, who copied from whom |
| `scripts/build.mjs`, `scripts/build-desk.mjs` | Build each site into `dist/` |
| `scripts/serve.mjs`, `scripts/deploy.mjs` | Serve the six sites locally; deploy them to Cloudflare Pages |
| `scripts/measure.mjs` | The measured comparison |
| `scripts/proof.mjs`, `scripts/proof-gifs.sh`, `scripts/cards.mjs` | Take the screenshots, cut the recordings and render the diagrams in this README |
| `sites/desk/server/` | The main site's server: the free model with its cap, and the MCP endpoint |
| `tests/` | Unit tests and the three browser tests |
| `vendor/agentify-website/` | The organisers' runtime and build tools, unchanged (Apache 2.0) |
| `docs/` | Proof, conformance outputs, the plan, the decision log, research notes |
| `video/` | The film's source |

## Limits

- **The organisations are samples.** A real version needs real offices to publish keys and accept notices. No real office accepts one today.
- **We have tested a real model only in part.** An open model chose the right first tool for six questions and wrote one answer, outside the browser. Every whole conversation in our tests uses a scripted model.
- **The measured comparison is a simulation** on our own sample rules.
- **The real-rules section covers three countries**, and rules change. The UK pages are about England and Wales, and the official page on correcting a death entry does not mention a person who is alive.
- **In the sample case a month is simulated.** The button moves each sample organisation's clock forward.
- Sample records are ignored after seven days.

## Credits and licence

Apache 2.0. The vendored runtime in `vendor/agentify-website/` is the organisers' work and keeps its own Apache 2.0 licence. Fonts: Outfit, Instrument Serif and JetBrains Mono, under the SIL Open Font License. Animation: GSAP, served from this site's own files. Pictures of the letter, the stamp and the record cards were generated for this project.
