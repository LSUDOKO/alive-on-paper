// The actions this organisation shares with other agent sites. Reads run in a hidden
// frame. Anything that changes a record opens this organisation's own window, where the
// visitor types their details. Those details never pass through an agent or another site.
import { DESK, SITE, HOLDERS } from "../site-data.js";
import { WriteWindow } from "./write-window.js";

const NO_ARGUMENTS = { type: "object", properties: {}, additionalProperties: false };
const NO_CASE = { ok: false, reason: "No case reference was sent. Open a case on Alive on Paper first." };
const NOTICE_KEY = `notice_${SITE.id}`;

class BridgeActions {
  /** Only the Alive on Paper site may read a record or ask for a change. */
  static CALLERS = [DESK.origin];

  /** The rules are public: any site may read them. */
  static EVERY_SITE = ["*"];

  static async api(method, path, body) {
    const response = await fetch(new URL(path, import.meta.url).href, {
      method,
      headers: body ? { "content-type": "application/json" } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    });
    return response.json();
  }

  static registerActions(actions) {
    actions.register({
      name: "get_correction_rules",
      description: `Read what ${SITE.name} needs before it corrects a death recorded by mistake: its steps, the proofs it requires (as codes such as notice:records or alive:bank), whose correction notices it accepts, its own identity check and how long its review takes. It also says this is a made-up sample organisation. Changes nothing.`,
      effect: "read",
      availability: "bridge",
      callerOrigins: BridgeActions.EVERY_SITE,
      inputSchema: NO_ARGUMENTS,
      execute: () => BridgeActions.api("GET", "/api/rules"),
    });
    actions.register({
      name: "get_record_status",
      description: `Read what ${SITE.name} records about the visitor's case right now: status (deceased, under_review or alive), whether it counts as living, the date it was marked, who reported the death, the reference and recent history. under_review is not alive: nothing is restored until the review ends. Changes nothing. The case reference travels as private context, so never ask the visitor for it.`,
      effect: "read",
      availability: "bridge",
      callerOrigins: BridgeActions.CALLERS,
      inputSchema: NO_ARGUMENTS,
      slyData: { reads: ["case_reference"] },
      execute: BridgeActions.status,
    });
    if (SITE.kind === "source") {
      actions.register(WriteWindow.definition("correct_register_entry"));
      actions.register(WriteWindow.definition("issue_correction_notices"));
      return;
    }
    actions.register({
      name: "check_correction_notice",
      description: `Ask ${SITE.name} whether it would accept the correction notice the visitor holds for it, and why not if it would not. Changes nothing and does not use the notice up. The notice and case reference travel as private context.`,
      effect: "read",
      availability: "bridge",
      callerOrigins: BridgeActions.CALLERS,
      inputSchema: NO_ARGUMENTS,
      slyData: { reads: ["case_reference", NOTICE_KEY] },
      execute: BridgeActions.check,
    });
    actions.register(WriteWindow.definition("present_correction_notice"));
  }

  static async status(args, context) {
    const reference = context?.slyData?.case_reference;
    if (!reference) {
      return NO_CASE;
    }
    return BridgeActions.api("GET", `/api/record?case=${encodeURIComponent(reference)}`);
  }

  static async check(args, context) {
    const reference = context?.slyData?.case_reference;
    const notice = context?.slyData?.[NOTICE_KEY];
    if (!reference) {
      return NO_CASE;
    }
    if (!notice) {
      return { ok: true, wouldAccept: false, code: "no_notice", reason: `The visitor holds no correction notice for ${SITE.name} yet. Only the office that registered the death can issue one.` };
    }
    return BridgeActions.api("POST", "/api/notice/check", { case: reference, notice });
  }
}

export { BridgeActions, HOLDERS };
export const registerActions = BridgeActions.registerActions;
