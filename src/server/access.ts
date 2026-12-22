/**
 * Who may use Chopper is decided in Probe (probe.nassau.se), the hub for Nassau's services and their
 * people admin. The worker asks Probe with the person's own sign-in token and keeps the answer for a minute.
 */
export const PROBE_API = "https://probe.nassau.se/app/api";
type Role = "admin" | "member";
type OrgRole = "owner" | "pro" | "basic";
export type Orgs = Record<string, { name: string; role: OrgRole }>;
const cache = new Map<string, { at: number; role: Role | null; orgs: Orgs }>();

/** The person's role in Chopper and the companies they are in (with their role there). */
export async function chopperAccess(token: string, userId: string, fetcher: typeof fetch = fetch, now = Date.now(), fresh = false): Promise<{ role: Role | null; orgs: Orgs }> {
  const hit = cache.get(userId);
  // fresh: the person just changed their companies (made one, left one), so ask Probe again (at most every 5 s).
  if (hit && now - hit.at < (fresh ? 5_000 : 60_000)) return { role: hit.role, orgs: hit.orgs };
  const r = await fetcher(`${PROBE_API}/services`, { headers: { accept: "application/json", authorization: `Bearer ${token}` } });
  if (r.status === 401) return { role: null, orgs: {} };
  if (!r.ok) throw new Error(`Probe answered ${r.status}`);
  const j = (await r.json()) as { user?: { id?: string }; services?: { chopper?: Role | null }; orgs?: { id: string; name: string; role: OrgRole; archived?: boolean }[] };
  const mine = j.user?.id === userId;
  const role = mine && (j.services?.chopper === "admin" || j.services?.chopper === "member") ? j.services.chopper : null;
  const orgs: Orgs = {};
  if (mine) for (const o of j.orgs ?? []) if (o && typeof o.id === "string" && ["owner", "pro", "basic"].includes(o.role)) orgs[o.id] = { name: String(o.name || ""), role: o.role };
  cache.set(userId, { at: now, role, orgs });
  if (cache.size > 2000) cache.clear();
  return { role, orgs };
}
export const chopperRole = async (token: string, userId: string, fetcher: typeof fetch = fetch, now = Date.now()) => (await chopperAccess(token, userId, fetcher, now)).role;

// ---------- Agent keys (MCP) ----------
// A key (ck_…) is made in Chopper and kept in Probe. Probe answers api/services for it as for the person who
// made it, so the key gets the same access as that person, and stops working when they lose it.
const keyCache = new Map<string, { at: number; who: { id: string; role: Role | null; orgs: Orgs } | null }>();
export async function keyAccess(key: string, fetcher: typeof fetch = fetch, now = Date.now()): Promise<{ id: string; role: Role | null; orgs: Orgs } | null> {
  if (!/^ck_[A-Za-z0-9]{32,64}$/.test(key)) return null;
  const hit = keyCache.get(key);
  if (hit && now - hit.at < 60_000) return hit.who;
  const r = await fetcher(`${PROBE_API}/services`, { headers: { authorization: `Bearer ${key}`, accept: "application/json" } });
  let who: { id: string; role: Role | null; orgs: Orgs } | null = null;
  if (r.ok) {
    const j = (await r.json()) as { user?: { id?: string }; key?: string; services?: { chopper?: Role | null }; orgs?: { id: string; name: string; role: OrgRole }[] };
    if (j.key === "chopper" && j.user?.id) {
      const orgs: Orgs = {};
      for (const o of j.orgs ?? []) if (o && typeof o.id === "string" && ["owner", "pro", "basic"].includes(o.role)) orgs[o.id] = { name: String(o.name || ""), role: o.role };
      who = { id: j.user.id, role: j.services?.chopper === "admin" || j.services?.chopper === "member" ? j.services.chopper : null, orgs };
    }
  } else if (r.status !== 401) throw new Error(`Probe answered ${r.status}`);
  keyCache.set(key, { at: now, who });
  if (keyCache.size > 500) keyCache.clear();
  return who;
}
