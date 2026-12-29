// Cloudflare Pages entry for the desk: its two endpoints first, then the static site.
// Without the AI binding or the spending table the model answers "not switched on".
import { CONFIG, DECLARED, RULES } from "./_server/config.js";
import { DeskServer } from "./_server/desk.js";
import { D1Meter } from "./_server/site-model.js";

const whole = (value, otherwise) => (Number.isInteger(Number(value)) && Number(value) > 0 ? Number(value) : otherwise);

export default {
  async fetch(request, env, context) {
    const server = new DeskServer({
      config: CONFIG,
      target: "prod",
      rules: RULES,
      declared: DECLARED,
      model: {
        run: env.AI ? (model, body) => env.AI.run(model, body) : null,
        meter: env.DB ? new D1Meter(env.DB) : null,
        ...(env.SITE_MODEL ? { model: env.SITE_MODEL } : {}),
        dailyBudget: whole(env.DAILY_NEURONS, 9000),
        visitorBudget: whole(env.VISITOR_NEURONS, 2500),
        later: work => context.waitUntil(work),
      },
    });
    return await server.handle(request) || env.ASSETS.fetch(request);
  },
};
