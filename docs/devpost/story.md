![Alive on Paper. Death travels by itself. Being alive does not.](https://raw.githubusercontent.com/LSUDOKO/alive-on-paper/main/docs/brand/banner.png)

Wendell Arkwright is seventy-one. On Tuesday his card was refused at the pharmacy. Then a letter from his bank arrived, addressed to his estate. A clerk at the records office had typed one wrong digit in another person's death report, and now the register says Wendell is dead. The pension fund and the health plan read the register's weekly file. The bank froze his account when the pension fund asked for a payment back. The credit bureau marked his file deceased from the bank's monthly report.

Each organisation copied another, and none of them asked Wendell. Advice pages tell him to write letters. They do not tell him in what order, and they do not look again next month, when an old file puts the marker back.

**Alive on Paper** is an agentic website for that person. It finds where the error started, gets each record corrected by the organisation that owns it, and checks a month later that it stayed corrected.

Wendell and the five organisations are made up. The problem is not: US Social Security posted **12,504 deaths in one year that it then found were wrong**, by its own figure in the [Inspector General's report](https://oig.ssa.gov/~assets/uploads/032311.pdf).

## Try it

No account and no key are needed.

1. Open **[alive-on-paper.pages.dev](https://alive-on-paper.pages.dev)** and press **Open the sample case**, then **Allow, and read my records**.
2. Five cards say *deceased*. Press the one button under **Today, do this one thing**.
3. The records office opens in its own window. Press **Fill in the sample person's details** and submit.
4. Keep pressing the one button until the page says **Every record agrees: you are alive**, then press **Let a month pass, then check again**. In the sample that button moves each organisation's clock forward.
5. Scroll to **Try to cheat it** and press any of the six buttons.

![A whole case on the live sites, at five times the speed](https://raw.githubusercontent.com/LSUDOKO/alive-on-paper/main/docs/media/corrected-in-order.gif)

## What it does

It is six agentic websites on six addresses: the main site, and five sample organisations that each have their own records, rules, server and assistant.

**It reads every record where it lives.** After the visitor agrees, the main site asks each organisation's own site what it records. All five say *deceased*.

![Before and after: five records say deceased, then every record agrees](https://raw.githubusercontent.com/LSUDOKO/alive-on-paper/main/docs/devpost/gallery/02-before-and-after.jpg)

**It finds the source.** Each record names where it learned of the death. That gives the chain, back to the one office that made the error.

![Who told whom](https://raw.githubusercontent.com/LSUDOKO/alive-on-paper/main/docs/devpost/gallery/03-who-told-whom.jpg)

**It gives one thing to do today.** Code works out the order, and the order matters. The sample credit bureau loads the bank's file every month, so a credit file corrected before the bank goes back to *deceased*. The pension fund will not pay until the bank account is open again.

**Each organisation corrects its own record.** Only the office that made the error may say it was an error. It signs a **correction notice** for one record and one receiver. The notice lasts 15 minutes and works once. The receiver checks the signature against the office's published keys, runs its own identity check in its own window, and starts its own review. The main site never receives what the visitor types there, and a notice never releases money.

![Each organisation's own window](https://raw.githubusercontent.com/LSUDOKO/alive-on-paper/main/docs/devpost/gallery/04-their-own-windows.jpg)

**"Accepted" is never shown as "alive".** While the bank's review runs, its card says *under review*. The site reads every record again when the review ends, and again after a month of files has arrived.

![The bank has accepted its notice and is under review](https://raw.githubusercontent.com/LSUDOKO/alive-on-paper/main/docs/devpost/gallery/06-accepted-is-not-alive.jpg)

![A month later, every record still agrees](https://raw.githubusercontent.com/LSUDOKO/alive-on-paper/main/docs/devpost/gallery/07-a-month-later.jpg)

**You can ask in your own words.** The assistant explains the next step, reads a letter you paste, and asks another organisation's assistant why it refused or asks it to correct its record. That assistant opens its own organisation's window, and the visitor confirms there.

**For a real case**, the site quotes the published rules of real organisations in the United States, India and the United Kingdom in their own words, puts them in working order, writes a letter for each and keeps your dates. No real office accepts a signed notice from a website today, and the page says so.

![Seven real organisations and a letter for each](https://raw.githubusercontent.com/LSUDOKO/alive-on-paper/main/docs/devpost/gallery/13-real-rules-and-letter.jpg)

## How it meets the challenge

![What the challenge asks for, and where it is](https://raw.githubusercontent.com/LSUDOKO/alive-on-paper/main/docs/devpost/requirements.jpg)

- **A conforming network file.** Each of the six sites publishes `agent-manifest.json`, its network file and `links.json`. Here is [the main site's manifest](https://alive-on-paper.pages.dev/agent-manifest.json).
- **A runtime in the browser.** The organisers' own runtime, unchanged, on all six sites.
- **An interface to the network.** "Ask in your own words" on the main site and "Ask us" on each organisation's site.
- **A model, with or without a key.** The site pays for a small daily allowance of an open model, so the assistant answers with no key. To use your own model and key, open the AI model settings: the key stays in the browser and goes only to the model provider.
- **The network acts on the website.** Seven page actions on the main site and three on each organisation's site. The one action that cannot be undone asks first.
- **It works with other agentic websites.** The main site's network calls five partner networks on five other addresses. The page asks before it first contacts the organisations and before an assistant calls another one, unless the visitor chose to always allow it. A "no" sends nothing.

The organisers' Stage 1 check passes on **all six live sites with 0 warnings and 0 failures**. The check's real-model request was skipped, because we set no model key. The six outputs are [in the repository](https://github.com/LSUDOKO/alive-on-paper/tree/main/docs/conformance).

![The five organisations are websites of their own](https://raw.githubusercontent.com/LSUDOKO/alive-on-paper/main/docs/devpost/gallery/14-five-organisation-sites.jpg)

## How we built it

One decision holds everything up: **code decides, agents explain.** Code decides every status, checks every signature and picks the next step. The agents read the board, explain, read a letter and ask other assistants. A model that tells someone "you are alive" when a review has only started would do real harm.

![Architecture: six websites, six addresses](https://raw.githubusercontent.com/LSUDOKO/alive-on-paper/main/docs/devpost/architecture.jpg)

- **Open agentic web runtime.** The main network has a front agent, `case_desk`, with `letter_reader` and `rules_guide`. The five partner networks are linked by address.
- **Private context.** The case reference and the notices travel as `sly_data` with named fields, so they never enter a prompt.
- **The correction notice.** A compact JWS, signed with ES256 through Web Crypto, in one file with no dependencies and 18 tests. Single use is one atomic write on the receiver's server.
- **One template for five sites.** The build turns each organisation's config entry and page texts into a page, a network, page actions, a bridge and a server.
- **A free model that cannot run up a bill.** The server reserves the highest cost of each call before it makes the call, in one atomic step, for the visitor and for the day.
- **MCP and WebMCP.** Any MCP client can read the real rules and letters with no key. A browser with WebMCP gets the page's own seven actions, and a reset still asks the visitor.
- **Cloudflare Pages** for the six sites, and one **D1** database for each organisation. No site can change another site's record, apart from the sample controls that reset a case and move its clock.

![The correction notice](https://raw.githubusercontent.com/LSUDOKO/alive-on-paper/main/docs/devpost/notice.jpg)

## Results

**Wrong records left after a month, in 30 simulated cases of five records each:**

| Way of working | Wrong records left |
| --- | --- |
| Correct the source only | 120 of 150 |
| Letters to each organisation, in any order | 26 of 150 |
| Letters, and one more try after each refusal | 13 of 150 |
| **Alive on Paper** | **0 of 150** |

![Measured: 120, 26, 13 and 0](https://raw.githubusercontent.com/LSUDOKO/alive-on-paper/main/docs/devpost/measured.jpg)

This is a simulation on our own five sample organisations and their sample rules. It tests the method, and it is not data about real offices. The two letter rows depend on a random order: over 12 other draws they ranged from 22 to 39 and from 11 to 20. `npm run measure` runs it again.

**Six attacks, six refusals.** A tool that revives the dead would be a gift to thieves, so the page lets you attack it. It forges a notice, signs one as the helper site, extends a real one, shows the bank's notice to the health plan, uses a notice twice, and tries to revive someone whose death a physician certified. Each attempt goes from your browser to the live organisation's own server. All six are refused, in the server's own words: "This notice was already used once."

![Six attacks, all refused](https://raw.githubusercontent.com/LSUDOKO/alive-on-paper/main/docs/media/cheat-lab.gif)

**No model sees the case.** A test drives the assistants with a scripted model and reads all 18 model requests of a run. None contains the case reference, a notice or a signature.

Also checked: 70 unit tests, and a browser test of a whole case on the live sites.

## Challenges

- **The organisers' check failed on a slow connection.** With every answer delayed by 900 ms, the check typed its key, reported 9 turns with no model request, and failed. We had marked the key field for the check, which sent it down a path that does not wait for the runtime's reload after "Save and start". We now mark only the message box and the send button, and the same slow test passes with 0 silent turns. A second cause was the page reporting "loaded" before the chat existed, so the load event now waits for the assistant.
- **The page kept reading after a "no".** After the visitor refused a question, a background re-check still contacted an organisation four seconds later. Any refusal now stops the re-check, and reads wait until the visitor asks again.
- **A false relapse.** When the credit bureau could not reach the bank, it recorded that as a death and put the marker back. An organisation that cannot be reached is now unknown, and the record stays as it was.

## What we are proud of

A months-long errand is now one card with one button. The notice is small enough for a real office to adopt, and the site says plainly that none has yet.

## What we learned

The open agentic web fits problems where no single site holds the whole answer. Making agents talk was the easy part. The work was in deciding what an agent may never decide, and private context with named fields made that rule enforceable.

## Limits

- The five organisations are samples. No real office publishes keys or accepts a notice today.
- We have tested a real model only in part. An open model, gpt-oss-20b, chose the right first tool for 6 of 6 visitor questions and wrote one answer. Every whole conversation in our tests uses a scripted model.
- The measured comparison is a simulation on our own rules, and the month in the sample case is a clock the visitor moves.
- The real-rules section covers three countries, and rules change.

![What leaves your browser](https://raw.githubusercontent.com/LSUDOKO/alive-on-paper/main/docs/devpost/privacy.jpg)

## What is next

A pilot between one source of records and one receiver. [docs/ADOPTING.md](https://github.com/LSUDOKO/alive-on-paper/blob/main/docs/ADOPTING.md) lists what a real office would have to do.

## Tools shared with the community

- **[A capped free-model endpoint](https://github.com/LSUDOKO/alive-on-paper/blob/main/sites/desk/server/site-model.js)**: lets a site pay for its visitors' model calls with a hard daily limit.
- **[correction-notice](https://github.com/LSUDOKO/alive-on-paper/tree/main/packages/correction-notice)**: a signed, single-use way for one site to take back a fact it gave another.
- **[institution](https://github.com/LSUDOKO/alive-on-paper/tree/main/institution)**: a template that builds a complete agentic site from a config entry and its page texts.
- **A stand-in model server** in [the assistant test](https://github.com/LSUDOKO/alive-on-paper/blob/main/tests/e2e/assistant.e2e.mjs), for testing what an agentic site sends to a model.

## Links

- Main site: https://alive-on-paper.pages.dev
- Records office: https://calderbrook-records.pages.dev
- Bank: https://harrowgate-bank.pages.dev
- Health plan: https://mellifera-health.pages.dev
- Credit bureau: https://trianon-credit.pages.dev
- Pension fund: https://windrose-pension.pages.dev
- Source code: https://github.com/LSUDOKO/alive-on-paper
