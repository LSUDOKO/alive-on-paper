// A read-only MCP endpoint, so that any agent can use what this site knows without its page:
// the published rules of real organisations, a letter to send, and a check of a correction
// notice. It is stateless Streamable HTTP: each POST is answered with one JSON object. It
// holds no case, changes no record, and needs no key.
import { REFUSALS, fetchIssuerKeys, readNotice, verifyNotice } from "../../../packages/correction-notice/correction-notice.js";
import { COUNTRIES, letterFor, orderReal, ruleDetail, ruleFacts, ruleSummary } from "../js/rules.js";

export const MCP_PATH = "/api/mcp";
const VERSIONS = ["2025-06-18", "2025-03-26"];
const MAX_BODY_BYTES = 32 * 1024;
const HEADERS = { "access-control-allow-origin": "*", "access-control-allow-methods": "POST, OPTIONS", "access-control-allow-headers": "Content-Type, Accept, Mcp-Protocol-Version, Mcp-Session-Id", "cache-control": "no-store", "x-content-type-options": "nosniff" };
const LIMIT = "Not legal advice. Rules change: open the link before you send anything.";

class ToolRefusal extends Error {}

export class RulesMcp {
  /**
   * :param rules: data/real-rules.json.
   * :param issuer: The one sample office whose notices can be checked here.
   * :param audiences: The sample organisations a notice can be written for, {id: origin}.
   */
  constructor({ rules, issuer, audiences, keysOf = fetchIssuerKeys, now = () => Date.now() }) {
    Object.assign(this, { rules, issuer, audiences, keysOf, now });
    this.ordered = orderReal(rules.organisations);
    this.byId = Object.fromEntries(rules.organisations.map(item => [item.id, item]));
    const organisation = { type: "string", enum: this.ordered.map(item => item.id), description: "The organisation's id, from list_organisations." };
    const readOnly = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false };
    this.tools = [
      {
        name: "list_organisations", title: "Who to write to, and in what order",
        description: "For a living person recorded as dead by mistake: the real organisations this site has read, in the order to correct them, with published figures. Covers the United States, India and the United Kingdom.",
        inputSchema: { type: "object", additionalProperties: false, properties: { country: { type: "string", enum: COUNTRIES.map(({ code }) => code), description: "Only this country." } } },
        annotations: readOnly,
        run: ({ country }) => ({ organisations: ruleSummary(this.ordered, country), figures: ruleFacts(this.rules, country), note: LIMIT }),
      },
      {
        name: "get_rules", title: "What one organisation asks for",
        description: "The steps, papers and contact details one real organisation publishes for correcting a wrong death record, quoted word for word with a link and the date the page was read.",
        inputSchema: { type: "object", additionalProperties: false, required: ["organisation"], properties: { organisation } },
        annotations: readOnly,
        run: ({ organisation: id }) => ({ ...ruleDetail(this.byId[id], this.rules), note: LIMIT }),
      },
      {
        name: "write_letter", title: "A letter to send",
        description: "The text of a letter asking one organisation to correct a wrong death record. It leaves blanks for the person's name and address, so send no personal details.",
        inputSchema: { type: "object", additionalProperties: false, required: ["organisation"], properties: { organisation } },
        annotations: readOnly,
        run: ({ organisation: id }) => ({ letter: letterFor(this.byId[id], { checkedOn: this.rules.checked_on, byId: this.byId }), note: LIMIT }),
      },
      {
        name: "check_correction_notice", title: "Check a signed correction notice",
        description: `Check a correction notice from this project's sample records office: its signature against the office's published keys, who it is for, its age and what it asks for. Shows what a receiver would find. It does not use the notice up, and it cannot tell whether a receiver already used it.`,
        inputSchema: {
          type: "object", additionalProperties: false, required: ["notice", "receiver", "case_reference"],
          properties: {
            notice: { type: "string", maxLength: 4000, description: "The notice, as three parts with dots between them." },
            receiver: { type: "string", enum: Object.keys(this.audiences), description: "The sample organisation it was written for." },
            case_reference: { type: "string", maxLength: 16, description: "The sample case reference, such as AOP-…" },
          },
        },
        annotations: { ...readOnly, openWorldHint: true },
        run: args => this.checkNotice(args),
      },
    ];
  }

  async checkNotice({ notice, receiver, case_reference: reference }) {
    const verdict = await verifyNotice(notice, { audience: this.audiences[receiver], trustedIssuers: [this.issuer], reference, keysOf: this.keysOf, now: this.now() });
    const read = readNotice(notice);
    return {
      valid: verdict.ok,
      ...(verdict.ok ? {} : { code: verdict.code, reason: verdict.reason || REFUSALS[verdict.code] }),
      ...(read ? { claims: { issuer: read.claims.iss, audience: read.claims.aud, finding: read.claims.finding, effect: read.claims.effect, expires: read.claims.exp } } : {}),
      note: "A valid notice only asks the receiver to remove a mark and review the record. Whether it was already used or withdrawn is not checked here.",
    };
  }

  /** Answer a request at MCP_PATH, or return null for any other path. */
  async handle(request) {
    if (new URL(request.url).pathname !== MCP_PATH) {
      return null;
    }
    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: HEADERS });
    }
    if (request.method !== "POST") {
      // No server-sent stream and no session to end: the protocol's answer for that is 405.
      return new Response("This is an MCP endpoint. Send JSON-RPC with POST.", { status: 405, headers: { ...HEADERS, allow: "POST, OPTIONS", "content-type": "text/plain; charset=utf-8" } });
    }
    const send = (status, body) => new Response(body === null ? null : JSON.stringify(body), { status, headers: { ...HEADERS, "content-type": "application/json; charset=utf-8" } });
    const fail = (id, code, message, status = 200) => send(status, { jsonrpc: "2.0", id: id ?? null, error: { code, message } });
    const text = await request.text();
    if (text.length > MAX_BODY_BYTES) {
      return fail(null, -32600, "The request is too large.", 413);
    }
    let call;
    try {
      call = JSON.parse(text);
    } catch {
      return fail(null, -32700, "This is not JSON.", 400);
    }
    if (!call || typeof call !== "object" || Array.isArray(call) || call.jsonrpc !== "2.0" || (call.method !== undefined && typeof call.method !== "string")) {
      return fail(null, -32600, "Send one JSON-RPC 2.0 message.", 400);
    }
    if (call.id === undefined || call.method === undefined) {
      return send(202, null);
    }
    if (call.method === "initialize") {
      const asked = call.params?.protocolVersion;
      return send(200, { jsonrpc: "2.0", id: call.id, result: {
        protocolVersion: VERSIONS.includes(asked) ? asked : VERSIONS[0],
        capabilities: { tools: { listChanged: false } },
        serverInfo: { name: "alive-on-paper", title: "Alive on Paper", version: "1.0.0" },
        instructions: "Helps a living person whom an office recorded as dead. Start with list_organisations, then get_rules for each one in order. Quote the organisations' own words with their links. Never send a person's name, date of birth or identity number to this server: no tool needs one.",
      } });
    }
    if (call.method === "ping") {
      return send(200, { jsonrpc: "2.0", id: call.id, result: {} });
    }
    if (call.method === "tools/list") {
      return send(200, { jsonrpc: "2.0", id: call.id, result: { tools: this.tools.map(({ run, ...tool }) => tool) } });
    }
    if (call.method !== "tools/call") {
      return fail(call.id, -32601, "This server has tools only.");
    }
    const tool = this.tools.find(({ name }) => name === call.params?.name);
    if (!tool) {
      return fail(call.id, -32602, "There is no tool with that name.");
    }
    try {
      const args = call.params.arguments ?? {};
      RulesMcp.checkArguments(tool.inputSchema, args);
      const result = await tool.run(args);
      return send(200, { jsonrpc: "2.0", id: call.id, result: { content: [{ type: "text", text: JSON.stringify(result, null, 2) }], structuredContent: result, isError: false } });
    } catch (error) {
      if (!(error instanceof ToolRefusal)) {
        console.error("MCP tool failed", error);
      }
      return send(200, { jsonrpc: "2.0", id: call.id, result: { content: [{ type: "text", text: error instanceof ToolRefusal ? error.message : "The tool could not answer. Try again." }], isError: true } });
    }
  }

  static checkArguments(schema, args) {
    if (!args || typeof args !== "object" || Array.isArray(args)) {
      throw new ToolRefusal("The arguments must be an object.");
    }
    for (const name of schema.required || []) {
      if (!Object.hasOwn(args, name)) {
        throw new ToolRefusal(`"${name}" is missing.`);
      }
    }
    for (const [name, value] of Object.entries(args)) {
      const rule = Object.hasOwn(schema.properties, name) ? schema.properties[name] : null;
      if (!rule) {
        throw new ToolRefusal(`This tool takes no "${name}".`);
      }
      if (typeof value !== "string" || (rule.enum && !rule.enum.includes(value)) || value.length > (rule.maxLength || 200)) {
        throw new ToolRefusal(rule.enum ? `"${name}" must be one of: ${rule.enum.join(", ")}.` : `"${name}" must be text of at most ${rule.maxLength} characters.`);
      }
    }
  }
}
