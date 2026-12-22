/**
 * Probe is the hub for Nassau's services: it knows who may use Chopper (and Viztus Studio) and runs the
 * people admin. Chopper asks it with the person's sign-in token. On localhost a pretend answer is used.
 */
import { DEV_MODE, sessionToken } from "./auth";

export const PROBE = "https://probe.nassau.se/app";
export type Role = "admin" | "member";
export type OrgRole = "owner" | "pro" | "basic";
export interface Org {
  id: string;
  name: string;
  color: string | null;
  logo: string | null;
  role: OrgRole;
  archived?: boolean;
  members?: number;
}
export interface Services {
  user: { id: string; name: string | null; email: string | null; image: string | null };
  services: { probe: boolean; viztus: boolean; chopper: Role | null };
  /** The companies the person is in (kept in Probe, shared across Nassau's services). */
  orgs?: Org[];
  links: { start: string; probe: string; viztus: string; chopper: string; signIn: string; companies?: string };
}
export interface OrgMember {
  user_id: string;
  role: OrgRole;
  email: string | null;
  name: string | null;
  image_url: string | null;
  created: number;
}
export interface OrgInvite {
  id: string;
  email: string;
  role: "pro" | "basic";
  services: string | null;
  created: number;
}
export interface OrgDetail {
  org: Org & { viztus_company?: string | null };
  role: OrgRole;
  members: OrgMember[];
  invites: OrgInvite[];
  projects: { id: string; name: string }[];
}
export interface Member {
  user_id: string;
  role: Role;
  email: string | null;
  name: string | null;
  image_url: string | null;
  created: number;
  owner?: boolean;
}
export interface Invite {
  id: string;
  email: string;
  role: Role;
  created: number;
}

const DEV: Services = {
  user: { id: "dev", name: "Utvecklare", email: "dev@example.com", image: null },
  services: { probe: true, viztus: true, chopper: "admin" },
  orgs: [
    { id: "devorg", name: "Nassau (test)", color: "#2F3C33", logo: null, role: "owner", members: 2 },
    { id: "basicorg", name: "Granne AB (test)", color: "#6F8090", logo: null, role: "basic", members: 3 },
  ],
  links: { start: `${PROBE}/start`, probe: `${PROBE}/start?go=probe`, viztus: `${PROBE}/start?go=studio`, chopper: "/", signIn: `${PROBE}/sign-in` },
};
let devPeople: { members: Member[]; invites: Invite[] } = {
  members: [{ user_id: "dev", role: "admin", email: "dev@example.com", name: "Utvecklare", image_url: null, created: Date.now(), owner: true }],
  invites: [],
};

async function probe<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = await sessionToken();
  if (!token) throw new Error("Inte inloggad");
  const r = await fetch(`${PROBE}/api/${path}`, {
    ...init,
    headers: { accept: "application/json", authorization: `Bearer ${token}`, ...(init.body ? { "content-type": "application/json" } : {}) },
  });
  const j = await r.json().catch(() => null);
  if (!r.ok) throw new Error((j && j.error) || `Probe svarade ${r.status}`);
  return j as T;
}

export async function fetchServices(): Promise<Services> {
  if (DEV_MODE) return DEV;
  return probe<Services>("services");
}

export async function listPeople(): Promise<{ members: Member[]; invites: Invite[] }> {
  if (DEV_MODE) return devPeople;
  return probe("services/chopper/members");
}
/** mail: "sent", "failed", or "off" when Probe has no mail service. Older Probe versions leave it out. */
export async function invitePerson(email: string, role: Role): Promise<{ granted: boolean; mail?: "sent" | "failed" | "off"; members: Member[]; invites: Invite[] }> {
  if (DEV_MODE) {
    const known = email.startsWith("anna@");
    devPeople = known
      ? { ...devPeople, members: [...devPeople.members.filter((m) => m.email !== email), { user_id: "u2", role, email, name: "Anna", image_url: null, created: Date.now() }] }
      : { ...devPeople, invites: [{ id: "i" + Date.now(), email, role, created: Date.now() }, ...devPeople.invites.filter((i) => i.email !== email)] };
    return { granted: known, mail: "sent", ...devPeople };
  }
  return probe("services/chopper/members", { method: "POST", body: JSON.stringify({ email, role }) });
}
export async function setRole(userId: string, role: Role): Promise<{ members: Member[]; invites: Invite[] }> {
  if (DEV_MODE) {
    devPeople = { ...devPeople, members: devPeople.members.map((m) => (m.user_id === userId ? { ...m, role } : m)) };
    return devPeople;
  }
  return probe("services/chopper/members", { method: "PATCH", body: JSON.stringify({ user_id: userId, role }) });
}
export async function removePerson(userId: string): Promise<{ members: Member[]; invites: Invite[] }> {
  if (DEV_MODE) {
    devPeople = { ...devPeople, members: devPeople.members.filter((m) => m.user_id !== userId) };
    return devPeople;
  }
  return probe(`services/chopper/members?user=${encodeURIComponent(userId)}`, { method: "DELETE" });
}
export async function withdrawInvite(id: string): Promise<{ members: Member[]; invites: Invite[] }> {
  if (DEV_MODE) {
    devPeople = { ...devPeople, invites: devPeople.invites.filter((i) => i.id !== id) };
    return devPeople;
  }
  return probe(`services/chopper/members?invite=${encodeURIComponent(id)}`, { method: "DELETE" });
}

// ---------- Företag (i Probe, delas mellan Nassaus tjänster) ----------
const devOrgs: Record<string, OrgDetail> = {};
const devDetail = (id: string): OrgDetail => {
  const o = (DEV.orgs ?? []).find((x) => x.id === id) ?? { id, name: id, color: null, logo: null, role: "owner" as const };
  return (devOrgs[id] ??= {
    org: o, role: o.role, projects: [], invites: [],
    members: [{ user_id: "dev", role: o.role, email: "dev@example.com", name: "Utvecklare", image_url: null, created: Date.now() },
      ...(id === "devorg" ? [{ user_id: "u2", role: "basic" as const, email: "anna@example.com", name: "Anna", image_url: null, created: Date.now() }] : [])],
  });
};
export async function listOrgs(): Promise<Org[]> {
  if (DEV_MODE) return DEV.orgs ?? [];
  return (await probe<{ orgs: Org[] }>("orgs")).orgs;
}
export async function createOrg(name: string, color?: string): Promise<{ id: string; orgs: Org[] }> {
  if (DEV_MODE) {
    const id = "o" + Date.now();
    DEV.orgs = [...(DEV.orgs ?? []), { id, name, color: color ?? null, logo: null, role: "owner", members: 1 }];
    return { id, orgs: DEV.orgs };
  }
  return probe("orgs", { method: "POST", body: JSON.stringify({ name, color }) });
}
export async function orgDetail(id: string): Promise<OrgDetail> {
  if (DEV_MODE) return devDetail(id);
  return probe(`orgs/${encodeURIComponent(id)}`);
}
export async function updateOrg(id: string, patch: { name?: string; color?: string; logo?: string }): Promise<OrgDetail> {
  if (DEV_MODE) { const d = devDetail(id); Object.assign(d.org, patch); return d; }
  return probe(`orgs/${encodeURIComponent(id)}`, { method: "PATCH", body: JSON.stringify(patch) });
}
export async function inviteToOrg(id: string, email: string, role: "pro" | "basic", chopper: boolean): Promise<OrgDetail & { granted?: boolean }> {
  if (DEV_MODE) { const d = devDetail(id); d.invites = [{ id: "i" + Date.now(), email, role, services: chopper ? '["chopper"]' : "[]", created: Date.now() }, ...d.invites]; return { ...d, granted: false }; }
  return probe(`orgs/${encodeURIComponent(id)}/members`, { method: "POST", body: JSON.stringify({ email, role, services: chopper ? ["chopper"] : [] }) });
}
export async function setOrgRole(id: string, userId: string, role: OrgRole): Promise<OrgDetail> {
  if (DEV_MODE) { const d = devDetail(id); d.members = d.members.map((m) => (m.user_id === userId ? { ...m, role } : role === "owner" && m.role === "owner" ? { ...m, role: "pro" } : m)); return d; }
  return probe(`orgs/${encodeURIComponent(id)}/members`, { method: "PATCH", body: JSON.stringify({ user_id: userId, role }) });
}
export async function removeFromOrg(id: string, userId: string): Promise<OrgDetail & { left?: boolean }> {
  if (DEV_MODE) { const d = devDetail(id); d.members = d.members.filter((m) => m.user_id !== userId); return { ...d, left: userId === "dev" }; }
  return probe(`orgs/${encodeURIComponent(id)}/members?user=${encodeURIComponent(userId)}`, { method: "DELETE" });
}
export async function withdrawOrgInvite(id: string, inviteId: string): Promise<OrgDetail> {
  if (DEV_MODE) { const d = devDetail(id); d.invites = d.invites.filter((i) => i.id !== inviteId); return d; }
  return probe(`orgs/${encodeURIComponent(id)}/members?invite=${encodeURIComponent(inviteId)}`, { method: "DELETE" });
}

// ---------- Nycklar för AI-agenter (Choppers MCP-koppling) ----------
export interface AgentKey { id: string; name: string; prefix: string; created: number; last_used: number | null }
const devKeys: AgentKey[] = [];
export async function listAgentKeys(): Promise<AgentKey[]> {
  if (DEV_MODE) return devKeys;
  return (await probe<{ keys: AgentKey[] }>("services/chopper/keys")).keys;
}
export async function createAgentKey(name: string): Promise<{ key: string; keys: AgentKey[] }> {
  if (DEV_MODE) {
    const key = "ck_" + Array.from(crypto.getRandomValues(new Uint8Array(40)), (b) => "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789"[b % 62]).join("");
    devKeys.unshift({ id: "k" + Date.now(), name, prefix: key.slice(0, 7), created: Date.now(), last_used: null });
    return { key, keys: devKeys };
  }
  return probe("services/chopper/keys", { method: "POST", body: JSON.stringify({ name }) });
}
export async function removeAgentKey(id: string): Promise<AgentKey[]> {
  if (DEV_MODE) { const i = devKeys.findIndex((k) => k.id === id); if (i >= 0) devKeys.splice(i, 1); return devKeys; }
  return (await probe<{ keys: AgentKey[] }>(`services/chopper/keys?id=${encodeURIComponent(id)}`, { method: "DELETE" })).keys;
}
