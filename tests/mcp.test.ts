import { describe, it, expect } from "vitest";
import { serveMcp } from "../src/server/mcp";
import { memoryStore } from "../src/server/store";
import type { Who } from "../src/server/api";

const KEY = "ck_" + "a".repeat(40), BASIC = "ck_" + "b".repeat(40);
const people: Record<string, Who> = {
  [KEY]: { id: "anna", role: "member", orgs: { acme: { name: "Acme", role: "owner" }, other: { name: "Other", role: "basic" } } },
  [BASIC]: { id: "cia", role: "member", orgs: { acme: { name: "Acme", role: "basic" } } },
};
const store = memoryStore();
let t = 1_000_000;
let n = 0;
async function call(key: string, name: string, args: object = {}, method = "tools/call") {
  const req = new Request("https://x.se/chopper/api/mcp", { method: "POST", headers: { authorization: `Bearer ${key}`, "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: ++n, method, params: method === "tools/call" ? { name, arguments: args } : {} }) });
  const res = await serveMcp(req, { store, who: async (k) => people[k] ?? null, base: "https://x.se/chopper", now: () => (t += 1000) });
  const j: any = await res.json();
  return { status: res.status, j, out: j.result?.structuredContent, err: j.result?.isError ? j.result.content[0].text : null };
}

describe("Chopper MCP", () => {
  it("answers initialize and lists the tools", async () => {
    const i = await call(KEY, "", {}, "initialize");
    expect(i.j.result.serverInfo.name).toBe("chopper");
    const l = await call(KEY, "", {}, "tools/list");
    expect(l.j.result.tools.map((x: any) => x.name)).toContain("add_items");
    expect((await call("ck_" + "z".repeat(40), "list_kitchens")).status).toBe(401);
  });
  it("builds a kitchen from a conversation: room, cabinets along a wall, a hob, style and a shopping list", async () => {
    const c = await call(KEY, "create_kitchen", { name: "Testkök", org: "acme", width: 420, depth: 320, holes: [{ type: "window", wall: "C", width: 120 }, { type: "door", wall: "D", from_left: 20, width: 90 }] });
    expect(c.err).toBeNull();
    const id = c.out.kitchen_id;
    expect(c.out.room.walls.map((w: any) => [w.wall, w.length, w.faces])).toEqual([["A", 420, "north"], ["B", 320, "east"], ["C", 420, "south"], ["D", 320, "west"]]);
    expect(c.out.room.walls[2].holes[0]).toMatchObject({ type: "window", from_left: 150, width: 120 });
    const a = await call(KEY, "add_items", { kitchen_id: id, items: [
      { key: "m_b_d3", wall: "A", from_left: 0 }, { key: "m_b_door", wall: "A", w: 60 }, { key: "m_b_sink", wall: "A" }, { key: "m_w_door", wall: "A", from_left: 0, h: 80 },
    ] });
    expect(a.err).toBeNull();
    const its = a.out.variant.items;
    expect(its.map((i: any) => [i.key, i.wall, i.from_left])).toEqual([["m_b_d3", "A", 0], ["m_b_door", "A", 60], ["m_b_sink", "A", 120], ["m_w_door", "A", 0]]);
    expect(its[0]).toMatchObject({ rot: 0, y: 30 }); // back to the north wall, front facing south into the room
    expect(a.out.checks.filter((x: any) => x.title === "Krock")).toEqual([]);
    const hob = await call(KEY, "add_items", { kitchen_id: id, items: [{ key: Object.keys((await import("../src/planner/catalog.js")).CAT).find((k) => (k as string).startsWith("hob")), on: 1 }] });
    expect(hob.err).toBeNull();
    expect(hob.out.variant.items[4].on).toBe(1);
    const s = await call(KEY, "set_style", { kitchen_id: id, style: { fp: "ikea-havstorp", worktop: "ek", floor: "fiskben" }, palette_add: [{ name: "Salvia", color: "#9daa94" }] });
    expect(s.out.variant.style).toMatchObject({ fp: "ikea-havstorp", worktop: "ek", floor: "fiskben", palette: [{ n: "Salvia", c: "#9DAA94" }] });
    const u = await call(KEY, "update_items", { kitchen_id: id, changes: [{ item: 0, fp: "bs-flatoak" }, { item: 2, from_left: 300 }] });
    expect(u.out.variant.items[0].fp).toBe("bs-flatoak");
    expect(u.out.variant.items[2]).toMatchObject({ wall: "A", from_left: 300 });
    const list = await call(KEY, "get_shopping_list", { kitchen_id: id });
    expect(list.out.total_sek).toBeGreaterThan(3000);
    expect(list.out.lines.some((l: any) => l.name.includes("Flat Oak"))).toBe(true);
    const v = await call(KEY, "manage_variants", { kitchen_id: id, action: "copy", name: "Med ö" });
    expect(v.out.variants.length).toBe(2);
    const r = await call(KEY, "remove_items", { kitchen_id: id, variant: "Med ö", items: [3] });
    expect(r.out.variant.items.length).toBe(4);
    expect((await call(KEY, "get_kitchen", { kitchen_id: id })).out.variant.items.length).toBe(5); // the first variant is unchanged
    expect((await store.versions(id)).length).toBeGreaterThan(3); // every change left a backup
    // Basic in Acme: reads, can't change, can copy to their own
    expect((await call(BASIC, "get_kitchen", { kitchen_id: id })).err).toBeNull();
    expect((await call(BASIC, "add_items", { kitchen_id: id, items: [{ key: "m_b_door", wall: "B" }] })).err).toMatch(/Basic/);
    const cp = await call(BASIC, "copy_kitchen", { kitchen_id: id });
    expect(cp.out.can_edit).toBe(true);
    expect((await call(KEY, "create_kitchen", { name: "x", org: "other" })).err).toMatch(/owner or Pro/);
  });
  it("explains mistakes so the agent can correct itself", async () => {
    const c = await call(KEY, "create_kitchen", { name: "Fel", template: "galley" });
    const id = c.out.kitchen_id;
    expect((await call(KEY, "add_items", { kitchen_id: id, items: [{ key: "nope", wall: "A" }] })).err).toMatch(/Unknown catalog key/);
    expect((await call(KEY, "add_items", { kitchen_id: id, items: [{ key: "m_b_door", wall: "Q" }] })).err).toMatch(/No wall "Q"/);
    const w = await call(KEY, "add_items", { kitchen_id: id, items: [{ key: "m_b_door", wall: "A", w: 55 }] });
    expect(w.out.warnings[0]).toMatch(/comes in/);
  });
  it("draws the rest of the floor around the kitchen, and keeps it apart from the kitchen's own walls", async () => {
    const id = (await call(KEY, "create_kitchen", { name: "Med våning", width: 400, depth: 300, holes: [{ type: "opening", wall: "D", width: 120 }] })).out.kitchen_id;
    const g = await call(KEY, "get_kitchen", { kitchen_id: id, include_surroundings: true });
    expect(g.out.room.surroundings).toBeNull();
    expect(g.out.room.kitchen_outline).toHaveLength(4);
    const S = { walls: [[[-310, -12], [-300, -12], [-300, 312], [-310, 312]]], windows: [{ id: "w-v", name: "Fönster väst", x: -310, y: 100, w: 10, h: 120, inner: "e" }],
      openings: [{ x: -310, y: 250, w: 10, h: 40, door: true, exterior: true }], floors: [{ poly: [[-300, 0], [0, 0], [0, 300], [-300, 300]] }],
      blocks: [{ name: "Kamin", x: -250, y: 20, w: 50, d: 50, h: 200 }], rooms: [{ name: "Vardagsrum", x: -150, y: 150 }], whole_floor: true };
    const u = await call(KEY, "update_room", { kitchen_id: id, surroundings: S });
    expect(u.err).toBeNull();
    expect(u.out.room.surroundings).toEqual({ walls: 1, windows: 1, openings: 1, rooms: ["VARDAGSRUM"], whole_floor: true });
    expect(u.out.room.walls.find((w: any) => w.wall === "D").holes).toHaveLength(1); // the kitchen's own opening, not the other room's window
    const full = (await call(KEY, "get_kitchen", { kitchen_id: id, include_surroundings: true })).out.room.surroundings;
    expect(full.windows[0]).toMatchObject({ id: "w-v", inner: "e", other: true });
    expect(full.complete).toBe(true);
    expect((await call(KEY, "update_room", { kitchen_id: id, surroundings: { walls: [[[0, 0], [1, 1]]] } })).err).toMatch(/3–400 corners/);
    // sent as JSON text by some clients: read the same way; anything else is refused and nothing is lost
    expect((await call(KEY, "update_room", { kitchen_id: id, surroundings: JSON.stringify(S) })).out.room.surroundings.walls).toBe(1);
    expect((await call(KEY, "update_room", { kitchen_id: id, surroundings: 5 })).err).toMatch(/must be an object/);
    expect((await call(KEY, "get_kitchen", { kitchen_id: id })).out.room.surroundings.walls).toBe(1);
    expect((await call(KEY, "update_room", { kitchen_id: id, surroundings: null })).out.room.surroundings).toBeUndefined();
  });
  it("puts lights in the ceiling, prices them, and lets brightness and direction be set", async () => {
    const id = (await call(KEY, "create_kitchen", { name: "Med lampor", width: 400, depth: 300, height: 260 })).out.kitchen_id;
    const a = await call(KEY, "add_items", { kitchen_id: id, items: [
      { key: "sm_smart_kup82", x: 100, y: 100 }, { key: "hal_globe_pendant", x: 200, y: 150, z0: 160 },
      { key: "hal_optic_track", x: 200, y: 60, w: 260 }, { key: "ik_mittled_list60", wall: "A", from_left: 100 } ] });
    expect(a.err).toBeNull();
    const L = a.out.variant.items.filter((i: any) => i.kind === "light");
    expect(L.find((i: any) => i.key === "sm_smart_kup82").z0).toBe(259);      // i taket: 260 − 1 (armaturens höjd)
    expect(L.find((i: any) => i.key === "hal_optic_track").z0).toBe(250.7);   // skenan också: 260 − 9,3
    expect(L.find((i: any) => i.key === "hal_globe_pendant").z0).toBe(160);   // pendeln där den hänger
    expect(a.out.checks.filter((c: any) => c.title === "Krock")).toHaveLength(0);
    const kup = L.find((i: any) => i.key === "sm_smart_kup82").item;
    const u = await call(KEY, "update_items", { kitchen_id: id, changes: [{ item: kup, dim: 40, tilt: 20, aim: 90 }] });
    expect(u.out.variant.items[kup]).toMatchObject({ dim: 40, tilt: 20, aim: 90 });
    const shop = (await call(KEY, "get_shopping_list", { kitchen_id: id })).out;
    const txt = JSON.stringify(shop);
    expect(txt).toContain("Belysning");
    expect(txt).toContain("Smart Kup 82");
    expect(txt).toContain("4 spotar"); // 260 cm skena: en spot per ~65 cm
    const cat = (await call(KEY, "get_catalog", { query: "Minude" })).out;
    expect(JSON.stringify(cat)).toContain('"beam_deg":29');
  });
  it("turns the floor pattern in whole degrees", async () => {
    const id = (await call(KEY, "create_kitchen", { name: "Golv", width: 400, depth: 300 })).out.kitchen_id;
    const r = await call(KEY, "set_style", { kitchen_id: id, style: { floor: "fiskben", floorRot: 89.6 } });
    expect(r.err).toBeNull();
    const k = (await call(KEY, "get_kitchen", { kitchen_id: id })).out;
    expect(JSON.stringify(k)).toContain('"floorRot":90');
    expect((await call(KEY, "set_style", { kitchen_id: id, style: { floorRot: -90 } })).err).toBeNull();
    expect(JSON.stringify((await call(KEY, "get_kitchen", { kitchen_id: id })).out)).toContain('"floorRot":270');
  });
});
