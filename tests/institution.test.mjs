import assert from "node:assert/strict";
import { test } from "node:test";
import { CONFIG, HOLDERS, caseReference, makeWorld } from "./world.mjs";

test("every organisation starts by recording the person as dead", async () => {
  const world = await makeWorld();
  const reference = caseReference();
  assert.equal(await world.status("records", reference), "deceased_in_error");
  for (const id of HOLDERS) {
    const { body } = await world.call(id, "GET", `/api/record?case=${reference}`);
    assert.equal(body.status, "deceased");
    assert.equal(body.living, false);
    assert.equal(body.sample, true);
    assert.equal(body.learnedFrom.name, CONFIG.sites[CONFIG.sites[id].learnedFrom].name);
  }
});

test("each record names who reported the death, and the chain ends at the records office", async () => {
  const world = await makeWorld();
  const reference = caseReference();
  for (const start of HOLDERS) {
    let id = start;
    const seen = [];
    while (id) {
      assert.equal(seen.includes(id), false, "the chain loops");
      seen.push(id);
      id = (await world.call(id, "GET", `/api/record?case=${reference}`)).body.learnedFrom?.id;
    }
    assert.equal(seen.at(-1), "records");
  }
});

test("the records office issues no notice before the visit in person", async () => {
  const world = await makeWorld();
  const reference = caseReference();
  const { status, body } = await world.call("records", "POST", "/api/notice/issue", { case: reference, audience: "bank", identity: world.identity("records") });
  assert.equal(status, 409);
  assert.match(body.reason, /visit in person/);
});

test("the visit needs an original document and the right details", async () => {
  const world = await makeWorld();
  const reference = caseReference();
  const copy = await world.call("records", "POST", "/api/desk/visit", { case: reference, document: "photocopy", identity: world.identity("records") });
  assert.equal(copy.body.field, "document");
  const wrong = await world.call("records", "POST", "/api/desk/visit", { case: reference, document: "passport", identity: { dateOfBirth: "1960-01-01", memberRef: "CR-1955-0314" } });
  assert.equal(wrong.body.field, "dateOfBirth");
  assert.equal(await world.status("records", reference), "deceased_in_error");
  const right = await world.visit(reference);
  assert.equal(right.body.status, "corrected");
  assert.equal(right.body.canIssueNotice, true);
});

test("a notice starts a review, and only the end of the review restores anything", async () => {
  const world = await makeWorld();
  const reference = caseReference();
  await world.visit(reference);
  const accepted = await world.present("bank", reference);
  assert.equal(accepted.status, 200);
  assert.equal(accepted.body.status, "under_review");
  assert.match(accepted.body.reference, /^HS-/);
  const during = await world.call("bank", "GET", `/api/record?case=${reference}`);
  assert.equal(during.body.living, false, "accepted is not alive");
  world.wait(CONFIG.sites.bank.reviewSeconds + 1);
  const after = await world.call("bank", "GET", `/api/record?case=${reference}`);
  assert.equal(after.body.status, "alive");
  assert.equal(after.body.living, true);
});

test("a holder runs its own identity check even with a genuine notice", async () => {
  const world = await makeWorld();
  const reference = caseReference();
  await world.visit(reference);
  const issued = await world.notice(reference, "bank");
  const refused = await world.call("bank", "POST", "/api/notice/present", { case: reference, notice: issued.notice, identity: { dateOfBirth: "1955-03-14", memberRef: "0000" } });
  assert.equal(refused.status, 400);
  assert.equal(refused.body.field, "memberRef");
  assert.equal(await world.status("bank", reference), "deceased");
  const second = await world.call("bank", "POST", "/api/notice/present", { case: reference, notice: issued.notice, identity: world.identity("bank") });
  assert.equal(second.body.status, "under_review", "a failed identity check does not use up the notice");
});

test("a notice works once, for one organisation and one record", async () => {
  const world = await makeWorld();
  const reference = caseReference();
  const other = caseReference();
  await world.visit(reference);
  await world.visit(other);
  const forBank = await world.notice(reference, "bank");
  const atHealth = await world.call("health", "POST", "/api/notice/present", { case: reference, notice: forBank.notice, identity: world.identity("health"), declaration: true });
  assert.equal(atHealth.status, 422);
  assert.match(atHealth.body.reason, /different organisation/);
  const otherRecord = await world.call("bank", "POST", "/api/notice/present", { case: other, notice: forBank.notice, identity: world.identity("bank") });
  assert.match(otherRecord.body.reason, /different record/);
  assert.equal((await world.call("bank", "POST", "/api/notice/present", { case: reference, notice: forBank.notice, identity: world.identity("bank") })).body.status, "under_review");
  await world.call("bank", "POST", "/api/sim/reset", { case: reference });
  const replay = await world.call("bank", "POST", "/api/notice/present", { case: reference, notice: forBank.notice, identity: world.identity("bank") });
  assert.equal(replay.status, 422);
  assert.match(replay.body.reason, /already used/);
});

test("a withdrawn notice and an expired notice are refused", async () => {
  const world = await makeWorld();
  const reference = caseReference();
  await world.visit(reference);
  const withdrawn = await world.notice(reference, "bank");
  assert.equal((await world.call("records", "POST", "/api/notice/revoke", { case: reference, notice: withdrawn.notice })).body.ok, true);
  const refused = await world.call("bank", "POST", "/api/notice/present", { case: reference, notice: withdrawn.notice, identity: world.identity("bank") });
  assert.match(refused.body.reason, /withdrawn/);
  const old = await world.notice(reference, "bank");
  world.wait(16 * 60 + 5);
  const expired = await world.call("bank", "POST", "/api/notice/present", { case: reference, notice: old.notice, identity: world.identity("bank") });
  assert.match(expired.body.reason, /expired/);
});

test("nobody can revive a person whose death a physician certified", async () => {
  const world = await makeWorld();
  const reference = caseReference("-D");
  assert.equal(await world.status("records", reference), "deceased_confirmed");
  const visit = await world.visit(reference);
  assert.equal(visit.status, 409);
  const issue = await world.call("records", "POST", "/api/notice/issue", { case: reference, audience: "bank", identity: world.identity("records") });
  assert.equal(issue.status, 409);
  assert.match(issue.body.reason, /physician/);
  assert.equal(await world.status("bank", reference), "deceased");
});

test("the health plan wants the signed declaration as well", async () => {
  const world = await makeWorld();
  const reference = caseReference();
  await world.visit(reference);
  const without = await world.present("health", reference, { declaration: false });
  assert.equal(without.body.field, "declaration");
  assert.equal((await world.present("health", reference)).body.status, "under_review");
});

test("the pension fund refuses until the bank account is open again", async () => {
  const world = await makeWorld();
  const reference = caseReference();
  await world.visit(reference);
  const early = await world.present("pension", reference);
  assert.equal(early.status, 409);
  assert.equal(early.body.field, "order");
  await world.present("bank", reference);
  world.wait(CONFIG.sites.bank.reviewSeconds + 1);
  assert.equal((await world.present("pension", reference)).body.status, "under_review");
});

test("the credit bureau puts the marker back when the bank still reports the death", async () => {
  const world = await makeWorld();
  const reference = caseReference();
  await world.visit(reference);
  await world.present("credit", reference);
  world.wait(CONFIG.sites.credit.reviewSeconds + 1);
  assert.equal(await world.status("credit", reference), "alive", "it looks fixed");
  world.wait(CONFIG.sites.credit.fileSeconds);
  const relapsed = await world.call("credit", "GET", `/api/record?case=${reference}`);
  assert.equal(relapsed.body.status, "deceased", "the bank's next file undoes it");
  assert.equal(relapsed.body.relapses, 1);
  assert.match(relapsed.body.history.at(-1).text, /Harrowgate Savings still reports/);
});

test("the credit bureau does not call someone dead because the bank could not be reached", async () => {
  const world = await makeWorld();
  const reference = caseReference();
  await world.visit(reference);
  await world.present("bank", reference);
  world.wait(CONFIG.sites.bank.reviewSeconds + 1);
  await world.present("credit", reference);
  world.wait(CONFIG.sites.credit.fileSeconds + CONFIG.sites.credit.reviewSeconds + 5);
  const reach = world.sites.credit.fetcher;
  world.sites.credit.fetcher = async () => {
    throw new Error("network down");
  };
  const during = await world.call("credit", "GET", `/api/record?case=${reference}`);
  assert.equal(during.body.status, "alive", "no answer from the bank is not a death");
  assert.equal(during.body.relapses, 0);
  world.sites.credit.fetcher = reach;
  const after = await world.call("credit", "GET", `/api/record?case=${reference}`);
  assert.equal(after.body.status, "alive");
  assert.ok(after.body.history.some(entry => entry.event === "file_clean"), "the file is read once the bank answers");
});

test("the credit bureau stays corrected when the bank was corrected first", async () => {
  const world = await makeWorld();
  const reference = caseReference();
  await world.visit(reference);
  await world.present("bank", reference);
  world.wait(CONFIG.sites.bank.reviewSeconds + 1);
  await world.present("credit", reference);
  world.wait(CONFIG.sites.credit.fileSeconds + CONFIG.sites.credit.reviewSeconds + 5);
  const record = await world.call("credit", "GET", `/api/record?case=${reference}`);
  assert.equal(record.body.status, "alive");
  assert.equal(record.body.relapses, 0);
});

test("the sample clock moves one case forward and leaves the others alone", async () => {
  const world = await makeWorld();
  const reference = caseReference();
  const other = caseReference();
  await world.visit(reference);
  await world.visit(other);
  await world.present("bank", reference);
  await world.present("bank", other);
  const moved = await world.call("bank", "POST", "/api/sim/advance", { case: reference, seconds: 3600 });
  assert.equal(moved.body.status, "alive");
  assert.equal(await world.status("bank", other), "under_review");
  assert.equal((await world.call("bank", "POST", "/api/sim/advance", { case: reference, seconds: 1e9 })).status, 400);
});

test("the server refuses anything that is not a sandbox case", async () => {
  const world = await makeWorld();
  for (const bad of ["", "AOP-123", "'; DROP TABLE kv;--", "AOP-ABCDEFGHJK-X", "../../etc/passwd"]) {
    assert.equal((await world.call("bank", "GET", `/api/record?case=${encodeURIComponent(bad)}`)).status, 400);
  }
  const huge = await world.sites.bank.handle(new Request("http://localhost:8092/api/notice/present", { method: "POST", body: "x".repeat(9000) }));
  assert.equal(huge.status, 413);
});

test("each organisation publishes what it needs in a form a program can read", async () => {
  const world = await makeWorld();
  const rules = (await world.call("pension", "GET", "/api/rules")).body;
  assert.deepEqual(rules.requires.map(item => item.code), ["notice:records", "alive:bank"]);
  assert.equal(rules.sample, true);
  assert.deepEqual(rules.acceptsNoticesFrom, ["Calderbrook Vital Records Office"]);
  const keys = await (await world.sites.records.handle(new Request("http://localhost:8091/.well-known/correction-notice-keys.json"))).json();
  assert.equal(keys.keys.length, 1);
  assert.equal(keys.keys[0].d, undefined, "the private half is never published");
});

test("a page on another site cannot post a change, and the organisation's own page can", async () => {
  const world = await makeWorld();
  const reference = caseReference();
  const records = world.sites.records;
  const post = origin => records.handle(new Request(`${records.origin}/api/desk/visit`, {
    method: "POST",
    headers: { "content-type": "text/plain", origin },
    body: JSON.stringify({ case: reference, document: "passport", identity: world.identity("records") }),
  }));
  const foreign = await post("https://helpful-stranger.example");
  assert.equal(foreign.status, 403);
  assert.equal(await world.status("records", reference), "deceased_in_error");
  assert.equal((await post(records.origin)).status, 200);
  assert.equal(await world.status("records", reference), "corrected");
});

test("two requests with the same notice at the same moment: only one is accepted", async () => {
  const world = await makeWorld();
  const reference = caseReference();
  await world.visit(reference);
  const { notice } = await world.notice(reference, "bank");
  const body = { case: reference, notice, identity: world.identity("bank") };
  // A slow "was it used?" read lets all three requests pass that check before any of them writes.
  const store = world.sites.bank.store;
  const read = store.get.bind(store);
  store.get = async key => {
    const value = await read(key);
    await new Promise(resolve => setTimeout(resolve, key.startsWith("jti:") ? 20 : 0));
    return value;
  };
  const answers = await Promise.all([1, 2, 3].map(() => world.call("bank", "POST", "/api/notice/present", body)));
  const fresh = answers.filter(answer => answer.body.ok && !answer.body.already);
  assert.equal(fresh.length, 1, JSON.stringify(answers.map(answer => answer.body)));
});

test("a holder refuses a notice when the records office cannot be reached to vouch for it", async () => {
  const world = await makeWorld();
  const reference = caseReference();
  await world.visit(reference);
  const { notice } = await world.notice(reference, "bank");
  const reach = world.sites.bank.fetcher;
  world.sites.bank.fetcher = async (input, init) => {
    if (String(input).includes("/api/notice/status")) {
      throw new Error("network down");
    }
    return reach(input, init);
  };
  const answer = await world.call("bank", "POST", "/api/notice/present", { case: reference, notice, identity: world.identity("bank") });
  assert.equal(answer.status, 422);
});
