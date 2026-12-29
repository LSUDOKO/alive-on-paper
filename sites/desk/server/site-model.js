// The model the site pays for, so that a visitor can use the assistant without a key.
//
// It speaks the one call the organisers' runtime makes: POST <base>/chat/completions, with
// a streamed answer. It runs unchanged on Cloudflare Pages and on Node 22. What it will
// not do matters more than what it does:
//   - it never reads or passes on a visitor's own key;
//   - it answers only the pages of this project;
//   - it reserves the highest cost of a call before the call, in one atomic step, and
//     refuses when the day's budget cannot cover it. Unused budget is given back after.

export const LLM_PATH = "/api/llm/v1";

const MAX_BODY_BYTES = 160 * 1024;
const MAX_MESSAGES = 80;
const MAX_TOOLS = 48;
const MAX_OUTPUT_TOKENS = 1600;
// English and JSON run at about four characters a token. Three makes the reservation too
// high rather than too low.
const CHARACTERS_PER_TOKEN = 3;

/** What Cloudflare charges, in neurons per million tokens, read on 2026-12-29. */
export const RATES = {
  "@cf/openai/gpt-oss-20b": { input: 18182, output: 27273 },
  "@cf/zai-org/glm-4.7-flash": { input: 5500, output: 36400 },
  "@cf/qwen/qwen3-30b-a3b-fp8": { input: 4625, output: 30475 },
};
export const DEFAULT_MODEL = "@cf/openai/gpt-oss-20b";

export const WORDS = {
  visitor: "You have used today's free allowance for one visitor. The page still works. To keep chatting, add your own key in ⚙ AI model settings.",
  site: "Today's free allowance on this site is used up. The page still works. To keep chatting, add your own key in ⚙ AI model settings.",
  size: "This chat has grown too long for the site's free model. Start a new chat, or add your own key in ⚙ AI model settings.",
  down: "The site's free model did not answer. Try again in a moment, or add your own key in ⚙ AI model settings.",
  off: "This site's free model is not switched on. Add your own key in ⚙ AI model settings. The rest of the page works without one.",
  origin: "This model answers only the pages of Alive on Paper.",
  request: "This request is not one this site's assistant makes.",
};

/** Counts spending in memory, for tests and the local server. */
export class MemoryMeter {
  constructor() {
    this.spent = new Map();
    this.salt = crypto.randomUUID();
  }

  async saltFor() {
    return this.salt;
  }

  async reserve(keys, amount) {
    for (const { key, limit } of keys) {
      if ((this.spent.get(key) || 0) + amount > limit) {
        return key;
      }
    }
    for (const { key } of keys) {
      this.spent.set(key, (this.spent.get(key) || 0) + amount);
    }
    return null;
  }

  async giveBack(keys, amount) {
    for (const { key } of keys) {
      this.spent.set(key, Math.max(0, (this.spent.get(key) || 0) - amount));
    }
  }
}

/** Counts spending in a Cloudflare D1 table: spend(k, day, n), and salts(day, v). */
export class D1Meter {
  static SCHEMA = "CREATE TABLE IF NOT EXISTS spend (k TEXT PRIMARY KEY, day TEXT NOT NULL, n INTEGER NOT NULL); CREATE TABLE IF NOT EXISTS salts (day TEXT PRIMARY KEY, v TEXT NOT NULL)";

  constructor(database) {
    this.database = database;
  }

  /** One random value a day. Yesterday's is deleted, so old visitor marks lead nowhere. */
  async saltFor(day) {
    await this.database.batch([
      this.database.prepare("DELETE FROM salts WHERE day <> ?").bind(day),
      this.database.prepare("DELETE FROM spend WHERE day <> ?").bind(day),
      this.database.prepare("INSERT INTO salts (day, v) VALUES (?, ?) ON CONFLICT(day) DO NOTHING").bind(day, crypto.randomUUID()),
    ]);
    return (await this.database.prepare("SELECT v FROM salts WHERE day = ?").bind(day).first()).v;
  }

  async reserve(keys, amount, day) {
    const taken = [];
    for (const { key, limit } of keys) {
      // The check and the addition are one statement, so two calls cannot both take the last of it.
      const row = amount > limit ? null : await this.database.prepare(
        "INSERT INTO spend (k, day, n) VALUES (?1, ?2, ?3) ON CONFLICT(k) DO UPDATE SET n = n + ?3 WHERE n + ?3 <= ?4 RETURNING n",
      ).bind(key, day, amount, limit).first();
      if (!row) {
        await this.giveBack(taken, amount);
        return key;
      }
      taken.push({ key });
    }
    return null;
  }

  async giveBack(keys, amount) {
    if (keys.length) {
      await this.database.batch(keys.map(({ key }) => this.database.prepare("UPDATE spend SET n = MAX(0, n - ?) WHERE k = ?").bind(amount, key)));
    }
  }
}

const isText = value => typeof value === "string";

/** Keep only the parts of a request this site's runtime sends. Returns null for anything else. */
export function cleanRequest(body) {
  if (!body || typeof body !== "object" || !Array.isArray(body.messages) || !body.messages.length || body.messages.length > MAX_MESSAGES) {
    return null;
  }
  const messages = [];
  for (const message of body.messages) {
    if (!["system", "user", "assistant", "tool"].includes(message?.role) || !(isText(message.content) || message.content == null)) {
      return null;
    }
    const kept = { role: message.role, content: message.content ?? "" };
    if (message.role === "assistant" && Array.isArray(message.tool_calls) && message.tool_calls.length) {
      kept.tool_calls = message.tool_calls.map(call => ({
        id: String(call?.id || ""), type: "function",
        function: { name: String(call?.function?.name || ""), arguments: String(call?.function?.arguments || "{}") },
      }));
    }
    if (message.role === "tool") {
      kept.tool_call_id = String(message.tool_call_id || "");
    }
    messages.push(kept);
  }
  const offered = body.tools ?? [];
  if (!Array.isArray(offered) || offered.length > MAX_TOOLS || !offered.every(tool => tool?.type === "function" && isText(tool.function?.name))) {
    return null;
  }
  // max_tokens and the model are this server's to choose, whatever the caller asked for.
  const clean = { messages, stream: true, max_tokens: MAX_OUTPUT_TOKENS };
  if (offered.length) {
    clean.tools = offered.map(({ function: { name, description, parameters } }) => ({ type: "function", function: { name, description, parameters } }));
    clean.tool_choice = "auto";
  }
  return clean;
}

/** Put one streamed event in the shape the runtime reads. Returns null for one to leave out. */
export function plainChunk(event, model) {
  if (event?.error) {
    throw new Error("The model stopped with an error.");
  }
  const choice = event?.choices?.[0];
  const delta = {};
  if (choice) {
    const from = choice.delta || {};
    // A model's private reasoning is not an answer, so it is not passed on.
    if (from.content) {
      delta.content = from.content;
    }
    if (from.tool_calls?.length) {
      delta.tool_calls = from.tool_calls;
    }
  } else {
    // Workers AI's older form: {response, tool_calls:[{name, arguments}]}.
    if (event?.response) {
      delta.content = String(event.response);
    }
    if (event?.tool_calls?.length) {
      delta.tool_calls = event.tool_calls.map((call, index) => ({
        index, id: call.id || `call_${index}`, type: "function",
        function: call.function || { name: call.name, arguments: isText(call.arguments) ? call.arguments : JSON.stringify(call.arguments || {}) },
      }));
    }
  }
  const finish = choice?.finish_reason || null;
  return Object.keys(delta).length || finish ? { object: "chat.completion.chunk", model, choices: [{ index: 0, delta, finish_reason: finish }] } : null;
}

/** Turn the model's stream into the runtime's, and report how many characters it wrote. */
function relay(upstream, model, finished) {
  const decoder = new TextDecoder();
  const encoder = new TextEncoder();
  const reader = upstream.getReader();
  let rest = "";
  let written = 0;
  let settled = false;
  const settle = async characters => {
    if (!settled) {
      settled = true;
      await finished(characters);
    }
  };
  const lineOut = line => {
    const data = line.startsWith("data:") ? line.slice(5).trim() : "";
    if (!data || data === "[DONE]") {
      return "";
    }
    // Everything the model wrote is paid for, its reasoning too, so count the raw line.
    const event = JSON.parse(data);
    const delta = event.choices?.[0]?.delta || {};
    written += (delta.content || event.response || "").length + (delta.reasoning_content || delta.reasoning || "").length
      + (delta.tool_calls || event.tool_calls ? JSON.stringify(delta.tool_calls || event.tool_calls).length : 0);
    const chunk = plainChunk(event, model);
    return chunk ? `data: ${JSON.stringify(chunk)}\n\n` : "";
  };
  return new ReadableStream({
    async pull(controller) {
      try {
        for (;;) {
          const { value, done } = await reader.read();
          rest += value ? decoder.decode(value, { stream: true }) : "";
          const lines = rest.split("\n");
          rest = done ? "" : lines.pop();
          const out = lines.map(lineOut).join("");
          if (out) {
            controller.enqueue(encoder.encode(out));
          }
          if (done) {
            controller.enqueue(encoder.encode("data: [DONE]\n\n"));
            await settle(written);
            controller.close();
            return;
          }
          if (out) {
            return;
          }
        }
      } catch (error) {
        // Nobody knows what a broken stream cost, so the whole reservation stands.
        await settle(null);
        controller.error(error);
      }
    },
    async cancel(reason) {
      await settle(null);
      await reader.cancel(reason).catch(() => {});
    },
  });
}

export class SiteModel {
  /**
   * :param origins: The page origins that may ask.
   * :param declared: The model names this project's network files declare.
   * :param run: (model, request) => ReadableStream of server-sent events. Null when off.
   * :param meter: Where spending is counted. Null when off: without a count there is no cap.
   * :param later: Keeps the server alive for work after the answer, such as giving back budget.
   */
  constructor({ origins, declared, run, meter, model = DEFAULT_MODEL, dailyBudget = 9000, visitorBudget = 2500, now = () => new Date(), later = () => {} }) {
    Object.assign(this, { origins: new Set(origins), declared: new Set(declared), run, meter, model, dailyBudget, visitorBudget, now, later });
  }

  get on() {
    return Boolean(this.run && this.meter && RATES[this.model]);
  }

  cost(inputTokens, outputTokens) {
    const rate = RATES[this.model];
    return Math.ceil((inputTokens * rate.input + outputTokens * rate.output) / 1e6);
  }

  /** Answer a request under LLM_PATH, or return null for any other path. */
  async handle(request) {
    const { pathname } = new URL(request.url);
    if (pathname !== LLM_PATH && !pathname.startsWith(`${LLM_PATH}/`)) {
      return null;
    }
    const origin = request.headers.get("origin");
    const allowed = this.origins.has(origin);
    const headers = { "cache-control": "no-store", "x-content-type-options": "nosniff", vary: "Origin", ...(allowed ? { "access-control-allow-origin": origin } : {}) };
    const say = (status, words) => new Response(words, { status, headers: { ...headers, "content-type": "text/plain; charset=utf-8" } });
    if (request.method === "OPTIONS") {
      return new Response(null, { status: allowed ? 204 : 403, headers: { ...headers, "access-control-allow-methods": "GET, POST, OPTIONS", "access-control-allow-headers": "Content-Type", "access-control-max-age": "600" } });
    }
    if (pathname === `${LLM_PATH}/models` && request.method === "GET") {
      return Response.json({ object: "list", data: this.on ? [...this.declared].map(id => ({ id, object: "model", owned_by: "alive-on-paper", answered_by: this.model })) : [] }, { headers });
    }
    if (pathname !== `${LLM_PATH}/chat/completions`) {
      return say(404, WORDS.request);
    }
    if (request.method !== "POST") {
      return say(405, WORDS.request);
    }
    if (!allowed) {
      return say(403, WORDS.origin);
    }
    if (!this.on) {
      return say(503, WORDS.off);
    }
    if (Number(request.headers.get("content-length")) > MAX_BODY_BYTES) {
      return say(413, WORDS.size);
    }
    const text = await request.text();
    if (new TextEncoder().encode(text).length > MAX_BODY_BYTES) {
      return say(413, WORDS.size);
    }
    let body = null;
    try {
      body = JSON.parse(text);
    } catch {
      // Answered below, with every other request this site does not make.
    }
    const clean = cleanRequest(body);
    if (!clean || !this.declared.has(body.model)) {
      return say(400, WORDS.request);
    }
    return this.answer(request, clean, headers, say);
  }

  async answer(request, clean, headers, say) {
    const day = this.now().toISOString().slice(0, 10);
    const inputTokens = JSON.stringify([clean.messages, clean.tools || []]).length / CHARACTERS_PER_TOKEN;
    const reserved = this.cost(inputTokens, MAX_OUTPUT_TOKENS);
    let keys;
    try {
      const visitor = await this.visitorMark(request, day);
      keys = [{ key: `visitor:${day}:${visitor}`, limit: this.visitorBudget }, { key: `site:${day}`, limit: this.dailyBudget }];
      const full = await this.meter.reserve(keys, reserved, day);
      if (full) {
        return say(429, full.startsWith("visitor:") ? WORDS.visitor : WORDS.site);
      }
    } catch (error) {
      // If spending cannot be counted, nothing is spent.
      console.error("The spending count failed", error);
      return say(503, WORDS.down);
    }
    let stream;
    try {
      stream = await this.run(this.model, clean);
    } catch (error) {
      console.error("The model call failed", error);
      this.later(this.meter.giveBack(keys, reserved));
      return say(503, WORDS.down);
    }
    const finished = async characters => {
      if (characters !== null) {
        const used = this.cost(inputTokens, Math.min(MAX_OUTPUT_TOKENS, characters / CHARACTERS_PER_TOKEN));
        await this.meter.giveBack(keys, Math.max(0, reserved - used)).catch(error => console.error("Could not give back unused budget", error));
      }
    };
    return new Response(relay(stream, this.model, finished), { status: 200, headers: { ...headers, "content-type": "text/event-stream; charset=utf-8", "x-answered-by": this.model } });
  }

  /** A mark that tells today's visitors apart and cannot be turned back into an address. */
  async visitorMark(request, day) {
    const address = request.headers.get("cf-connecting-ip") || "local";
    // One household's IPv6 addresses share their first half.
    const network = address.includes(":") ? address.split(":").slice(0, 4).join(":") : address;
    const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`${await this.meter.saltFor(day)}|${network}`));
    return Array.from(new Uint8Array(digest).slice(0, 12), byte => byte.toString(16).padStart(2, "0")).join("");
  }
}
