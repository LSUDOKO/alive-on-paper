// The desk's own small server: the model the site pays for, and the read-only MCP endpoint.
// It holds no case and no notice. The visitor's case stays in the visitor's browser.
import { RulesMcp } from "./mcp.js";
import { SiteModel } from "./site-model.js";

export class DeskServer {
  /**
   * :param config: sites.config.json.
   * :param target: "local" or "prod", which picks each site's origin.
   * :param rules: data/real-rules.json.
   * :param declared: The model names the published networks declare.
   * :param model: SiteModel's own options: run, meter, model, budgets, later.
   */
  constructor({ config, target, rules, declared, model = {} }) {
    const sites = Object.entries(config.sites);
    this.model = new SiteModel({ origins: sites.map(([, site]) => new URL(site[target]).origin), declared, run: null, meter: null, ...model });
    this.mcp = new RulesMcp({
      rules,
      issuer: new URL(config.sites.records[target]).origin,
      audiences: Object.fromEntries(sites.filter(([, site]) => site.kind === "holder").map(([id, site]) => [id, new URL(site[target]).origin])),
    });
  }

  async handle(request) {
    return await this.model.handle(request) || await this.mcp.handle(request);
  }
}
