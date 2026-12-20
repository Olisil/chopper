/** Where projects live: SQLite (D1) on Webflow Cloud, or memory in tests and `npm run dev`. */
export interface Row {
  id: string;
  owner: string;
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
  name: string;
  doc: string;
  saved: number;
  reason: "save" | "restore" | "delete";
}
export type VersionMeta = Omit<Version, "doc" | "owner"> & { size: number };
export interface Store {
  addVersion(v: Version): Promise<void>;
  /** Newest first, without the documents. */
  versions(project: string, owner: string): Promise<VersionMeta[]>;
  version(id: string): Promise<Version | null>;
  /** Removes all but the newest `keep` backups of a kitchen. */
  prune(project: string, owner: string, keep: number): Promise<void>;
  /** The last backup of each deleted kitchen, newest first. */
  trash(owner: string): Promise<VersionMeta[]>;
  list(owner: string): Promise<Omit<Row, "doc" | "owner" | "created">[]>;
  count(owner: string): Promise<number>;
  get(id: string): Promise<Row | null>;
  byShare(token: string): Promise<Row | null>;
  insert(r: Row): Promise<void>;
  update(id: string, owner: string, patch: Partial<Pick<Row, "name" | "doc" | "share" | "updated">>): Promise<boolean>;
  remove(id: string, owner: string): Promise<boolean>;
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
  "CREATE TABLE IF NOT EXISTS versions (id TEXT PRIMARY KEY, project TEXT NOT NULL, owner TEXT NOT NULL, name TEXT NOT NULL, doc TEXT NOT NULL, saved INTEGER NOT NULL, reason TEXT NOT NULL); CREATE INDEX IF NOT EXISTS versions_project ON versions (project, saved DESC); CREATE INDEX IF NOT EXISTS versions_owner ON versions (owner, reason, saved DESC);";

export function d1Store(db: D1): Store {
  // The migration creates the table on deploy; this is a safety net if it has not run.
  let ready: Promise<unknown> | null = null;
  const init = () => (ready ??= db.exec(SCHEMA.replace(/; /g, ";\n")).catch(() => null));
  return {
    async addVersion(v) {
      await init();
      await db.prepare("INSERT INTO versions (id, project, owner, name, doc, saved, reason) VALUES (?, ?, ?, ?, ?, ?, ?)").bind(v.id, v.project, v.owner, v.name, v.doc, v.saved, v.reason).run();
    },
    async versions(project, owner) {
      await init();
      const r = await db.prepare("SELECT id, project, name, saved, reason, LENGTH(doc) AS size FROM versions WHERE project = ? AND owner = ? ORDER BY saved DESC LIMIT 200").bind(project, owner).all<VersionMeta>();
      return r.results;
    },
    async version(id) {
      await init();
      return db.prepare("SELECT * FROM versions WHERE id = ?").bind(id).first<Version>();
    },
    async prune(project, owner, keep) {
      await init();
      await db.prepare("DELETE FROM versions WHERE project = ? AND owner = ? AND id NOT IN (SELECT id FROM versions WHERE project = ? AND owner = ? ORDER BY saved DESC LIMIT ?)").bind(project, owner, project, owner, keep).run();
    },
    async trash(owner) {
      await init();
      const r = await db.prepare("SELECT v.id, v.project, v.name, v.saved, v.reason, LENGTH(v.doc) AS size FROM versions v WHERE v.owner = ? AND v.reason = 'delete' AND NOT EXISTS (SELECT 1 FROM projects p WHERE p.id = v.project) ORDER BY v.saved DESC LIMIT 100").bind(owner).all<VersionMeta>();
      return r.results;
    },
    async list(owner) {
      await init();
      const r = await db.prepare("SELECT id, name, share, updated FROM projects WHERE owner = ? ORDER BY updated DESC LIMIT 500").bind(owner).all<Row>();
      return r.results;
    },
    async count(owner) {
      await init();
      const r = await db.prepare("SELECT COUNT(*) AS n FROM projects WHERE owner = ?").bind(owner).first<{ n: number }>();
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
      await db.prepare("INSERT INTO projects (id, owner, name, doc, share, created, updated) VALUES (?, ?, ?, ?, ?, ?, ?)").bind(r.id, r.owner, r.name, r.doc, r.share, r.created, r.updated).run();
    },
    async update(id, owner, patch) {
      await init();
      const keys = Object.keys(patch) as (keyof typeof patch)[];
      if (!keys.length) return true;
      const sql = `UPDATE projects SET ${keys.map((k) => `${k} = ?`).join(", ")} WHERE id = ? AND owner = ?`;
      const r = await db.prepare(sql).bind(...keys.map((k) => patch[k] ?? null), id, owner).run();
      return r.meta.changes > 0;
    },
    async remove(id, owner) {
      await init();
      const r = await db.prepare("DELETE FROM projects WHERE id = ? AND owner = ?").bind(id, owner).run();
      return r.meta.changes > 0;
    },
  };
}

export function memoryStore(): Store {
  const rows = new Map<string, Row>();
  const vers: Version[] = [];
  const meta = ({ doc, owner: _o, ...m }: Version): VersionMeta => ({ ...m, size: doc.length });
  return {
    async addVersion(v) {
      vers.push({ ...v });
    },
    async versions(project, owner) {
      return vers.filter((v) => v.project === project && v.owner === owner).sort((a, b) => b.saved - a.saved).map(meta);
    },
    async version(id) {
      return vers.find((v) => v.id === id) ?? null;
    },
    async prune(project, owner, keep) {
      const mine = vers.filter((v) => v.project === project && v.owner === owner).sort((a, b) => b.saved - a.saved);
      for (const v of mine.slice(keep)) vers.splice(vers.indexOf(v), 1);
    },
    async trash(owner) {
      return vers.filter((v) => v.owner === owner && v.reason === "delete" && !rows.has(v.project)).sort((a, b) => b.saved - a.saved).map(meta);
    },
    async list(owner) {
      return [...rows.values()].filter((r) => r.owner === owner).sort((a, b) => b.updated - a.updated).map(({ id, name, share, updated }) => ({ id, name, share, updated }));
    },
    async count(owner) {
      return [...rows.values()].filter((r) => r.owner === owner).length;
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
    async update(id, owner, patch) {
      const r = rows.get(id);
      if (!r || r.owner !== owner) return false;
      rows.set(id, { ...r, ...patch } as Row);
      return true;
    },
    async remove(id, owner) {
      const r = rows.get(id);
      if (!r || r.owner !== owner) return false;
      rows.delete(id);
      return true;
    },
  };
}
