// Everything the visitor sees in the case section: the one next step, the five records,
// who told whom, and the receipt of what left this page.
import { STAMP_WORDS, roleOf, stampFor } from "./words.js";

const SVG = "http://www.w3.org/2000/svg";

export function el(tag, text = "", className = "") {
  const node = document.createElement(tag);
  if (text) {
    node.textContent = text;
  }
  if (className) {
    node.className = className;
  }
  return node;
}

function ago(time) {
  const seconds = Math.max(0, Math.round((Date.now() - time) / 1000));
  if (seconds < 5) {
    return "just now";
  }
  if (seconds < 90) {
    return `${seconds} seconds ago`;
  }
  return `${Math.round(seconds / 60)} minutes ago`;
}

export class DeskUi {
  /** How long after a refusal the Allow button still waits for the assistant. */
  static AFTER_NO_MS = 60_000;

  /** How long the first reads wait for a turn to start, when one may be about to. */
  static HOLD_MS = 6000;

  /**
   * @param {object} options
   * @param {import("./case.js").CaseDesk} options.desk The case.
   * @param {object} options.sites The organisations by id.
   * @param {object[]} options.papers The sample person's details, as each organisation asks for them.
   * @param {object} options.motion Optional animations: stamp(node), relapse(node), celebrate(node).
   */
  constructor({ desk, sites, papers, motion = {} }) {
    this.desk = desk;
    this.sites = sites;
    this.papers = papers;
    this.motion = motion;
    this.shown = {};
    this.working = false;
    this.$ = id => document.getElementById(id);
  }

  start() {
    const { desk } = this;
    desk.onChange(what => this.render(what));
    this.$("open-case").addEventListener("click", () => this.openCase());
    for (const link of document.querySelectorAll("[data-open-case]")) {
      link.addEventListener("click", () => {
        if (!desk.reference) {
          this.openCase();
        }
      });
    }
    this.$("allow").addEventListener("click", () => this.allow());
    this.$("deny").addEventListener("click", () => this.toast("Nothing was contacted. The case stays on this page until you allow it."));
    this.$("check-all").addEventListener("click", () => this.run(() => desk.checkAll()));
    this.$("advance").addEventListener("click", () => this.advance());
    this.$("export").addEventListener("click", () => this.exportCase());
    this.$("print").addEventListener("click", () => this.print());
    this.$("reset").addEventListener("click", () => this.reset());
    this.$("import-file").addEventListener("change", event => this.importCase(event));
    this.$("today-button").addEventListener("click", () => this.doNext());
    this.$("today-alt").addEventListener("click", () => this.doAlt());
    this.renderOrigins();
    this.renderPapers();
    this.render("case");
    if (desk.reference && desk.consent) {
      desk.checkAll();
    }
    // The "checked 12 seconds ago" lines age without a new read.
    setInterval(() => this.refreshAges(), 5000);
  }

  // --- actions

  openCase() {
    this.desk.open();
    this.$("consent-title").focus({ preventScroll: true });
    this.$("case").scrollIntoView({ behavior: "smooth", block: "start" });
  }

  async allow() {
    this.desk.allow();
    // While the assistant is mid-turn it may be about to ask before it contacts an
    // organisation. The first reads wait for that turn to end, and do not start at all if
    // the visitor says no in it. Otherwise a read already on its way would arrive after the no.
    // The same holds just after the visitor refused something the assistant asked: a turn
    // may be about to start. If none does, the reads start after a short wait.
    const justRefused = Date.now() - (this.desk.refusedAt || 0) < DeskUi.AFTER_NO_MS;
    if (this.desk.turnActive || justRefused) {
      this.desk.readsOwed = true;
      this.render();
      this.say("Reading your records as soon as the assistant has finished.");
      if (!this.desk.turnActive) {
        setTimeout(() => {
          if (this.desk.readsOwed && !this.desk.turnActive) {
            this.say("");
            this.run(() => this.desk.checkAll());
          }
        }, DeskUi.HOLD_MS);
      }
      return;
    }
    await this.run(() => this.desk.checkAll());
  }

  async run(work) {
    if (this.working) {
      return null;
    }
    this.working = true;
    this.render("busy");
    try {
      const result = await work();
      if (result && result.ok === false) {
        this.say(result.reason, false);
      }
      return result;
    } catch (error) {
      this.say(error.message, false);
      return null;
    } finally {
      this.working = false;
      this.render("records");
    }
  }

  say(text, ok = true) {
    const line = this.$("today-outcome");
    line.hidden = !text;
    line.dataset.ok = String(ok);
    line.textContent = text || "";
  }

  /** Do the one next step. A window must open inside this click, before anything is awaited. */
  doNext() {
    const { desk } = this;
    const next = desk.plan().next;
    this.say("");
    if (next.action === "visit") {
      const popup = desk.links[desk.sourceId].openWindow();
      return this.run(async () => this.report(await desk.visit(popup)));
    }
    if (next.action === "notices") {
      const popup = desk.links[desk.sourceId].openWindow();
      return this.run(async () => this.report(await desk.issue(popup, next.sites)));
    }
    if (next.action === "present") {
      return this.present(next.sites[0]);
    }
    if (next.action === "watch") {
      return this.advance();
    }
    if (next.action === "stop") {
      return this.reset();
    }
    return this.run(() => desk.checkAll());
  }

  doAlt() {
    const next = this.desk.plan().next;
    if (next.action === "watch") {
      this.print();
    } else {
      this.run(() => this.desk.checkAll());
    }
  }

  present(id) {
    const popup = this.desk.links[id].openWindow();
    return this.run(async () => this.report(await this.desk.present(id, popup)));
  }

  /** Correct an organisation ahead of the plan, to see what the warning was about. */
  anyway(id) {
    const { desk } = this;
    if (desk.notices[id] && desk.notices[id].expiresAt > Date.now() + 20_000) {
      return this.present(id);
    }
    const popup = desk.links[desk.sourceId].openWindow();
    return this.run(async () => {
      const result = await desk.issue(popup, [id]);
      if (result.ok) {
        this.say(`You hold a notice for ${this.sites[id].name}. Press “Hand it over anyway” once more to present it.`, true);
      }
      return result;
    });
  }

  report(result) {
    if (result?.ok) {
      this.say(result.summary || "Done.", true);
    }
    return result;
  }

  advance() {
    return this.run(async () => {
      const result = await this.desk.advance(31);
      if (result.ok) {
        const plan = this.desk.plan();
        this.say(plan.complete
          ? "A month of files has arrived. Every record still says you are alive."
          : "A month of files has arrived. Not every record held: look at the cards below.", plan.complete);
      }
      return result;
    });
  }

  exportCase() {
    const blob = new Blob([this.desk.exportFile()], { type: "application/json" });
    const link = el("a");
    link.href = URL.createObjectURL(blob);
    link.download = `alive-on-paper-${this.desk.reference}.json`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 2000);
    this.toast("Saved a copy. It holds the case reference and the steps so far, and no notice, key or personal detail.");
  }

  async importCase(event) {
    const file = event.target.files[0];
    event.target.value = "";
    if (!file) {
      return;
    }
    const result = this.desk.importFile(await file.text());
    const line = this.$("start-outcome");
    line.hidden = result.ok;
    line.dataset.ok = "false";
    line.textContent = result.ok ? "" : result.reason;
    if (result.ok && this.desk.consent) {
      this.run(() => this.desk.checkAll());
    }
  }

  async reset() {
    await this.run(() => this.desk.reset());
    this.say("");
    this.toast("The case is forgotten and its sample records are back to the start.");
  }

  toast(text, alert = false) {
    const toast = this.$("toast");
    toast.textContent = text;
    toast.dataset.alert = String(alert);
    toast.dataset.show = "true";
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => { toast.dataset.show = "false"; }, alert ? 9000 : 5000);
  }

  // --- rendering

  render(what) {
    const { desk } = this;
    const open = Boolean(desk.reference);
    this.$("case-start").hidden = open;
    this.$("case-consent").hidden = !open || desk.consent;
    this.$("case-live").hidden = !open || !desk.consent;
    if (!open || !desk.consent) {
      this.shown = {};
      return;
    }
    this.$("case-ref").textContent = desk.reference;
    const plan = desk.plan();
    this.renderToday(plan);
    this.renderBoard(plan);
    this.renderTrace();
    if (what !== "busy" && what !== "watch") {
      this.renderReceipt();
    }
    const busy = this.working || Boolean(desk.busy);
    for (const id of ["check-all", "advance", "reset", "today-button"]) {
      this.$(id).disabled = busy;
    }
    this.$("tally").textContent = plan.living === plan.total
      ? `All ${plan.total} records say you are alive`
      : `${plan.living} of ${plan.total} records say you are alive${desk.watching ? " · checking again every few seconds" : ""}`;
    if (what === "log") {
      const last = desk.log.at(-1);
      if (last?.alert) {
        this.toast(`${this.sites[last.site].name} went back to “deceased”. ${desk.records[last.site]?.history?.at(-1)?.text || ""}`, true);
      }
    }
  }

  renderToday(plan) {
    const next = plan.next;
    const card = this.$("today");
    const changed = card.dataset.action !== next.action || card.dataset.sites !== next.sites.join(",");
    card.dataset.action = next.action;
    card.dataset.sites = next.sites.join(",");
    this.$("today-title").textContent = next.title;
    this.$("today-detail").textContent = next.detail;
    const button = this.$("today-button");
    const labels = {
      check: "Read my records",
      visit: `Open ${this.sites[this.desk.sourceId].short}'s window`,
      notices: `Ask for ${next.sites.length} notice${next.sites.length === 1 ? "" : "s"}`,
      present: next.sites[0] ? `Open ${this.sites[next.sites[0]].short}'s window` : "",
      wait: "Check now",
      watch: "Let a month pass, then check again",
      stop: "Start over",
    };
    button.textContent = labels[next.action];
    const alt = this.$("today-alt");
    alt.hidden = next.action !== "watch";
    alt.textContent = "Print my pack";
    if (changed) {
      if (!this.working) {
        this.say("");
      }
      this.motion.step?.(card);
      if (next.action === "watch") {
        this.motion.celebrate?.(card);
      }
    }
  }

  renderBoard(plan) {
    const board = this.$("board");
    for (const step of plan.steps) {
      const id = step.site;
      let card = board.querySelector(`[data-site="${id}"]`);
      if (!card) {
        card = this.buildCard(id);
        board.append(card);
      }
      this.fillCard(card, step);
    }
  }

  buildCard(id) {
    const site = this.sites[id];
    const card = el("article", "", "org-card");
    card.dataset.site = id;
    card.setAttribute("aria-label", site.name);
    const role = el("p", "", "role");
    role.dataset.part = "role";
    const name = el("h4", site.name);
    const slot = el("div", "", "stamp-slot");
    const ink = el("span", "", "ink");
    ink.dataset.part = "ink";
    slot.append(ink);
    const effect = el("p", "", "effect");
    effect.dataset.part = "effect";
    const needs = el("ul", "", "needs");
    needs.dataset.part = "needs";
    const warning = el("p", "", "warning");
    warning.dataset.part = "warning";
    warning.hidden = true;
    const meta = el("p", "", "meta");
    meta.dataset.part = "meta";
    const actions = el("div", "", "card-actions");
    actions.dataset.part = "actions";
    card.append(role, name, slot, effect, needs, warning, meta, actions);
    return card;
  }

  fillCard(card, step) {
    const { desk } = this;
    const id = step.site;
    const site = this.sites[id];
    const record = desk.records[id];
    const status = record?.status || "unknown";
    const part = name => card.querySelector(`[data-part="${name}"]`);
    card.dataset.status = status;
    card.dataset.busy = String(desk.busy?.site === id);
    part("role").textContent = roleOf(site, record, this.sites);
    const ink = part("ink");
    ink.dataset.status = status;
    ink.textContent = record?.error && !record.status ? "No answer" : stampFor(status);
    if (this.shown[id] && this.shown[id] !== status) {
      if (status === "deceased" && this.shown[id] !== "unknown") {
        this.motion.relapse?.(card, ink);
      } else {
        this.motion.stamp?.(ink);
      }
    }
    this.shown[id] = status;
    part("effect").textContent = record?.error && !record.status
      ? record.error
      : (record?.statusText || "Not read yet.").replace(/^Recorded as (deceased|living)\. /, "").replace(/^Corrected\. /, "");
    const needs = part("needs");
    needs.replaceChildren(...step.needs.map(need => {
      const item = el("li", need.text);
      item.dataset.met = String(Boolean(need.met));
      return item;
    }));
    const warning = part("warning");
    warning.hidden = !step.warning;
    warning.textContent = step.warning || "";
    const meta = part("meta");
    meta.dataset.readAt = record?.readAt || "";
    meta.textContent = this.metaLine(id);
    const actions = part("actions");
    actions.replaceChildren();
    const busy = this.working || Boolean(desk.busy);
    const add = (label, handler, primary = false) => {
      const button = el("button", label, primary ? "mini primary" : "mini");
      button.type = "button";
      button.disabled = busy;
      button.addEventListener("click", handler);
      actions.append(button);
    };
    if (step.action === "visit") {
      add("Correct it here", () => this.doNext(), true);
    } else if (step.action === "present") {
      add("Hand over the notice", () => this.present(id), true);
    } else if (step.state === "blocked" && step.warning && desk.records[desk.sourceId]?.living && !step.needs.some(need => need.code.startsWith("alive:") && !need.met)) {
      add("Hand it over anyway", () => this.anyway(id));
    }
    add("Check again", () => this.run(() => desk.check(id)));
    const link = el("a", "Their site ↗", "mini");
    link.href = `${site.origin}/?case=${encodeURIComponent(desk.reference)}`;
    link.target = "_blank";
    link.rel = "noopener";
    actions.append(link);
  }

  metaLine(id) {
    const record = this.desk.records[id];
    if (!record?.readAt) {
      return "Not read yet";
    }
    const notice = this.desk.notices[id];
    const minutes = notice ? Math.max(0, Math.round((notice.expiresAt - Date.now()) / 60000)) : 0;
    const held = notice && notice.expiresAt > Date.now() ? ` · notice in hand, ${minutes} min left` : "";
    const ref = record.reference ? ` · ref ${record.reference}` : "";
    return `Their own record, read ${ago(record.readAt)}${ref}${held}`;
  }

  refreshAges() {
    for (const card of document.querySelectorAll("#board .org-card")) {
      card.querySelector('[data-part="meta"]').textContent = this.metaLine(card.dataset.site);
    }
  }

  renderOrigins() {
    this.$("consent-origins").replaceChildren(...Object.values(this.sites).map(site => {
      const item = el("li");
      item.append(el("b", site.short), new URL(site.origin).host);
      return item;
    }));
  }

  renderPapers() {
    this.$("papers").replaceChildren(...this.papers.map(paper => {
      const row = el("div");
      row.append(el("dt", paper.label), el("dd", paper.value));
      return row;
    }));
  }

  renderReceipt() {
    const list = this.$("receipt");
    const entries = [...this.desk.log].reverse();
    list.replaceChildren(...entries.map(entry => {
      const item = el("li");
      item.dataset.failed = String(Boolean(entry.failed));
      item.dataset.alert = String(Boolean(entry.alert));
      const time = el("time", new Date(entry.at).toLocaleTimeString("en-GB"));
      const who = el("span", entry.site ? this.sites[entry.site]?.name || entry.site : "This page", "who");
      const kinds = { read: "read · hidden frame", window: "change · their window", sample: "sample control", local: "nothing sent" };
      who.append(el("span", kinds[entry.kind] || entry.kind, "kind"));
      const what = el("span", "", "what");
      what.append(el("b", entry.action));
      if (entry.sent?.length) {
        what.append(el("span", `Sent: ${entry.sent.join(", ")}. As private context: no model saw it.`, "sent"));
      }
      what.append(el("span", entry.got || "", "got"));
      item.append(time, who, what);
      return item;
    }));
    if (this.desk.repeatReads) {
      const item = el("li");
      const what = el("span", "", "what");
      what.append(el("b", `${this.desk.repeatReads} repeat reads found no change`), el("span", "Sent each time: case reference. As private context: no model saw it.", "sent"));
      item.append(el("time", "earlier"), el("span", "All five organisations", "who"), what);
      list.append(item);
    }
  }

  /** Draw who told whom, from each organisation's own record. */
  renderTrace() {
    const { desk, sites } = this;
    const places = { records: [8, 108], pension: [238, 30], health: [238, 186], bank: [468, 30], credit: [468, 186] };
    const width = 170;
    const height = 46;
    const svg = document.createElementNS(SVG, "svg");
    svg.setAttribute("viewBox", "0 0 646 262");
    svg.setAttribute("role", "img");
    const described = [];
    const make = (tag, attributes, text) => {
      const node = document.createElementNS(SVG, tag);
      for (const [key, value] of Object.entries(attributes)) {
        node.setAttribute(key, value);
      }
      if (text) {
        node.textContent = text;
      }
      return node;
    };
    for (const [id, [x, y]] of Object.entries(places)) {
      const record = desk.records[id];
      const from = record?.learnedFrom?.id;
      if (!from || !places[from]) {
        continue;
      }
      const [fx, fy] = places[from];
      const startX = fx + width;
      const startY = fy + height / 2;
      const endX = x;
      const endY = y + height / 2;
      const vertical = Math.abs(fx - x) < 4;
      const path = vertical
        ? `M ${fx + width / 2} ${fy + height} L ${x + width / 2} ${y}`
        : `M ${startX} ${startY} C ${startX + 40} ${startY}, ${endX - 40} ${endY}, ${endX} ${endY}`;
      const edge = make("path", { d: path, class: "edge", "data-clean": String(Boolean(record.living)), "marker-end": `url(#arrow-${record.living ? "live" : "dead"})` });
      svg.append(edge);
      described.push(`${sites[from].name} told ${sites[id].name}`);
    }
    const defs = make("defs", {});
    for (const [name, colour] of [["dead", "#ff5a5f"], ["live", "#7f98ff"]]) {
      const marker = make("marker", { id: `arrow-${name}`, viewBox: "0 0 10 10", refX: "9", refY: "5", markerWidth: "7", markerHeight: "7", orient: "auto-start-reverse" });
      marker.append(make("path", { d: "M 0 0 L 10 5 L 0 10 z", fill: colour }));
      defs.append(marker);
    }
    svg.prepend(defs);
    for (const [id, [x, y]] of Object.entries(places)) {
      const record = desk.records[id];
      const living = record?.status ? String(Boolean(record.living)) : "unknown";
      svg.append(make("rect", { x, y, width, height, rx: 12, class: "node", "data-living": living }));
      svg.append(make("text", { x: x + 12, y: y + 20 }, sites[id].short));
      svg.append(make("text", { x: x + 12, y: y + 36, class: "how" }, id === desk.sourceId ? "made the error" : record?.status ? stampFor(record.status).toLowerCase() : "not read"));
    }
    svg.setAttribute("aria-label", described.length ? `How the error travelled: ${described.join("; ")}.` : "Not read yet.");
    this.$("trace").replaceChildren(svg);
  }

  /** A sheet to take to a counter or keep by the phone. */
  print() {
    const { desk, sites } = this;
    const pack = this.$("print-pack");
    const plan = desk.plan();
    const table = el("table");
    const head = el("tr");
    for (const title of ["Organisation", "Their record says", "Read at", "Reference", "Still needs"]) {
      head.append(el("th", title));
    }
    table.append(head);
    for (const step of plan.steps) {
      const record = desk.records[step.site] || {};
      const row = el("tr");
      row.append(
        el("td", sites[step.site].name),
        el("td", record.status === "under_review" ? "Accepted, under review. Not yet restored." : stampFor(record.status || "unknown")),
        el("td", record.readAt ? new Date(record.readAt).toLocaleString("en-GB") : ""),
        el("td", record.reference || ""),
        el("td", step.needs.filter(need => !need.met).map(need => need.text).join("; ") || "Nothing"),
      );
      table.append(row);
    }
    const script = el("pre", `"My name is ______. Your records show me as deceased. That is a mistake: I am alive.
The mistake started at ${sites[desk.sourceId].name}, and it has corrected its register.
My reference with you is ______. What do you need from me to remove the deceased marker,
and how long will your review take? Please give me your name and a reference for this call."`);
    pack.replaceChildren(
      el("h1", "Alive on Paper: my pack"),
      el("p", `Sandbox case ${desk.reference}. Printed ${new Date().toLocaleString("en-GB")}. Sample organisations: this sheet shows the layout a real case would use.`),
      el("h2", "Next step"),
      el("p", `${plan.next.title}. ${plan.next.detail}`),
      el("h2", "Every record"),
      table,
      el("h2", "What to say on the phone"),
      script,
      el("h2", "Who I spoke to (name, date, what they promised)"),
      el("div", "", "box"), el("div", "", "box"), el("div", "", "box"),
    );
    window.print();
  }
}

export { STAMP_WORDS };
