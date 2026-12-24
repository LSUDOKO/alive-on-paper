// The planner. It reads what each organisation says it needs and what each record says
// now, and works out the order and the one next step. It is plain code with no model:
// agents explain, and this decides.

const NOTICE_MARGIN_MS = 20_000;

/**
 * Put the organisations in an order where each proof exists before the step that needs
 * it. The source comes first. A holder comes after every organisation whose record it
 * needs corrected, and after the organisation whose monthly file would undo its change.
 *
 * @param {object} sites Each organisation by id, with kind and rules.
 * @returns {string[]} The ids in order.
 */
export function orderOf(sites) {
  const ids = Object.keys(sites);
  const done = [];
  const visiting = new Set();
  const visit = id => {
    if (done.includes(id) || visiting.has(id)) {
      return;
    }
    visiting.add(id);
    for (const other of dependenciesOf(sites, id)) {
      if (sites[other]) {
        visit(other);
      }
    }
    visiting.delete(id);
    done.push(id);
  };
  for (const id of ids.filter(name => sites[name].kind === "source")) {
    visit(id);
  }
  for (const id of ids) {
    visit(id);
  }
  return done;
}

/** The organisations whose records must be living before this one is worth correcting. */
export function dependenciesOf(sites, id) {
  const rules = sites[id].rules || {};
  const needed = (rules.requires || []).filter(item => item.kind === "alive" && item.site).map(item => item.site);
  if (rules.relearnsFrom?.id) {
    needed.push(rules.relearnsFrom.id);
  }
  return [...new Set(needed)];
}

/**
 * Work out the plan.
 *
 * @param {object} input
 * @param {object} input.sites Each organisation by id: {name, kind, rules}.
 * @param {object} input.records The last record read from each, or nothing when unread.
 * @param {object} input.notices The notices in hand by organisation id: {expiresAt}.
 * @param {number} input.now The time now, in milliseconds.
 * @returns {{order: string[], steps: object[], next: object|null, complete: boolean, living: number, total: number}}
 */
export function planCase({ sites, records, notices = {}, now }) {
  const order = orderOf(sites);
  const sourceId = order.find(id => sites[id].kind === "source");
  const source = records[sourceId];
  const isLiving = id => Boolean(records[id]?.living);
  const hasNotice = id => Boolean(notices[id]) && notices[id].expiresAt > now + NOTICE_MARGIN_MS;
  const steps = [];
  const unread = order.filter(id => !records[id]);

  for (const id of order) {
    const site = sites[id];
    const record = records[id];
    const rules = site.rules || {};
    const step = { site: id, name: site.name, state: "unknown", action: null, needs: [], warning: null };
    steps.push(step);
    if (!record) {
      continue;
    }
    if (site.kind === "source") {
      step.needs = (rules.requires || []).map(item => ({ code: item.code, text: item.text, met: record.living }));
      if (record.status === "deceased_confirmed") {
        step.state = "refused";
      } else if (record.living) {
        step.state = "done";
      } else {
        step.state = "ready";
        step.action = "visit";
      }
      continue;
    }
    step.needs = (rules.requires || []).map(item => ({
      code: item.code,
      text: item.text,
      met: record.living || record.status === "under_review"
        || (item.kind === "notice" ? hasNotice(id) : item.kind === "alive" ? isLiving(item.site) : false),
    }));
    if (record.living) {
      step.state = "done";
      continue;
    }
    if (record.status === "under_review") {
      step.state = "waiting";
      step.action = "wait";
      continue;
    }
    const waitingOn = dependenciesOf(sites, id).filter(other => !isLiving(other));
    const soft = rules.relearnsFrom?.id && !isLiving(rules.relearnsFrom.id) ? rules.relearnsFrom : null;
    if (soft) {
      step.warning = `${soft.name} still reports the death. Its next monthly file would put the marker back here, so correct ${soft.name} first.`;
    }
    if (!source?.living) {
      step.state = "blocked";
      step.blockedBy = [sourceId];
    } else if (waitingOn.length) {
      step.state = "blocked";
      step.blockedBy = waitingOn;
    } else if (!hasNotice(id)) {
      step.state = "ready";
      step.action = "notices";
    } else {
      step.state = "ready";
      step.action = "present";
    }
  }

  const total = order.length;
  const living = order.filter(isLiving).length;
  const complete = unread.length === 0 && living === total;
  return { order, steps, next: nextStep({ sites, steps, unread, sourceId, complete }), complete, living, total };
}

function nextStep({ sites, steps, unread, sourceId, complete }) {
  if (unread.length) {
    return { action: "check", sites: unread, title: "Read what each organisation says about you", detail: "Nothing is changed. Each organisation only shows its own record." };
  }
  if (complete) {
    return { action: "watch", sites: [], title: "Every record agrees: you are alive", detail: "A corrected record can go back. Check again after the next monthly files arrive." };
  }
  const source = steps.find(step => step.site === sourceId);
  if (source.state === "refused") {
    return { action: "stop", sites: [sourceId], title: "This death was certified by a physician", detail: `${source.name} holds a physician's certificate, not a clerical error. Nobody can issue a correction notice for it, and this site will not try.` };
  }
  if (source.action === "visit") {
    return { action: "visit", sites: [sourceId], title: `Go to ${source.name} in person`, detail: "This office made the error, so only it can correct it. Bring one original identity document. Everything else waits on this." };
  }
  const present = steps.find(step => step.action === "present");
  if (present) {
    return { action: "present", sites: [present.site], title: `Hand ${present.name} its correction notice`, detail: `${present.name} checks the notice, then checks who you are in its own window. Accepted is not yet alive: it starts a review.` };
  }
  const needNotice = steps.filter(step => sites[step.site].kind !== "source" && step.state !== "done" && step.state !== "waiting" && step.action !== "present");
  const readyForNotice = steps.filter(step => step.action === "notices");
  if (readyForNotice.length) {
    return { action: "notices", sites: needNotice.map(step => step.site), title: `Ask ${source.name} for correction notices`, detail: "One signed notice for each organisation that copied the error. Each names one organisation, lasts 15 minutes and works once." };
  }
  const waiting = steps.filter(step => step.state === "waiting");
  if (waiting.length) {
    return { action: "wait", sites: waiting.map(step => step.site), title: `Wait for ${listNames(waiting)} to finish ${waiting.length > 1 ? "their reviews" : "its review"}`, detail: "They accepted the notice. Nothing is restored until their own review ends. We check again for you." };
  }
  return { action: "check", sites: steps.map(step => step.site), title: "Check every record again", detail: "Something changed that we did not expect. Read each record again." };
}

function listNames(steps) {
  const names = steps.map(step => step.name);
  return names.length > 1 ? `${names.slice(0, -1).join(", ")} and ${names.at(-1)}` : names[0];
}
