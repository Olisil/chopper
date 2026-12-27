/**
 * Chopper's API, served by src/worker.ts under <mount path>/api/.
 *
 *   GET    api/health                 { ok, db }
 *   GET    api/projects               the signed-in user's kitchens (no documents)
 *   POST   api/projects               { name, doc }  -> { id, updated }
 *   GET    api/projects/:id           { id, name, doc, updated, share }
 *   PUT    api/projects/:id           { name, doc }  -> { updated }
 *   DELETE api/projects/:id
 *   POST   api/projects/:id/share     -> { token }  (the same token again if already shared)
 *   DELETE api/projects/:id/share     the link stops working
 *   GET    api/shared/:token          { name, doc, updated }  (anyone with access to Chopper and the link)
 *   GET    api/projects/:id/versions                 automatic backups, newest first
 *   GET    api/projects/:id/versions/:vid            { name, doc, saved }
 *   POST   api/projects/:id/versions/:vid/restore    the kitchen goes back to the backup -> { updated }
 *   GET    api/trash                                  deleted kitchens that can be brought back
 *   POST   api/trash/:vid/restore                     -> { id }
 *
 * Backups are made automatically: the state before each save that changes the kitchen, before a
 * restore, and when a kitchen is deleted. The newest KEEP_VERSIONS of each kitchen are kept.
 *
 * Company kitchens: GET projects?org=<id>, POST projects with { org }, GET trash?org=<id>, and
 *   POST   api/projects/:id/move   { org: "<id>" | null }   to a company, or to your own kitchens
 * A company's owner and Pro members edit its kitchens; Basic members only view them (canEdit: false).
 *
 * Everything but health needs `Authorization: Bearer <Clerk session token>` from someone with access to
 * Chopper (Probe decides who has it, and which companies they are in). A person's own kitchens are only
 * read or changed by them; a company's by its people, as their role allows. Writes need a bearer token, which a cross-site form
 * can't send, so no separate CSRF check is needed.
 */
import type { Row, Scope, Store } from "./store";

export const MAX_DOC = 1_000_000; // bytes of JSON per kitchen
export const MAX_PROJECTS = 200; // per user
export const KEEP_VERSIONS = 60; // automatic backups per kitchen

const H = { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" };
const send = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: H });
const fail = (status: number, error: string) => send(status, { error });

// Notes each person's use at most every five minutes per worker, so reading the people list costs little.
const touched = new Map<string, number>();
export async function noteUse(store: Store, user: string, now: number, via: "web" | "mcp") {
  const k = `${via}:${user}`;
  if (now - (touched.get(k) ?? 0) < 5 * 60_000) return;
  touched.set(k, now);
  if (touched.size > 5000) touched.clear();
  await store.touch(user, now, via).catch(() => null);
}

const rid = (n = 16) => {
  const b = new Uint8Array(n);
  crypto.getRandomValues(b);
  return Array.from(b, (x) => "abcdefghijklmnopqrstuvwxyz0123456789"[x % 36]).join("");
};

export type OrgRole = "owner" | "pro" | "basic";
export interface Who {
  id: string;
  role: "admin" | "member" | null;
  /** Companies the person is in, by id, with their role there (from Probe). */
  orgs?: Record<string, { name: string; role: OrgRole }>;
}
export interface Deps {
  store: Store | null;
  /** The signed-in person, their role in Chopper (null role: signed in but no access) and their companies, or null. */
  user(request: Request): Promise<Who | null>;
  now?: () => number;
}

async function readBody(request: Request): Promise<{ name: string; doc: string; org: string | null } | string> {
  const text = await request.text();
  if (text.length > MAX_DOC + 2000) return "Köket är för stort för att sparas";
  let o: { name?: unknown; doc?: unknown; org?: unknown };
  try {
    o = JSON.parse(text);
  } catch {
    return "Ogiltig JSON";
  }
  const name = typeof o.name === "string" ? o.name.trim().slice(0, 120) : "";
  if (!name) return "Namn saknas";
  const d = o.doc as { v?: unknown; room?: unknown; variants?: unknown } | undefined;
  if (!d || typeof d !== "object" || !d.room || !Array.isArray(d.variants)) return "Köket saknar rum eller varianter";
  const doc = JSON.stringify(d);
  if (doc.length > MAX_DOC) return "Köket är för stort för att sparas";
  return { name, doc, org: typeof o.org === "string" && o.org ? o.org : null };
}

/** Largest variant picture, as base64 (about 90 kB of JPEG). */
const MAX_THUMB = 120_000;

export async function handleApi(request: Request, deps: Deps): Promise<Response | null> {
  const url = new URL(request.url);
  const m = url.pathname.match(/\/api\/(.+?)\/?$/);
  if (!m) return null;
  const parts = m[1].split("/").map(decodeURIComponent);
  const method = request.method;
  const now = deps.now ?? Date.now;

  if (parts[0] === "health" && method === "GET") return send(200, { ok: true, db: !!deps.store });
  if (!deps.store) return fail(503, "Lagringen är inte ansluten");
  const store = deps.store;

  const who = await deps.user(request);
  if (!who) return fail(401, "Logga in för att använda Chopper");
  if (!who.role) return fail(403, "Du har inte tillgång till Chopper");
  const user = who.id;
  const orgs = who.orgs ?? {};
  const roleIn = (org: string | null) => (org ? orgs[org]?.role ?? null : null);
  const canRead = (r: Row) => (r.org ? !!roleIn(r.org) : r.owner === user);
  const canWrite = (r: Row) => (r.org ? roleIn(r.org) === "owner" || roleIn(r.org) === "pro" : r.owner === user);
  const scopeOf = (org: string | null): Scope => ({ owner: user, org });
  const orgParam = url.searchParams.get("org") || null;
  await noteUse(store, user, now(), "web");

  // For the people admin: when each person last used Chopper, and how many kitchens they have made.
  if (parts[0] === "usage" && parts.length === 1 && method === "GET") {
    if (who.role !== "admin") return fail(403, "Bara administratörer ser hur Chopper används");
    return send(200, { users: await store.usage() });
  }

  if (parts[0] === "shared" && parts.length === 2 && method === "GET") {
    const r = await store.byShare(parts[1]);
    if (!r) return fail(404, "Länken fungerar inte längre");
    return send(200, { name: r.name, doc: JSON.parse(r.doc), updated: r.updated });
  }

  const backup = async (r: Row, reason: "save" | "restore" | "delete") => {
    await store.addVersion({ id: rid(16), project: r.id, owner: user, org: r.org, name: r.name, doc: r.doc, saved: reason === "delete" ? now() : r.updated, reason });
    await store.prune(r.id, KEEP_VERSIONS);
  };

  if (parts[0] === "trash") {
    if (orgParam && !roleIn(orgParam)) return fail(404, "Företaget finns inte");
    if (parts.length === 1 && method === "GET") {
      const list = await store.trash(scopeOf(orgParam));
      return send(200, { deleted: list.map((v) => ({ id: v.id, project: v.project, name: v.name, saved: v.saved })) });
    }
    if (parts.length === 3 && parts[2] === "restore" && method === "POST") {
      const v = await store.version(parts[1]);
      const ok = v && v.reason === "delete" && (v.org ? ["owner", "pro"].includes(roleIn(v.org) ?? "") : v.owner === user);
      if (!v || !ok) return fail(404, "Det borttagna köket finns inte");
      if ((await store.count(scopeOf(v.org))) >= MAX_PROJECTS) return fail(409, `Högst ${MAX_PROJECTS} kök`);
      const t = now();
      const id = (await store.get(v.project)) ? rid(14) : v.project;
      await store.insert({ id, owner: user, org: v.org, name: v.name, doc: v.doc, share: null, created: t, updated: t });
      return send(200, { id });
    }
    return fail(404, "Okänd adress");
  }

  if (parts[0] !== "projects") return fail(404, "Okänd adress");

  if (parts.length === 1) {
    if (method === "GET") {
      if (orgParam && !roleIn(orgParam)) return fail(404, "Företaget finns inte");
      const list = await store.list(scopeOf(orgParam));
      const edit = orgParam ? ["owner", "pro"].includes(roleIn(orgParam) ?? "") : true;
      return send(200, { projects: list.map((r) => ({ id: r.id, name: r.name, updated: r.updated, shared: !!r.share, org: r.org, canEdit: edit })) });
    }
    if (method === "POST") {
      const b = await readBody(request);
      if (typeof b === "string") return fail(400, b);
      if (b.org && !["owner", "pro"].includes(roleIn(b.org) ?? "")) return fail(403, "Du kan bara titta på företagets kök");
      if ((await store.count(scopeOf(b.org))) >= MAX_PROJECTS) return fail(409, `Högst ${MAX_PROJECTS} kök`);
      const t = now();
      const id = rid(14);
      await store.insert({ id, owner: user, org: b.org, name: b.name, doc: b.doc, share: null, created: t, updated: t });
      return send(201, { id, updated: t });
    }
    return fail(405, "Metoden stöds inte");
  }

  const row = await store.get(parts[1]);
  if (!row || !canRead(row)) return fail(404, "Köket finns inte");
  const readOnly = () => fail(403, "Du kan bara titta på det här köket");

  if (parts.length === 2) {
    if (method === "GET") return send(200, { id: row.id, name: row.name, doc: JSON.parse(row.doc), updated: row.updated, share: canWrite(row) ? row.share : null, org: row.org, canEdit: canWrite(row) });
    if (!canWrite(row)) return readOnly();
    if (method === "PUT") {
      const b = await readBody(request);
      if (typeof b === "string") return fail(400, b);
      const t = now();
      if (row.doc !== b.doc) await backup(row, "save");
      await store.update(row.id, { name: b.name, doc: b.doc, updated: t });
      return send(200, { updated: t });
    }
    if (method === "DELETE") {
      await backup(row, "delete");
      await store.remove(row.id);
      return send(200, { ok: true });
    }
    return fail(405, "Metoden stöds inte");
  }

  if (parts.length === 3 && parts[2] === "move" && method === "POST") {
    if (!canWrite(row)) return readOnly();
    const b = (await request.json().catch(() => ({}))) as { org?: unknown };
    const to = typeof b.org === "string" && b.org ? b.org : null;
    if (to && !["owner", "pro"].includes(roleIn(to) ?? "")) return fail(403, "Du kan bara flytta kök till företag där du är ägare eller Pro");
    if (to === row.org && (to || row.owner === user)) return send(200, { ok: true, org: to });
    if ((await store.count(scopeOf(to))) >= MAX_PROJECTS) return fail(409, `Högst ${MAX_PROJECTS} kök`);
    await store.move(row.id, { owner: user, org: to });
    return send(200, { ok: true, org: to });
  }

  if (parts[2] === "versions") {
    if (parts.length === 3 && method === "GET") {
      const list = await store.versions(row.id);
      return send(200, { versions: list.map((v) => ({ id: v.id, name: v.name, saved: v.saved, reason: v.reason, size: v.size })) });
    }
    const v = parts[3] ? await store.version(parts[3]) : null;
    if (!v || v.project !== row.id) return fail(404, "Versionen finns inte");
    if (parts.length === 4 && method === "GET") return send(200, { id: v.id, name: v.name, doc: JSON.parse(v.doc), saved: v.saved });
    if (parts.length === 5 && parts[4] === "restore" && method === "POST") {
      if (!canWrite(row)) return readOnly();
      await backup(row, "restore");
      const t = now();
      await store.update(row.id, { name: v.name, doc: v.doc, updated: t });
      return send(200, { updated: t });
    }
    return fail(404, "Okänd adress");
  }

  // Small pictures of the variants (for the VR menu). Anyone who may see the kitchen may store one, since the
  // picture is made from what they see; it is kept apart from the kitchen and never makes a backup.
  if (parts[2] === "thumbs") {
    if (parts.length === 3 && method === "GET") return send(200, { thumbs: await store.thumbs(row.id) });
    const vid = parts[3] ?? "";
    if (parts.length === 4 && /^[\w-]{1,40}$/.test(vid)) {
      if (method === "GET") {
        const t = await store.thumb(row.id, vid);
        if (!t) return fail(404, "Bilden finns inte");
        const bin = Uint8Array.from(atob(t.jpeg), (c) => c.charCodeAt(0));
        return new Response(bin, { status: 200, headers: { "Content-Type": "image/jpeg", "Cache-Control": "private, max-age=60" } });
      }
      if (method === "PUT") {
        const b = (await request.json().catch(() => ({}))) as { jpeg?: unknown };
        const m = typeof b.jpeg === "string" ? /^data:image\/jpeg;base64,([A-Za-z0-9+/=]+)$/.exec(b.jpeg) : null;
        if (!m) return fail(400, "Bilden ska vara en JPEG");
        if (m[1].length > MAX_THUMB) return fail(413, "Bilden är för stor");
        const doc = JSON.parse(row.doc) as { variants?: { id?: string }[] };
        if (!doc.variants?.some((v) => v.id === vid)) return fail(404, "Varianten finns inte");
        await store.setThumb(row.id, vid, m[1], now());
        return send(200, { ok: true });
      }
    }
    return fail(404, "Okänd adress");
  }

  if (parts.length === 3 && parts[2] === "share") {
    if (!canWrite(row)) return readOnly();
    if (method === "POST") {
      const token = row.share || rid(22);
      if (!row.share) await store.update(row.id, { share: token });
      return send(200, { token });
    }
    if (method === "DELETE") {
      await store.update(row.id, { share: null });
      return send(200, { ok: true });
    }
  }
  return fail(404, "Okänd adress");
}
