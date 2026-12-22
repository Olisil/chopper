/**
 * Webflow Cloud (Cloudflare Workers) entry. Answers <mount path>/api/* (src/server/api.ts) and
 * hands every other request to the built single-page app. The kitchens are stored in the app's
 * SQLite database (binding DB, declared in wrangler.json; migrations/ runs on deploy). Who may use
 * Chopper is asked from Probe (src/server/access.ts).
 */
import { handleApi } from "./server/api";
import { verifyClerkToken } from "./server/jwt";
import { chopperAccess, keyAccess } from "./server/access";
import { serveMcp } from "./server/mcp";
import { d1Store, type D1 } from "./server/store";

interface Env {
  ASSETS: { fetch(request: Request): Promise<Response> };
  DB?: D1;
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    // MCP for AI agents: <mount>/api/mcp, with the key in the Authorization header or as the last part
    const mcp = url.pathname.match(/^(.*)\/api\/mcp(?:\/(ck_[A-Za-z0-9]+))?\/?$/);
    if (mcp) {
      return serveMcp(request, { store: env.DB ? d1Store(env.DB) : null, who: (k) => keyAccess(k), base: `${url.origin}${mcp[1]}` }, mcp[2]);
    }
    if (/\/api\//.test(url.pathname)) {
      try {
        const res = await handleApi(request, {
          store: env.DB ? d1Store(env.DB) : null,
          user: async (req) => {
            const token = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "") || null;
            const id = await verifyClerkToken(token);
            if (!id || !token) return null;
            return { id, ...(await chopperAccess(token, id, fetch, Date.now(), req.headers.has("x-chopper-fresh"))) };
          },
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
