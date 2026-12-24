// The words shown for each status. "Accepted" is never shown as "alive".
export const STAMP_WORDS = {
  deceased: "Deceased",
  deceased_in_error: "Deceased",
  deceased_confirmed: "Deceased · certified",
  under_review: "Under review",
  alive: "Alive",
  corrected: "Corrected",
  unknown: "Not read",
};

export function stampFor(status) {
  return STAMP_WORDS[status] || status;
}

/** One line on where an organisation's record came from. */
export function roleOf(site, record, sites) {
  if (site.kind === "source") {
    return "Made the error";
  }
  const from = record?.learnedFrom?.id;
  return from && sites[from] ? `Copied it from ${sites[from].short}` : "Copied the error";
}
