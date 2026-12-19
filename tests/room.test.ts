import { describe, expect, it } from "vitest";
import { compileRoom, TEMPLATES, moveEdge, splitEdge, cleanFloor, remapHoles, isSimple, edgesOf, editableFromRaw } from "../src/planner/room.js";

describe("room compile", () => {
  it("builds closed walls with a gap for each hole, and windows facing the room", () => {
    const spec = TEMPLATES[0].make(); // 400 x 320, window on the south wall, door on the west wall
    const r = compileRoom(spec);
    expect(r.windows).toHaveLength(1);
    expect(r.openings).toHaveLength(1);
    expect(r.windows[0].inner).toBe("n"); // south wall: the room is to the north
    expect(r.windows[0].y).toBe(320);
    expect(r.openings[0].door).toBe(true);
    // 4 walls, two of them split by a hole
    expect(r.walls).toHaveLength(6);
    // the outer corners are closed: the wall box spans the room plus the thickness on each side
    expect(r.box).toEqual([-12, -12, 424, 344]);
  });
  it("keeps every template a simple orthogonal outline", () => {
    for (const t of TEMPLATES) {
      const s = t.make();
      expect(isSimple(s.floor)).toBe(true);
      for (const e of edgesOf(s.floor)) expect(Math.abs(e.d[0]) === 1 || Math.abs(e.d[1]) === 1).toBe(true);
      expect(() => compileRoom(s)).not.toThrow();
    }
  });
  it("splits a wall into a movable step, and cleans it away again", () => {
    const F = [[0, 0], [400, 0], [400, 300], [0, 300]];
    const S = splitEdge(F, 0);
    expect(S).toHaveLength(6);
    const M = moveEdge(S, 2, [0, 50]); // the right half of the north wall, 50 cm into the room
    expect(isSimple(M)).toBe(true);
    expect(cleanFloor(M)).toHaveLength(6);
    expect(cleanFloor(S)).toHaveLength(4);
  });
  it("moves holes to the matching wall when the outline changes", () => {
    const F = [[0, 0], [400, 0], [400, 300], [0, 300]];
    const S = splitEdge(F, 0);
    const holes = remapHoles([{ id: "h", type: "window", edge: 0, t: 300, w: 60 }], F, S);
    expect(holes[0].edge).toBe(2);
    expect(holes[0].t).toBe(100);
  });
});

describe('editableFromRaw', () => {
  // a 300 × 200 kitchen: 10 cm walls, 20 cm to the east, a window in the south wall and a wall
  // further away that belongs to another room
  const raw = {
    kitchen: [[0, 0], [300, 0], [300, 200], [0, 200]],
    walls: [
      [[-10, -10], [320, -10], [320, 0], [-10, 0]],
      [[300, 0], [320, 0], [320, 210], [300, 210]],
      [[-10, 200], [100, 200], [100, 210], [-10, 210]],
      [[220, 200], [300, 200], [300, 210], [220, 210]],
      [[-10, 0], [0, 0], [0, 200], [-10, 200]],
      [[-10, -10], [-10, -200], [0, -200], [0, -10]],
    ],
    windows: [{ id: 'w1', name: 'Fönster', x: 100, y: 200, w: 120, h: 10, inner: 'n', sill: 85, head: 220 }],
    openings: [],
    areas: [], blocks: [], labels: [],
  };
  it('measures the walls, turns the window into a hole and keeps the rest as context', () => {
    const s = editableFromRaw({ name: 'K', height: 250, raw, north: 30 });
    expect(s).not.toBeNull();
    expect(s.raw).toBeUndefined();
    expect(s.north).toBe(30);
    expect(s.thicks).toEqual([10, 20, 10, 10]);
    expect(s.holes).toEqual([expect.objectContaining({ id: 'w1', type: 'window', edge: 2, w: 120, sill: 85, head: 220 })]);
    expect(s.context.walls.length).toBe(1);
    const c = compileRoom(s);
    expect(c.editable).toBe(true);
    expect(c.windows.map((w: { inner: string }) => w.inner)).toEqual(['n']);
  });
});
