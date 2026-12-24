// Cloudflare Pages entry for one sample organisation: the API first, then the static site.
import { D1Store, Institution } from "./_server/core.js";
import { CONFIG, SITE_ID } from "./_server/config.js";

export default {
  async fetch(request, env) {
    const institution = new Institution({
      id: SITE_ID,
      config: CONFIG,
      target: "prod",
      store: new D1Store(env.DB),
      privateJwk: env.NOTICE_SIGNING_KEY ? JSON.parse(env.NOTICE_SIGNING_KEY) : null,
    });
    return await institution.handle(request) || env.ASSETS.fetch(request);
  },
};
