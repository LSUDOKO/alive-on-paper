# Alive on Paper

**Death travels by itself. Being alive does not.**

A clerk types one wrong digit and a living person is recorded as dead. The bank freezes the account. The health plan ends the cover. The pension stops. The credit file closes. Each organisation copied the error from the one before it, and none of them checked with the person.

Alive on Paper finds where the error started, works out what each organisation needs and in what order, gets each record corrected by the organisation that owns it, and then checks again that every record stayed corrected.

Built for the Open Agentic Web Challenge.

| | |
|---|---|
| Main site | https://alive-on-paper.pages.dev |
| Records office (made the error) | https://calderbrook-records.pages.dev |
| Bank | https://harrowgate-bank.pages.dev |
| Health plan | https://mellifera-health.pages.dev |
| Credit bureau | https://trianon-credit.pages.dev |
| Pension fund | https://windrose-pension.pages.dev |

The five organisations are made up. Each one is a separate website on its own origin, with its own records, its own rules, its own server and its own assistant. Wendell Arkwright, the person in the sample case, is made up too. Nothing here changes a real record.

A film of 1:42 shows the whole case. Its source is in [`video/`](video/README.md).

## Try it in two minutes

1. Open the main site and press **Open the sample case**, then **Allow**.
2. Five cards show what each organisation records. All five say *deceased*.
3. Press the one button in the card titled **Today, do this one thing**. The records office opens in its own window. Press **Fill in the sample person's details** there, then submit.
4. Keep pressing the one button. Each change happens in the window of the organisation that owns the record.
5. When every card says *alive*, press **Let a month pass, then check again**.

No key and no login are needed for any of that. To talk to the assistant, add your own model key in the assistant's settings.

## How it works

**Trace.** The main site reads each organisation's record through that organisation's own bridge. Each record says who it learned of the death from. That gives the chain: the records office made the error, the pension fund and the health plan copied it from the records office, the bank copied it from the pension fund, and the credit bureau copied it from the bank.

**Plan.** Code works out the order (`sites/desk/js/planner.js`, 8 tests). Order matters. The credit bureau loads the bank's monthly file after every correction it accepts, so a credit file corrected before the bank goes back to *deceased*. The pension fund will not pay until the bank account is open again.

**Correct.** Only the office that made the error can say it was an error. It signs a *correction notice* for one record and one receiver. The notice lasts 15 minutes and works once. A receiver checks the signature against the office's published keys, runs its own identity check in its own window, and starts its own review. A notice never releases money. It removes the flag so the organisation's own process can run.

**Re-check.** "Accepted" is never shown as "alive". The site reads every record again until the review ends, and again after the monthly files arrive. A record that goes back to *deceased* is caught and shown.

### What the AI agents do, and what they do not

Code decides every status, checks every signature and picks the next step. The agents explain, read and ask:

- The main site's assistant explains the next step, reads a letter you paste, asks another organisation's assistant why it refused, and answers questions about real organisations from their own published words.
- Each organisation has its own assistant on its own site. When the main site's assistant asks one to correct a record, that assistant opens its own organisation's window, and the visitor confirms there.
- The case reference and the notices travel as private context (`sly_data`) with named fields. No model request ever contains them.

## What leaves your browser

- **To the five sample organisations:** a random sandbox case reference, and a notice for the organisation it was written for. The page lists these messages in **What left this page**: every change of a record and every message that carried a notice, with repeat reads that found nothing new counted in one line. The newest 80 entries are kept.
- **To the model provider you choose:** your chat messages and the page's public facts, only if you add a key and use the assistant. Your key stays in your browser and goes only to that provider. It never reaches our servers.
- **Nowhere:** the name and address you type into a letter stay in the browser tab. The dates you mark for a real case are saved in your browser only. You can save a copy to a file, open it again, or forget it all with one button.

There are no accounts and no analytics, and no script is loaded from another site. The one library the page uses, GSAP for animation, is served from this site's own files.

## Real rules

The **If this happened to you** section quotes seven real organisations in the United States (Social Security, the three credit bureaus, the IRS, Medicare and Covered California) in their own words, with a link and the date each page was read. It puts them in working order and writes a letter for each. No real office accepts a signed notice from a website today, so for real cases the site gives the order, the papers and the letters. Rules change: open the link before you send anything. This is not legal advice.

A real case takes weeks, so the section also keeps your place. For each organisation you mark the day you sent your papers and the day it corrected its record. The page then shows which organisations must wait for another, the date to write again if nobody answers, and the date to look again after a correction, with a calendar reminder to download. When you look again you record what you found: the correction held, or the record went back and you start that organisation again. These dates are kept in your browser only.

## Try to cheat it

The main site has six buttons that attack the correction notice against the live sample sites: forge a notice, sign one as the helper site, extend a real notice, show one organisation's notice to another, use a notice twice, and revive someone whose death a physician certified. Each button builds the bad notice in your browser and asks the organisation's own server about it. The server runs the same check it runs before it accepts a notice, answers in its own words, and changes nothing. The refusal of the change itself is tested on the server in `tests/institution.test.mjs`.

## Use the correction notice in your own project

`packages/correction-notice` is one file with no dependencies. It runs in browsers, Node 22, and Cloudflare Workers.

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

Leave out `isUsed` or `isRevoked` and the notice is still checked for signature, receiver, record and time, but single use and withdrawal are then the receiver's own job. The sample receivers do both in `institution/server/core.js`.

It covers the cases that matter when one organisation corrects a fact that others copied: bound to one record and one receiver, short-lived, single use, revocable, and checked against keys the issuer publishes. 18 tests.

## Built to be reused

Three parts of this repository are meant for other people's projects:

- **`packages/correction-notice`**: the notice format and its checks, in one file with its own README. Any site that passes facts to another site can use it to take one back.
- **`institution/`**: a template that turns one entry in `sites.config.json` into a complete agentic site for an organisation: its page, its agent network, its page actions, its bridge and its server. The five sample organisations are five entries. A sixth is one more entry and `npm run build`.
- **`tests/e2e/assistant.e2e.mjs`**: the first sixty lines are a stand-in model server. It answers the runtime's model requests by rules in place of a real model and records every request, so a test can assert what a model was sent. The rules and the page steps below it are written for this site. To use it on another site built on the organisers' runtime, keep the server and write your own rules.

How a real office could adopt the notice, step by step, is in `docs/ADOPTING.md`.

## Run it yourself

Needs Node 22 or newer.

```sh
npm install        # one dev dependency, for the browser test
npm start          # builds six sites and serves them on 127.0.0.1:8080 and localhost:8091-8095
npm test           # unit tests
npm run test:e2e   # a whole case in Chrome (start the sites first)
npm run measure    # the comparison shown in the Measured section
```

Open http://127.0.0.1:8080.

## Files

| Path | What it is |
|---|---|
| `sites/desk/` | The main site: page, case logic, planner, bridge client, assistant actions, agent network |
| `institution/template/` | One template for the five sample organisation sites, with their bridge actions and windows |
| `institution/server/core.js` | The server each organisation runs: records, identity check, notices, review, monthly files |
| `packages/correction-notice/` | The signed correction notice |
| `sites.config.json` | The six sites: names, addresses, rules, who copied from whom |
| `scripts/build.mjs`, `scripts/build-desk.mjs` | Build each site into `dist/` |
| `scripts/serve.mjs` | Serve the six sites locally |
| `scripts/deploy.mjs` | Deploy to Cloudflare Pages with a D1 database per organisation |
| `scripts/measure.mjs` | The measured comparison |
| `tests/` | Unit tests and the browser test |
| `vendor/agentify-website/` | The organisers' runtime and build tools, unchanged (Apache 2.0) |
| `docs/PLAN.md`, `docs/decisions.tsv` | The build plan and the decision log |
| `docs/research/` | Feature suggestions from four AI models, and the real rules as read |

## Agent networks

- Main site: `https://alive-on-paper.pages.dev/alive_on_paper` (front agent `case_desk`, with `letter_reader` and `rules_guide`)
- Linked partner networks: `calderbrook_records`, `harrowgate_savings`, `mellifera_health`, `trianon_credit`, `windrose_pension`, each at its organisation's address above

Each site publishes `agent-manifest.json`, its network file and `links.json`, and a bridge at `bridge/action-bridge.html`.

## Checks

- Unit tests: `npm test`.
- Browser test: `npm run test:e2e` runs a whole case, the month-later re-check, the receipt and all six attacks in the cheat lab.
- Assistant test: `npm run test:assistant` drives the assistant with a scripted model. The assistant reads the board and asks the records office's own assistant what it records. Then it asks that assistant to correct its entry and to issue the notices, and asks the bank's assistant to accept its notice. Each change opens that organisation's own window, where the visitor confirms. The test checks that none of the 18 model requests contains the case reference, a notice or a notice's signature.
- The organisers' Stage 1 check: `node conformance/check_site.mjs <url>` passes on each of the six live sites. The output of each run is in `docs/conformance/`.

## Limits

- The organisations are samples. A real version needs real offices to publish keys and accept notices. The notice format is small and open so that they could.
- The real-rules section covers the United States only.
- Sample records are kept for seven days.

## Licence

Apache 2.0. The vendored runtime in `vendor/agentify-website/` keeps its own Apache 2.0 licence.
