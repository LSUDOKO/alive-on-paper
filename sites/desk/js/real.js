// Real organisations: their own words, the order to work in, and a letter to send.
import { el } from "./ui.js";

const KIND_WORDS = { source: "Start here", credit_bureau: "Credit bureau", tax: "Tax", health: "Health cover", benefits: "Benefits" };
const CHANNEL_WORDS = { in_person: "In person", mail: "By post", phone: "By phone", online: "Online" };

/** Put each organisation after the ones it needs corrected first. */
export function orderReal(organisations) {
  const byId = new Map(organisations.map(item => [item.id, item]));
  const done = [];
  const visit = item => {
    if (done.includes(item)) {
      return;
    }
    for (const id of item.needs_first || []) {
      if (byId.has(id) && byId.get(id) !== item) {
        visit(byId.get(id));
      }
    }
    done.push(item);
  };
  for (const item of organisations.filter(entry => entry.kind === "source")) {
    visit(item);
  }
  for (const item of organisations) {
    visit(item);
  }
  return done;
}

/** Write the letter for one organisation from its own list of papers. */
export function letterFor(organisation, { name = "", address = "", checkedOn = "", byId = {} } = {}) {
  const today = new Date().toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" });
  const needs = (organisation.needs_first || []).map(id => byId[id]).filter(Boolean);
  const lines = [
    name || "[Your full name]",
    address || "[Your mailing address]",
    today,
    "",
    `To: ${organisation.name}`,
    ...(organisation.contact ? organisation.contact.split("\n") : []),
    "",
    "Subject: I have been recorded as deceased by mistake",
    "",
    `Your records show me as deceased. That is a mistake. I am alive, and I am writing to ask you to correct it.`,
    "",
  ];
  if (needs.length) {
    lines.push(`${needs.map(item => item.name).join(" and ")} has corrected its own record.${needs.some(item => item.gives) ? " I enclose its letter that says so." : ""}`, "");
  }
  if (organisation.documents?.length) {
    lines.push("I enclose:", ...organisation.documents.map(document => `  - ${document}`), "");
  }
  lines.push(
    "Please remove the deceased notice from my record, and tell me in writing when you have done so.",
    "",
    "Yours faithfully,",
    "",
    "",
    name || "[Sign here]",
    "",
    `Before you send this: read ${organisation.steps[0]?.url || "the organisation's own page"}. We read it on ${checkedOn}, and rules change.`,
  );
  return lines.join("\n");
}

export class RealRules {
  constructor(data) {
    this.data = data;
    this.order = orderReal(data.organisations);
    this.byId = Object.fromEntries(data.organisations.map(item => [item.id, item]));
    this.selected = this.order[0]?.id || null;
  }

  start() {
    document.getElementById("real-checked").textContent = `We read each page on ${new Date(`${this.data.checked_on}T12:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })}. Rules change: open the link before you send anything.`;
    const list = document.getElementById("real-list");
    list.replaceChildren(...this.order.map(item => this.row(item)));
    for (const input of document.querySelectorAll("#letter-form input")) {
      input.addEventListener("input", () => this.renderLetter());
    }
    document.getElementById("letter-copy").addEventListener("click", async event => {
      await navigator.clipboard.writeText(document.getElementById("letter-text").textContent);
      event.currentTarget.textContent = "Copied";
      setTimeout(() => { event.target.textContent = "Copy the letter"; }, 1800);
    });
    document.getElementById("letter-print").addEventListener("click", () => {
      const pack = document.getElementById("print-pack");
      pack.replaceChildren(el("pre", document.getElementById("letter-text").textContent));
      window.print();
    });
    this.renderLetter();
  }

  row(item) {
    const row = el("li");
    const details = el("details", "", "real-item");
    details.dataset.org = item.id;
    details.dataset.selected = String(item.id === this.selected);
    const summary = el("summary");
    const name = el("span", item.name, "name");
    name.append(el("span", item.summary, "sum"));
    summary.append(name, el("span", `${KIND_WORDS[item.kind] || item.kind} · ${CHANNEL_WORDS[item.channel] || item.channel}`, "tag"));
    const body = el("div", "", "real-body");
    const facts = el("div", "", "facts");
    const first = (item.needs_first || []).map(id => this.byId[id]?.name).filter(Boolean);
    if (first.length) {
      const line = el("span");
      line.append(el("b", "First: "), `correct ${first.join(" and ")}.`);
      facts.append(line);
    }
    if (item.gives) {
      const line = el("span");
      line.append(el("b", "You leave with: "), item.gives);
      facts.append(line);
    }
    if (item.documents?.length) {
      const line = el("span");
      line.append(el("b", "Bring or send: "), item.documents.join("; "));
      facts.append(line);
    }
    if (item.contact) {
      const line = el("span");
      line.append(el("b", "Contact: "), item.contact.replaceAll("\n", " · "));
      facts.append(line);
    }
    const steps = el("ol");
    for (const step of item.steps) {
      const entry = el("li", step.text);
      const quote = el("blockquote", `“${step.quote}”`);
      const cite = el("cite");
      const link = el("a", step.page_title || new URL(step.url).host);
      link.href = step.url;
      link.rel = "noopener";
      cite.append(link, ` · read ${this.data.checked_on}`);
      quote.append(cite);
      entry.append(quote);
      steps.append(entry);
    }
    body.append(facts, steps);
    details.append(summary, body);
    details.addEventListener("toggle", () => {
      if (details.open) {
        this.select(item.id);
      }
    });
    row.append(details);
    return row;
  }

  select(id, { open = false } = {}) {
    if (!this.byId[id]) {
      return false;
    }
    this.selected = id;
    for (const details of document.querySelectorAll(".real-item")) {
      details.dataset.selected = String(details.dataset.org === id);
      if (open && details.dataset.org === id) {
        details.open = true;
      }
    }
    this.renderLetter();
    return true;
  }

  renderLetter() {
    const form = document.getElementById("letter-form");
    const organisation = this.byId[this.selected];
    if (!organisation) {
      return;
    }
    document.getElementById("letter-title").textContent = `Your letter to ${organisation.name}`;
    document.getElementById("letter-text").textContent = letterFor(organisation, {
      name: form.elements.name.value.trim(),
      address: form.elements.address.value.trim(),
      checkedOn: this.data.checked_on,
      byId: this.byId,
    });
  }

  /** The rules as data, for the assistant. */
  summary() {
    return this.order.map(item => ({ id: item.id, name: item.name, kind: item.kind, how: CHANNEL_WORDS[item.channel] || item.channel, summary: item.summary, correctFirst: item.needs_first || [] }));
  }

  detail(id) {
    const item = this.byId[id];
    if (!item) {
      return null;
    }
    return {
      id: item.id, name: item.name, summary: item.summary, correctFirst: item.needs_first || [], youLeaveWith: item.gives || null,
      papers: item.documents || [], contact: item.contact || null,
      steps: item.steps.map(step => ({ step: step.text, theirWords: step.quote, link: step.url })),
      readOn: this.data.checked_on, warning: this.data.note,
    };
  }
}
