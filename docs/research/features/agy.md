# Feature suggestions from gemini-4-hydrogen-high

## 8 Features Beyond the Plan

1. **Lifeline Triage & Read-Aloud Mode** *(Design)*
   - **Visitor sees:** A "What stops this week?" selector (cash, prescriptions, pension) that puts non-blocked emergency steps first, plus an oversized-type and read-aloud toggle.
   - **Build:** Static urgency weights on manifest steps, CSS font-scale variable, and browser `SpeechSynthesis`.

2. **Take-to-Counter Print Packet & Call Script** *(Potential Impact)*
   - **Visitor sees:** One-click printable folder for the Records visit and bank calls: original-ID checklist, pre-filled declaration, and word-for-word phone script with references.
   - **Build:** `@media print` stylesheet formatting current case state and rules via `window.print()`.

3. **Passphrase Case Handoff (No Login)** *(Quality of Idea)*
   - **Visitor sees:** "Share with a family helper" exports a single encrypted file an adult child can open on their own browser to continue steps.
   - **Build:** Browser Web Crypto API (`AES-GCM` + `PBKDF2`) encrypting IndexedDB case state into a `.aop` JSON download.

4. **Plain-English Consent & Redaction Card** *(Technological Implementation)*
   - **Visitor sees:** Before every cross-site call, a summary showing exact fields leaving the page vs. private tokens masked from the AI (`sly_data`), plus an expandable wire log for judges.
   - **Build:** Wrapper over bridge calls reading each action's `allow` rule and logging `sly_data` key names only.

5. **Bureaucratic Letter Translator** *(Design)*
   - **Visitor sees:** Click any sample freeze notice (or paste text) to get a 3-line "What this means / What's blocked / Next click" card.
   - **Build:** Browser agent prompt returning strict 3-field JSON over static sample letters.

6. **Month-End Re-Audit Watchdog** *(Quality of Idea)*
   - **Visitor sees:** After resolution, a reminder ("Credit batch runs on the 1st—re-verify then") with a calendar download and one-click re-sweep across all five sites.
   - **Build:** IndexedDB timestamp, client-generated `.ics` file, and a batch read-only status query across the five bridges.

7. **Interactive `correction-notice` Verifier (`/spec`)** *(Potential Impact)*
   - **Visitor sees:** Paste any signed notice or manifest to verify Ed25519 signatures, expiry, and copy a 10-line adapter snippet.
   - **Build:** Static page importing `packages/correction-notice` directly in browser ESM.

8. **Live 6-Origin Health & Spec Drawer** *(Technological Implementation)*
   - **Visitor sees:** Footer badge showing real-time manifest reachability, bridge readiness, and conformance status across all six live origins.
   - **Build:** Client-side `fetch` of each origin's manifest/health JSON paired with the build-time conformance report.

## 3 Biggest Risks & Removals

1. **Cross-origin iframe state loss (Safari ITP / storage partitioning).**
   - *Removal:* Never rely on cookies or cross-frame `localStorage` to match the hidden frame and confirmation window. Pass an opaque `case_token` explicitly in `sly_data`/action payloads backed by D1, and run Slice 5 tests in Safari and Firefox private windows.

2. **Keyless free chat (Slice 10) abuse or privacy ambiguity.**
   - *Removal:* Put the site-funded router behind a Cloudflare Worker with Turnstile and strict per-IP quotas, deterministic non-AI fallback replies when capped, and a clear UI switch separating "Hosted demo key" from "Your browser key."

3. **Judges mistaking AI output for authority—or samples for toys.**
   - *Removal:* Visually badge every deterministic gate (Ed25519 signature check, topological sort, D1 status) as "Code-enforced, non-AI," and display each dated real-organisation rule link directly beside its matching sample step.
