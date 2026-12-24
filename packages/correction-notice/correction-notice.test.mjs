import assert from "node:assert/strict";
import { test } from "node:test";
import { REFUSALS, fromBase64Url, generateKeyPair, issueNotice, readNotice, toBase64Url, verifyNotice } from "./correction-notice.js";

const ISSUER = "https://records.example";
const BANK = "https://bank.example";
const REFERENCE = "AOP-7K2M9QX4TB";
const NOW = Date.UTC(2027, 0, 5, 12, 0, 0);

const office = await generateKeyPair("office-2027");
const forger = await generateKeyPair("office-2027");

function expectations(overrides = {}) {
  return {
    audience: BANK,
    trustedIssuers: [ISSUER],
    reference: REFERENCE,
    keysOf: async () => [office.publicJwk],
    now: NOW,
    ...overrides,
  };
}

async function notice(overrides = {}) {
  return issueNotice({ privateJwk: office.privateJwk, issuer: ISSUER, audience: BANK, reference: REFERENCE, now: NOW, ...overrides });
}

async function refusal(token, overrides) {
  const verdict = await verifyNotice(token, expectations(overrides));
  assert.equal(verdict.ok, false);
  assert.equal(verdict.reason, REFUSALS[verdict.code]);
  return verdict.code;
}

test("a notice from the issuer is accepted by the receiver it names", async () => {
  const { token, claims } = await notice();
  const verdict = await verifyNotice(token, expectations());
  assert.equal(verdict.ok, true);
  assert.deepEqual(verdict.claims, claims);
  assert.equal(claims.effect, "remove_flag_for_review");
});

test("a notice never shows the record's reference", async () => {
  const { token } = await notice();
  assert.equal(JSON.stringify(readNotice(token)).includes(REFERENCE), false);
});

test("a notice signed with another key is refused, even with the same key name", async () => {
  const forged = await issueNotice({ privateJwk: forger.privateJwk, issuer: ISSUER, audience: BANK, reference: REFERENCE, now: NOW });
  assert.equal(await refusal(forged.token), "bad_signature");
});

test("a notice from a site that did not report the record is refused before its keys are fetched", async () => {
  const other = await issueNotice({ privateJwk: forger.privateJwk, issuer: "https://helpful-stranger.example", audience: BANK, reference: REFERENCE, now: NOW });
  let fetched = false;
  const code = await refusal(other.token, { keysOf: async () => { fetched = true; return [forger.publicJwk]; } });
  assert.equal(code, "untrusted_issuer");
  assert.equal(fetched, false);
});

test("a notice written for another receiver is refused", async () => {
  const { token } = await notice({ audience: "https://credit.example" });
  assert.equal(await refusal(token), "wrong_audience");
});

test("a notice about another record is refused", async () => {
  const { token } = await notice({ reference: "AOP-SOMEONEELSE" });
  assert.equal(await refusal(token), "wrong_record");
});

test("a changed notice is refused", async () => {
  const { token } = await notice();
  const [header, payload, signature] = token.split(".");
  const claims = JSON.parse(new TextDecoder().decode(fromBase64Url(payload)));
  claims.aud = "https://credit.example";
  const changed = `${header}.${toBase64Url(JSON.stringify(claims))}.${signature}`;
  assert.equal(await refusal(changed, { audience: "https://credit.example" }), "bad_signature");
});

test("an expired notice is refused, and one inside the clock allowance is not", async () => {
  const { token } = await notice({ lifetimeSeconds: 600 });
  assert.equal(await refusal(token, { now: NOW + 661_000 }), "expired");
  assert.equal((await verifyNotice(token, expectations({ now: NOW + 630_000 }))).ok, true);
});

test("a notice dated in the future is refused", async () => {
  const { token } = await notice({ now: NOW + 3_600_000 });
  assert.equal(await refusal(token), "not_yet_valid");
});

test("a notice works once", async () => {
  const { token, claims } = await notice();
  const used = new Set();
  const isUsed = async jti => used.has(jti);
  assert.equal((await verifyNotice(token, expectations({ isUsed }))).ok, true);
  used.add(claims.jti);
  assert.equal(await refusal(token, { isUsed }), "already_used");
});

test("a withdrawn notice is refused", async () => {
  const { token } = await notice();
  assert.equal(await refusal(token, { isRevoked: async () => true }), "revoked");
});

test("a notice with any other finding is refused", async () => {
  const { token } = await notice({ finding: "death_confirmed" });
  assert.equal(await refusal(token), "wrong_finding");
});

test("a notice about another kind of record is refused", async () => {
  const { token } = await notice({ corrects: "address_record" });
  assert.equal(await refusal(token), "wrong_kind");
  assert.equal((await verifyNotice(token, expectations({ corrects: "address_record" }))).ok, true);
});

test("a genuine signature on a notice that asks for more than a review is refused", async () => {
  const { claims } = await notice();
  const header = { alg: "ES256", typ: "correction-notice+jwt", kid: office.privateJwk.kid };
  const signingInput = `${toBase64Url(JSON.stringify(header))}.${toBase64Url(JSON.stringify({ ...claims, effect: "restore_account" }))}`;
  const { kty, crv, x, y, d } = office.privateJwk;
  const key = await crypto.subtle.importKey("jwk", { kty, crv, x, y, d }, { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
  const signature = await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, key, new TextEncoder().encode(signingInput));
  assert.equal(await refusal(`${signingInput}.${toBase64Url(new Uint8Array(signature))}`), "wrong_effect");
});

test("the issuer cannot write a notice that lasts for days", async () => {
  await assert.rejects(notice({ lifetimeSeconds: 86_400 }), /at most/);
});

test("text that is not a notice is refused without an error", async () => {
  for (const junk of ["", "hello", "a.b.c", "e30.e30.e30", null, "{}"]) {
    const code = await refusal(junk);
    assert.ok(["malformed", "wrong_type"].includes(code), `${junk} gave ${code}`);
  }
});

test("a token signed with no algorithm is refused", async () => {
  const { claims } = await notice();
  const unsigned = `${toBase64Url(JSON.stringify({ alg: "none", typ: "correction-notice+jwt", kid: "office-2027" }))}.${toBase64Url(JSON.stringify(claims))}.`;
  assert.equal(await refusal(unsigned), "wrong_algorithm");
});

test("a key the issuer has not published is refused", async () => {
  const { token } = await notice();
  assert.equal(await refusal(token, { keysOf: async () => [] }), "unknown_key");
  assert.equal(await refusal(token, { keysOf: async () => { throw new Error("down"); } }), "unknown_key");
});
