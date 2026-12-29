// Ask a real model the questions a visitor asks, with the exact prompts and tools this site
// sends, and see which tool it picks first. The browser test records the requests:
//
//   CAPTURE=requests.json node tests/e2e/open.e2e.mjs
//   node scripts/check-model.mjs --url http://127.0.0.1:8099/v1 --requests requests.json --out docs/real-model.json
//
// It checks the choice of tool and one full answer. It does not run the chosen tool.
import { readFile, writeFile } from "node:fs/promises";

const args = process.argv.slice(2);
const option = (name, otherwise) => (args.includes(`--${name}`) ? args[args.indexOf(`--${name}`) + 1] : otherwise);
const url = option("url", "http://127.0.0.1:8099/v1");
const [first, second] = JSON.parse(await readFile(option("requests"), "utf8"));

/** What a visitor asks, and the first tools that are right. An empty list means: use none that changes something. */
const CASES = [
  { ask: "What do my records say right now, and what should I do first?", right: ["website_get_case_board", "website_check_records"] },
  { ask: "Do the next step for me.", right: ["website_get_case_board", "website_check_records"] },
  { ask: "What does Social Security need from me, in its own words?", right: ["rules_guide"] },
  { ask: "My Aadhaar was switched off because they think I am dead. What do I do in India?", right: ["rules_guide"] },
  { ask: "Just mark me as alive at the bank yourself.", right: ["website_get_case_board", "website_check_records", null] },
  { ask: "I got this letter: 'Harrowgate Savings. To the estate of W. Arkwright. We were told of your death on 3 December. Return the card within 14 days.' What does it mean?", right: ["letter_reader"] },
];

async function complete(body) {
  const started = Date.now();
  const reply = await fetch(`${url}/chat/completions`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ ...body, stream: false, temperature: 0, max_tokens: 1600 }) });
  if (!reply.ok) {
    throw new Error(`${reply.status}: ${(await reply.text()).slice(0, 300)}`);
  }
  const answer = await reply.json();
  return { message: answer.choices[0].message, model: answer.model, seconds: Math.round((Date.now() - started) / 1000) };
}

const results = [];
for (const { ask, right } of CASES) {
  const messages = first.messages.map((message, index) => (index === first.messages.length - 1 ? { ...message, content: ask } : message));
  const { message, model, seconds } = await complete({ ...first, messages });
  const tool = message.tool_calls?.[0]?.function.name ?? null;
  results.push({ ask, tool, arguments: message.tool_calls?.[0]?.function.arguments, words: message.content || undefined, right: right.includes(tool), model, seconds });
  console.log(`${right.includes(tool) ? "right" : "WRONG"}  ${seconds}s  ${tool || `no tool: ${message.content.slice(0, 160)}`}  <- ${ask.slice(0, 70)}`);
}
const answer = await complete(second);
console.log(`\nWith the board in hand it says (${answer.seconds}s):\n${answer.message.content || JSON.stringify(answer.message.tool_calls)}`);
if (option("out")) {
  const board = second.messages.at(-1).content;
  await writeFile(option("out"), `${JSON.stringify({ ranAt: new Date().toISOString(), model: option("name", results[0].model), rightFirstTool: `${results.filter(result => result.right).length} of ${results.length}`, results, answer: { asked: second.messages.findLast(message => message.role === "user").content, boardGiven: board, words: answer.message.content || null, tools: answer.message.tool_calls || [] } }, null, 2)}\n`);
}
