// The organisation's page: look up a record, read the rules, and correct a record by hand.
import { SITE, SOURCE, SAMPLE_ANSWERS } from "./site-data.js";

const CASE_PATTERN = /^AOP-[A-HJ-NP-Z2-9]{10}(-D)?$/;

export class Page {
  constructor() {
    this.caseReference = "";
    this.record = null;
    this.version = 0;
  }

  /** Call this site's own server. */
  async api(method, path, body) {
    const response = await fetch(path, {
      method,
      headers: body ? { "content-type": "application/json" } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    });
    return response.json();
  }

  rules() {
    return this.api("GET", "/api/rules");
  }

  /** Read the record for a case reference and show it. */
  async lookUp(reference) {
    const value = String(reference || "").trim().toUpperCase();
    if (!CASE_PATTERN.test(value)) {
      return { ok: false, reason: "That is not a case reference. It looks like AOP-7K2M9QX4TB and comes from Alive on Paper.", field: "case" };
    }
    const record = await this.api("GET", `/api/record?case=${encodeURIComponent(value)}`);
    if (record.ok) {
      this.caseReference = value;
      this.record = record;
      this.version += 1;
      this.render();
    }
    return record;
  }

  render() {
    const box = document.querySelector("#record");
    if (!box || !this.record) {
      return;
    }
    const record = this.record;
    box.hidden = false;
    box.dataset.status = record.status;
    box.querySelector("[data-field=status]").textContent = STATUS_WORDS[record.status] || record.status;
    box.querySelector("[data-field=text]").textContent = record.statusText;
    box.querySelector("[data-field=flagged]").textContent = record.flaggedOn;
    box.querySelector("[data-field=source]").textContent = record.learnedHow;
    box.querySelector("[data-field=reference]").textContent = record.reference || "None yet";
    const history = box.querySelector("[data-field=history]");
    history.replaceChildren();
    for (const entry of record.history) {
      const item = document.createElement("li");
      const when = document.createElement("time");
      when.textContent = new Date(entry.at).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" });
      item.append(when, ` ${entry.text}`);
      history.append(item);
    }
  }

  /** Read the identity fields a form holds. */
  identityFrom(form) {
    const identity = {};
    for (const field of SITE.identity) {
      identity[field.name] = form.elements[field.name].value;
    }
    return identity;
  }

  showOutcome(form, result, successText) {
    const line = form.querySelector(".outcome");
    line.hidden = false;
    line.dataset.ok = String(Boolean(result.ok));
    line.textContent = result.ok ? successText(result) : result.reason;
    if (!result.ok && result.field && form.elements[result.field]?.focus) {
      form.elements[result.field].focus();
    }
  }

  async submitLookup(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const result = await this.lookUp(form.elements.case.value);
    const line = form.querySelector(".outcome");
    line.hidden = Boolean(result.ok);
    line.dataset.ok = "false";
    line.textContent = result.ok ? "" : result.reason;
  }

  async submitVisit(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const result = await this.api("POST", "/api/desk/visit", {
      case: form.elements.case.value.trim().toUpperCase(),
      document: form.elements.document.value,
      identity: this.identityFrom(form),
    });
    this.showOutcome(form, result, () => "The registrar corrected the entry. You can now ask for correction notices below.");
    if (result.ok) {
      await this.lookUp(form.elements.case.value);
    }
  }

  async submitIssue(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const list = document.querySelector("#issued");
    list.replaceChildren();
    const audiences = [...form.querySelectorAll("input[name=audience]:checked")].map(input => input.value);
    if (!audiences.length) {
      this.showOutcome(form, { ok: false, reason: "Tick at least one organisation." }, () => "");
      return;
    }
    let last = { ok: true };
    for (const audience of audiences) {
      last = await this.api("POST", "/api/notice/issue", {
        case: form.elements.case.value.trim().toUpperCase(),
        audience,
        identity: this.identityFrom(form),
      });
      if (!last.ok) {
        break;
      }
      const item = document.createElement("li");
      const label = document.createElement("label");
      label.textContent = `Notice for ${last.audienceName}. It expires at ${new Date(last.expiresAt).toLocaleTimeString("en-GB", { timeStyle: "short" })} and works once.`;
      const text = document.createElement("textarea");
      text.readOnly = true;
      text.rows = 4;
      text.value = last.notice;
      label.append(text);
      item.append(label);
      list.append(item);
    }
    this.showOutcome(form, last, () => "Copy each notice to the organisation it names. Nobody else can use it.");
  }

  async submitPresent(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const result = await this.api("POST", "/api/notice/present", {
      case: form.elements.case.value.trim().toUpperCase(),
      notice: form.elements.notice.value.trim(),
      identity: this.identityFrom(form),
      declaration: form.elements.declaration ? form.elements.declaration.checked : undefined,
    });
    this.showOutcome(form, result, done => `${done.summary} Your reference is ${done.reference}.`);
    if (result.ok) {
      await this.lookUp(form.elements.case.value);
    }
  }

  fillSample(event) {
    const form = event.currentTarget.closest("form");
    for (const [name, value] of Object.entries(SAMPLE_ANSWERS)) {
      if (form.elements[name]) {
        form.elements[name].value = value;
      }
    }
    if (form.elements.declaration) {
      form.elements.declaration.checked = true;
    }
  }

  showSection(id) {
    const section = document.getElementById(id);
    if (!section) {
      return false;
    }
    section.scrollIntoView({ behavior: "smooth", block: "start" });
    section.querySelector("h2")?.focus({ preventScroll: true });
    return true;
  }

  start() {
    const handlers = {
      "#lookup-form": this.submitLookup,
      "#visit-form": this.submitVisit,
      "#issue-form": this.submitIssue,
      "#present-form": this.submitPresent,
    };
    for (const [selector, handler] of Object.entries(handlers)) {
      document.querySelector(selector)?.addEventListener("submit", handler.bind(this));
    }
    for (const button of document.querySelectorAll("[data-fill-sample]")) {
      button.addEventListener("click", this.fillSample.bind(this));
    }
    const fromLink = new URLSearchParams(location.search).get("case");
    if (fromLink && CASE_PATTERN.test(fromLink)) {
      for (const input of document.querySelectorAll("input[name=case]")) {
        input.value = fromLink;
      }
      this.lookUp(fromLink);
    }
  }
}

export const STATUS_WORDS = {
  deceased: "Recorded as deceased",
  under_review: "Under review",
  alive: "Recorded as living",
  deceased_in_error: "Recorded as deceased",
  corrected: "Corrected",
  deceased_confirmed: "Recorded as deceased",
};

export class App {
  static page = new Page();
}

export { SITE, SOURCE };

if (typeof document !== "undefined" && document.querySelector("#lookup-form")) {
  App.page.start();
}
