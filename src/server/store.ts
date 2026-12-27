/** Where projects live: SQLite (D1) on Webflow Cloud, or memory in tests and `npm run dev`. */
export interface Row {
  id: string;
  owner: string;
  /** The company (in Probe) the kitchen belongs to, or null for the owner's own kitchen. */
  org: string | null;
  name: string;
  doc: string;
  share: string | null;
  created: number;
  updated: number;
}
/** A backup of a kitchen: how it looked before a save or a restore, or when it was deleted. */
export interface Version {
  id: string;
  project: string;
  owner: string;
  org: string | null;
  name: string;
  doc: string;
  saved: number;
  reason: "save" | "restore" | "delete";
}
export type VersionMeta = Omit<Version, "doc" | "owner" | "org"> & { size: number };
/** Whose kitchens: a person's own (org null) or a company's. */
export interface Scope {
  owner: string;
  org: string | null;
}
/** One person's use of Chopper: when first and last seen (web or Claude), and the kitchens they have made. */
export interface Usage {
  first: number | null;
  last: number | null;
  last_web: number | null;
  last_mcp: number | null;
  kitchens: number;
  kitchen_updated: number | null;
}

export interface Store {
  /** Notes that a person used Chopper now (web app or Claude through MCP). */
  touch(user: string, now: number, via: "web" | "mcp"): Promise<void>;
  /** Use of Chopper by person id, for everyone who has used it or made a kitchen. */
  usage(): Promise<Record<string, Usage>>;
  addVersion(v: Version): Promise<void>;
  /** Newest first, without the documents. */
  versions(project: string): Promise<VersionMeta[]>;
  version(id: string): Promise<Version | null>;
  /** Removes all but the newest `keep` backups of a kitchen. */
  prune(project: string, keep: number): Promise<void>;
  /** The last backup of each deleted kitchen in the scope, newest first. */
  trash(scope: Scope): Promise<VersionMeta[]>;
  list(scope: Scope): Promise<(Omit<Row, "doc" | "created"> & { owner: string })[]>;
  count(scope: Scope): Promise<number>;
  get(id: string): Promise<Row | null>;
  byShare(token: string): Promise<Row | null>;
  insert(r: Row): Promise<void>;
  update(id: string, patch: Partial<Pick<Row, "name" | "doc" | "share" | "updated">>): Promise<boolean>;
  remove(id: string): Promise<boolean>;
  /** Moves a kitchen and its backups to another scope (a company, or a person's own). */
  move(id: string, to: Scope): Promise<void>;
  /** A small picture of a variant (JPEG as base64), made by the app from its 3D view. */
  setThumb(project: string, variant: string, jpeg: string, now: number): Promise<void>;
  /** When each variant's picture was made, by variant id. */
  thumbs(project: string): Promise<Record<string, number>>;
  thumb(project: string, variant: string): Promise<{ jpeg: string; updated: number } | null>;
}

/* Minimal D1 types (the binding Webflow Cloud provides as env.DB). */
interface D1Stmt {
  bind(...v: unknown[]): D1Stmt;
  first<T>(): Promise<T | null>;
  all<T>(): Promise<{ results: T[] }>;
  run(): Promise<{ meta: { changes: number } }>;
}
export interface D1 {
  prepare(sql: string): D1Stmt;
  exec(sql: string): Promise<unknown>;
}

const SCHEMA =
  "CREATE TABLE IF NOT EXISTS projects (id TEXT PRIMARY KEY, owner TEXT NOT NULL, name TEXT NOT NULL, doc TEXT NOT NULL, share TEXT UNIQUE, created INTEGER NOT NULL, updated INTEGER NOT NULL); CREATE INDEX IF NOT EXISTS projects_owner ON projects (owner, updated DESC); " +
  "CREATE TABLE IF NOT EXISTS versions (id TEXT PRIMARY KEY, project TEXT NOT NULL, owner TEXT NOT NULL, name TEXT NOT NULL, doc TEXT NOT NULL, saved INTEGER NOT NULL, reason TEXT NOT NULL); CREATE INDEX IF NOT EXISTS versions_project ON versions (project, saved DESC); CREATE INDEX IF NOT EXISTS versions_owner ON versions (owner, reason, saved DESC); " +
  "CREATE TABLE IF NOT EXISTS seen (user_id TEXT PRIMARY KEY, first INTEGER NOT NULL, last INTEGER NOT NULL, via TEXT NOT NULL DEFAULT 'web', last_web INTEGER, last_mcp INTEGER); " +
  "CREATE TABLE IF NOT EXISTS thumbs (project TEXT NOT NULL, variant TEXT NOT NULL, jpeg TEXT NOT NULL, updated INTEGER NOT NULL, PRIMARY KEY (project, variant));";

export function d1Store(db: D1): Store {
  // The migration creates the table on deploy; this is a safety net if it has not run.
  let ready: Promise<unknown> | null = null;
  const init = () => (ready ??= db.exec(SCHEMA.replace(/; /g, ";\n")).catch(() => null));
  return {
    async touch(user, now, via) {
      await init();
      const col = via === "mcp" ? "last_mcp" : "last_web";
      await db.prepare(`INSERT INTO seen (user_id, first, last, via, ${col}) VALUES (?, ?, ?, ?, ?)
          ON CONFLICT (user_id) DO UPDATE SET last = excluded.last, via = excluded.via, ${col} = excluded.last`).bind(user, now, now, via, now).run();
    },
    async usage() {
      await init();
      const out: Record<string, Usage> = {};
      const blank = (): Usage => ({ first: null, last: null, last_web: null, last_mcp: null, kitchens: 0, kitchen_updated: null });
      const s = await db.prepare("SELECT user_id, first, last, last_web, last_mcp FROM seen").all<{ user_id: string; first: number; last: number; last_web: number | null; last_mcp: number | null }>();
      for (const r of s.results) out[r.user_id] = { ...blank(), first: r.first, last: r.last, last_web: r.last_web, last_mcp: r.last_mcp };
      const k = await db.prepare("SELECT owner, COUNT(*) AS n, MAX(updated) AS u, MIN(created) AS c FROM projects GROUP BY owner").all<{ owner: string; n: number; u: number; c: number }>();
      for (const r of k.results) {
        const o = (out[r.owner] ??= blank());
        o.kitchens = r.n; o.kitchen_updated = r.u;
        if (o.first === null || r.c < o.first) o.first = r.c;
      }
      return out;
    },
    async addVersion(v) {
      await init();
      await db.prepare("INSERT INTO versions (id, project, owner, org, name, doc, saved, reason) VALUES (?, ?, ?, ?, ?, ?, ?, ?)").bind(v.id, v.project, v.owner, v.org, v.name, v.doc, v.saved, v.reason).run();
    },
    async versions(project) {
      await init();
      const r = await db.prepare("SELECT id, project, name, saved, reason, LENGTH(doc) AS size FROM versions WHERE project = ? ORDER BY saved DESC LIMIT 200").bind(project).all<VersionMeta>();
      return r.results;
    },
    async version(id) {
      await init();
      return db.prepare("SELECT * FROM versions WHERE id = ?").bind(id).first<Version>();
    },
    async prune(project, keep) {
      await init();
      await db.prepare("DELETE FROM versions WHERE project = ? AND id NOT IN (SELECT id FROM versions WHERE project = ? ORDER BY saved DESC LIMIT ?)").bind(project, project, keep).run();
    },
    async trash(scope) {
      await init();
      const where = scope.org ? "v.org = ?" : "v.owner = ? AND v.org IS NULL";
      const r = await db.prepare(`SELECT v.id, v.project, v.name, v.saved, v.reason, LENGTH(v.doc) AS size FROM versions v WHERE ${where} AND v.reason = 'delete' AND NOT EXISTS (SELECT 1 FROM projects p WHERE p.id = v.project) ORDER BY v.saved DESC LIMIT 100`).bind(scope.org ?? scope.owner).all<VersionMeta>();
      return r.results;
    },
    async list(scope) {
      await init();
      const where = scope.org ? "org = ?" : "owner = ? AND org IS NULL";
      const r = await db.prepare(`SELECT id, owner, org, name, share, updated FROM projects WHERE ${where} ORDER BY updated DESC LIMIT 500`).bind(scope.org ?? scope.owner).all<Row>();
      return r.results;
    },
    async count(scope) {
      await init();
      const where = scope.org ? "org = ?" : "owner = ? AND org IS NULL";
      const r = await db.prepare(`SELECT COUNT(*) AS n FROM projects WHERE ${where}`).bind(scope.org ?? scope.owner).first<{ n: number }>();
      return r?.n ?? 0;
    },
    async get(id) {
      await init();
      return db.prepare("SELECT * FROM projects WHERE id = ?").bind(id).first<Row>();
    },
    async byShare(token) {
      await init();
      return db.prepare("SELECT * FROM projects WHERE share = ?").bind(token).first<Row>();
    },
    async insert(r) {
      await init();
      await db.prepare("INSERT INTO projects (id, owner, org, name, doc, share, created, updated) VALUES (?, ?, ?, ?, ?, ?, ?, ?)").bind(r.id, r.owner, r.org, r.name, r.doc, r.share, r.created, r.updated).run();
    },
    async update(id, patch) {
      await init();
      const keys = Object.keys(patch) as (keyof typeof patch)[];
      if (!keys.length) return true;
      const sql = `UPDATE projects SET ${keys.map((k) => `${k} = ?`).join(", ")} WHERE id = ?`;
      const r = await db.prepare(sql).bind(...keys.map((k) => patch[k] ?? null), id).run();
      return r.meta.changes > 0;
    },
    async remove(id) {
      await init();
      const r = await db.prepare("DELETE FROM projects WHERE id = ?").bind(id).run();
      await db.prepare("DELETE FROM thumbs WHERE project = ?").bind(id).run().catch(() => null);
      return r.meta.changes > 0;
    },
    async setThumb(project, variant, jpeg, now) {
      await init();
      await db.prepare("INSERT INTO thumbs (project, variant, jpeg, updated) VALUES (?, ?, ?, ?) ON CONFLICT (project, variant) DO UPDATE SET jpeg = excluded.jpeg, updated = excluded.updated").bind(project, variant, jpeg, now).run();
    },
    async thumbs(project) {
      await init();
      const r = await db.prepare("SELECT variant, updated FROM thumbs WHERE project = ?").bind(project).all<{ variant: string; updated: number }>();
      return Object.fromEntries(r.results.map((x) => [x.variant, x.updated]));
    },
    async thumb(project, variant) {
      await init();
      return db.prepare("SELECT jpeg, updated FROM thumbs WHERE project = ? AND variant = ?").bind(project, variant).first<{ jpeg: string; updated: number }>();
    },
    async move(id, to) {
      await init();
      await db.prepare("UPDATE projects SET owner = ?, org = ? WHERE id = ?").bind(to.owner, to.org, id).run();
      await db.prepare("UPDATE versions SET org = ? WHERE project = ?").bind(to.org, id).run();
    },
  };
}

export function memoryStore(): Store {
  const rows = new Map<string, Row>();
  const vers: Version[] = [];
  const meta = ({ doc, owner: _o, org: _g, ...m }: Version): VersionMeta => ({ ...m, size: doc.length });
  const inScope = (x: { owner: string; org: string | null }, s: Scope) => (s.org ? x.org === s.org : x.owner === s.owner && !x.org);
  const seen = new Map<string, { first: number; last: number; last_web: number | null; last_mcp: number | null }>();
  const thumbs = new Map<string, { jpeg: string; updated: number }>();
  return {
    async touch(user, now, via) {
      const s = seen.get(user) ?? { first: now, last: now, last_web: null, last_mcp: null };
      s.last = now;
      if (via === "mcp") s.last_mcp = now; else s.last_web = now;
      seen.set(user, s);
    },
    async usage() {
      const out: Record<string, Usage> = {};
      for (const [u, s] of seen) out[u] = { ...s, kitchens: 0, kitchen_updated: null };
      for (const r of rows.values()) {
        const o = (out[r.owner] ??= { first: null, last: null, last_web: null, last_mcp: null, kitchens: 0, kitchen_updated: null });
        o.kitchens++;
        o.kitchen_updated = Math.max(o.kitchen_updated ?? 0, r.updated);
        if (o.first === null || r.created < o.first) o.first = r.created;
      }
      return out;
    },
    async addVersion(v) {
      vers.push({ ...v });
    },
    async versions(project) {
      return vers.filter((v) => v.project === project).sort((a, b) => b.saved - a.saved).map(meta);
    },
    async version(id) {
      return vers.find((v) => v.id === id) ?? null;
    },
    async prune(project, keep) {
      const mine = vers.filter((v) => v.project === project).sort((a, b) => b.saved - a.saved);
      for (const v of mine.slice(keep)) vers.splice(vers.indexOf(v), 1);
    },
    async trash(scope) {
      return vers.filter((v) => inScope(v, scope) && v.reason === "delete" && !rows.has(v.project)).sort((a, b) => b.saved - a.saved).map(meta);
    },
    async list(scope) {
      return [...rows.values()].filter((r) => inScope(r, scope)).sort((a, b) => b.updated - a.updated).map(({ id, owner, org, name, share, updated }) => ({ id, owner, org, name, share, updated }));
    },
    async count(scope) {
      return [...rows.values()].filter((r) => inScope(r, scope)).length;
    },
    async get(id) {
      return rows.get(id) ?? null;
    },
    async byShare(token) {
      return [...rows.values()].find((r) => r.share === token) ?? null;
    },
    async insert(r) {
      rows.set(r.id, { ...r });
    },
    async update(id, patch) {
      const r = rows.get(id);
      if (!r) return false;
      rows.set(id, { ...r, ...patch } as Row);
      return true;
    },
    async remove(id) {
      for (const k of [...thumbs.keys()]) if (k.startsWith(id + "/")) thumbs.delete(k);
      return rows.delete(id);
    },
    async setThumb(project, variant, jpeg, now) {
      thumbs.set(`${project}/${variant}`, { jpeg, updated: now });
    },
    async thumbs(project) {
      const out: Record<string, number> = {};
      for (const [k, t] of thumbs) if (k.startsWith(project + "/")) out[k.slice(project.length + 1)] = t.updated;
      return out;
    },
    async thumb(project, variant) {
      return thumbs.get(`${project}/${variant}`) ?? null;
    },
    async move(id, to) {
      const r = rows.get(id);
      if (r) rows.set(id, { ...r, owner: to.owner, org: to.org });
      for (const v of vers) if (v.project === id) v.org = to.org;
    },
  };
}
