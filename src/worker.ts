/**
 * Webflow Cloud (Cloudflare Workers) entry. Answers <mount path>/api/* (src/server/api.ts) and
 * hands every other request to the built single-page app. The kitchens are stored in the app's
 * SQLite database (binding DB, declared in wrangler.json; migrations/ runs on deploy).
 */
import { handleApi } from "./server/api";
import { verifyClerkToken } from "./server/jwt";
import { d1Store, type D1 } from "./server/store";

interface Env {
  ASSETS: { fetch(request: Request): Promise<Response> };
  DB?: D1;
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    if (/\/api\//.test(url.pathname)) {
      try {
        const res = await handleApi(request, {
          store: env.DB ? d1Store(env.DB) : null,
          user: async (req) => verifyClerkToken((req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "") || null),
        });
        if (res) return res;
      } catch (e) {
        return new Response(JSON.stringify({ error: "Serverfel", detail: e instanceof Error ? e.message : String(e) }), {
          status: 500,
          headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
        });
      }
    }
    return env.ASSETS.fetch(request);
  },
};
