// The server of one sample organisation. It holds one record per sandbox case and
// answers the organisation's own page, its hidden bridge frame and its confirmation
// window. It runs unchanged on Cloudflare Pages Functions and on Node 22.
import { KEYS_PATH, fetchIssuerKeys, issueNotice, publicJwkOf, readNotice, verifyNotice } from "../../packages/correction-notice/correction-notice.js";

const JSON_HEADERS = { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" };
const MAX_BODY_BYTES = 8192;
const RECORD_LIFETIME_MS = 7 * 24 * 60 * 60 * 1000;
const NOTICE_LIFETIME_SECONDS = 900;
const MAX_ADVANCE_SECONDS = 60 * 24 * 60 * 60;
const REFERENCE_LETTERS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

/** A store that keeps everything in memory, for tests and the local server. */
export class MemoryStore {
  constructor() {
    this.rows = new Map();
  }

  async get(key) {
    return this.rows.has(key) ? structuredClone(this.rows.get(key)) : null;
  }

  async put(key, value) {
    this.rows.set(key, structuredClone(value));
  }

  /** Write a key only if nobody has written it. Says whether this call was the one that did. */
  async claim(key, value) {
    if (this.rows.has(key)) {
      return false;
    }
    this.rows.set(key, structuredClone(value));
    return true;
  }

  async delete(key) {
    this.rows.delete(key);
  }
}

/** A store on a Cloudflare D1 database with one table: kv(k, v, t). */
export class D1Store {
  constructor(database) {
    this.database = database;
  }

  async get(key) {
    const row = await this.database.prepare("SELECT v, t FROM kv WHERE k = ?").bind(key).first();
    if (!row) {
      return null;
    }
    if (Date.now() - row.t > RECORD_LIFETIME_MS) {
      await this.delete(key);
      return null;
    }
    return JSON.parse(row.v);
  }

  async put(key, value) {
    await this.database.prepare("INSERT INTO kv (k, v, t) VALUES (?, ?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v, t = excluded.t")
      .bind(key, JSON.stringify(value), Date.now()).run();
  }

  /** Write a key only if nobody has written it, in one statement, so two requests cannot both win. */
  async claim(key, value) {
    const done = await this.database.prepare("INSERT INTO kv (k, v, t) VALUES (?, ?, ?) ON CONFLICT(k) DO NOTHING")
      .bind(key, JSON.stringify(value), Date.now()).run();
    return done.meta.changes === 1;
  }

  async delete(key) {
    await this.database.prepare("DELETE FROM kv WHERE k = ?").bind(key).run();
  }
}

export class Institution {
  /**
   * @param {object} options
   * @param {string} options.id This site's id in the config, such as "bank".
   * @param {object} options.config The parsed sites.config.json.
   * @param {"local"|"prod"} options.target Which origins to use.
   * @param {object} options.store A store with get, put and delete.
   * @param {object} [options.privateJwk] The signing key. Only the source has one.
   * @param {typeof fetch} [options.fetcher] How this server reaches the other sites' servers.
   * @param {() => number} [options.clock] The time now, in milliseconds.
   */
  constructor({ id, config, target, store, privateJwk = null, fetcher = (...args) => fetch(...args), clock = Date.now }) {
    this.id = id;
    this.config = config;
    this.site = config.sites[id];
    this.target = target;
    this.store = store;
    this.privateJwk = privateJwk;
    this.fetcher = fetcher;
    this.clock = clock;
    this.casePattern = new RegExp(config.caseReferencePattern);
    this.sourceId = Object.keys(config.sites).find(name => config.sites[name].kind === "source");
  }

  originOf(siteId) {
    return this.config.sites[siteId][this.target];
  }

  get origin() {
    return this.originOf(this.id);
  }

  get isSource() {
    return this.site.kind === "source";
  }

  /**
   * Answer one request, or return null when the path is not this server's.
   *
   * @param {Request} request The request.
   * @returns {Promise<Response|null>} The answer.
   */
  async handle(request) {
    const url = new URL(request.url);
    try {
      if (url.pathname === KEYS_PATH) {
        return this.keys();
      }
      if (!url.pathname.startsWith("/api/")) {
        return null;
      }
      if (request.method === "OPTIONS" && url.pathname.startsWith("/api/sim/")) {
        return sample(new Response(null, { status: 204 }));
      }
      const route = `${request.method} ${url.pathname}`;
      if (route === "GET /api/rules") {
        return json(this.rules());
      }
      if (route === "GET /api/record") {
        return json(await this.readRecord(url.searchParams.get("case")));
      }
      if (route === "GET /api/notice/status") {
        return json({ revoked: Boolean(await this.store.get(`rev:${String(url.searchParams.get("jti")).slice(0, 64)}`)) });
      }
      if (request.method !== "POST") {
        return json({ ok: false, reason: "Not found." }, 404);
      }
      // A change may only come from one of this organisation's own pages. A page on another
      // site cannot post here, even with a plain form that skips the browser's preflight.
      // The sample controls (clock, reset) are the one exception. A server has no Origin.
      const from = request.headers.get("origin");
      if (from && from !== this.origin && !url.pathname.startsWith("/api/sim/")) {
        return json({ ok: false, reason: "Changes are only accepted from this organisation's own pages." }, 403);
      }
      const body = await readBody(request);
      if (route === "POST /api/desk/visit") {
        return json(await this.deskVisit(body));
      }
      if (route === "POST /api/notice/issue") {
        return json(await this.issue(body));
      }
      if (route === "POST /api/notice/revoke") {
        return json(await this.revoke(body));
      }
      if (route === "POST /api/notice/check") {
        return json(await this.checkNotice(body));
      }
      if (route === "POST /api/notice/present") {
        return json(await this.present(body));
      }
      if (route === "POST /api/sim/reset") {
        return sample(json(await this.reset(body)));
      }
      if (route === "POST /api/sim/advance") {
        return sample(json(await this.advance(body)));
      }
      return json({ ok: false, reason: "Not found." }, 404);
    } catch (error) {
      if (error instanceof Refusal) {
        const refusal = json({ ok: false, reason: error.message, field: error.field }, error.status);
        return url.pathname.startsWith("/api/sim/") ? sample(refusal) : refusal;
      }
      console.error(`${this.id}: ${error?.stack || error}`);
      return json({ ok: false, reason: "The server could not finish this request. Nothing was changed." }, 500);
    }
  }

  keys() {
    if (!this.isSource || !this.privateJwk) {
      return json({ keys: [] });
    }
    return new Response(JSON.stringify({ keys: [publicJwkOf(this.privateJwk)] }), {
      headers: { ...JSON_HEADERS, "access-control-allow-origin": "*", "cache-control": "public, max-age=300" },
    });
  }

  /** What this organisation needs before it corrects a mistaken death record. */
  rules() {
    return {
      organisation: this.site.name,
      sample: true,
      sampleNote: "This is a made-up organisation for a demonstration. It holds no real records.",
      holds: this.site.what,
      steps: this.site.rules,
      requires: this.site.requires.map(requirement => this.describeRequirement(requirement)),
      identityCheck: this.site.identity.map(field => field.label),
      acceptsNoticesFrom: this.isSource ? [] : [this.config.sites[this.sourceId].name],
      reviewSeconds: this.site.reviewSeconds,
      relearnsFrom: this.site.relearnsFrom ? { id: this.site.relearnsFrom, name: this.config.sites[this.site.relearnsFrom].name } : null,
      neverDoes: "A correction notice never releases money or cover by itself. We always run our own check first.",
    };
  }

  describeRequirement(requirement) {
    const [kind, siteId] = requirement.split(":");
    const other = siteId ? this.config.sites[siteId].name : "";
    const text = {
      visit: "A visit in person with one original identity document",
      notice: `A signed correction notice from ${other}`,
      alive: `Your record at ${other} corrected first`,
      declaration: "A signed declaration that you are alive",
    }[kind];
    return { code: requirement, kind, site: siteId || null, text };
  }

  parseCase(value) {
    const reference = String(value || "");
    if (!this.casePattern.test(reference)) {
      throw new Refusal("That is not a sandbox case reference. Open a case on Alive on Paper first.", "case");
    }
    return reference;
  }

  /** The record as it was first created: the mistake as each organisation holds it. */
  seed(reference) {
    const trueDeath = reference.endsWith("-D");
    const now = this.clock();
    const flaggedOn = new Date(now - 41 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
    const record = {
      case: reference,
      status: this.isSource ? (trueDeath ? "deceased_confirmed" : "deceased_in_error") : "deceased",
      flaggedOn,
      reference: null,
      acceptedAt: null,
      fileChecked: false,
      relapses: 0,
      skew: 0,
      history: [],
    };
    const learned = this.site.learnedFrom ? this.config.sites[this.site.learnedFrom].name : null;
    record.history.push({
      at: now - 41 * 24 * 60 * 60 * 1000,
      event: "flagged",
      text: this.isSource
        ? (trueDeath ? "Death registered from a physician's certificate." : "Death entered in the register.")
        : `Marked deceased after a report from ${learned}.`,
    });
    return record;
  }

  async load(reference) {
    return await this.store.get(`rec:${reference}`) || this.seed(reference);
  }

  /** The time for a record. The sample clock can be moved forward for one case. */
  timeFor(record) {
    return this.clock() + (record.skew || 0);
  }

  async save(record) {
    await this.store.put(`rec:${record.case}`, record);
  }

  /**
   * Bring a record up to date: finish a review whose time has passed, and take in the
   * monthly file from the organisation this one relearns from.
   */
  async settle(record) {
    const now = this.timeFor(record);
    let changed = false;
    if (this.site.relearnsFrom && record.acceptedAt && !record.fileChecked && now >= record.acceptedAt + this.site.fileSeconds * 1000) {
      const furnisher = this.config.sites[this.site.relearnsFrom];
      // The file says what the furnisher recorded on the day it was sent, however late we read it.
      const dueAt = record.acceptedAt + this.site.fileSeconds * 1000;
      const alive = await this.wasAliveAt(this.site.relearnsFrom, record.case, dueAt);
      if (alive === null) {
        // The furnisher could not be reached. That says nothing about the person, so the
        // file stays unread and the next look tries again.
      } else if (alive) {
        record.fileChecked = true;
        changed = true;
        record.history.push({ at: dueAt, event: "file_clean", text: `The monthly file from ${furnisher.name} arrived. It no longer reports a death.` });
      } else {
        record.fileChecked = true;
        changed = true;
        record.status = "deceased";
        record.acceptedAt = null;
        record.reference = null;
        record.relapses += 1;
        record.history.push({ at: dueAt, event: "relapsed", text: `The monthly file from ${furnisher.name} still reports a death, so the deceased marker is back. Correct ${furnisher.name} first, then present a new notice here.` });
      }
    }
    if (record.status === "under_review" && now >= record.acceptedAt + this.site.reviewSeconds * 1000) {
      record.status = "alive";
      changed = true;
      record.history.push({ at: record.acceptedAt + this.site.reviewSeconds * 1000, event: "restored", text: `Our own review finished. ${this.site.restored}` });
    }
    if (changed) {
      await this.save(record);
    }
    return record;
  }

  /** Ask another sample organisation's server for a record's status. */
  /**
   * Whether another site's record said "alive" at a given time, from that record's own
   * history. Null when that site could not be asked: no answer is not an answer.
   */
  async wasAliveAt(siteId, reference, time) {
    try {
      const response = await this.fetcher(`${this.originOf(siteId)}/api/record?case=${encodeURIComponent(reference)}`);
      if (!response.ok) {
        return null;
      }
      const theirs = await response.json();
      return theirs.status === "alive" && theirs.history.some(entry => entry.event === "restored" && entry.at <= time);
    } catch {
      return null;
    }
  }

  async statusAt(siteId, reference) {
    try {
      const response = await this.fetcher(`${this.originOf(siteId)}/api/record?case=${encodeURIComponent(reference)}`);
      if (!response.ok) {
        return "unknown";
      }
      return (await response.json()).status;
    } catch {
      return "unknown";
    }
  }

  async readRecord(caseValue) {
    const reference = this.parseCase(caseValue);
    const record = await this.settle(await this.load(reference));
    return this.publicRecord(record);
  }

  publicRecord(record) {
    const learnedFrom = this.site.learnedFrom;
    const statusText = {
      deceased: `Recorded as deceased. ${this.site.effect}`,
      under_review: "Correction notice accepted. Our own review is running, so nothing is restored yet.",
      alive: `Recorded as living. ${this.site.restored}`,
      deceased_in_error: `Recorded as deceased. ${this.site.effect}`,
      corrected: `Corrected. ${this.site.restored}`,
      deceased_confirmed: "Recorded as deceased from a physician's certificate. No clerical error is on file.",
    }[record.status];
    const canIssue = this.isSource && record.status === "corrected";
    return {
      ok: true,
      organisation: this.site.name,
      sample: true,
      status: record.status,
      living: record.status === "alive" || record.status === "corrected",
      statusText,
      flaggedOn: record.flaggedOn,
      learnedFrom: learnedFrom ? { id: learnedFrom, name: this.config.sites[learnedFrom].name } : null,
      learnedHow: this.site.learnedHow,
      reference: record.reference,
      relapses: record.relapses,
      canIssueNotice: this.isSource ? canIssue : undefined,
      cannotIssueReason: this.isSource && !canIssue ? this.cannotIssueReason(record) : undefined,
      reviewEndsAt: record.status === "under_review" ? record.acceptedAt + this.site.reviewSeconds * 1000 : null,
      checkedAt: this.clock(),
      sampleClockAheadSeconds: Math.round((record.skew || 0) / 1000),
      history: record.history.slice(-8),
    };
  }

  cannotIssueReason(record) {
    if (record.status === "deceased_confirmed") {
      return "This death was registered from a physician's certificate. There is no clerical error to correct, so no correction notice can be issued.";
    }
    return "The register entry has not been corrected yet. That takes a visit in person with an original identity document.";
  }

  checkIdentity(identity) {
    for (const field of this.site.identity) {
      const given = String(identity?.[field.name] ?? "").trim();
      if (!given) {
        throw new Refusal(`Enter ${lowerFirst(field.label)}.`, field.name);
      }
      if (given.toUpperCase() !== field.expected.toUpperCase()) {
        throw new Refusal(`${field.label} does not match our record. Nothing was changed.`, field.name);
      }
    }
  }

  /** The simulated visit in person. Only the source corrects its own entry. */
  async deskVisit(body) {
    this.requireSource();
    const reference = this.parseCase(body.case);
    const record = await this.load(reference);
    if (record.status === "deceased_confirmed") {
      throw new Refusal(this.cannotIssueReason(record), "case", 409);
    }
    if (!["passport", "driving_licence", "birth_certificate"].includes(body.document)) {
      throw new Refusal("Bring one original document: a passport, a driving licence or a birth certificate.", "document");
    }
    this.checkIdentity(body.identity);
    if (record.status !== "corrected") {
      record.status = "corrected";
      record.reference = this.newReference();
      record.history.push({ at: this.timeFor(record), event: "corrected", text: "A registrar compared an original document with the register and corrected the entry." });
      await this.save(record);
    }
    return this.publicRecord(record);
  }

  requireSource() {
    if (!this.isSource) {
      throw new Refusal("Only the office that registered the death can do this.", undefined, 404);
    }
  }

  /** Sign one notice for one receiver. */
  async issue(body) {
    this.requireSource();
    const reference = this.parseCase(body.case);
    const audience = String(body.audience || "");
    const receiver = this.config.sites[audience];
    if (!receiver || receiver.kind !== "holder") {
      throw new Refusal("Choose the organisation this notice is for.", "audience");
    }
    const record = await this.load(reference);
    if (record.status !== "corrected") {
      throw new Refusal(this.cannotIssueReason(record), "case", 409);
    }
    this.checkIdentity(body.identity);
    if (!this.privateJwk) {
      throw new Error("The signing key is missing.");
    }
    const { token, claims } = await issueNotice({
      privateJwk: this.privateJwk,
      issuer: this.origin,
      audience: this.originOf(audience),
      reference,
      lifetimeSeconds: NOTICE_LIFETIME_SECONDS,
      now: this.clock(),
    });
    record.history.push({ at: this.timeFor(record), event: "notice_issued", text: `Issued a correction notice for ${receiver.name}. It lasts 15 minutes and works once.` });
    await this.save(record);
    return { ok: true, notice: token, noticeId: claims.jti, audience, audienceName: receiver.name, expiresAt: claims.exp * 1000 };
  }

  async revoke(body) {
    this.requireSource();
    const reference = this.parseCase(body.case);
    const parsed = readNotice(body.notice);
    const check = parsed && await verifyNotice(body.notice, {
      audience: parsed.claims.aud,
      trustedIssuers: [this.origin],
      reference,
      keysOf: async () => [publicJwkOf(this.privateJwk)],
      now: this.clock(),
    });
    if (!check?.ok) {
      throw new Refusal("That is not a notice this office issued for this record.", "notice");
    }
    await this.store.put(`rev:${check.claims.jti}`, { at: this.clock() });
    return { ok: true, noticeId: check.claims.jti };
  }

  async verify(reference, token) {
    return verifyNotice(String(token || ""), {
      audience: this.origin,
      trustedIssuers: [this.originOf(this.sourceId)],
      reference,
      keysOf: issuer => fetchIssuerKeys(issuer, this.fetcher),
      isUsed: async jti => Boolean(await this.store.get(`jti:${jti}`)),
      isRevoked: async (issuer, jti) => {
        // An office that cannot be reached cannot vouch for its notice, so the notice is refused.
        try {
          const response = await this.fetcher(`${issuer}/api/notice/status?jti=${encodeURIComponent(jti)}`);
          return response.ok ? Boolean((await response.json()).revoked) : true;
        } catch {
          return true;
        }
      },
      now: this.clock(),
    });
  }

  /** Say whether a notice would be accepted, and change nothing. */
  async checkNotice(body) {
    this.requireHolder();
    const reference = this.parseCase(body.case);
    const verdict = await this.verify(reference, body.notice);
    return verdict.ok
      ? { ok: true, wouldAccept: true, reason: "This notice is genuine, is for this organisation and this record, and has not been used." }
      : { ok: true, wouldAccept: false, code: verdict.code, reason: verdict.reason };
  }

  requireHolder() {
    if (this.isSource) {
      throw new Refusal("This office issues correction notices. It does not receive them.", undefined, 404);
    }
  }

  /** Accept a notice, after this organisation's own checks. */
  async present(body) {
    this.requireHolder();
    const reference = this.parseCase(body.case);
    const record = await this.settle(await this.load(reference));
    if (record.status === "alive" || record.status === "under_review") {
      return { ok: true, already: true, ...this.receipt(record) };
    }
    const verdict = await this.verify(reference, body.notice);
    if (!verdict.ok) {
      throw new Refusal(verdict.reason, "notice", 422);
    }
    this.checkIdentity(body.identity);
    for (const requirement of this.site.requires) {
      const [kind, siteId] = requirement.split(":");
      if (kind === "declaration" && body.declaration !== true) {
        throw new Refusal("Tick the declaration that you are the member and that you are alive.", "declaration");
      }
      if (kind === "alive") {
        const theirs = await this.statusAt(siteId, reference);
        if (theirs !== "alive") {
          const other = this.config.sites[siteId].name;
          throw new Refusal(`Your record at ${other} is not corrected yet. Correct ${other} first, then come back with a new notice.`, "order", 409);
        }
      }
    }
    const now = this.timeFor(record);
    // The claim is one atomic write: of two requests with the same notice, only one gets past here.
    if (!await this.store.claim(`jti:${verdict.claims.jti}`, { at: this.clock() })) {
      throw new Refusal("This notice was already used. Ask the records office for a new one.", "notice", 422);
    }
    record.status = "under_review";
    record.acceptedAt = now;
    record.fileChecked = false;
    record.reference = this.newReference();
    record.history.push({ at: now, event: "notice_accepted", text: "Correction notice checked and accepted. Identity confirmed by our own check. Review started." });
    await this.save(record);
    return { ok: true, ...this.receipt(await this.settle(record)) };
  }

  receipt(record) {
    return {
      reference: record.reference,
      status: record.status,
      reviewSeconds: this.site.reviewSeconds,
      summary: record.status === "alive"
        ? `${this.site.name} now records you as living. ${this.site.restored}`
        : `${this.site.name} accepted the correction notice and started its own review. Nothing is restored until that review ends, in about ${this.site.reviewSeconds} seconds.`,
    };
  }

  async reset(body) {
    const reference = this.parseCase(body.case);
    await this.store.delete(`rec:${reference}`);
    return { ok: true };
  }

  /** Move the sample clock forward for one case, so a month can pass in a demonstration. */
  async advance(body) {
    const reference = this.parseCase(body.case);
    const seconds = Number(body.seconds);
    if (!Number.isFinite(seconds) || seconds <= 0 || seconds > MAX_ADVANCE_SECONDS) {
      throw new Refusal("Move the sample clock forward by between 1 second and 60 days.", "seconds");
    }
    const record = await this.load(reference);
    record.skew = (record.skew || 0) + Math.round(seconds * 1000);
    await this.save(record);
    return this.publicRecord(await this.settle(record));
  }

  newReference() {
    const bytes = crypto.getRandomValues(new Uint8Array(6));
    let text = "";
    for (const byte of bytes) {
      text += REFERENCE_LETTERS[byte % REFERENCE_LETTERS.length];
    }
    return `${this.site.prefix}-${text}`;
  }
}

class Refusal extends Error {
  constructor(message, field, status = 400) {
    super(message);
    this.field = field;
    this.status = status;
  }
}

function json(body, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: JSON_HEADERS });
}

/**
 * Let any page call the sample controls. They only move the clock or reset a sandbox
 * case whose reference the caller already holds, and they are not part of the product.
 */
function sample(response) {
  response.headers.set("access-control-allow-origin", "*");
  response.headers.set("access-control-allow-methods", "POST, OPTIONS");
  response.headers.set("access-control-allow-headers", "content-type");
  return response;
}

function lowerFirst(text) {
  return text.charAt(0).toLowerCase() + text.slice(1);
}

async function readBody(request) {
  const text = await request.text();
  if (text.length > MAX_BODY_BYTES) {
    throw new Refusal("That request is too large.", undefined, 413);
  }
  try {
    const body = JSON.parse(text || "{}");
    if (body === null || typeof body !== "object" || Array.isArray(body)) {
      throw new Error("not an object");
    }
    return body;
  } catch {
    throw new Refusal("Send a JSON object.");
  }
}
