import { describe, expect, it } from "vitest";
import { compileRoom, TEMPLATES, moveEdge, splitEdge, cleanFloor, remapHoles, isSimple, edgesOf } from "../src/planner/room.js";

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
