import { describe, expect, it } from "vitest";
import { handleApi } from "../src/server/api";
import { memoryStore } from "../src/server/store";

const store = memoryStore();
const deps = {
  store,
  user: async (r: Request) => {
    const u = r.headers.get("x-user");
    return u ? { id: u, role: u === "boss" ? ("admin" as const) : ("member" as const), orgs: {} } : null;
  },
};
const call = async (method: string, path: string, user: string, body?: unknown) => {
  const res = (await handleApi(new Request(`https://www.nassau.se/chopper/api/${path}`, { method, headers: { "x-user": user }, body: body ? JSON.stringify(body) : undefined }), deps))!;
  return { status: res.status, body: await res.json() };
};
const doc = { v: 1, room: { floor: [[0, 0], [100, 0], [100, 100], [0, 100]] }, variants: [{ id: "v1", items: [] }] };

describe("usage for the people admin", () => {
  it("notes who used Chopper and counts their kitchens; only admins may read it", async () => {
    await call("POST", "projects", "eva", { name: "Evas kök", doc });
    expect((await call("GET", "usage", "eva")).status).toBe(403);
    const r = await call("GET", "usage", "boss");
    expect(r.status).toBe(200);
    expect(r.body.users.eva.kitchens).toBe(1);
    expect(r.body.users.eva.last).toBeGreaterThan(0);
    expect(r.body.users.eva.last_mcp).toBeNull();
    expect(r.body.users.ghost).toBeUndefined();
  });
});
