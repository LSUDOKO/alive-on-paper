// The Alive on Paper page. It owns the case and offers it to the interface, the
// assistant's actions and the tests through one object: App.page.
import { DESK, MEASURED, PAPERS, PERSONA, SITES } from "./site-data.js";
import { BridgeLink } from "./js/bridge-link.js";
import { CaseDesk } from "./js/case.js";
import { ruleFacts } from "./js/rules.js";
import { stampFor } from "./js/words.js";

const NOTICE_KEYS = Object.keys(SITES).filter(id => SITES[id].kind === "holder").map(id => `notice_${id}`);

export class Page {
  constructor({ storage = null } = {}) {
    const links = {};
    for (const site of Object.values(SITES)) {
      links[site.id] = new BridgeLink(site);
    }
    this.desk = new CaseDesk({ sites: SITES, links, storage });
    this.real = null;
    this.ui = null;
    this.engine = null;
    this.version = 0;
    this.desk.onChange(() => { this.version += 1; });
  }

  /** The case as plain facts for the assistant. It holds no case reference and no notice. */
  board() {
    const { desk } = this;
    if (!desk.reference) {
      return { ok: true, caseOpen: false, note: "No case is open. The visitor presses “Open Wendell's case” on the page, or asks you to open the sample case." };
    }
    if (!desk.consent) {
      return { ok: true, caseOpen: true, allowed: false, note: "The case is open, but the visitor has not pressed Allow on the page yet, so no organisation has been contacted and no status is known." };
    }
    const plan = desk.plan();
    const now = Date.now();
    return {
      ok: true,
      caseOpen: true,
      allowed: true,
      person: `${PERSONA.name}, ${PERSONA.age}, ${PERSONA.job}. A made-up sample person.`,
      recordsThatSayAlive: `${plan.living} of ${plan.total}`,
      complete: plan.complete,
      nextStep: { action: plan.next.action, title: plan.next.title, why: plan.next.detail, organisations: plan.next.sites.map(id => ({ id, name: SITES[id].name })) },
      organisations: plan.steps.map(step => {
        const record = desk.records[step.site] || {};
        const notice = desk.notices[step.site];
        return {
          id: step.site,
          name: SITES[step.site].name,
          website: SITES[step.site].origin,
          status: record.status || "not read",
          countsAsAlive: Boolean(record.living),
          theirWords: record.statusText || record.error || "Not read yet.",
          learnedOfDeathFrom: record.learnedFrom?.name || (SITES[step.site].kind === "source" ? "It made the error itself" : "unknown"),
          stillNeeds: step.needs.filter(need => !need.met).map(need => need.text),
          warning: step.warning || undefined,
          waitingOn: step.blockedBy?.map(id => SITES[id].name),
          noticeInHand: Boolean(notice && notice.expiresAt > now),
          noticeMinutesLeft: notice && notice.expiresAt > now ? Math.round((notice.expiresAt - now) / 60000) : undefined,
          timesItWentBack: record.relapses || 0,
          readSecondsAgo: record.readAt ? Math.round((now - record.readAt) / 1000) : undefined,
        };
      }),
      note: "under_review means the notice was accepted and the organisation's own review is running. It is not alive: nothing is restored yet.",
    };
  }

  /** The private context for a partner call: never shown to a model. */
  slyData() {
    const sly = {};
    if (this.desk.reference) {
      sly.case_reference = this.desk.reference;
    }
    const now = Date.now();
    for (const [id, notice] of Object.entries(this.desk.notices)) {
      if (notice.expiresAt > now) {
        sly[`notice_${id}`] = notice.token;
      }
    }
    return sly;
  }

  async checkRecords() {
    const refusal = await this.desk.checkAll();
    return refusal.ok === false ? refusal : this.board();
  }

  openSampleCase() {
    if (!this.desk.reference) {
      this.desk.open();
    }
    return this.board();
  }

  async moveClock(days) {
    const result = await this.desk.advance(days);
    return result.ok === false ? result : this.board();
  }

  realRules(organisation, country) {
    if (!this.real) {
      return { ok: false, reason: "The rules have not loaded yet. Try again in a moment." };
    }
    if (organisation === "all") {
      return { ok: true, readOn: this.real.data.checked_on, order: this.real.summary(country), facts: ruleFacts(this.real.data, country), note: "These are real organisations in the United States, India and the United Kingdom. No real office accepts a signed notice from a website yet: this site gives the order, the papers and a letter." };
    }
    const detail = this.real.detail(organisation);
    return detail ? { ok: true, ...detail } : { ok: false, reason: "We hold no rules for that organisation.", field: "organisation" };
  }

  showLetter(organisation) {
    if (!this.real?.select(organisation, { open: true })) {
      return { ok: false, reason: "We hold no letter for that organisation.", field: "organisation" };
    }
    document.getElementById("real")?.scrollIntoView({ behavior: "smooth", block: "start" });
    return { ok: true, shown: this.real.byId[organisation].name, note: "The letter is on the page. The visitor types their own name and address there. It stays in their browser." };
  }

  /** What the reset dialog shows, or why a reset makes no sense. */
  resetCheck() {
    if (!this.desk.reference) {
      return { ok: false, reason: "No case is open, so there is nothing to start over." };
    }
    const plan = this.desk.consent ? this.desk.plan() : null;
    return {
      ok: true,
      details: {
        "Case": this.desk.reference,
        "Records that say alive": plan ? `${plan.living} of ${plan.total}` : "Not read yet",
        "What is lost": "Every correction made in this case, and any notice in hand",
        "What is kept": "Nothing. A new case starts from the beginning.",
      },
    };
  }

  async reset() {
    await this.desk.reset();
    return { ok: true, caseOpen: false, note: "The case is forgotten and its sample records are back to the start." };
  }

  /** Keep the chat's private context and the page's case in step. */
  attachEngine(engine) {
    this.engine = engine;
    const runTurn = engine.runTurn.bind(engine);
    engine.runTurn = async (...args) => {
      this.pushPrivate();
      // Turns can overlap: one may still wait on a dialog when the next begins. So count them.
      this.turns = (this.turns || 0) + 1;
      this.desk.turnActive = true;
      try {
        return await runTurn(...args);
      } finally {
        this.turns -= 1;
        this.desk.turnActive = this.turns > 0;
        if (!this.desk.turnActive) {
          this.pullPrivate();
        }
      }
    };
    this.desk.onChange(what => {
      if (what === "case") {
        this.pushPrivate();
      }
      // A notice signed after the visitor pressed the page's own button. Nothing is removed here:
      // the chat may hold a notice this page has not taken over yet.
      if (what === "notices" && this.engine?.slyData) {
        Object.assign(this.engine.slyData, this.slyData());
      }
    });
    this.pushPrivate();
  }

  pushPrivate() {
    if (!this.engine?.slyData) {
      return;
    }
    for (const key of ["case_reference", ...NOTICE_KEYS]) {
      delete this.engine.slyData[key];
    }
    Object.assign(this.engine.slyData, this.slyData());
  }

  pullPrivate() {
    if (!this.engine?.slyData) {
      return;
    }
    // The board is read again only when something may have changed: new notices arrived, or
    // the visitor allowed the assistant to contact an organisation in this turn. After a no,
    // the page contacts nobody.
    // A question to the visitor is still open, so its answer decides. consent() calls back.
    if (this.consentOpen) {
      return;
    }
    const allowed = this.partnerAllowed || this.partnerAlways;
    const declined = this.partnerDeclined;
    this.partnerAllowed = false;
    this.partnerDeclined = false;
    const kept = this.desk.keepNotices(this.engine.slyData);
    if (declined) {
      // A no is the newest thing the visitor said, so nothing is read now, in the background or otherwise.
      this.desk.stopWatching();
      if (this.desk.readsOwed) {
        this.ui?.say("You said no to a contact, so this page has not read your records yet. Press “Check every record again” when you are ready.", false);
      }
      return;
    }
    if ((kept || allowed || this.desk.readsOwed) && this.desk.reference && this.desk.consent) {
      this.desk.readsOwed = false;
      this.desk.checkAll();
    }
  }

  async start() {
    const [{ DeskUi, el }, { startMotion }, { RealRules }, { CheatLab }] = await Promise.all([
      import("./js/ui.js"), import("./js/motion.js"), import("./js/real.js"), import("./js/cheat.js"),
    ]);
    // Before startMotion, which gives each bar on the page its width.
    this.renderMeasured(el);
    const motion = startMotion();
    this.ui = new DeskUi({ desk: this.desk, sites: SITES, papers: PAPERS, motion });
    this.ui.start();
    new CheatLab({ desk: this.desk, sites: SITES }).start();
    this.renderLinks(el);
    this.renderQueries(el);
    try {
      const data = await (await fetch(new URL("./data/real-rules.json", import.meta.url))).json();
      this.real = new RealRules(data);
      this.real.start();
    } catch (error) {
      console.error("The real rules did not load", error);
      document.getElementById("real-checked").textContent = "The rules could not load. Reload the page to try again.";
    }
  }

  renderMeasured(el) {
    const section = document.getElementById("measured");
    if (!MEASURED) {
      section.hidden = true;
      return;
    }
    const most = Math.max(...MEASURED.arms.map(arm => arm.wrongLeft), 1);
    document.getElementById("bars").replaceChildren(...MEASURED.arms.map(arm => {
      const row = el("div", "", "bar-row");
      row.dataset.arm = arm.id;
      const label = el("div", arm.name, "label");
      label.append(el("small", arm.how));
      const track = el("div", "", "bar-track");
      const fill = el("div", "", "bar-fill");
      fill.dataset.width = `${(arm.wrongLeft / most) * 100}%`;
      track.append(fill);
      row.append(label, track, el("div", `${arm.wrongLeft} of ${MEASURED.records}`, "value"));
      return row;
    }));
    document.getElementById("measured-note").textContent = MEASURED.note;
  }

  renderLinks(el) {
    const list = document.getElementById("network-links");
    const rows = [["This site's network", `${DESK.origin}/${DESK.network}`], ...Object.values(SITES).map(site => [site.name, site.networkUrl])];
    list.replaceChildren(...rows.map(([name, url]) => {
      const row = el("div");
      row.append(el("dt", name), el("dd", url));
      return row;
    }));
  }

  renderQueries(el) {
    const box = document.getElementById("try-queries");
    box.replaceChildren(...DESK.queries.slice(0, 4).map(query => {
      const chip = el("button", query, "chip");
      chip.type = "button";
      chip.addEventListener("click", () => {
        const input = document.querySelector("#ns-input");
        if (input) {
          input.value = query;
          input.dispatchEvent(new Event("input", { bubbles: true }));
          input.focus();
        }
      });
      return chip;
    }));
  }
}

export class App {
  static page = new Page({ storage: typeof localStorage === "undefined" ? null : localStorage });
}

export { SITES, stampFor };

if (typeof document !== "undefined" && document.getElementById("case")) {
  App.page.start();
}
