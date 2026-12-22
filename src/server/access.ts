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
