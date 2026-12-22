/** `npm run dev`: the API on an in-memory store, everyone signed in as "dev". MCP takes any ck_… key as dev. */
import { handleApi, type Who } from "./api";
import { serveMcp } from "./mcp";
import { memoryStore } from "./store";

const store = memoryStore();
const dev: Who = { id: "dev", role: "admin", orgs: { devorg: { name: "Nassau (test)", role: "owner" }, basicorg: { name: "Granne AB (test)", role: "basic" } } };
export async function devHandle(request: Request): Promise<Response> {
  const url = new URL(request.url);
  const mcp = url.pathname.match(/^(.*)\/api\/mcp(?:\/(ck_[A-Za-z0-9]+))?\/?$/);
  if (mcp) return serveMcp(request, { store, who: async (k) => (/^ck_[A-Za-z0-9]{32,64}$/.test(k) ? dev : null), base: `${url.origin}${mcp[1]}` }, mcp[2]);
  return (await handleApi(request, { store, user: async () => dev })) ?? new Response("Not found", { status: 404 });
}
