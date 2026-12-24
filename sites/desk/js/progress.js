// A real person's own progress through the real organisations. It lives in this browser
// only: what was sent, when, what came back, and when to look again.

/** How long after a correction to look again: monthly files can put an old entry back. */
export const RECHECK_DAYS = 30;

/** How long to wait for an answer before writing or calling again. */
export const CHASE_DAYS = 30;

/** The ISO date `days` after an ISO date. */
export function addDays(isoDate, days) {
  const date = new Date(`${isoDate}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

/**
 * Where one organisation stands.
 *
 * @param {{sentOn?: string, correctedOn?: string}|undefined} entry What the person recorded.
 * @param {string} today Today's ISO date.
 * @returns {{stage: "todo", wentBackOn?: string}|{stage: "sent", since: string, chaseOn: string, due: boolean}|{stage: "corrected", since: string, recheckOn: string, due: boolean}|{stage: "held", since: string, heldOn: string}}
 */
export function progressOf(entry, today) {
  if (entry?.correctedOn && entry.heldOn >= entry.correctedOn) {
    return { stage: "held", since: entry.correctedOn, heldOn: entry.heldOn };
  }
  if (entry?.correctedOn) {
    const recheckOn = addDays(entry.correctedOn, RECHECK_DAYS);
    return { stage: "corrected", since: entry.correctedOn, recheckOn, due: today >= recheckOn };
  }
  if (entry?.sentOn) {
    const chaseOn = addDays(entry.sentOn, CHASE_DAYS);
    return { stage: "sent", since: entry.sentOn, chaseOn, due: today >= chaseOn };
  }
  return entry?.wentBackOn ? { stage: "todo", wentBackOn: entry.wentBackOn } : { stage: "todo" };
}

/** The organisations that must be corrected first and are not yet. */
export function waitingOn(organisation, entries) {
  return (organisation.needs_first || []).filter(id => !entries[id]?.correctedOn);
}

/**
 * A calendar file with one all-day reminder, for any calendar app.
 *
 * @param {string} title The reminder's title.
 * @param {string} isoDate The day of the reminder.
 * @param {string} text What to do on that day.
 * @returns {string} The text of an .ics file.
 */
export function calendarFor(title, isoDate, text) {
  const day = isoDate.replaceAll("-", "");
  const safe = value => String(value).replace(/[\\;,]/g, match => `\\${match}`).replace(/\r?\n/g, "\\n");
  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Alive on Paper//Re-check reminder//EN",
    "BEGIN:VEVENT",
    `UID:${day}-${title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}@alive-on-paper`,
    `DTSTAMP:${day}T090000Z`,
    `DTSTART;VALUE=DATE:${day}`,
    `SUMMARY:${safe(title)}`,
    `DESCRIPTION:${safe(text)}`,
    "END:VEVENT",
    "END:VCALENDAR",
    "",
  ].join("\r\n");
}
