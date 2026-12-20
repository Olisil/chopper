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
 * Everything but health needs `Authorization: Bearer <Clerk session token>` from someone with access to
 * Chopper (Probe decides who has it). Rows are only ever read or changed for their owner. Writes need a bearer token, which a cross-site form
 * can't send, so no separate CSRF check is needed.
 */
import type { Store } from "./store";

export const MAX_DOC = 1_000_000; // bytes of JSON per kitchen
export const MAX_PROJECTS = 200; // per user
export const KEEP_VERSIONS = 60; // automatic backups per kitchen

const H = { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" };
const send = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: H });
const fail = (status: number, error: string) => send(status, { error });

const rid = (n = 16) => {
  const b = new Uint8Array(n);
  crypto.getRandomValues(b);
  return Array.from(b, (x) => "abcdefghijklmnopqrstuvwxyz0123456789"[x % 36]).join("");
};

export interface Deps {
  store: Store | null;
  /** The signed-in person and their role in Chopper (null role: signed in but no access), or null. */
  user(request: Request): Promise<{ id: string; role: "admin" | "member" | null } | null>;
  now?: () => number;
}

async function readBody(request: Request): Promise<{ name: string; doc: string } | string> {
  const text = await request.text();
  if (text.length > MAX_DOC + 2000) return "Köket är för stort för att sparas";
  let o: { name?: unknown; doc?: unknown };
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
  return { name, doc };
}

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

  if (parts[0] === "shared" && parts.length === 2 && method === "GET") {
    const r = await store.byShare(parts[1]);
    if (!r) return fail(404, "Länken fungerar inte längre");
    return send(200, { name: r.name, doc: JSON.parse(r.doc), updated: r.updated });
  }

  const backup = async (r: { id: string; name: string; doc: string; updated: number }, reason: "save" | "restore" | "delete") => {
    await store.addVersion({ id: rid(16), project: r.id, owner: user, name: r.name, doc: r.doc, saved: reason === "delete" ? now() : r.updated, reason });
    await store.prune(r.id, user, KEEP_VERSIONS);
  };

  if (parts[0] === "trash") {
    if (parts.length === 1 && method === "GET") {
      const list = await store.trash(user);
      return send(200, { deleted: list.map((v) => ({ id: v.id, project: v.project, name: v.name, saved: v.saved })) });
    }
    if (parts.length === 3 && parts[2] === "restore" && method === "POST") {
      const v = await store.version(parts[1]);
      if (!v || v.owner !== user || v.reason !== "delete") return fail(404, "Det borttagna köket finns inte");
      if ((await store.count(user)) >= MAX_PROJECTS) return fail(409, `Högst ${MAX_PROJECTS} kök per konto`);
      const t = now();
      const id = (await store.get(v.project)) ? rid(14) : v.project;
      await store.insert({ id, owner: user, name: v.name, doc: v.doc, share: null, created: t, updated: t });
      return send(200, { id });
    }
    return fail(404, "Okänd adress");
  }

  if (parts[0] !== "projects") return fail(404, "Okänd adress");

  if (parts.length === 1) {
    if (method === "GET") {
      const list = await store.list(user);
      return send(200, { projects: list.map((r) => ({ id: r.id, name: r.name, updated: r.updated, shared: !!r.share })) });
    }
    if (method === "POST") {
      const b = await readBody(request);
      if (typeof b === "string") return fail(400, b);
      if ((await store.count(user)) >= MAX_PROJECTS) return fail(409, `Högst ${MAX_PROJECTS} kök per konto`);
      const t = now();
      const id = rid(14);
      await store.insert({ id, owner: user, name: b.name, doc: b.doc, share: null, created: t, updated: t });
      return send(201, { id, updated: t });
    }
    return fail(405, "Metoden stöds inte");
  }

  const row = await store.get(parts[1]);
  if (!row || row.owner !== user) return fail(404, "Köket finns inte");

  if (parts.length === 2) {
    if (method === "GET") return send(200, { id: row.id, name: row.name, doc: JSON.parse(row.doc), updated: row.updated, share: row.share });
    if (method === "PUT") {
      const b = await readBody(request);
      if (typeof b === "string") return fail(400, b);
      const t = now();
      if (row.doc !== b.doc) await backup(row, "save");
      await store.update(row.id, user, { name: b.name, doc: b.doc, updated: t });
      return send(200, { updated: t });
    }
    if (method === "DELETE") {
      await backup(row, "delete");
      await store.remove(row.id, user);
      return send(200, { ok: true });
    }
    return fail(405, "Metoden stöds inte");
  }

  if (parts[2] === "versions") {
    if (parts.length === 3 && method === "GET") {
      const list = await store.versions(row.id, user);
      return send(200, { versions: list.map((v) => ({ id: v.id, name: v.name, saved: v.saved, reason: v.reason, size: v.size })) });
    }
    const v = parts[3] ? await store.version(parts[3]) : null;
    if (!v || v.owner !== user || v.project !== row.id) return fail(404, "Versionen finns inte");
    if (parts.length === 4 && method === "GET") return send(200, { id: v.id, name: v.name, doc: JSON.parse(v.doc), saved: v.saved });
    if (parts.length === 5 && parts[4] === "restore" && method === "POST") {
      await backup(row, "restore");
      const t = now();
      await store.update(row.id, user, { name: v.name, doc: v.doc, updated: t });
      return send(200, { updated: t });
    }
    return fail(404, "Okänd adress");
  }

  if (parts.length === 3 && parts[2] === "share") {
    if (method === "POST") {
      const token = row.share || rid(22);
      if (!row.share) await store.update(row.id, user, { share: token });
      return send(200, { token });
    }
    if (method === "DELETE") {
      await store.update(row.id, user, { share: null });
      return send(200, { ok: true });
    }
  }
  return fail(404, "Okänd adress");
}
