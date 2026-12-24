# Feature suggestions from opencode/deepseek-v4.1-flash-free

**Criteria:** TI = Technological Implementation, D = Design, PI = Potential Impact, QI = Quality of the Idea.

1. **Permission X-ray and dry run** — TI, D. Before any call, the visitor sees a plain-language card drawn from the receiving site’s manifest: which fields leave, which stay local, what the agent can and cannot do, plus “Send nothing yet.” Build: add human-readable labels to each tool’s allow rules; render them client-side from manifests. No server.

2. **Paper Proof Pack** — D, PI. A printable page and wallet card showing each organisation’s own status, last-checked time, notice ID, a phone script, the official rule link and date, and the next step. “Accepted” is never printed as “alive.” Build: print stylesheet and static HTML from case JSON and dated rule snapshots. No server.

3. **Recovery Watch** — TI, D, PI. After the fix, the visitor gets a bookmarkable recheck page and calendar reminder. A later check reopens the board if any site flips back, naming which one. Build: Worker cron plus D1, keyed by a random token, storing statuses only. Automated checks run only where an action bridge exists; elsewhere it is a reminder and printable script. No account or email.

4. **Receipt anyone can verify** — TI, PI. The visitor downloads a minimal signed receipt; a static verifier checks it offline without trusting Alive on Paper’s interface. Build: each site signs its status assertion; package those signatures and the notice digest as JWS; verify with WebCrypto and published keys. Hashed identifiers only, no case facts.

5. **Trusted-helper link** — D, PI. “Ask someone you trust to look”: creates a read-only, 24-hour link a relative or adviser decrypts in their browser. They see the board but cannot send anything. Build: encrypt the summary in the desk with a key in the URL fragment; Worker stores ciphertext only. No account.

6. **Domain and scam card** — QI, PI. A full-screen “read this to whoever is asking” card names the current domain, says plainly whether the organisation is a sample, and states that no legitimate correction charges a fee, asks for a password, or unlocks money. Build: static, generated from site configuration. No server.

7. **Refusal escalation pack** — PI, QI. For a real-world case, if an organisation refuses or reverts, the visitor gets a pre-filled complaint letter, the deadline, and the correct regulator or ombudsman link. Build: static merge templates from dated rule snapshots; never auto-submit. Not applied to the fictional samples.

8. **One-afternoon adopter kit** — TI, PI. Another website copies a manifest, adds the receiver route, runs a browser conformance test, and publishes a pass report. The judge sees the protocol work outside our five sites. Build: copyable template, static test page, and a stateless Worker issuing short-lived sandbox notices and a test key.

### Three biggest risks

1. **Scope collapses integration.** Twelve slices, six origins, five sites and a video is too much. **Remove:** deploy one records-to-bank vertical slice on real production origins in the first days; clone the template for the rest; timebox the adopter kit, attack lab and free chat. Cut anything not in the demo.

2. **Cross-origin reality breaks the correction flow.** Hidden frames, partitioned storage, cookies and local-versus-production D1 can prevent one record from matching both views. **Remove:** freeze an adapter contract; test two deployed origins immediately; use top-level confirmation windows and short-lived signed tokens in URLs, not cookies or iframe storage.

3. **It looks like five sites agreeing with themselves.** No real office accepts the notice, so judges may dismiss it as theatre. **Remove:** get one receiver built by someone outside the notice code, publish its conformance report, ground workflows in dated real-rule snapshots, and state clearly that the product prepares and checks—it never submits to real offices.
