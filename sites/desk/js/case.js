// The case: what each organisation records, the notices in hand, and every step that can
// be taken. Rendering lives in ui.js. Nothing here talks to a model.
import { planCase } from "./planner.js";

const LETTERS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const STORE_KEY = "alive-on-paper.case.v1";
const LOG_LIMIT = 80;
const WATCH_MS = 4000;
const WATCH_AFTER_CHANGE_MS = 50_000;
export const CASE_PATTERN = /^AOP-[A-HJ-NP-Z2-9]{10}(-D)?$/;

export class CaseDesk {
  /**
   * @param {object} options
   * @param {object} options.sites The five organisations by id: {id, name, short, kind, origin}.
   * @param {object} options.links A link to each organisation's bridge, by id.
   * @param {Storage} [options.storage] Where the case reference is kept between visits.
   * @param {typeof fetch} [options.fetcher] How the sample controls are reached.
   */
  constructor({ sites, links, storage = null, fetcher = (...args) => fetch(...args) }) {
    this.sites = sites;
    this.links = links;
    this.storage = storage;
    this.fetcher = fetcher;
    this.listeners = new Set();
    this.reference = "";
    this.consent = false;
    this.rules = {};
    this.records = {};
    this.notices = {};
    // Notices already handed over, kept in memory so the visitor can try to use one twice.
    this.spent = {};
    this.log = [];
    this.busy = null;
    this.lastChangeAt = 0;
    // Background reads that found no change: counted, and shown as one line of the receipt.
    this.repeatReads = 0;
    this.watchTimer = null;
    this.restore();
  }

  get holders() {
    return Object.keys(this.sites).filter(id => this.sites[id].kind === "holder");
  }

  get sourceId() {
    return Object.keys(this.sites).find(id => this.sites[id].kind === "source");
  }

  onChange(listener) {
    this.listeners.add(listener);
  }

  changed(what = "state") {
    for (const listener of this.listeners) {
      listener(what);
    }
  }

  // --- the case itself

  static newReference(trueDeath = false) {
    const bytes = crypto.getRandomValues(new Uint8Array(10));
    let text = "";
    for (const byte of bytes) {
      text += LETTERS[byte % LETTERS.length];
    }
    return `AOP-${text}${trueDeath ? "-D" : ""}`;
  }

  /** Start a new sandbox case. Every organisation will record this person as dead. */
  open({ trueDeath = false } = {}) {
    this.stopWatching();
    this.reference = CaseDesk.newReference(trueDeath);
    this.records = {};
    this.notices = {};
    this.spent = {};
    this.repeatReads = 0;
    this.log = [];
    this.note({ site: null, kind: "local", action: "Opened a sandbox case", sent: [], got: "Nothing left this page." });
    this.save();
    this.changed("case");
    return this.reference;
  }

  /** The visitor's yes to contacting the sample organisations from this page. */
  allow() {
    this.consent = true;
    this.save();
    this.changed("consent");
  }

  restore() {
    try {
      const saved = JSON.parse(this.storage?.getItem(STORE_KEY) || "null");
      if (saved && CASE_PATTERN.test(saved.reference)) {
        this.reference = saved.reference;
        this.consent = saved.consent === true;
        this.log = Array.isArray(saved.log) ? saved.log.slice(-LOG_LIMIT) : [];
      }
    } catch {
      // A damaged saved case is ignored: the visitor starts a new one.
    }
  }

  save() {
    try {
      this.storage?.setItem(STORE_KEY, JSON.stringify({ reference: this.reference, consent: this.consent, log: this.log.slice(-LOG_LIMIT) }));
    } catch {
      // Storage may be full or switched off. The case still works for this visit.
    }
  }

  /** A copy of the case the visitor can keep. It holds no notice and no AI key. */
  exportFile() {
    return JSON.stringify({
      kind: "alive-on-paper-case",
      version: 1,
      savedAt: new Date().toISOString(),
      reference: this.reference,
      note: "This file holds a sandbox case reference and the steps taken so far. It holds no notices, no AI key and no personal details.",
      log: this.log,
    }, null, 2);
  }

  importFile(text) {
    let saved;
    try {
      saved = JSON.parse(text);
    } catch {
      return { ok: false, reason: "That file is not a saved case." };
    }
    if (saved?.kind !== "alive-on-paper-case" || !CASE_PATTERN.test(saved.reference || "")) {
      return { ok: false, reason: "That file is not a saved case from Alive on Paper." };
    }
    this.stopWatching();
    this.reference = saved.reference;
    this.records = {};
    this.notices = {};
    this.log = Array.isArray(saved.log) ? saved.log.filter(entry => entry && typeof entry.action === "string").slice(-LOG_LIMIT) : [];
    this.note({ site: null, kind: "local", action: "Opened a saved case", sent: [], got: "Every status must be read again: a saved copy is never trusted." });
    this.save();
    this.changed("case");
    return { ok: true, reference: this.reference };
  }

  // --- the receipt: everything that left this page

  note(entry) {
    this.log.push({ at: Date.now(), ...entry });
    if (this.log.length > LOG_LIMIT) {
      this.log.splice(0, this.log.length - LOG_LIMIT);
    }
    this.save();
    this.changed("log");
  }

  slyFor(id, withNotice = false) {
    const sly = { case_reference: this.reference };
    if (withNotice && this.notices[id]) {
      sly[`notice_${id}`] = this.notices[id].token;
    }
    return sly;
  }

  requireReady() {
    if (!this.reference) {
      return { ok: false, reason: "No case is open. Open the sample case first." };
    }
    if (!this.consent) {
      return { ok: false, reason: "The visitor has not yet allowed this page to contact the sample organisations. They press Allow on the page." };
    }
    return null;
  }

  // --- reading

  async readRules(id) {
    if (this.rules[id]) {
      return this.rules[id];
    }
    const rules = await this.links[id].read("get_correction_rules");
    this.rules[id] = rules;
    this.note({ site: id, kind: "read", action: "Read its published rules", sent: [], got: `${rules.requires.length} requirement${rules.requires.length === 1 ? "" : "s"}` });
    return rules;
  }

  async check(id, { quiet = false } = {}) {
    const before = this.records[id]?.status;
    try {
      await this.readRules(id);
      const record = await this.links[id].read("get_record_status", {}, this.slyFor(id));
      if (!record?.ok) {
        throw new Error(record?.reason || "The organisation gave no record.");
      }
      record.readAt = Date.now();
      delete record.error;
      this.records[id] = record;
      // A record that moved on means its notice was accepted, by a button or by the assistant.
      if (["under_review", "alive"].includes(record.status) && this.notices[id]) {
        this.spent[id] = this.notices[id].token;
        delete this.notices[id];
      }
      if (quiet && before === record.status) {
        this.repeatReads += 1;
      }
      if (!quiet || before !== record.status) {
        const relapsed = before && before !== "deceased" && record.status === "deceased";
        this.note({
          site: id, kind: "read", action: relapsed ? "Re-check caught a record that went back" : "Read its record", sent: ["case reference"],
          got: record.statusText, status: record.status, alert: relapsed,
        });
        // The first read is not a change, so it starts no background re-reads.
        if (before && before !== record.status) {
          this.lastChangeAt = Date.now();
        }
      }
    } catch (error) {
      // A read that failed proves nothing, so the old answer is dropped, not kept as if confirmed.
      this.records[id] = { error: error.message, readAt: Date.now() };
      this.note({ site: id, kind: "read", action: "Could not read its record", sent: ["case reference"], got: error.message, failed: true });
    }
    this.changed("records");
    return this.records[id];
  }

  /** Read every organisation's record. Nothing is changed anywhere. */
  async checkAll(options = {}) {
    const refusal = this.requireReady();
    if (refusal) {
      return refusal;
    }
    this.readsOwed = false;
    await Promise.all(Object.keys(this.sites).map(id => this.check(id, options)));
    this.watch();
    return { ok: true };
  }

  plan() {
    const sites = {};
    for (const [id, site] of Object.entries(this.sites)) {
      sites[id] = { name: site.name, kind: site.kind, rules: this.rules[id] };
    }
    const records = {};
    for (const [id, record] of Object.entries(this.records)) {
      if (record?.status) {
        records[id] = record;
      }
    }
    const notices = {};
    for (const [id, notice] of Object.entries(this.notices)) {
      notices[id] = { expiresAt: notice.expiresAt };
    }
    return planCase({ sites, records, notices, now: Date.now() });
  }

  // --- changing, always in the organisation's own window

  async inWindow(id, action, label, args, sent, popup, withNotice = false) {
    const refusal = this.requireReady();
    if (refusal) {
      popup?.close();
      return refusal;
    }
    this.busy = { site: id, action };
    this.changed("busy");
    let result;
    try {
      result = await this.links[id].write(action, args, this.slyFor(id, withNotice), popup);
    } catch (error) {
      result = { ok: false, reason: error.message };
    }
    this.busy = null;
    this.note({ site: id, kind: "window", action: label, sent, got: result.ok ? result.summary : result.reason, failed: !result.ok });
    return result;
  }

  /** The visit in person, simulated in the records office's own window. */
  async visit(popup) {
    const id = this.sourceId;
    const result = await this.inWindow(id, "correct_register_entry", "Asked it to correct the register entry", {}, ["case reference"], popup);
    await this.check(id, { quiet: true });
    this.afterChange();
    return result;
  }

  /** Ask the records office to sign one notice for each organisation listed. */
  async issue(popup, audiences) {
    const id = this.sourceId;
    const result = await this.inWindow(id, "issue_correction_notices", `Asked it for ${audiences.length} correction notice${audiences.length === 1 ? "" : "s"}`, { audiences }, ["case reference", "which organisations"], popup);
    if (result.ok && result.sly_data) {
      this.keepNotices(result.sly_data, Date.parse(result.expiresAt));
    }
    this.afterChange();
    return result;
  }

  /** Keep notices that came back as private context. They stay in memory only. */
  keepNotices(slyData, expiresAt) {
    let kept = 0;
    for (const id of this.holders) {
      const token = slyData[`notice_${id}`];
      if (typeof token === "string" && token && this.notices[id]?.token !== token && this.spent[id] !== token) {
        this.notices[id] = { token, expiresAt: expiresAt || CaseDesk.expiryOf(token) };
        kept += 1;
      }
    }
    if (kept) {
      this.changed("notices");
    }
    return kept;
  }

  static expiryOf(token) {
    try {
      const payload = token.split(".")[1].replaceAll("-", "+").replaceAll("_", "/");
      return JSON.parse(atob(payload)).exp * 1000;
    } catch {
      return 0;
    }
  }

  /** Hand one organisation its notice, in that organisation's own window. */
  async present(id, popup) {
    const result = await this.inWindow(id, "present_correction_notice", "Handed it the correction notice", {}, ["case reference", `the notice for ${this.sites[id].short}`], popup, true);
    if (result.ok) {
      if (this.notices[id]) {
        this.spent[id] = this.notices[id].token;
      }
      delete this.notices[id];
    }
    await this.check(id, { quiet: true });
    this.afterChange();
    return result;
  }

  /** Ask an organisation whether it would accept a notice. Nothing is changed. */
  async wouldAccept(id, token) {
    const sly = { case_reference: this.reference, [`notice_${id}`]: token };
    return this.links[id].read("check_correction_notice", {}, sly);
  }

  afterChange() {
    this.lastChangeAt = Date.now();
    this.changed("records");
    this.watch();
  }

  // --- watching: accepted is not alive, and alive can go back

  watch() {
    if (this.watchTimer || !this.consent) {
      return;
    }
    // A stop that arrives while a tick is still reading must also keep that tick from
    // starting the next one, so each watch carries the number of stops it began after.
    const stops = this.watchStops || 0;
    const tick = async () => {
      this.watchTimer = null;
      const reviewing = Object.values(this.records).some(record => record?.status === "under_review");
      if (!reviewing && Date.now() - this.lastChangeAt > WATCH_AFTER_CHANGE_MS) {
        this.changed("watch");
        return;
      }
      if (!this.busy && !document.hidden) {
        await Promise.all(Object.keys(this.sites).map(id => this.check(id, { quiet: true })));
      }
      if ((this.watchStops || 0) !== stops) {
        return;
      }
      this.watchTimer = setTimeout(tick, WATCH_MS);
      this.changed("watch");
    };
    this.watchTimer = setTimeout(tick, WATCH_MS);
  }

  get watching() {
    return Boolean(this.watchTimer);
  }

  stopWatching() {
    this.watchStops = (this.watchStops || 0) + 1;
    clearTimeout(this.watchTimer);
    this.watchTimer = null;
  }

  // --- the sample world's controls. They are not part of the product.

  async sample(path, body) {
    const answers = await Promise.all(Object.values(this.sites).map(async site => {
      const response = await this.fetcher(`${site.origin}/api/sim/${path}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ case: this.reference, ...body }),
      });
      return response.ok;
    }));
    return answers.every(Boolean);
  }

  /** Move the sample clock forward, as if days had passed and monthly files had arrived. */
  async advance(days) {
    const refusal = this.requireReady();
    if (refusal) {
      return refusal;
    }
    const ok = await this.sample("advance", { seconds: days * 24 * 60 * 60 });
    this.note({ site: null, kind: "sample", action: `Moved the sample clock forward ${days} day${days === 1 ? "" : "s"}`, sent: ["case reference"], got: ok ? "Each organisation took in its next files." : "One organisation did not answer.", failed: !ok });
    await this.checkAll();
    return { ok };
  }

  /** Forget this case and put its sample records back to the start. */
  async reset() {
    this.stopWatching();
    if (this.reference && this.consent) {
      await this.sample("reset", {}).catch(() => false);
    }
    this.reference = "";
    this.records = {};
    this.notices = {};
    this.spent = {};
    this.repeatReads = 0;
    this.log = [];
    this.save();
    this.changed("case");
    return { ok: true };
  }
}
