import assert from "node:assert/strict";
import { test } from "node:test";
import { measure } from "../scripts/measure.mjs";

test("the measurement repeats exactly for one seed and never counts more records than it has", async () => {
  const first = await measure({ cases: 3, seed: 7 });
  assert.deepEqual(await measure({ cases: 3, seed: 7 }), first);
  assert.deepEqual(first.arms.map(arm => arm.id), ["source", "letters", "retry", "alive"]);
  for (const arm of first.arms) {
    assert.ok(arm.wrongLeft >= 0 && arm.wrongLeft <= first.records, `${arm.id}: ${arm.wrongLeft} of ${first.records}`);
  }
});
