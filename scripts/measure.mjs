// Compare three ways of working on the same sample cases and count the records that are
// still wrong after a month. Writes docs/measured.json, which the main page shows.
//
//   npm run measure
import { writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { CONFIG, HOLDERS, caseReference, follow, makeWorld } from "../tests/world.mjs";

const CASES = 30;
const SEED = 20270111;
const MONTH_SECONDS = 31 * 24 * 60 * 60;
const FILE_SECONDS = Math.max(...HOLDERS.map(id => CONFIG.sites[id].fileSeconds || 0));
// Between letters the person waits until any one office could have finished its review.
const LETTER_GAP_SECONDS = Math.max(...HOLDERS.map(id => CONFIG.sites[id].reviewSeconds)) + 1;

class Arms {
  static async source(world, reference) {
    await world.visit(reference);
  }

  static async letters(world, reference, order) {
    await world.visit(reference);
    const notices = {};
    for (const id of order) {
      notices[id] = (await world.notice(reference, id)).notice;
    }
    for (const id of order) {
      await world.call(id, "POST", "/api/notice/present", { case: reference, notice: notices[id], identity: world.identity(id), declaration: true });
      await tick(world, reference, LETTER_GAP_SECONDS);
    }
  }

  /** The same person, but stubborn: every refusal gets one more attempt with a fresh notice. */
  static async retry(world, reference, order) {
    await world.visit(reference);
    const present = async id => {
      const notice = (await world.notice(reference, id)).notice;
      const answer = await world.call(id, "POST", "/api/notice/present", { case: reference, notice, identity: world.identity(id), declaration: true });
      await tick(world, reference, LETTER_GAP_SECONDS);
      return answer.body.ok !== false;
    };
    const refused = [];
    for (const id of order) {
      if (!await present(id)) {
        refused.push(id);
      }
    }
    for (const id of refused) {
      await present(id);
    }
  }

  static async alive(world, reference) {
    await follow(world, reference);
    await passMonth(world, reference);
    await follow(world, reference);
  }
}

const ARMS = [
  { id: "source", name: "Correct the source only", how: "The records office corrects its register, and nobody else is told." },
  { id: "letters", name: "Generic advice and letters", how: "Each organisation gets its notice once, in any order, and nobody checks again." },
  { id: "retry", name: "Letters, and try again when refused", how: "The same, but every refusal gets one more attempt. Nobody checks again a month later." },
  { id: "alive", name: "Alive on Paper", how: "The site works out the order, waits for each review and checks again after a month." },
];

/**
 * Run every case once in each arm, each in a fresh world.
 *
 * @param {{cases: number, seed: number}} options
 * @returns {Promise<object>} The comparison. The same options always give the same result.
 */
export async function measure({ cases, seed }) {
  const random = mulberry32(seed);
  const orders = Array.from({ length: cases }, () => shuffle(HOLDERS, random));
  const arms = [];
  for (const { id, name, how } of ARMS) {
    const arm = { id, name, how, wrongLeft: 0, relapses: 0, refusals: 0 };
    for (const order of orders) {
      const world = await makeWorld();
      const reference = caseReference();
      const call = world.call;
      world.call = async (...args) => {
        const answer = await call(...args);
        arm.refusals += answer.body.ok === false ? 1 : 0;
        return answer;
      };
      await Arms[id](world, reference, order);
      await passMonth(world, reference);
      for (const record of await readAll(world, reference)) {
        arm.wrongLeft += record.living ? 0 : 1;
        arm.relapses += record.relapses;
      }
    }
    arms.push(arm);
  }
  return {
    records: cases * (HOLDERS.length + 1),
    cases,
    seed,
    arms,
    note: NOTE,
  };
}

async function readAll(world, reference) {
  const records = [];
  for (const id of Object.keys(world.sites)) {
    records.push((await world.call(id, "GET", `/api/record?case=${reference}`)).body);
  }
  return records;
}

/**
 * Let time pass second by second. An organisation takes in a monthly file only when its
 * record is read, so one jump would let a late correction hide a file that came before it.
 */
async function tick(world, reference, seconds) {
  for (let second = 0; second < seconds; second += 1) {
    world.wait(1);
    for (const id of HOLDERS.filter(name => CONFIG.sites[name].relearnsFrom)) {
      await world.status(id, reference);
    }
  }
}

async function passMonth(world, reference) {
  await tick(world, reference, FILE_SECONDS + 1);
  world.wait(MONTH_SECONDS);
}

function mulberry32(seed) {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let value = Math.imul(state ^ (state >>> 15), 1 | state);
    value = (value + Math.imul(value ^ (value >>> 7), 61 | value)) ^ value;
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffle(items, random) {
  const out = [...items];
  for (let index = out.length - 1; index > 0; index -= 1) {
    const other = Math.floor(random() * (index + 1));
    [out[index], out[other]] = [out[other], out[index]];
  }
  return out;
}

const NOTE = "This is a simulation on five made-up sample organisations with their sample rules, not data about real offices. It only tests whether working in the right order and checking again leaves fewer wrong records.";
const SPREAD_SEEDS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];

/** Run the whole comparison again with other random orders, to show how far each row moves. */
async function spread(cases) {
  const seen = {};
  for (const seed of SPREAD_SEEDS) {
    for (const arm of (await measure({ cases, seed })).arms) {
      (seen[arm.id] ||= []).push(arm.wrongLeft);
    }
  }
  return Object.fromEntries(Object.entries(seen).map(([id, values]) => [id, { least: Math.min(...values), most: Math.max(...values) }]));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const result = { ...await measure({ cases: CASES, seed: SEED }), generatedOn: new Date().toISOString().slice(0, 10) };
  result.spread = { seeds: SPREAD_SEEDS, wrongLeft: await spread(CASES) };
  const range = id => `${result.spread.wrongLeft[id].least} to ${result.spread.wrongLeft[id].most}`;
  result.note = `${NOTE} The two letter rows depend on a random order per case: over ${SPREAD_SEEDS.length} other random draws they ranged from ${range("letters")} and from ${range("retry")}, and Alive on Paper left ${result.spread.wrongLeft.alive.most === 0 ? "none wrong every time" : `from ${range("alive")}`}.`;
  await writeFile(new URL("../docs/measured.json", import.meta.url), `${JSON.stringify(result, null, 2)}\n`);
  console.log(`Wrong records left after a month, out of ${result.records}:`);
  console.table(result.arms.map(({ name, wrongLeft, relapses, refusals }) => ({ name, wrongLeft, relapses, refusals })));
}
