/**
 * Probe is the hub for Nassau's services: it knows who may use Chopper (and Viztus Studio) and runs the
 * people admin. Chopper asks it with the person's sign-in token. On localhost a pretend answer is used.
 */
import { DEV_MODE, sessionToken } from "./auth";

export const PROBE = "https://probe.nassau.se/app";
export type Role = "admin" | "member";
export interface Services {
  user: { id: string; name: string | null; email: string | null; image: string | null };
  services: { probe: boolean; viztus: boolean; chopper: Role | null };
  links: { start: string; probe: string; viztus: string; chopper: string; signIn: string };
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
export async function invitePerson(email: string, role: Role): Promise<{ granted: boolean; members: Member[]; invites: Invite[] }> {
  if (DEV_MODE) {
    devPeople = { ...devPeople, invites: [{ id: "i" + Date.now(), email, role, created: Date.now() }, ...devPeople.invites] };
    return { granted: false, ...devPeople };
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
