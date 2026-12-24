// The actions this organisation's own assistant can use on this page.
import { App } from "./page.js";

class SiteActions {
  static SECTIONS = ["lookup", "rules", "correct", "assistant"];

  static registerActions(actions) {
    actions.register({
      name: "get_correction_rules",
      description: "Read what this organisation needs before it corrects a death recorded by mistake: its steps, the proofs it requires, whose correction notices it accepts, its own identity check and how long its review takes. Also says that this is a made-up sample organisation. Changes nothing. Call it before answering any question about rules, proofs or timing.",
      effect: "read",
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
      execute: SiteActions.rules,
    });
    actions.register({
      name: "get_record_status",
      description: "Read the record this page is showing: its status (deceased, under review or living), the date it was marked, who reported the death, the reference and recent history. Changes nothing. It reads the case the visitor looked up on this page. When no case is looked up, it says so: then ask the visitor to type their case reference in the look-up box on the page, never in the chat.",
      effect: "read",
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
      slyData: { reads: ["case_reference"] },
      execute: SiteActions.record,
    });
    actions.register({
      name: "show_page_section",
      description: "Scroll the page to one of its sections, so the visitor can use the form there themselves. Call it only when the visitor asks where something is or asks to go there. Sections: lookup (look up a record), rules (what we need), correct (the correction form), assistant (this chat).",
      effect: "write",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["section"],
        properties: {
          section: { type: "string", enum: SiteActions.SECTIONS, description: "The section to show." },
        },
      },
      execute: SiteActions.show,
    });
  }

  static rules() {
    return App.page.rules();
  }

  static async record(args, context) {
    const reference = App.page.caseReference || context?.slyData?.case_reference;
    if (!reference) {
      return { ok: false, reason: "No case is looked up on this page yet. The visitor types their case reference in the look-up box on the page." };
    }
    const record = await App.page.lookUp(reference);
    if (record.ok) {
      delete record.checkedAt;
    }
    return record;
  }

  static show({ section }) {
    return App.page.showSection(section)
      ? { ok: true, shown: section }
      : { ok: false, reason: "This page has no such section.", field: "section" };
  }
}

export const registerActions = SiteActions.registerActions;
