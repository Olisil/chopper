// Chopper's MCP server (Streamable HTTP, stateless JSON): an AI agent designs kitchens as the person who
// made the agent key. The key goes in "Authorization: Bearer ck_…", or as the last part of the address
// (…/api/mcp/ck_…) for apps that only take an address, such as Claude's custom connectors.
import { TOOLS, ToolError, type Ctx } from "./kitchen-tools";
import type { Store } from "./store";
import { noteUse, type Who } from "./api";

const VERSIONS = ["2025-11-25", "2025-06-18", "2025-03-26", "2024-11-05"];
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, content-type, mcp-protocol-version, mcp-session-id, accept", "Access-Control-Allow-Methods": "POST, OPTIONS", "Access-Control-Max-Age": "86400" };
const json = (o: unknown, status = 200, extra: Record<string, string> = {}) =>
  new Response(JSON.stringify(o), { status, headers: { "content-type": "application/json", "cache-control": "no-store", ...CORS, ...extra } });
const rpcError = (id: unknown, code: number, message: string) => ({ jsonrpc: "2.0", id: id ?? null, error: { code, message } });

const INSTRUCTIONS = `Chopper is Nassau's kitchen planner (www.nassau.se/chopper). This connection reads and designs kitchens as the person who made the key: their own kitchens and their companies' kitchens (Basic members may only read).
How to work: list_kitchens, then get_kitchen to see the walls (A, B, C… seen from inside the room, with windows and doors) and what stands where. Use get_catalog for keys and sizes, add_items to place cabinets along a wall (wall + from_left in cm; cabinets on the same wall continue to the right), update_items and remove_items by item number, set_style for fronts, colours, worktop and floor, and manage_variants to compare layouts. A sink cabinet (front sink) needs a sink item placed on it (kind sink, on = its item number), and a hob (kind hob) goes on a base cabinet or island the same way; Chopper's work triangle needs fridge, sink and hob. Every change is saved at once with a backup, and the answer includes Chopper's checks: fix collisions and tight clearances before you finish. Base cabinets are 60 cm deep and 90 cm high with worktop; wall cabinets sit from 140 cm; leave at least 100–120 cm between runs and islands. Lights (kind light, get_catalog kind light) go in the ceiling by themselves: place them with x and y; pendants also take z0 (their lower edge), and every light takes dim (0–100 %) and, if adjustable, tilt and aim. Taps (kind tap) go on the sink's cabinet like a sink. To show the rest of the floor (other rooms, their windows and openings) for the 3D view and the light study, read get_kitchen with include_surroundings and draw it with update_room surroundings. Share the open_in_chopper link so the person can see the result; an open Chopper window shows changes when it is reloaded or regains focus. Talk to the person in their language (usually Swedish).`;

export interface McpDeps {
  store: Store | null;
  who(key: string): Promise<Who | null>;
  base: string;
  now?: () => number;
}

async function answer(c: Ctx | null, m: any, whyNot: string): Promise<object | null> {
  if (!m || typeof m !== "object" || m.jsonrpc !== "2.0" || typeof m.method !== "string") return rpcError(m?.id, -32600, "Invalid request.");
  if (m.id === undefined || m.id === null) return null;
  const ok = (result: unknown) => ({ jsonrpc: "2.0", id: m.id, result });
  switch (m.method) {
    case "initialize": {
      const asked = m.params?.protocolVersion;
      return ok({ protocolVersion: VERSIONS.includes(asked) ? asked : VERSIONS[0], capabilities: { tools: { listChanged: false } }, serverInfo: { name: "chopper", title: "Chopper", version: "1.0.0" }, instructions: INSTRUCTIONS });
    }
    case "ping": return ok({});
    case "tools/list":
      return ok({ tools: TOOLS.map((t) => ({ name: t.name, title: t.title, description: t.description, inputSchema: t.inputSchema, annotations: { title: t.title, readOnlyHint: !t.write, destructiveHint: t.name === "remove_items" || t.name === "manage_variants", idempotentHint: !t.write, openWorldHint: false } })) });
    case "tools/call": {
      const tool = TOOLS.find((t) => t.name === m.params?.name);
      if (!tool) return rpcError(m.id, -32602, `Unknown tool: ${String(m.params?.name).slice(0, 80)}`);
      const fail = (text: string) => ok({ content: [{ type: "text", text }], isError: true });
      if (!c) return fail(whyNot);
      try {
        const out = await tool.run(c, m.params?.arguments ?? {});
        return ok({ content: [{ type: "text", text: JSON.stringify(out) }], structuredContent: out, isError: false });
      } catch (e) {
        if (e instanceof ToolError) return fail(e.message);
        console.error("mcp tool failed", tool.name, e);
        return fail("Chopper couldn't do that just now.");
      }
    }
    case "resources/list": return ok({ resources: [] });
    case "prompts/list": return ok({ prompts: [] });
    default: return rpcError(m.id, -32601, `Method not found: ${m.method.slice(0, 80)}`);
  }
}

export async function serveMcp(request: Request, deps: McpDeps, pathKey?: string): Promise<Response> {
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });
  if (request.method !== "POST") return json(rpcError(null, -32000, "Chopper's MCP endpoint answers POST requests only."), 405, { Allow: "POST, OPTIONS" });
  const key = pathKey || /^Bearer\s+(\S+)$/i.exec(request.headers.get("authorization") || "")?.[1] || "";
  if (!deps.store) return json(rpcError(null, -32002, "Chopper's storage isn't connected."), 503);
  let who: Who | null = null;
  try { who = key ? await deps.who(key) : null; } catch { return json(rpcError(null, -32002, "Chopper couldn't check the key just now."), 503); }
  if (!who) return json(rpcError(null, -32001, "Unknown or removed key. Make a new one in Chopper: kitchen menu → Koppla till Claude."), 401, { "WWW-Authenticate": 'Bearer realm="Chopper"' });
  if (who.role) await noteUse(deps.store, who.id, (deps.now ?? Date.now)(), "mcp");
  const ctx: Ctx | null = who.role ? { store: deps.store, who, base: deps.base, now: deps.now ?? Date.now } : null;
  const whyNot = "The person behind this key no longer has access to Chopper.";
  let body: unknown;
  try { body = await request.json(); } catch { return json(rpcError(null, -32700, "Parse error.")); }
  if (Array.isArray(body)) {
    const out = (await Promise.all(body.map((m) => answer(ctx, m, whyNot)))).filter(Boolean);
    return out.length ? json(out) : new Response(null, { status: 202, headers: CORS });
  }
  const out = await answer(ctx, body, whyNot);
  return out ? json(out) : new Response(null, { status: 202, headers: CORS });
}
