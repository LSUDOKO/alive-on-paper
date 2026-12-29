// The published rules of real organisations as plain data: the order to work in, one
// organisation's steps, and the letter to send. No page and no network here, so the page,
// the assistant, WebMCP and the site's MCP endpoint all give the same answer.

export const COUNTRIES = [
  { code: "US", name: "United States" },
  { code: "IN", name: "India" },
  { code: "GB", name: "United Kingdom" },
];
const LETTER_LOCALE = { US: "en-US", IN: "en-IN", GB: "en-GB" };

/** The country to show first, from a browser language such as "en-IN". */
export function countryFor(language) {
  const region = /-([A-Z]{2})\b/.exec(String(language || ""))?.[1];
  return COUNTRIES.some(({ code }) => code === region) ? region : "US";
}

export const KIND_WORDS = { source: "Start here", credit_bureau: "Credit bureau", tax: "Tax", health: "Health cover", benefits: "Benefits", identity: "Identity number", right: "Your legal right" };
export const CHANNEL_WORDS = { in_person: "In person", mail: "By post", phone: "By phone", online: "Online" };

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
  const today = new Date().toLocaleDateString(LETTER_LOCALE[organisation.country] || "en-US", { year: "numeric", month: "long", day: "numeric" });
  const needs = (organisation.needs_first || []).map(id => byId[id]).filter(Boolean);
  const lines = [
    name || "[Your full name]",
    address || "[Your mailing address]",
    today,
    "",
    `To: ${organisation.letter_to || organisation.name}`,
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
    ...(organisation.letter_asks ? [organisation.letter_asks] : []),
    "",
    "Yours faithfully,",
    "",
    "",
    name || "[Sign here]",
    "",
    `Before you send this: read ${organisation.steps[0]?.url || "the organisation's own page"}. We read it on ${organisation.steps[0]?.read_on || checkedOn}, and rules change.`,
  );
  return lines.join("\n");
}

/** Every organisation in short, for one country or for all. */
export function ruleSummary(ordered, country) {
  return ordered.filter(item => !country || item.country === country).map(item => ({
    id: item.id, name: item.name, country: item.country, kind: item.kind,
    how: CHANNEL_WORDS[item.channel] || item.channel, summary: item.summary, correctFirst: item.needs_first || [],
  }));
}

/** One organisation in full, with its own words, links and the date each page was read. */
export function ruleDetail(item, data) {
  return {
    id: item.id, name: item.name, country: item.country, summary: item.summary, correctFirst: item.needs_first || [], youLeaveWith: item.gives || null,
    papers: item.documents || [], contact: item.contact || null,
    steps: item.steps.map(step => ({ step: step.text, theirWords: step.quote, link: step.url, readOn: step.read_on || data.checked_on, ...(step.note ? { note: step.note } : {}) })),
    readOn: item.steps[0]?.read_on || data.checked_on, warning: data.note,
  };
}

/** The published figures for one country or for all. */
export function ruleFacts(data, country) {
  return data.facts.filter(fact => !country || fact.country === country).map(fact => ({ country: fact.country, fact: fact.text, theirWords: fact.quote, link: fact.url }));
}
