// The actions the Alive on Paper assistant can use on this page. They read and drive the
// same case as the buttons. Changing another organisation's record is not here: that
// happens through that organisation's own assistant and its own window.
import { App, SITES } from "./page.js";

const NOTHING = { type: "object", properties: {}, additionalProperties: false };
const NOTICE_KEYS = Object.keys(SITES).filter(id => SITES[id].kind === "holder").map(id => `notice_${id}`);
const REAL_IDS = ["all", "ssa", "experian", "equifax", "transunion", "irs", "medicare", "covered-ca", "in-registrar", "in-uidai", "in-pension", "uk-gro", "uk-any"];

class SiteActions {
  static registerActions(actions) {
    actions.register({
      name: "get_case_board",
      description: "Read the visitor's case as this page last read it: whether a case is open and allowed, what each of the five sample organisations records (deceased, under_review or alive), what each still needs, any warning, whether a notice is in hand, and nextStep, the one next step that this page's code has worked out. Changes nothing and contacts nobody. It also loads the case reference and any notices into private context for partner calls, so call it first in every answer about the case.",
      effect: "read",
      inputSchema: NOTHING,
      slyData: { writes: ["case_reference", ...NOTICE_KEYS] },
      execute: SiteActions.board,
    });
    actions.register({
      name: "check_records",
      description: "Ask all five sample organisations for the visitor's record again, each through its own site, then return the case board with the fresh statuses. Changes nothing at any organisation. It refuses when no case is open or when the visitor has not pressed Allow on the page. Call it after any partner changed something, and whenever the visitor asks whether a record is still corrected.",
      effect: "read",
      inputSchema: NOTHING,
      slyData: { writes: ["case_reference", ...NOTICE_KEYS] },
      execute: SiteActions.check,
    });
    actions.register({
      name: "open_sample_case",
      description: "Open the sample case of Wendell Arkwright on this page, if no case is open. Every sample organisation will record him as deceased. It contacts nobody: the visitor must then press Allow on the page. Call it only when the visitor asks to open or start the sample case.",
      effect: "write",
      inputSchema: NOTHING,
      execute: () => App.page.openSampleCase(),
    });
    actions.register({
      name: "move_sample_clock",
      description: "Sample control: move the sample organisations' clock forward for this case, so that their next monthly files arrive, then read every record again and return the case board. Use it to see whether a correction held. Call it only when the visitor asks to let time pass or to move the clock.",
      effect: "write",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["days"],
        properties: { days: { type: "integer", minimum: 1, maximum: 60, description: "How many days to move forward. A month is 31." } },
      },
      execute: ({ days }) => App.page.moveClock(days),
    });
    actions.register({
      name: "get_real_rules",
      description: "Read what real organisations in the United States, India and the United Kingdom publish about a death recorded by mistake, in their own quoted words with a link and the date read. Pass \"all\" for the order to work in and the published figures, or one organisation for its steps, papers and contact details. Changes nothing. Call it before answering anything about a real organisation.",
      effect: "read",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["organisation"],
        properties: {
          organisation: { type: "string", enum: REAL_IDS, description: "all, or one of: ssa (Social Security Administration), experian, equifax, transunion, irs, medicare, covered-ca (Covered California), in-registrar (India, Registrar of Births and Deaths), in-uidai (India, Aadhaar), in-pension (India, pension life certificate), uk-gro (England and Wales, death register), uk-any (UK, right to have data corrected)." },
          country: { type: "string", enum: ["US", "IN", "GB"], description: "With \"all\", only this country's organisations." },
        },
      },
      execute: ({ organisation, country }) => App.page.realRules(organisation, country),
    });
    actions.register({
      name: "show_letter",
      description: "Show the letter for one real organisation in the “Real rules” section of the page and scroll to it. The visitor types their own name and address there. Call it only when the visitor asks for a letter.",
      effect: "write",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["organisation"],
        properties: { organisation: { type: "string", enum: REAL_IDS.slice(1), description: "The real organisation the letter is for." } },
      },
      execute: ({ organisation }) => App.page.showLetter(organisation),
    });
    actions.register({
      name: "reset_case",
      description: "Forget the visitor's case and put its sample records back to the start. Every correction made in the case is lost and cannot be brought back. The browser asks the visitor to confirm. Call get_case_board first. Call it only when the visitor asks to start over or to forget the case.",
      effect: "irreversible",
      inputSchema: NOTHING,
      execute: SiteActions.reset,
    });
  }

  static withPrivate(board) {
    return { ...board, sly_data: App.page.slyData() };
  }

  static board() {
    return SiteActions.withPrivate(App.page.board());
  }

  static async check() {
    return SiteActions.withPrivate(await App.page.checkRecords());
  }

  static async reset() {
    const check = App.page.resetCheck();
    if (!check.ok) {
      return check;
    }
    return App.page.reset();
  }
}

export const registerActions = SiteActions.registerActions;
