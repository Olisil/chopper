/**
 * Where kitchens are kept: in the person's Nassau account, through the app's own API
 * (src/server/api.ts, SQLite on Webflow Cloud). A kitchen is one document: the room and its variants.
 * Only the unsaved draft is kept in the browser.
 */
import { sessionToken } from "./auth";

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
  /** The company the kitchen belongs to, or null for your own. */
  org?: string | null;
  /** False for a company kitchen you may only view (Basic). */
  canEdit?: boolean;
  where: "cloud";
}
export interface Project extends ProjectMeta {
  doc: ProjectDoc;
  share?: string | null;
}
const q = (org?: string | null) => (org ? `?org=${encodeURIComponent(org)}` : "");

const BASE = import.meta.env.BASE_URL.replace(/\/?$/, "/");

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

let fresh = false;
/** After a change to your companies: the next calls ask Probe again instead of using the server's minute-long memory. */
export const refreshAccess = () => { fresh = true; setTimeout(() => (fresh = false), 15_000); };
async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers: Record<string, string> = { accept: "application/json" };
  if (fresh) headers["x-chopper-fresh"] = "1";
  if (init.body) headers["content-type"] = "application/json";
  const t = await sessionToken();
  if (!t) throw new ApiError(401, "Inte inloggad");
  headers.authorization = `Bearer ${t}`;
  const res = await fetch(`${BASE}api/${path}`, { ...init, headers: { ...headers, ...(init.headers as Record<string, string> | undefined) } });
  const type = res.headers.get("content-type") || "";
  if (!type.includes("application/json")) throw new ApiError(503, "Servern svarar inte");
  const body = await res.json();
  if (!res.ok) throw new ApiError(res.status, body?.error || `Fel ${res.status}`);
  return body as T;
}


/** Your own kitchens, or a company's. */
export async function listProjects(org: string | null = null): Promise<ProjectMeta[]> {
  const r = await api<{ projects: Omit<ProjectMeta, "where">[] }>("projects" + q(org));
  return r.projects.map((p) => ({ ...p, where: "cloud" as const }));
}

export async function loadProject(id: string): Promise<Project> {
  const r = await api<{ id: string; name: string; updated: number; doc: ProjectDoc; share: string | null; org: string | null; canEdit: boolean }>(`projects/${encodeURIComponent(id)}`);
  return { ...r, where: "cloud", shared: !!r.share };
}

/** Saves and returns the id; a kitchen without an id gets a new one. */
export async function saveProject(p: { id: string | null; name: string; doc: ProjectDoc; org?: string | null }): Promise<{ id: string; updated: number }> {
  const body = JSON.stringify({ name: p.name, doc: p.doc, ...(p.id ? {} : { org: p.org ?? null }) });
  if (p.id) {
    const r = await api<{ updated: number }>(`projects/${encodeURIComponent(p.id)}`, { method: "PUT", body });
    return { id: p.id, updated: r.updated };
  }
  const r = await api<{ id: string; updated: number }>("projects", { method: "POST", body });
  return { id: r.id, updated: r.updated };
}

/** Moves a kitchen to a company, or back to your own kitchens (org null). */
export async function moveProject(id: string, org: string | null) {
  await api(`projects/${encodeURIComponent(id)}/move`, { method: "POST", body: JSON.stringify({ org }) });
}
export async function deleteProject(id: string) {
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
  return api(`shared/${encodeURIComponent(token)}`);
}
export const shareUrl = (token: string) => `${location.origin}${BASE}?s=${encodeURIComponent(token)}`;

// ---------- Automatiska säkerhetskopior ----------
export interface VersionMeta {
  id: string;
  name: string;
  saved: number;
  reason: "save" | "restore" | "delete";
  size: number;
}
export async function listVersions(id: string): Promise<VersionMeta[]> {
  return (await api<{ versions: VersionMeta[] }>(`projects/${encodeURIComponent(id)}/versions`)).versions;
}
export async function loadVersion(id: string, vid: string): Promise<{ name: string; doc: ProjectDoc; saved: number }> {
  return api(`projects/${encodeURIComponent(id)}/versions/${encodeURIComponent(vid)}`);
}
export async function restoreVersion(id: string, vid: string): Promise<{ updated: number }> {
  return api(`projects/${encodeURIComponent(id)}/versions/${encodeURIComponent(vid)}/restore`, { method: "POST" });
}
export async function listTrash(org: string | null = null): Promise<{ id: string; project: string; name: string; saved: number }[]> {
  return (await api<{ deleted: { id: string; project: string; name: string; saved: number }[] }>("trash" + q(org))).deleted;
}
export async function restoreTrash(vid: string): Promise<{ id: string }> {
  return api(`trash/${encodeURIComponent(vid)}/restore`, { method: "POST" });
}

/** For admins: when each person last used Chopper (web or Claude) and how many kitchens they have made, by person id. */
export interface Usage { first: number | null; last: number | null; last_web: number | null; last_mcp: number | null; kitchens: number; kitchen_updated: number | null }
export async function getUsage(): Promise<Record<string, Usage>> {
  return (await api<{ users: Record<string, Usage> }>("usage")).users;
}

/** When each variant's picture was made (variant id → time). */
export async function getThumbs(id: string): Promise<Record<string, number>> {
  return (await api<{ thumbs: Record<string, number> }>(`projects/${encodeURIComponent(id)}/thumbs`)).thumbs;
}
/** Stores a small JPEG of a variant (a data: URL). */
export async function putThumb(id: string, variant: string, jpeg: string) {
  await api(`projects/${encodeURIComponent(id)}/thumbs/${encodeURIComponent(variant)}`, { method: "PUT", body: JSON.stringify({ jpeg }) });
}
/** A variant's picture as a blob, or null if none is made yet. */
export async function thumbBlob(id: string, variant: string): Promise<Blob | null> {
  const t = await sessionToken();
  if (!t) return null;
  const r = await fetch(`${BASE}api/projects/${encodeURIComponent(id)}/thumbs/${encodeURIComponent(variant)}`, { headers: { authorization: `Bearer ${t}` } });
  return r.ok && (r.headers.get("content-type") || "").startsWith("image/") ? r.blob() : null;
}
