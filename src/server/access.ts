/**
 * Who may use Chopper is decided in Probe (probe.nassau.se), the hub for Nassau's services and their
 * people admin. The worker asks Probe with the person's own sign-in token and keeps the answer for a minute.
 */
export const PROBE_API = "https://probe.nassau.se/app/api";
type Role = "admin" | "member";
const cache = new Map<string, { at: number; role: Role | null }>();

export async function chopperRole(token: string, userId: string, fetcher: typeof fetch = fetch, now = Date.now()): Promise<Role | null> {
  const hit = cache.get(userId);
  if (hit && now - hit.at < 60_000) return hit.role;
  const r = await fetcher(`${PROBE_API}/services`, { headers: { accept: "application/json", authorization: `Bearer ${token}` } });
  if (r.status === 401) return null;
  if (!r.ok) throw new Error(`Probe answered ${r.status}`);
  const j = (await r.json()) as { user?: { id?: string }; services?: { chopper?: Role | null } };
  const role = j.user?.id === userId && (j.services?.chopper === "admin" || j.services?.chopper === "member") ? j.services.chopper : null;
  cache.set(userId, { at: now, role });
  if (cache.size > 2000) cache.clear();
  return role;
}
