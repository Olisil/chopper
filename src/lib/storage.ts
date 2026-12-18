/**
 * Where kitchens are kept. Signed in: in the Nassau account, through the app's own API
 * (src/server/api.ts, SQLite on Webflow Cloud). Not signed in: in this browser (localStorage).
 * A kitchen is one document: the room and its variants.
 */
import { currentUser, sessionToken } from "./auth";

export interface ProjectDoc {
  v: 1;
  room: unknown;
  variants: unknown[];
}
export interface ProjectMeta {
  id: string;
  name: string;
  updated: number;
  shared?: boolean;
  where: "cloud" | "local";
}
export interface Project extends ProjectMeta {
  doc: ProjectDoc;
  share?: string | null;
}

const BASE = import.meta.env.BASE_URL.replace(/\/?$/, "/");
const LOCAL = "chopper.projects";

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

async function api<T>(path: string, init: RequestInit = {}, auth = true): Promise<T> {
  const headers: Record<string, string> = { accept: "application/json" };
  if (init.body) headers["content-type"] = "application/json";
  if (auth) {
    const t = await sessionToken();
    if (!t) throw new ApiError(401, "Inte inloggad");
    headers.authorization = `Bearer ${t}`;
  }
  const res = await fetch(`${BASE}api/${path}`, { ...init, headers: { ...headers, ...(init.headers as Record<string, string> | undefined) } });
  const type = res.headers.get("content-type") || "";
  if (!type.includes("application/json")) throw new ApiError(503, "Servern svarar inte");
  const body = await res.json();
  if (!res.ok) throw new ApiError(res.status, body?.error || `Fel ${res.status}`);
  return body as T;
}

const readLocal = (): Record<string, { name: string; doc: ProjectDoc; updated: number }> => {
  try {
    return JSON.parse(localStorage.getItem(LOCAL) || "{}");
  } catch {
    return {};
  }
};
const writeLocal = (all: ReturnType<typeof readLocal>) => {
  localStorage.setItem(LOCAL, JSON.stringify(all));
};

export const signedIn = () => !!currentUser();

export async function listProjects(): Promise<{ cloud: ProjectMeta[] | null; local: ProjectMeta[]; cloudError?: string }> {
  const local = Object.entries(readLocal())
    .map(([id, p]) => ({ id, name: p.name, updated: p.updated, where: "local" as const }))
    .sort((a, b) => b.updated - a.updated);
  if (!signedIn()) return { cloud: null, local };
  try {
    const r = await api<{ projects: Omit<ProjectMeta, "where">[] }>("projects");
    return { cloud: r.projects.map((p) => ({ ...p, where: "cloud" as const })), local };
  } catch (e) {
    return { cloud: null, local, cloudError: (e as Error).message };
  }
}

export async function loadProject(id: string, where: "cloud" | "local"): Promise<Project> {
  if (where === "local") {
    const p = readLocal()[id];
    if (!p) throw new Error("Hittades inte");
    return { id, name: p.name, updated: p.updated, doc: p.doc, where };
  }
  const r = await api<{ id: string; name: string; updated: number; doc: ProjectDoc; share: string | null }>(`projects/${encodeURIComponent(id)}`);
  return { ...r, where, shared: !!r.share };
}

/** Saves and returns the id. A project without an id (or moving to the account) gets a new one. */
export async function saveProject(p: { id: string | null; name: string; doc: ProjectDoc; where: "cloud" | "local" | null }): Promise<{ id: string; where: "cloud" | "local"; updated: number }> {
  const where = p.where ?? (signedIn() ? "cloud" : "local");
  if (where === "local") {
    const all = readLocal();
    const id = p.id && p.where === "local" ? p.id : "l" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    const updated = Date.now();
    all[id] = { name: p.name, doc: p.doc, updated };
    writeLocal(all);
    return { id, where, updated };
  }
  const body = JSON.stringify({ name: p.name, doc: p.doc });
  if (p.id && p.where === "cloud") {
    const r = await api<{ updated: number }>(`projects/${encodeURIComponent(p.id)}`, { method: "PUT", body });
    return { id: p.id, where, updated: r.updated };
  }
  const r = await api<{ id: string; updated: number }>("projects", { method: "POST", body });
  return { id: r.id, where, updated: r.updated };
}

export async function deleteProject(id: string, where: "cloud" | "local") {
  if (where === "local") {
    const all = readLocal();
    delete all[id];
    writeLocal(all);
    return;
  }
  await api(`projects/${encodeURIComponent(id)}`, { method: "DELETE" });
}

export async function shareProject(id: string): Promise<string> {
  const r = await api<{ token: string }>(`projects/${encodeURIComponent(id)}/share`, { method: "POST" });
  return r.token;
}
export async function unshareProject(id: string) {
  await api(`projects/${encodeURIComponent(id)}/share`, { method: "DELETE" });
}
export async function loadShared(token: string): Promise<{ name: string; doc: ProjectDoc; updated: number }> {
  return api(`shared/${encodeURIComponent(token)}`, {}, false);
}
export const shareUrl = (token: string) => `${location.origin}${BASE}?s=${encodeURIComponent(token)}`;
