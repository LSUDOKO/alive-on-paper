# Alive on Paper: build plan

Entry for the Open Agentic Web Challenge (Devpost, due 11 Jan 2027 16:00 UTC).

## Goal

A living person has been recorded as dead by mistake. Alive on Paper finds out what each
organisation needs to believe they are alive, prepares it, and checks that every copy of
the record really changed.

Done means: the main site and five sample organisation sites are live on separate
origins, each passes `conformance/check_site.mjs`, a visitor can fix a whole sample case
with no account and no AI key, the chat works with a visitor's own key, every test
passes, and the submission text, screenshots and video are ready.

## The six sites

| Id | Name | Role | Local origin | Production |
| --- | --- | --- | --- | --- |
| `desk` | Alive on Paper | The product | `http://127.0.0.1:8080` | `alive-on-paper.pages.dev` |
| `records` | Calderbrook Vital Records Office | Made the error; the only signer | `http://localhost:8091` | `calderbrook-records.pages.dev` |
| `bank` | Harrowgate Savings | Froze the account | `http://localhost:8092` | `harrowgate-bank.pages.dev` |
| `health` | Mellifera Health Plan | Cancelled cover | `http://localhost:8093` | `mellifera-health.pages.dev` |
| `credit` | Trianon Credit Bureau | Marked the file deceased | `http://localhost:8094` | `trianon-credit.pages.dev` |
| `pension` | Windrose Pension Fund | Stopped payments | `http://localhost:8095` | `windrose-pension.pages.dev` |

The five organisations are fictional samples and say so on every page.

## How it works

Each site is an open agentic website built with the organisers' `agentify-website`
runtime, copied unchanged. Each publishes an agent network, a manifest and an action
bridge. The sample organisations also have a small server (Cloudflare Pages Functions
with D1), because a record must be the same in the hidden frame and in the confirmation
window.

Agents read letters and rules and explain them. Code decides the order, which fields
leave the page, and every status.

1. **Trace.** Each organisation's record says who told it about the death. The desk
   follows those links back to the source.
2. **Plan.** Each organisation publishes what it needs in a machine-readable list. The
   desk sorts the steps so that each proof exists before the step that needs it.
3. **Correct.** Only the office that made the error signs a correction notice. A notice
   names one record and one receiver, expires, can be revoked and works once. The
   receiving site checks it and then runs its own identity check in its own window. A
   notice removes the death flag for review. It never unlocks money.
4. **Re-check.** The desk reads each site's own status through that site's action bridge.
   "Accepted" is never shown as "alive". A record that goes back to "deceased" is caught.

### Private values

The case reference and the notices travel as private context (`sly_data`), so no model
sees them. Each allow rule names its fields.

### Statuses

`deceased`, `under_review` (notice accepted, the site's own review running) and `alive`.
The records office uses `deceased_in_error`, `corrected` and, for the fraud demo,
`deceased_confirmed`.

### What each organisation requires

| Organisation | Requires |
| --- | --- |
| Records office | An in-person visit with an original document (simulated on its page) |
| Bank | A notice from the records office, then its own identity check |
| Health plan | A notice, plus a signed declaration |
| Credit bureau | A notice. If the bank still reports the death, the bureau's next monthly file puts the flag back |
| Pension fund | A notice, and an open account at the bank |

## Repository layout

```text
packages/correction-notice/   Shared tool: issue and check signed correction notices
institution/                  One template and server core for the five sample sites
sites/desk/                   The Alive on Paper site
sites.config.json             Names, origins and settings for all six sites
scripts/                      Build, local servers, deploy, measurement
tests/                        Node tests
docs/                         Plan, decisions, architecture, submission text
```

`scripts/build.mjs --target local|prod` writes `dist/<target>/<site>/`. Never edit `dist/`.

## Rules we must not break

- A visitor's AI key never reaches any of our servers.
- No login. Everything works without an account.
- No third-party scripts. Fonts and libraries are served from the site itself.
- Sample organisations are labelled as samples and never use a real organisation's name.
- Real organisations' rules are quoted with a link and the date they were checked.
- The runtime folder is copied unchanged.

## Slices

1. Correction notice package with tests.
2. Institution server core, local server and tests.
3. Institution site template and build for five sites.
4. Desk site: case board, bridge links, planner, site actions, network.
5. Local end-to-end run and conformance check.
6. Deploy to Cloudflare and check the live sites.
7. Design pass: brand, motion, responsive, accessibility.
8. Real organisations: dated rule snapshot, checklist and letters.
9. Attack lab and measured comparison.
10. Free chat without a key (site-funded router with limits).
11. Jury review loop and fixes.
12. Submission text, screenshots and video.
