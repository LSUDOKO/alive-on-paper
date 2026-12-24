import assert from "node:assert/strict";
import { test } from "node:test";
import { orderOf, planCase } from "../sites/desk/js/planner.js";
import { CONFIG, HOLDERS, caseReference, makeWorld } from "./world.mjs";

/** Read the rules and records the way the desk does, and plan from them alone. */
export async function snapshot(world, reference, notices = {}) {
  const sites = {};
  const records = {};
  for (const id of Object.keys(world.sites)) {
    sites[id] = { name: CONFIG.sites[id].name, kind: CONFIG.sites[id].kind, rules: (await world.call(id, "GET", "/api/rules")).body };
    records[id] = (await world.call(id, "GET", `/api/record?case=${reference}`)).body;
  }
  return planCase({ sites, records, notices, now: world.now });
}

/** Do what the plan says until it is finished, and report every step taken. */
export async function follow(world, reference, { maxSteps = 40 } = {}) {
  const notices = {};
  const taken = [];
  for (let step = 0; step < maxSteps; step += 1) {
    const plan = await snapshot(world, reference, notices);
    taken.push(`${plan.next.action}:${plan.next.sites.join("+")}`);
    if (plan.next.action === "watch" || plan.next.action === "stop") {
      return { plan, taken, notices };
    }
    if (plan.next.action === "visit") {
      await world.visit(reference);
    } else if (plan.next.action === "notices") {
      for (const id of plan.next.sites) {
        const issued = await world.notice(reference, id);
        notices[id] = { token: issued.notice, expiresAt: issued.expiresAt };
      }
    } else if (plan.next.action === "present") {
      const id = plan.next.sites[0];
      const result = await world.call(id, "POST", "/api/notice/present", { case: reference, notice: notices[id].token, identity: world.identity(id), declaration: true });
      assert.equal(result.body.ok, true, `${id} refused: ${result.body.reason}`);
      delete notices[id];
    } else if (plan.next.action === "wait") {
      world.wait(5);
    }
  }
  throw new Error(`The plan did not finish: ${taken.join(" ")}`);
}

test("the order puts each proof before the step that needs it", async () => {
  const world = await makeWorld();
  const sites = {};
  for (const id of Object.keys(world.sites)) {
    sites[id] = { name: id, kind: CONFIG.sites[id].kind, rules: (await world.call(id, "GET", "/api/rules")).body };
  }
  const order = orderOf(sites);
  assert.equal(order[0], "records");
  assert.ok(order.indexOf("bank") < order.indexOf("pension"), "the pension pays into the bank account");
  assert.ok(order.indexOf("bank") < order.indexOf("credit"), "the bank's file would undo the bureau's change");
  assert.deepEqual([...order].sort(), Object.keys(sites).sort());
});

test("the first step is always the office that made the error", async () => {
  const world = await makeWorld();
  const plan = await snapshot(world, caseReference());
  assert.equal(plan.next.action, "visit");
  assert.deepEqual(plan.next.sites, ["records"]);
  assert.equal(plan.living, 0);
  for (const id of HOLDERS) {
    assert.equal(plan.steps.find(step => step.site === id).state, "blocked");
  }
});

test("following the plan corrects all five records with no relapse", async () => {
  const world = await makeWorld();
  const reference = caseReference();
  const { plan, taken } = await follow(world, reference);
  assert.equal(plan.complete, true, taken.join(" "));
  assert.equal(plan.living, 5);
  world.wait(40 * 24 * 60 * 60);
  const later = await snapshot(world, reference);
  assert.equal(later.complete, true, "still alive everywhere after the monthly files");
  for (const id of HOLDERS) {
    assert.equal((await world.call(id, "GET", `/api/record?case=${reference}`)).body.relapses, 0);
  }
  assert.ok(taken.indexOf("present:bank") < taken.indexOf("present:credit"));
  assert.ok(taken.indexOf("present:bank") < taken.indexOf("present:pension"));
});

test("the plan warns before the bureau is corrected ahead of the bank", async () => {
  const world = await makeWorld();
  const reference = caseReference();
  await world.visit(reference);
  const plan = await snapshot(world, reference);
  const credit = plan.steps.find(step => step.site === "credit");
  assert.equal(credit.state, "blocked");
  assert.match(credit.warning, /Harrowgate Savings still reports the death/);
});

test("a relapse is seen on the next check and the plan starts that record again", async () => {
  const world = await makeWorld();
  const reference = caseReference();
  await world.visit(reference);
  await world.present("credit", reference);
  world.wait(CONFIG.sites.credit.reviewSeconds + 1);
  assert.equal((await snapshot(world, reference)).steps.find(step => step.site === "credit").state, "done");
  world.wait(CONFIG.sites.credit.fileSeconds);
  const after = await snapshot(world, reference);
  const credit = after.steps.find(step => step.site === "credit");
  assert.notEqual(credit.state, "done");
  assert.equal(after.complete, false);
  const { plan } = await follow(world, reference);
  assert.equal(plan.complete, true);
});

test("an expired notice is not counted as a notice in hand", async () => {
  const world = await makeWorld();
  const reference = caseReference();
  await world.visit(reference);
  const issued = await world.notice(reference, "bank");
  const fresh = await snapshot(world, reference, { bank: { expiresAt: issued.expiresAt } });
  assert.equal(fresh.next.action, "present");
  world.wait(16 * 60);
  const stale = await snapshot(world, reference, { bank: { expiresAt: issued.expiresAt } });
  assert.equal(stale.next.action, "notices");
  assert.ok(stale.next.sites.includes("bank"));
});

test("the plan stops when the death was certified by a physician", async () => {
  const world = await makeWorld();
  const { plan, taken } = await follow(world, caseReference("-D"));
  assert.equal(plan.next.action, "stop");
  assert.deepEqual(taken, ["stop:records"]);
});

test("nothing is planned from a record that was not read", async () => {
  const world = await makeWorld();
  const sites = { bank: { name: "Bank", kind: "holder", rules: {} } };
  const plan = planCase({ sites, records: {}, now: world.now });
  assert.equal(plan.next.action, "check");
  assert.equal(plan.complete, false);
});
