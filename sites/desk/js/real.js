// Real organisations: their own words, the order to work in, and a letter to send.
import { el } from "./ui.js";
import { calendarFor, progressOf, waitingOn } from "./progress.js";

const TRACK_KEY = "alive-on-paper.real.v1";
const longDate = isoDate => new Date(`${isoDate}T12:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
// The person's own calendar day, not the day in UTC.
const todayIso = () => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
};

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
    // The letter must not claim what the sender has not done, so these lines are for the sender to keep or strike out.
    lines.push(
      `[Keep this line only if it is true. If it is not, correct ${needs.map(item => item.name).join(" and ")} first.]`,
      `${needs.map(item => item.name).join(" and ")} has corrected its own record.${needs.some(item => item.gives) ? " I enclose its letter that says so." : ""}`,
      "",
    );
  }
  if (organisation.documents?.length) {
    lines.push("I enclose (tick each one you put in the envelope, and strike out the rest):", ...organisation.documents.map(document => `  [ ] ${document}`), "");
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
    this.entries = this.loadEntries();
  }

  loadEntries() {
    try {
      return JSON.parse(localStorage.getItem(TRACK_KEY) || "{}") || {};
    } catch {
      return {};
    }
  }

  /** Record what the person did, in this browser only, and draw it. */
  mark(id, change) {
    this.entries[id] = { ...this.entries[id], ...change };
    if (change === null) {
      delete this.entries[id];
    }
    try {
      localStorage.setItem(TRACK_KEY, JSON.stringify(this.entries));
    } catch {
      // Private browsing may refuse storage. The progress then lasts until the tab closes.
    }
    this.renderProgress();
  }

  /** Start one organisation again from a single fact, dropping its earlier dates. */
  replace(id, entry) {
    delete this.entries[id];
    this.mark(id, entry);
  }

  /** Put a saved copy back. Only dates for organisations on this page are kept. */
  restore(text) {
    const saved = JSON.parse(text);
    const isDate = value => typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value);
    this.entries = {};
    for (const [id, entry] of Object.entries(saved?.entries || {})) {
      if (this.byId[id] && entry && typeof entry === "object") {
        this.entries[id] = Object.fromEntries(["sentOn", "correctedOn", "heldOn", "wentBackOn"].filter(key => isDate(entry[key])).map(key => [key, entry[key]]));
      }
    }
    try {
      localStorage.setItem(TRACK_KEY, JSON.stringify(this.entries));
    } catch {
      // Without storage the dates last until the tab closes.
    }
    this.renderProgress();
  }

  renderProgress() {
    const today = todayIso();
    const corrected = this.order.filter(item => this.entries[item.id]?.correctedOn).length;
    const held = this.order.filter(item => progressOf(this.entries[item.id], today).stage === "held").length;
    const dates = this.order.map(item => progressOf(this.entries[item.id], today)).map(state => state.recheckOn || state.chaseOn).filter(Boolean).sort();
    const headline = document.getElementById("real-progress");
    headline.replaceChildren(
      el("b", `${corrected} of ${this.order.length} corrected${held ? `, ${held} checked again` : ""}.`),
      dates.length ? ` Next date to look again: ${longDate(dates[0])}. ` : " Mark each step as you do it. The dates stay in this browser. ",
    );
    const save = el("a", "Save a copy", "link-button");
    save.download = "alive-on-paper-my-progress.json";
    save.href = `data:application/json;charset=utf-8,${encodeURIComponent(JSON.stringify({ app: "alive-on-paper", savedOn: today, entries: this.entries }, null, 2))}`;
    const open = el("label", "Open a copy", "link-button");
    const file = el("input");
    file.type = "file";
    file.accept = "application/json,.json";
    file.className = "visually-hidden";
    file.addEventListener("change", async () => {
      try {
        this.restore(await file.files[0].text());
      } catch {
        headline.append(el("span", " That file is not a saved copy from this page.", "track-words"));
      }
    });
    open.append(file);
    headline.append(save, " · ", open, " · ");
    const forget = el("button", "Forget my progress", "link-button");
    forget.type = "button";
    forget.addEventListener("click", () => {
      this.entries = {};
      localStorage.removeItem(TRACK_KEY);
      this.renderProgress();
    });
    headline.append(forget);
    for (const item of this.order) {
      this.renderTrack(item, today);
    }
  }

  /** One organisation's own line: what was done, what is due, and the next button. */
  renderTrack(item, today) {
    const box = document.querySelector(`.real-item[data-org="${item.id}"] .track`);
    const state = progressOf(this.entries[item.id], today);
    box.closest(".real-item").dataset.stage = state.stage;
    const button = (words, press) => {
      const made = el("button", words, "chip");
      made.type = "button";
      made.addEventListener("click", press);
      return made;
    };
    const waits = waitingOn(item, this.entries).map(id => this.byId[id]?.name).filter(Boolean);
    const parts = [];
    // Someone arriving midway through a real case needs to record a day that has passed.
    const when = el("input");
    when.type = "date";
    when.value = today;
    when.max = today;
    when.setAttribute("aria-label", `Date for ${item.name}`);
    const day = () => (/^\d{4}-\d{2}-\d{2}$/.test(when.value) && when.value <= today ? when.value : today);
    const dated = el("label", "on ", "track-date");
    dated.append(when);
    if (state.stage === "held") {
      parts.push(el("span", `Corrected on ${longDate(state.since)}, and still correct when you looked again on ${longDate(state.heldOn)}. Done.`, "track-words"));
      parts.push(button("Undo", () => this.mark(item.id, { heldOn: undefined })));
    } else if (state.stage === "todo") {
      const words = state.wentBackOn
        ? `It went back to deceased on ${longDate(state.wentBackOn)}. Ask who sent them the old file, correct that organisation, then send this again.`
        : waits.length ? `Wait: ${waits.join(" and ")} must be corrected first.` : "Nothing sent yet.";
      parts.push(el("span", words, "track-words"));
      parts.push(button("I sent this", () => this.mark(item.id, { sentOn: day() })), dated);
    } else if (state.stage === "sent") {
      parts.push(el("span", `Sent on ${longDate(state.since)}. ${state.due ? "No answer in 30 days: write or call again." : `No answer by ${longDate(state.chaseOn)}? Write or call again.`}`, "track-words"));
      parts.push(button("They corrected it", () => this.mark(item.id, { correctedOn: day() })), dated, button("Undo", () => this.mark(item.id, null)));
    } else {
      parts.push(el("span", `Corrected on ${longDate(state.since)}. ${state.due ? "Look again now: ask what they record about you today." : `Look again on ${longDate(state.recheckOn)}: an old file can put the entry back.`}`, "track-words"));
      const reminder = el("a", "Add the re-check to my calendar", "chip");
      reminder.download = `recheck-${item.id}.ics`;
      reminder.href = `data:text/calendar;charset=utf-8,${encodeURIComponent(calendarFor(`Check ${item.name} again`, state.recheckOn, `Ask ${item.name} what it records about you today. A record corrected once can go back to deceased when an old file is loaded again.`))}`;
      parts.push(
        button("I looked again: still correct", () => this.mark(item.id, { heldOn: day() })),
        button("It went back to deceased", () => this.replace(item.id, { wentBackOn: day() })),
        dated,
        reminder,
        button("Undo", () => this.mark(item.id, { correctedOn: undefined })),
      );
    }
    box.dataset.due = String(Boolean(state.due));
    box.replaceChildren(...parts);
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
    this.renderProgress();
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
    const track = el("div", "", "track");
    track.setAttribute("aria-live", "polite");
    body.append(facts, steps, track);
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
