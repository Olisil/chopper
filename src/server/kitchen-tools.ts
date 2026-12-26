// The tools Chopper's MCP connection gives an AI agent: read and design kitchens as the person who made
// the key. Walls are named A, B, C… in the order of the kitchen's outline, and positions along a wall are
// measured from its left end as seen from inside the room, so an agent can say "a 60 cm drawer cabinet on
// wall B, 120 cm from the left" instead of working in plan coordinates.
//
// The planner's own modules do the geometry, the checks and the prices, so the agent sees what the person
// sees in Chopper. They keep the compiled room in a module variable (R); it is set right before each
// synchronous calculation and not across an await.
import * as catalogMod from "../planner/catalog.js";
import * as coreMod from "../planner/core.js";
import * as roomMod from "../planner/room.js";
import * as frontsMod from "../planner/fronts.js";
import type { Row, Store } from "./store";
import { KEEP_VERSIONS, MAX_DOC, MAX_PROJECTS } from "./api";
import type { Who } from "./api";

/* eslint-disable @typescript-eslint/no-explicit-any */
const cat: any = catalogMod, core: any = coreMod, room: any = roomMod, fronts: any = frontsMod;
const CAT: Record<string, any> = cat.CAT;

export class ToolError extends Error {}
const r1 = (v: number) => Math.round(v * 10) / 10;
const rid = (n = 16) => {
  const a = "abcdefghijklmnopqrstuvwxyz0123456789", b = crypto.getRandomValues(new Uint8Array(n));
  return [...b].map((x) => a[x % a.length]).join("");
};
type Item = Record<string, any>;
type Variant = { id: string; name: string; author?: string; note?: string; style?: any; sills?: any; items: Item[]; measures?: any[] };
type Doc = { v: number; room: any; variants: Variant[] };

export interface Ctx {
  store: Store;
  who: Who;
  /** Base address of Chopper, e.g. https://www.nassau.se/chopper */
  base: string;
  now: () => number;
}

// ---------- Access ----------
const roleIn = (c: Ctx, org: string | null) => (org ? c.who.orgs?.[org]?.role ?? null : null);
const canRead = (c: Ctx, r: Row) => (r.org ? !!roleIn(c, r.org) : r.owner === c.who.id);
const canWrite = (c: Ctx, r: Row) => (r.org ? ["owner", "pro"].includes(roleIn(c, r.org) ?? "") : r.owner === c.who.id);
async function rowFor(c: Ctx, id: unknown, write = false) {
  if (typeof id !== "string" || !id) throw new ToolError("kitchen_id is needed. Call list_kitchens to find it.");
  const r = await c.store.get(id);
  if (!r || !canRead(c, r)) throw new ToolError("No kitchen with that id that you can see.");
  if (write && !canWrite(c, r)) throw new ToolError(`You only have Basic (view) access to ${c.who.orgs?.[r.org!]?.name ?? "this company"}'s kitchens. Use copy_kitchen to make your own copy.`);
  return r;
}
const parse = (r: Row): Doc => {
  const d = JSON.parse(r.doc) as Doc;
  d.variants = (d.variants || []).map((v) => ({ ...v, items: (v.items || []).filter((i) => CAT[i.key]) }));
  return d;
};
const pickVariant = (d: Doc, v: unknown) => {
  if (v === undefined || v === null || v === "") return d.variants[0];
  const f = d.variants.find((x) => x.id === v || x.name.toLowerCase() === String(v).toLowerCase());
  if (!f) throw new ToolError(`No variant "${String(v)}". Variants: ${d.variants.map((x) => `${x.name} (${x.id})`).join(", ")}.`);
  return f;
};
const link = (c: Ctx, id: string, vid?: string) => `${c.base}/?k=${encodeURIComponent(id)}${vid ? `&v=${encodeURIComponent(vid)}` : ""}`;

/** Saves a changed document with a backup of the one before, as Chopper does. */
async function save(c: Ctx, r: Row, d: Doc, name?: string) {
  const doc = JSON.stringify(d);
  if (doc.length > MAX_DOC) throw new ToolError("The kitchen got too big to save.");
  if (doc !== r.doc) {
    await c.store.addVersion({ id: rid(16), project: r.id, owner: c.who.id, org: r.org, name: r.name, doc: r.doc, saved: r.updated, reason: "save" });
    await c.store.prune(r.id, KEEP_VERSIONS);
  }
  const t = c.now();
  await c.store.update(r.id, { name: name ?? r.name, doc, updated: t });
  return t;
}

// ---------- Walls ----------
const COMPASS = (v: number[]) => (Math.abs(v[0]) > Math.abs(v[1]) ? (v[0] < 0 ? "west" : "east") : v[1] < 0 ? "north" : "south");
interface Wall { letter: string; i: number; L: number; origin: number[]; right: number[]; inward: number[]; faces: string }
function walls(): Wall[] {
  const K = room.R.room.kitchen as number[][];
  return (room.edgesOf(K) as any[]).map((e, i) => {
    const out = e.n, right = [-out[1], out[0]];
    const ta = e.a[0] * right[0] + e.a[1] * right[1], tb = e.b[0] * right[0] + e.b[1] * right[1];
    return { letter: String.fromCharCode(65 + (i % 26)) + (i >= 26 ? String(Math.floor(i / 26)) : ""), i, L: e.L, origin: ta < tb ? e.a : e.b, right, inward: [-out[0], -out[1]], faces: COMPASS(out) };
  });
}
const along = (w: Wall, p: number[]) => (p[0] - w.origin[0]) * w.right[0] + (p[1] - w.origin[1]) * w.right[1];
const off = (w: Wall, p: number[]) => (p[0] - w.origin[0]) * w.inward[0] + (p[1] - w.origin[1]) * w.inward[1];
const rotFacing = (f: number[]) => ((Math.round((Math.atan2(-f[0], f[1]) * 180) / Math.PI) % 360) + 360) % 360;
function wallOf(ws: Wall[], letter: unknown) {
  const w = ws.find((x) => x.letter === String(letter || "").toUpperCase());
  if (!w) throw new ToolError(`No wall "${String(letter)}". Walls: ${ws.map((x) => `${x.letter} (${r1(x.L)} cm, ${x.faces})`).join(", ")}.`);
  return w;
}
/** Which wall an item stands against (back to it, facing the room), and where along it. */
function placeOf(it: Item, ws: Wall[]) {
  const D = core.D(it), W = core.W(it);
  const back = core.toWorld(it, 0, -D / 2), front = core.toWorld(it, 0, D / 2);
  const f = [front[0] - back[0], front[1] - back[1]], fl = Math.hypot(f[0], f[1]) || 1;
  for (const w of ws) {
    if ((f[0] * w.inward[0] + f[1] * w.inward[1]) / fl < 0.9) continue;
    if (Math.abs(off(w, back)) > 6) continue;
    const t = along(w, [it.x, it.y]);
    if (t + W / 2 < -1 || t - W / 2 > w.L + 1) continue;
    return { wall: w.letter, from_left: r1(t - W / 2) };
  }
  return null;
}

function setRoomFrom(d: Doc) {
  room.setRoom(room.compileRoom(d.room));
}

function describeItem(it: Item, idx: number, ws: Wall[], items: Item[]) {
  const def = CAT[it.key], k = def.kind;
  const o: Record<string, unknown> = { item: idx, key: it.key, name: def.name, kind: k, x: r1(it.x), y: r1(it.y), rot: it.rot || 0, w: r1(core.W(it)), d: r1(core.D(it)), h: r1(core.H(it)), z0: r1(core.Z0(it)) };
  const p = placeOf(it, ws);
  if (p) Object.assign(o, p);
  if (k === "hob" || k === "sink" || k === "tap") { const h = core.hostOf(it, items); if (h) o.on = items.indexOf(h); }
  for (const f of ["fp", "color", "fin", "fstyle", "hs", "wt", "sides", "hinge", "r", "front", "dim", "tilt", "aim"]) if (it[f] !== undefined) o[f] = it[f];
  return o;
}

/** What is drawn around the kitchen (the rest of the floor): a short summary, or everything with full. */
// ---------- Surroundings (the rest of the floor) ----------
const coord = (v: unknown, what: string) => { const n = +(v as number); if (!Number.isFinite(n) || Math.abs(n) > 10000) throw new ToolError(`${what} must be a number of cm (within ±10000).`); return r1(n); };
const polyOf = (P: unknown, what: string) => {
  if (!Array.isArray(P) || P.length < 3 || P.length > 400) throw new ToolError(`${what} needs 3–400 corners.`);
  return P.map((p: any) => { if (!Array.isArray(p) || p.length < 2) throw new ToolError(`${what}: each corner is [x, y].`); return [coord(p[0], what), coord(p[1], what)]; });
};
const sized = (o: any, what: string) => { const w = coord(o.w, what), h = coord(o.h, what); if (w <= 0 || h <= 0) throw new ToolError(`${what} needs a positive size.`); return { x: coord(o.x, what), y: coord(o.y, what), w, h }; };
const cap = (L: unknown, n: number, what: string) => { const A = Array.isArray(L) ? L : []; if (A.length > n) throw new ToolError(`At most ${n} ${what}.`); return A; };
let sseq = 0;
const okId = (v: unknown) => (typeof v === "string" && /^[A-Za-z0-9_-]{1,40}$/.test(v) ? v : null);
const sid = (p: string) => `${p}-${Date.now().toString(36)}${(sseq++).toString(36)}`;
/** Turns the tool's surroundings into the room's context (the form room.js draws). */
export function surroundingsFrom(a: any) {
  const name = (v: unknown, def: string) => String(v ?? def).slice(0, 80);
  return {
    walls: cap(a.walls, 400, "walls").map((P, i) => polyOf(P, `Wall ${i + 1}`)),
    windows: cap(a.windows, 100, "windows").map((w: any, i) => ({ id: okId(w.id) || sid("cw"), name: name(w.name, `Fönster ${i + 1}`), ...sized(w, `Window ${i + 1}`), inner: ["n", "e", "s", "w"].includes(w.inner) ? w.inner : "s",
      sill: Math.max(0, Math.min(300, +(w.sill ?? 90))), head: Math.max(30, Math.min(400, +(w.head ?? 210))), sashes: Math.max(1, Math.min(4, Math.round(+(w.sashes ?? 2)))), other: true })),
    openings: cap(a.openings, 100, "openings").map((o: any, i) => ({ id: okId(o.id) || sid("co"), name: name(o.name, o.door ? `Dörr ${i + 1}` : `Öppning ${i + 1}`), ...sized(o, `Opening ${i + 1}`), head: Math.max(50, Math.min(400, +(o.head ?? 210))), ...(o.door ? { door: true } : {}), ...(o.exterior ? { exterior: true } : {}) })),
    areas: [
      ...cap(a.floors, 50, "floor areas").map((f: any, i) => ({ kind: f.tile ? "tile" : "floor", poly: polyOf(f.poly, `Floor ${i + 1}`) })),
      ...cap(a.stairs, 10, "stairs").map((P, i) => ({ kind: "stair", poly: polyOf(P, `Stair ${i + 1}`) })),
    ],
    blocks: cap(a.blocks, 50, "blocks").map((b: any, i) => { const s = sized({ ...b, h: b.d }, `Block ${i + 1}`); return { kind: b.kind === "toilet" ? "toilet" : "box", name: name(b.name, ""), rect: [s.x, s.y, s.w, s.h], h: Math.max(5, Math.min(400, +(b.h ?? 90))) }; }),
    labels: cap(a.rooms, 40, "room names").map((l: any) => [name(l.name, "").toUpperCase(), coord(l.x, "Room name x"), coord(l.y, "Room name y"), Math.max(6, Math.min(30, +(l.size ?? 12)))]),
    ...(a.whole_floor ? { complete: true } : {}),
  };
}

function surroundingsInfo(d: Doc, full: boolean) {
  const C = (d.room as any).context;
  if (!C) return full ? { surroundings: null, kitchen_outline: (d.room as any).floor ?? null } : {};
  const rooms = (C.labels || []).map((l: any[]) => String(l[0]));
  if (!full) return { surroundings: { walls: (C.walls || []).length, windows: (C.windows || []).length, openings: (C.openings || []).length, rooms, whole_floor: !!C.complete } };
  return { surroundings: C, kitchen_outline: (d.room as any).floor ?? null };
}

function roomInfo(d: Doc, full = false) {
  const R = room.R.room, ws = walls();
  const holes = [...R.windows.map((h: any) => ({ ...h, type: "window" })), ...R.openings.map((h: any) => ({ ...h, type: h.door ? "door" : "opening" }))];
  return {
    name: R.name, height: R.height, editable: !!R.editable, floor_area_m2: r1(room.areaOf(R.kitchen)),
    walls: ws.map((w) => {
      const hs = [] as unknown[];
      for (const h of holes) {
        const cs = [[h.x, h.y], [h.x + h.w, h.y], [h.x, h.y + h.h], [h.x + h.w, h.y + h.h]];
        const ds = cs.map((p) => off(w, p));
        if (Math.max(...ds) > 2 || Math.min(...ds) < -60) continue;
        const xs = cs.map((p) => along(w, p)), a = Math.min(...xs), b = Math.max(...xs);
        if (b < 1 || a > w.L - 1) continue;
        hs.push({ type: h.type, name: h.name, from_left: r1(Math.max(0, a)), width: r1(Math.min(w.L, b) - Math.max(0, a)), ...(h.type === "window" ? { sill: h.sill, head: h.head } : { head: h.head }) });
      }
      return { wall: w.letter, length: r1(w.L), faces: w.faces, holes: hs };
    }),
    note: "Walls are seen from inside the room. from_left is cm from the wall's left end. Plan coordinates are cm with y growing southwards; rot 0 means an item's front faces south.",
    ...surroundingsInfo(d, full),
    ...(d.room.raw ? { imported: true } : {}),
  };
}

function summary(c: Ctx, r: Row, d: Doc, v: Variant, full = false) {
  const items = v.items.map((it) => ({ ...it }));
  items.forEach((it, i) => (it.id = "n" + i));
  setRoomFrom(d);
  const ws = walls();
  const V = { ...v, items, style: { ...cat.DEFAULT_STYLE, ...(v.style || {}) } };
  const checks = core.runChecks(V).list.map((x: any) => ({ severity: { err: "error", warn: "warning", info: "info", ok: "ok" }[x.sev as string] ?? x.sev, title: x.title, text: x.text, items: x.ids.map((id: string) => +String(id).slice(1)) }));
  const L = fronts.shoppingList(V, { defOf: core.defOf, W: core.W, D: core.D, H: core.H, kindOf: core.kindOf });
  return {
    kitchen_id: r.id, name: r.name, company: r.org ? c.who.orgs?.[r.org]?.name ?? r.org : null, can_edit: canWrite(c, r), updated: new Date(r.updated).toISOString(),
    open_in_chopper: link(c, r.id, v.id),
    variants: d.variants.map((x) => ({ id: x.id, name: x.name, items: x.items.length })),
    variant: { id: v.id, name: v.name, note: v.note || "", style: V.style, items: items.map((it, i) => describeItem(it, i, ws, items)) },
    room: roomInfo(d, full),
    checks,
    stats: Object.fromEntries(core.stats(V)),
    cost: { total_sek: L.total, lines_without_price: L.missing },
  };
}

// ---------- Placing ----------
const EDITABLE = ["w", "d", "h", "z0", "rot", "x", "y", "fp", "color", "fin", "fstyle", "hs", "wt", "sides", "hinge", "r", "front", "dim", "tilt", "aim"];
function applyFields(it: Item, a: Record<string, any>, ws: Wall[], items: Item[], warnings: string[]) {
  const def = CAT[it.key];
  for (const f of EDITABLE) if (a[f] !== undefined && !["x", "y", "rot", "h"].includes(f)) it[f] = a[f] === null ? undefined : a[f];
  if (a.h !== undefined) it.h = def.heights ? +a.h + (def.hplus || 0) : +a.h;
  if (def.widths && a.w !== undefined && !(def.custom || def.free) && !def.widths.includes(+a.w)) {
    const near = def.widths.reduce((p: number, q: number) => (Math.abs(q - a.w) < Math.abs(p - a.w) ? q : p));
    warnings.push(`${def.name} comes in ${def.widths.join(", ")} cm; used ${near}.`);
    it.w = near;
  }
  if (it.w === def.w) delete it.w;
  if (it.d === def.d) delete it.d;
  if (a.fp !== undefined && a.fp !== null && !fronts.FRONT[a.fp]) throw new ToolError(`Unknown front "${a.fp}". See get_catalog with include_fronts.`);
  if (a.x !== undefined) it.x = +a.x;
  if (a.y !== undefined) it.y = +a.y;
  if (a.rot !== undefined) it.rot = ((Math.round(+a.rot) % 360) + 360) % 360;
  const W = core.W(it), D = core.D(it);
  if (a.wall !== undefined) {
    const w = wallOf(ws, a.wall);
    const fl = a.from_left !== undefined ? +a.from_left : a.from_right !== undefined ? w.L - +a.from_right - W : 0;
    const dist = +(a.distance_from_wall ?? 0);
    const t = fl + W / 2, o = dist + D / 2;
    it.x = r1(w.origin[0] + w.right[0] * t + w.inward[0] * o);
    it.y = r1(w.origin[1] + w.right[1] * t + w.inward[1] * o);
    it.rot = a.rot !== undefined ? it.rot : rotFacing(w.inward);
  } else if (a.on !== undefined) {
    const host = items[+a.on];
    if (!host || !["base", "island"].includes(CAT[host.key].kind)) throw new ToolError(`"on" must be the item number of a base cabinet or island.`);
    const lx = -core.W(host) / 2 + +(a.from_left ?? (core.W(host) - W) / 2) + W / 2;
    [it.x, it.y] = core.toWorld(host, lx, -core.D(host) / 2 + 2 + D / 2).map(r1);
    it.rot = host.rot || 0;
  }
  for (const k of Object.keys(it)) if (it[k] === undefined) delete it[k];
}

// ---------- Tools ----------
export interface Tool { name: string; title: string; description: string; inputSchema: object; write?: boolean; run(c: Ctx, a: Record<string, any>): Promise<unknown> }
const S = (props: Record<string, object>, required: string[] = []) => ({ type: "object", properties: props, required, additionalProperties: false });
const str = (description: string) => ({ type: "string", description });
const num = (description: string) => ({ type: "number", description });
const KITCHEN = str("Kitchen id (from list_kitchens).");
const VARIANT = str("Variant id or name. Leave out for the first variant.");
const ITEM_FIELDS = {
  w: num("Width in cm (cabinets come in their catalog widths)."), d: num("Depth in cm."), h: num("Height in cm; for cabinets with heights, the frame height (e.g. 80 for a wall cabinet)."), z0: num("Height above the floor in cm."),
  wall: str("Wall letter (A, B, C…). The item stands with its back to the wall, facing the room."),
  from_left: num("With wall: cm from the wall's left end (seen from the room) to the item's left side. With on: cm from the host's left end."),
  from_right: num("With wall, instead of from_left: cm from the wall's right end to the item's right side."),
  distance_from_wall: num("With wall: cm between the wall and the item's back (for islands and tables)."),
  on: { type: "integer", description: "For a hob, sink or tap: the item number of the base cabinet or island it sits in." },
  x: num("Plan x of the item's centre, cm."), y: num("Plan y of the item's centre, cm (grows southwards)."), rot: num("Rotation in degrees; 0 = front faces south, 90 = west, 180 = north, 270 = east."),
  fp: { type: ["string", "null"], description: "Front from get_catalog fronts (e.g. ikea-bodbyn, pl-frame55, bs-flatoak); null = as the kitchen." },
  color: { type: ["string", "null"], description: "Front colour: a #hex, wood:oak, wood:walnut, … or one of the front's colours; null = as the kitchen." },
  fin: str("Finish: matt, halvmatt or blank."), fstyle: str("Front style when fp is 'fri': slat, shaker, shakersmal, spegel, spar."),
  hs: str("Handle: stal, svart, knopp_stal, massing, knopp_svart, greppl, inget, or an IKEA handle key from get_catalog style options (ik_…)."), wt: str("Worktop: kvarts, marmor, betong, ek, granit, stal, or an IKEA worktop key (ik_…)."),
  sides: str("Island ends and back: wood:oak, wood:walnut, #hex …; empty = as the fronts."), hinge: str("Door hinges: l or r."),
  r: { description: "Corner radius in cm for tables and islands: one number, or four [back-left, back-right, front-right, front-left]." },
  dim: num("Lights: brightness 0–100 %."), tilt: num("Adjustable lights: tilt in degrees, up to the fitting's adj."), aim: num("Adjustable lights: direction of the tilt, 0–359° in the item's own plan (0 = towards its front)."),
};

export const TOOLS: Tool[] = [
  {
    name: "list_kitchens", title: "List kitchens",
    description: "Lists your own kitchens and the companies you belong to (with your role). Give org to list a company's kitchens instead.",
    inputSchema: S({ org: str("Company id to list that company's kitchens.") }),
    async run(c, a) {
      const org = a.org ? String(a.org) : null;
      if (org && !roleIn(c, org)) throw new ToolError("You're not in that company.");
      const list = await c.store.list({ owner: c.who.id, org });
      return {
        companies: Object.entries(c.who.orgs ?? {}).map(([id, o]) => ({ id, name: o.name, role: o.role, can_edit: o.role !== "basic" })),
        listing: org ? `Kitchens of ${c.who.orgs?.[org]?.name}` : "Your own kitchens",
        kitchens: list.map((r) => ({ kitchen_id: r.id, name: r.name, updated: new Date(r.updated).toISOString(), open_in_chopper: link(c, r.id) })),
      };
    },
  },
  {
    name: "get_kitchen", title: "Read a kitchen",
    description: "Reads a kitchen: its walls (A, B, C… with lengths, windows and doors), the variant's items with their wall and position, style, Chopper's checks (collisions, clearances, work triangle), stats and estimated cost. Item numbers are used by update_items and remove_items; read again after removing items.",
    inputSchema: S({ kitchen_id: KITCHEN, variant: VARIANT, include_surroundings: { type: "boolean", description: "Also return what is drawn around the kitchen (the rest of the floor) in full, and the kitchen's floor outline in plan coordinates." } }, ["kitchen_id"]),
    async run(c, a) { const r = await rowFor(c, a.kitchen_id); const d = parse(r); return summary(c, r, d, pickVariant(d, a.variant), !!a.include_surroundings); },
  },
  {
    name: "get_catalog", title: "Catalog",
    description: "What can be placed: IKEA METOD cabinets and free-size cabinets, appliances, islands, tables, chairs, plants and more, with keys, widths, depths and heights. With include_fronts, the fronts from IKEA, Superfront, Picky Living and Bucks and Spurs with colours and prices, and the style options for the whole kitchen.",
    inputSchema: S({ query: str("Words to look for in names and groups."), brand: { type: "string", enum: ["ikea", "free", "all"], description: "ikea = IKEA METOD only, free = free sizes." }, kind: str("base, wall, tall, island, table, chair, stool, appliance, hob, sink, hood, plant …"), include_fronts: { type: "boolean" } }),
    async run(_c, a) {
      const q = String(a.query || "").toLowerCase();
      const items = (cat.CATALOG as any[]).filter((x) => (!q || `${x.name} ${x.cat} ${x.key}`.toLowerCase().includes(q)) && (!a.kind || x.kind === a.kind) && (a.brand !== "ikea" || x.brand === "IKEA") && (a.brand !== "free" || x.brand !== "IKEA"))
        .map((x) => ({ key: x.key, name: x.name, group: x.cat, kind: x.kind, ...(x.brand ? { brand: x.brand } : {}), w: x.w, d: x.d, h: x.h, z0: x.z0, ...(x.widths ? { widths: x.widths } : {}), ...(x.depths ? { depths: x.depths } : {}), ...(x.heights ? { frame_heights: x.heights } : {}), ...(x.custom || x.free ? { any_size: true } : {}), ...(x.fixed ? { fixed: true } : {}), ...(x.kind === "light" ? { light: { mount: x.mount, lumen: x.lm, lumen_per: x.mount === "track" ? "spot" : x.mount === "linear" ? "metre" : "fixture", beam_deg: x.beam, cct_k: x.cct, cri: x.cri, tilt_max_deg: x.adj || 0, spec: x.spec } } : {}), ...(x.info ? { info: x.info } : {}) }));
      const out: Record<string, unknown> = { items };
      if (a.include_fronts) {
        out.fronts = (fronts.FRONTS as any[]).map((f) => ({ fp: f.id, maker: fronts.MAKERS[f.maker].name, name: f.name, material: f.material, style: f.style, price_60x80_sek: f.p, approx: !!f.approx, any_colour: !!f.custom, colours: f.colors.map((x: any[]) => ({ name: x[0], color: x[1] })) }));
        out.kitchen_style_options = Object.fromEntries(Object.entries(cat.STYLE_OPTIONS).map(([k, v]: [string, any]) => [k, v.map((o: any[]) => o[0])]));
        out.kitchen_style_note = "set_style takes fp (front for the whole kitchen) and fcol (its colour), or for fp 'fri': front (colour key) and frontstyle; plus finish, handle, worktop, floor, splash, wall.";
      }
      return out;
    },
  },
  {
    name: "create_kitchen", title: "New kitchen", write: true,
    description: "Makes a new kitchen. Either a template (rect, l, galley, open) or a rectangular room of width × depth cm, with windows, doors and openings on its walls. For a rectangle the walls are A (north), B (east), C (south), D (west). Saved among your own kitchens, or in a company where you are owner or Pro.",
    inputSchema: S({
      name: str("Name of the kitchen."), org: str("Company id to save it in."), template: { type: "string", enum: ["rect", "l", "galley", "open"] },
      width: num("Room width (west–east), cm."), depth: num("Room depth (north–south), cm."), height: num("Ceiling height, cm (default 250)."),
      holes: { type: "array", description: "Windows, doors and openings.", items: S({ type: { type: "string", enum: ["window", "door", "opening"] }, wall: str("A, B, C or D"), from_left: num("cm from the wall's left end, seen from the room"), width: num("cm"), sill: num("windows: cm above the floor"), head: num("top, cm above the floor") }, ["type", "wall", "width"]) },
    }, ["name"]),
    async run(c, a) {
      const org = a.org ? String(a.org) : null;
      if (org && !["owner", "pro"].includes(roleIn(c, org) ?? "")) throw new ToolError("You can only add kitchens to companies where you are owner or Pro.");
      if ((await c.store.count({ owner: c.who.id, org })) >= MAX_PROJECTS) throw new ToolError(`At most ${MAX_PROJECTS} kitchens.`);
      let spec: any;
      if (a.width || a.depth) {
        const w = Math.max(150, Math.min(2000, +a.width || 400)), dp = Math.max(150, Math.min(2000, +a.depth || 320));
        spec = { v: 1, name: a.name, height: +a.height || 250, thick: 12, floor: [[0, 0], [w, 0], [w, dp], [0, dp]], holes: [] };
      } else {
        spec = room.newProject(a.template || "rect").room; spec.name = a.name;
        if (a.height) spec.height = +a.height;
      }
      if (Array.isArray(a.holes) && a.holes.length) {
        room.setRoom(room.compileRoom({ ...spec, holes: [] }));
        const ws = walls(), E = room.edgesOf(room.cleanFloor(spec.floor));
        spec.holes = a.holes.map((h: any) => {
          const w = wallOf(ws, h.wall), e = E[w.i], width = Math.max(30, Math.min(w.L, +h.width));
          const fl = h.from_left !== undefined ? +h.from_left : (w.L - width) / 2;
          // spec holes are measured along the edge from its first corner
          const sameDir = e.d[0] * w.right[0] + e.d[1] * w.right[1] > 0;
          const t = sameDir ? fl : w.L - fl - width;
          const base = room.HOLE_TYPES[h.type];
          return { id: room.holeId(), type: h.type, edge: w.i, t: r1(t), w: width, sill: h.sill ?? base.sill, head: h.head ?? base.head };
        });
      }
      const v = { ...room.emptyVariant(), id: "v" + rid(6), name: "Variant 1" };
      const doc: Doc = { v: 1, room: spec, variants: [v] };
      const t = c.now(), id = rid(14);
      await c.store.insert({ id, owner: c.who.id, org, name: String(a.name).slice(0, 120), doc: JSON.stringify(doc), share: null, created: t, updated: t });
      const r = (await c.store.get(id))!;
      return summary(c, r, doc, v);
    },
  },
  {
    name: "add_items", title: "Place items", write: true,
    description: "Places catalog items in a variant. Put cabinets against a wall with wall + from_left (or from_right); items on the same wall without from_left continue to the right of the previous one in this call. Islands and tables: wall + distance_from_wall, or x, y, rot. Hobs and sinks: on = item number of their base cabinet or island. Answers with the kitchen as get_kitchen does, so check 'checks' for collisions.",
    inputSchema: S({ kitchen_id: KITCHEN, variant: VARIANT, items: { type: "array", minItems: 1, maxItems: 60, items: S({ key: str("Catalog key."), ...ITEM_FIELDS }, ["key"]) } }, ["kitchen_id", "items"]),
    async run(c, a) {
      const r = await rowFor(c, a.kitchen_id, true), d = parse(r), v = pickVariant(d, a.variant);
      setRoomFrom(d);
      const ws = walls(), warnings: string[] = [], cursor: Record<string, number> = {};
      for (const spec of a.items as any[]) {
        if (!CAT[spec.key]) throw new ToolError(`Unknown catalog key "${spec.key}". Use get_catalog.`);
        const def = CAT[spec.key], it: Item = { key: spec.key, x: 0, y: 0, rot: 0 };
        const s = { ...spec };
        if (s.wall && s.from_left === undefined && s.from_right === undefined && s.distance_from_wall === undefined) s.from_left = cursor[String(s.wall).toUpperCase()] ?? 0;
        if (!s.wall && s.on === undefined && s.x === undefined) throw new ToolError(`Say where ${def.name} goes: wall (+ from_left), on (for hobs and sinks), or x and y.`);
        applyFields(it, s, ws, v.items, warnings);
        if (s.wall) cursor[String(s.wall).toUpperCase()] = (s.from_left ?? (wallOf(ws, s.wall).L - (s.from_right ?? 0) - core.W(it))) + core.W(it);
        v.items.push(it);
      }
      await save(c, r, d);
      return { ...(warnings.length ? { warnings } : {}), ...summary(c, { ...r, doc: JSON.stringify(d) }, d, v) };
    },
  },
  {
    name: "update_items", title: "Change items", write: true,
    description: "Changes items by their item number (from get_kitchen): size, position (wall + from_left, or x/y/rot), front, colour, finish, handle, worktop, island sides, hinges, corner radius. A null value goes back to the kitchen's choice.",
    inputSchema: S({ kitchen_id: KITCHEN, variant: VARIANT, changes: { type: "array", minItems: 1, items: S({ item: { type: "integer" }, ...ITEM_FIELDS }, ["item"]) } }, ["kitchen_id", "changes"]),
    async run(c, a) {
      const r = await rowFor(c, a.kitchen_id, true), d = parse(r), v = pickVariant(d, a.variant);
      setRoomFrom(d);
      const ws = walls(), warnings: string[] = [];
      for (const ch of a.changes as any[]) {
        const it = v.items[ch.item];
        if (!it) throw new ToolError(`No item number ${ch.item}. The variant has ${v.items.length} items (0–${v.items.length - 1}).`);
        const { item: _i, ...rest } = ch;
        // moving along the same wall: keep the wall if only from_left is given
        if (rest.from_left !== undefined && rest.wall === undefined && rest.on === undefined) { const p = placeOf(it, ws); if (p) rest.wall = p.wall; }
        applyFields(it, rest, ws, v.items, warnings);
      }
      await save(c, r, d);
      return { ...(warnings.length ? { warnings } : {}), ...summary(c, { ...r, doc: JSON.stringify(d) }, d, v) };
    },
  },
  {
    name: "remove_items", title: "Remove items", write: true,
    description: "Removes items by item number. The numbers of later items move down; the answer has the new numbering.",
    inputSchema: S({ kitchen_id: KITCHEN, variant: VARIANT, items: { type: "array", minItems: 1, items: { type: "integer" } } }, ["kitchen_id", "items"]),
    async run(c, a) {
      const r = await rowFor(c, a.kitchen_id, true), d = parse(r), v = pickVariant(d, a.variant);
      const drop = new Set((a.items as number[]).map(Number));
      v.items = v.items.filter((_, i) => !drop.has(i));
      await save(c, r, d);
      return summary(c, { ...r, doc: JSON.stringify(d) }, d, v);
    },
  },
  {
    name: "set_style", title: "Kitchen style", write: true,
    description: "Sets the look of the whole variant: fp (front for all cabinets, e.g. ikea-havstorp), fcol (its colour), or for fp 'fri' front (colour key) and frontstyle; finish, handle, worktop, floor and floorRot (direction of the planks or tiles in whole degrees), splash, wall. Also adds own colours to the palette (palette_add) and the variant's note.",
    inputSchema: S({ kitchen_id: KITCHEN, variant: VARIANT, style: { type: "object", additionalProperties: true, description: "fp, fcol, front, frontColor (#hex for front 'egen'), frontstyle, finish, handle, worktop, floor, floorRot (whole degrees the floor pattern is turned, usually 0 or 90), splash, wall" }, palette_add: { type: "array", items: S({ name: str("Colour name"), color: str("#hex") }, ["name", "color"]) }, note: str("Variant description.") }, ["kitchen_id"]),
    async run(c, a) {
      const r = await rowFor(c, a.kitchen_id, true), d = parse(r), v = pickVariant(d, a.variant);
      const st = { ...cat.DEFAULT_STYLE, ...(v.style || {}) }, opts = cat.STYLE_OPTIONS;
      for (const [k, val] of Object.entries((a.style || {}) as Record<string, any>)) {
        if (k === "fp") { if (val && !fronts.FRONT[val]) throw new ToolError(`Unknown front "${val}".`); st.fp = val || "fri"; delete st.fcol; }
        else if (k === "fcol" || k === "frontColor") { if (!/^#[0-9a-f]{6}$/i.test(String(val)) && !/^wood:|^steel$/.test(String(val))) throw new ToolError(`${k} needs a #hex colour or wood:…`); st[k] = val; }
        else if (k === "floorRot") { const n = Math.round(Number(val)); if (!Number.isFinite(n)) throw new ToolError("floorRot needs whole degrees, e.g. 0 or 90."); st.floorRot = ((n % 360) + 360) % 360; }
        else if (opts[k]) { if (!opts[k].some((o: any[]) => o[0] === val)) throw new ToolError(`${k} can be ${opts[k].map((o: any[]) => o[0]).join(", ")}.`); st[k] = val; }
        else throw new ToolError(`Unknown style "${k}".`);
      }
      for (const p of (a.palette_add || []) as any[]) {
        if (!/^#[0-9a-f]{6}$/i.test(p.color)) throw new ToolError("palette colours need #hex.");
        st.palette = [...(st.palette || []).filter((x: any) => x.c.toLowerCase() !== p.color.toLowerCase()), { n: String(p.name).slice(0, 60), c: p.color.toUpperCase() }];
      }
      v.style = st;
      if (a.note !== undefined) v.note = String(a.note).slice(0, 2000);
      await save(c, r, d);
      return summary(c, { ...r, doc: JSON.stringify(d) }, d, v);
    },
  },
  {
    name: "manage_variants", title: "Variants", write: true,
    description: "Adds a variant (empty, or a copy of another with from), renames one, or deletes one. Variants let you compare layouts side by side in Chopper.",
    inputSchema: S({ kitchen_id: KITCHEN, action: { type: "string", enum: ["add", "copy", "rename", "delete"] }, variant: str("The variant to copy, rename or delete."), name: str("Name of the new or renamed variant.") }, ["kitchen_id", "action"]),
    async run(c, a) {
      const r = await rowFor(c, a.kitchen_id, true), d = parse(r);
      let v: Variant;
      if (a.action === "add" || a.action === "copy") {
        const src = a.action === "copy" ? pickVariant(d, a.variant) : null;
        v = src ? JSON.parse(JSON.stringify(src)) : { ...room.emptyVariant() };
        v.id = "v" + rid(6); v.name = String(a.name || (src ? `${src.name} (kopia)` : `Variant ${d.variants.length + 1}`)).slice(0, 80);
        d.variants.push(v);
      } else if (a.action === "rename") { v = pickVariant(d, a.variant); v.name = String(a.name || v.name).slice(0, 80); }
      else {
        if (d.variants.length < 2) throw new ToolError("A kitchen keeps at least one variant.");
        const gone = pickVariant(d, a.variant); d.variants = d.variants.filter((x) => x !== gone); v = d.variants[0];
      }
      await save(c, r, d);
      return summary(c, { ...r, doc: JSON.stringify(d) }, d, v);
    },
  },
  {
    name: "update_room", title: "Room", write: true,
    description: "Changes the room: ceiling height, adds or removes windows, doors and openings on its walls (for rooms drawn in Chopper; imported plans only take height), and draws the rest of the floor around the kitchen (surroundings). Removing uses the hole's wall and from_left from get_kitchen. Surroundings are in plan coordinates (cm, y southwards; get_kitchen with include_surroundings gives the kitchen outline and what is drawn now) and replace what was there: other rooms' walls as polygons (leave gaps where windows, doors and openings are, and don't repeat the kitchen's own walls), windows and openings as rectangles in those gaps, floor areas, low blocks (a stove, a cabinet) and room names. They show in the plan and 3D and cast shadows in the light study; with whole_floor the windows of every room light the floor and the openings between rooms are passages, not light sources.",
    inputSchema: S({ kitchen_id: KITCHEN, height: num("Ceiling height, cm."),
      surroundings: {
        type: ["object", "null"], additionalProperties: false, description: "The rest of the floor around the kitchen; null removes it.",
        properties: {
          walls: { type: "array", description: "Wall polygons, each a list of [x, y] corners in cm.", items: { type: "array", items: { type: "array", items: { type: "number" } } } },
          windows: { type: "array", items: S({ id: str("Keep the id from include_surroundings when redrawing."), name: str("Name"), x: num("Left edge, cm"), y: num("Top edge, cm"), w: num("Size in x, cm"), h: num("Size in y, cm"), inner: { type: "string", enum: ["n", "e", "s", "w"], description: "The side facing into the house." }, sill: num("cm above the floor"), head: num("cm above the floor"), sashes: num("1–4") }, ["x", "y", "w", "h", "inner"]) },
          openings: { type: "array", items: S({ id: str("Keep the id from include_surroundings when redrawing."), name: str("Name"), x: num("cm"), y: num("cm"), w: num("cm"), h: num("cm"), head: num("cm above the floor"), door: { type: "boolean" }, exterior: { type: "boolean", description: "An outside door." } }, ["x", "y", "w", "h"]) },
          floors: { type: "array", description: "Floor areas, each a polygon of [x, y] corners; tile = a tiled floor.", items: S({ poly: { type: "array", items: { type: "array", items: { type: "number" } } }, tile: { type: "boolean" } }, ["poly"]) },
          blocks: { type: "array", items: S({ kind: { type: "string", enum: ["box", "toilet"] }, name: str("What it is"), x: num("cm"), y: num("cm"), w: num("cm"), d: num("cm"), h: num("Height, cm") }, ["x", "y", "w", "d"]) },
          rooms: { type: "array", description: "Room names written in the plan.", items: S({ name: str("Name"), x: num("cm"), y: num("cm"), size: num("Text size, default 12") }, ["name", "x", "y"]) },
          stairs: { type: "array", description: "Stair areas, polygons.", items: { type: "array", items: { type: "array", items: { type: "number" } } } },
          whole_floor: { type: "boolean", description: "The whole floor is drawn, every room with its windows." },
        },
      }, add_holes: { type: "array", items: S({ type: { type: "string", enum: ["window", "door", "opening"] }, wall: str("Wall letter"), from_left: num("cm"), width: num("cm"), sill: num("cm"), head: num("cm") }, ["type", "wall", "width"]) }, remove_holes: { type: "array", items: S({ wall: str("Wall letter"), from_left: num("cm, as get_kitchen gives it") }, ["wall", "from_left"]) } }, ["kitchen_id"]),
    async run(c, a) {
      const r = await rowFor(c, a.kitchen_id, true), d = parse(r);
      if (a.height) d.room.height = Math.max(200, Math.min(500, +a.height));
      if ((a.add_holes?.length || a.remove_holes?.length || a.surroundings !== undefined) && (d.room.raw || !d.room.floor)) throw new ToolError("This room is an imported plan; its windows and doors are changed in Chopper's Room mode.");
      // some clients send an object argument as JSON text; anything else that isn't an object is refused, never saved as empty
      let sur = a.surroundings;
      if (typeof sur === "string") { try { sur = JSON.parse(sur); } catch { throw new ToolError("surroundings must be an object (or null to remove them)."); } }
      if (sur !== undefined && sur !== null && (typeof sur !== "object" || Array.isArray(sur))) throw new ToolError("surroundings must be an object (or null to remove them).");
      if (sur === null) delete (d.room as any).context;
      else if (sur) (d.room as any).context = surroundingsFrom(sur);
      setRoomFrom(d);
      const ws = walls(), E = room.edgesOf(room.cleanFloor(d.room.floor || []));
      const fl = (h: any, w: Wall) => { const e = E[w.i]; const same = e.d[0] * w.right[0] + e.d[1] * w.right[1] > 0; return same ? h.t : w.L - h.t - h.w; };
      for (const rm of (a.remove_holes || []) as any[]) {
        const w = wallOf(ws, rm.wall), before = d.room.holes.length;
        d.room.holes = d.room.holes.filter((h: any) => !(h.edge === w.i && Math.abs(fl(h, w) - +rm.from_left) < 3));
        if (d.room.holes.length === before) throw new ToolError(`No window, door or opening ${rm.from_left} cm from the left on wall ${w.letter}.`);
      }
      for (const h of (a.add_holes || []) as any[]) {
        const w = wallOf(ws, h.wall), e = E[w.i], width = Math.max(30, Math.min(w.L, +h.width));
        const left = h.from_left !== undefined ? +h.from_left : (w.L - width) / 2;
        const same = e.d[0] * w.right[0] + e.d[1] * w.right[1] > 0, base = room.HOLE_TYPES[h.type];
        d.room.holes.push({ id: room.holeId(), type: h.type, edge: w.i, t: r1(same ? left : w.L - left - width), w: width, sill: h.sill ?? base.sill, head: h.head ?? base.head });
      }
      await save(c, r, d);
      return summary(c, { ...r, doc: JSON.stringify(d) }, d, d.variants[0]);
    },
  },
  {
    name: "get_shopping_list", title: "Shopping list",
    description: "The shopping list of a variant: IKEA METOD frames, drawers, hinges and legs, fronts from the chosen makers with sizes and colours, handles, worktop, appliances and furniture, with estimated prices in SEK (\"approx\" means estimated). Lines without a price have unit_sek null.",
    inputSchema: S({ kitchen_id: KITCHEN, variant: VARIANT }, ["kitchen_id"]),
    async run(c, a) {
      const r = await rowFor(c, a.kitchen_id), d = parse(r), v = pickVariant(d, a.variant);
      setRoomFrom(d);
      const V = { ...v, style: { ...cat.DEFAULT_STYLE, ...(v.style || {}) } };
      const L = fronts.shoppingList(V, { defOf: core.defOf, W: core.W, D: core.D, H: core.H, kindOf: core.kindOf });
      return { variant: v.name, total_sek: L.total, lines_without_price: L.missing, lines: L.lines.map((l: any) => ({ section: l.sec, qty: l.qty, name: l.name, detail: l.detail, unit_sek: l.unit, sum_sek: l.sum, approx: !!l.approx && !l.mine, source: l.src || null })) };
    },
  },
  {
    name: "copy_kitchen", title: "Copy a kitchen", write: true,
    description: "Copies a kitchen (for example one you may only view) into your own kitchens or a company where you are owner or Pro.",
    inputSchema: S({ kitchen_id: KITCHEN, name: str("Name of the copy."), org: str("Company id to put the copy in.") }, ["kitchen_id"]),
    async run(c, a) {
      const r = await rowFor(c, a.kitchen_id), org = a.org ? String(a.org) : null;
      if (org && !["owner", "pro"].includes(roleIn(c, org) ?? "")) throw new ToolError("You can only add kitchens to companies where you are owner or Pro.");
      const t = c.now(), id = rid(14);
      await c.store.insert({ id, owner: c.who.id, org, name: String(a.name || `${r.name} (kopia)`).slice(0, 120), doc: r.doc, share: null, created: t, updated: t });
      const n = (await c.store.get(id))!, d = parse(n);
      return summary(c, n, d, d.variants[0]);
    },
  },
];
