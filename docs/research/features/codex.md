# Feature suggestions from gpt-6.1-sol

1. **“What happens to me today?”**  
   **Visitor sees:** Three plain questions: “Do you have medicine?”, “Can you pay for essentials?”, “Is a payment due?” Urgent needs stay above paperwork, with a printable call script.  
   **Lifts:** Potential Impact, Design.  
   **Cheapest build:** Static decision tree using visitor answers. Label routes as practical suggestions; include dated, sourced contact information where verified.

2. **A helper without handing over control**  
   **Visitor sees:** “Someone is helping me” mode, larger text, and a printable handoff sheet separating what a helper can prepare from what the person must approve.  
   **Lifts:** Design, Potential Impact.  
   **Cheapest build:** Local preferences and a redacted print view. No remote delegation or extra account system.

3. **A calm, resumable case folder**  
   **Visitor sees:** “You can stop now. Here is how to continue.” Downloadable progress and a readable paper copy show completed steps and the next action.  
   **Lifts:** Design, Technological Implementation.  
   **Cheapest build:** Explicit local export/import of checklist state. Exclude keys and notices; refresh every organisation’s status after import.

4. **Explain this request before I approve**  
   **Visitor sees:** “The bank will receive these two fields, for this purpose.” Expandable details show the receiver, action and expected result. Cancellation preserves progress.  
   **Lifts:** Design, Technological Implementation.  
   **Cheapest build:** Render consent cards directly from the actual action payload and allow rules; test that displayed fields match transmitted fields.

5. **An honest waiting room**  
   **Visitor sees:** “Health received your notice. Cover is still cancelled.” Each pending step shows its last check, expected next event and an escalation script.  
   **Lifts:** Design, Potential Impact.  
   **Cheapest build:** Add timestamps and next-action metadata to existing statuses. Use clearly labelled sample turnaround times; never invent real deadlines.

6. **A correction receipt you can challenge**  
   **Visitor sees:** A printable timeline recording who reported the death, what each organisation accepted, and what remains unresolved. Each entry links to fresh verification.  
   **Lifts:** Potential Impact, Technological Implementation.  
   **Cheapest build:** Collect minimal server-issued event receipts through existing bridges. Label cached evidence with its retrieval time.

7. **“Your website isn’t listed”**  
   **Visitor sees:** An unsupported organisation still gets a useful manual checklist, editable letter and phone script. The product clearly says it cannot check that organisation’s records.  
   **Lifts:** Potential Impact, Quality of the Idea.  
   **Cheapest build:** Static templates with locally filled fields. Publish an integration starter and requirements schema alongside them.

8. **A judge-operated failure console**  
   **Visitor sees:** Judges can trigger a bank delay, refusal or renewed death report and watch the person’s next action change coherently.  
   **Lifts:** Technological Implementation, Quality of the Idea.  
   **Cheapest build:** Server-controlled sample scenarios with reset buttons and published expected outcomes; extend the attack lab into recoverable product journeys.

**Three biggest risks**

- **A convincing simulation mistaken for real access.** Keep “sample case” visible throughout. Separate demonstrated capabilities from future integrations; substantiate real-world usefulness with a few consented usability sessions.
- **Scope consumes completion.** Ship one excellent end-to-end case first. Defer funded chat and visual extras; make the no-key path deterministic and complete.
- **Sensitive data or false completion undermines trust.** Avoid real documents in the demo. Test browser storage, logs, payloads, consent cancellation and stale statuses. Require fresh receiver evidence before displaying “alive”.
