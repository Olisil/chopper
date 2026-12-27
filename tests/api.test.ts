import { describe, expect, it } from "vitest";
import { handleApi } from "../src/server/api";
import { memoryStore } from "../src/server/store";
import { ISSUER, verifyClerkToken } from "../src/server/jwt";

const store = memoryStore();
const deps = {
  store,
  user: async (r: Request) => {
    const u = r.headers.get("x-user");
    // Company "acme": anna owns it, bo is Pro, cia is Basic; dag is not in it.
    const orgs: Record<string, Record<string, { name: string; role: "owner" | "pro" | "basic" }>> = {
      anna: { acme: { name: "Acme", role: "owner" } }, bo: { acme: { name: "Acme", role: "pro" } }, cia: { acme: { name: "Acme", role: "basic" } },
    };
    return u ? { id: u, role: u === "nobody" ? null : ("member" as const), orgs: orgs[u] ?? {} } : null;
  },
};
const call = async (method: string, path: string, user: string | null, body?: unknown) => {
  const headers: Record<string, string> = {};
  if (user) headers["x-user"] = user;
  const res = (await handleApi(new Request(`https://www.nassau.se/chopper/api/${path}`, { method, headers, body: body ? JSON.stringify(body) : undefined }), deps))!;
  return { status: res.status, body: await res.json() };
};
const doc = { v: 1, room: { floor: [[0, 0], [100, 0], [100, 100], [0, 100]] }, variants: [{ id: "v1", items: [] }] };

describe("projects API", () => {
  it("needs sign-in and access to Chopper for projects, but not for health", async () => {
    expect((await call("GET", "health", null)).body).toEqual({ ok: true, db: true });
    expect((await call("GET", "projects", null)).status).toBe(401);
    expect((await call("GET", "projects", "nobody")).status).toBe(403);
  });
  it("creates, lists, reads, updates and deletes for the owner only", async () => {
    const c = await call("POST", "projects", "anna", { name: "Köket", doc });
    expect(c.status).toBe(201);
    const id = c.body.id as string;
    expect((await call("GET", "projects", "anna")).body.projects).toHaveLength(1);
    expect((await call("GET", "projects", "bo")).body.projects).toHaveLength(0);
    expect((await call("GET", `projects/${id}`, "bo")).status).toBe(404);
    expect((await call("PUT", `projects/${id}`, "bo", { name: "x", doc })).status).toBe(404);
    expect((await call("PUT", `projects/${id}`, "anna", { name: "Nytt namn", doc })).status).toBe(200);
    expect((await call("GET", `projects/${id}`, "anna")).body.name).toBe("Nytt namn");
    expect((await call("DELETE", `projects/${id}`, "bo")).status).toBe(404);
    expect((await call("DELETE", `projects/${id}`, "anna")).status).toBe(200);
    expect((await call("GET", "projects", "anna")).body.projects).toHaveLength(0);
  });
  it("rejects documents without a room or variants", async () => {
    expect((await call("POST", "projects", "anna", { name: "x", doc: { v: 1 } })).status).toBe(400);
    expect((await call("POST", "projects", "anna", { name: "", doc })).status).toBe(400);
  });
  it("shares with a link anyone can read, until the owner stops sharing", async () => {
    const id = (await call("POST", "projects", "anna", { name: "Delat", doc })).body.id;
    const t1 = (await call("POST", `projects/${id}/share`, "anna")).body.token;
    const t2 = (await call("POST", `projects/${id}/share`, "anna")).body.token;
    expect(t1).toBe(t2);
    expect((await call("GET", `shared/${t1}`, null)).status).toBe(401);
    expect((await call("GET", `shared/${t1}`, "nobody")).status).toBe(403);
    const s = await call("GET", `shared/${t1}`, "bo");
    expect(s.status).toBe(200);
    expect(s.body.name).toBe("Delat");
    expect(s.body.doc.variants).toHaveLength(1);
    expect((await call("POST", `projects/${id}/share`, "bo")).status).toBe(404);
    await call("DELETE", `projects/${id}/share`, "anna");
    expect((await call("GET", `shared/${t1}`, "bo")).status).toBe(404);
  });
});

describe("automatic backups", () => {
  it("keeps the state before each change, restores it, and brings back a deleted kitchen", async () => {
    let t = 1000;
    const d2 = { ...deps, now: () => (t += 1000) };
    const c2 = async (method: string, path: string, user: string, body?: unknown) => {
      const res = (await handleApi(new Request(`https://www.nassau.se/chopper/api/${path}`, { method, headers: { "x-user": user }, body: body ? JSON.stringify(body) : undefined }), d2))!;
      return { status: res.status, body: await res.json() };
    };
    const docA = { ...doc, variants: [{ id: "v1", items: [{ key: "a" }] }] };
    const docB = { ...doc, variants: [{ id: "v1", items: [{ key: "b" }] }] };
    const id = (await c2("POST", "projects", "eva", { name: "K", doc: docA })).body.id as string;
    await c2("PUT", `projects/${id}`, "eva", { name: "K", doc: docA }); // samma innehåll: ingen backup
    expect((await c2("GET", `projects/${id}/versions`, "eva")).body.versions).toHaveLength(0);
    await c2("PUT", `projects/${id}`, "eva", { name: "K", doc: docB });
    const vs = (await c2("GET", `projects/${id}/versions`, "eva")).body.versions;
    expect(vs).toHaveLength(1);
    expect((await c2("GET", `projects/${id}/versions`, "bo")).status).toBe(404);
    expect((await c2("GET", `projects/${id}/versions/${vs[0].id}`, "eva")).body.doc.variants[0].items[0].key).toBe("a");
    expect((await c2("POST", `projects/${id}/versions/${vs[0].id}/restore`, "eva")).status).toBe(200);
    expect((await c2("GET", `projects/${id}`, "eva")).body.doc.variants[0].items[0].key).toBe("a");
    expect((await c2("GET", `projects/${id}/versions`, "eva")).body.versions.map((v: { reason: string }) => v.reason)).toEqual(["restore", "save"]);
    await c2("DELETE", `projects/${id}`, "eva");
    const trash = (await c2("GET", "trash", "eva")).body.deleted;
    expect(trash).toHaveLength(1);
    expect((await c2("GET", "trash", "bo")).body.deleted).toHaveLength(0);
    expect((await c2("POST", `trash/${trash[0].id}/restore`, "bo")).status).toBe(404);
    const back = await c2("POST", `trash/${trash[0].id}/restore`, "eva");
    expect(back.body.id).toBe(id);
    expect((await c2("GET", `projects/${id}`, "eva")).body.doc.variants[0].items[0].key).toBe("a");
    expect((await c2("GET", "trash", "eva")).body.deleted).toHaveLength(0);
  });
});

describe("Clerk token check", () => {
  const enc = (o: unknown) => Buffer.from(JSON.stringify(o)).toString("base64url");
  async function setup() {
    const kp = (await crypto.subtle.generateKey({ name: "RSASSA-PKCS1-v1_5", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" }, true, ["sign", "verify"])) as CryptoKeyPair;
    const jwk = { ...(await crypto.subtle.exportKey("jwk", kp.publicKey)), kid: "k1" };
    const sign = async (claims: object, kid = "k1") => {
      const h = enc({ alg: "RS256", kid, typ: "JWT" }), p = enc(claims);
      const sig = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", kp.privateKey, new TextEncoder().encode(`${h}.${p}`));
      return `${h}.${p}.${Buffer.from(sig).toString("base64url")}`;
    };
    return { sign, keys: async () => [jwk] };
  }
  it("accepts a valid token and rejects tampered, expired or foreign ones", async () => {
    const { sign, keys } = await setup();
    const now = 1_800_000_000;
    const good = await sign({ sub: "user_1", iss: ISSUER, exp: now + 60, azp: "https://www.nassau.se" });
    expect(await verifyClerkToken(good, now, keys)).toBe("user_1");
    expect(await verifyClerkToken(good.slice(0, -4) + "AAAA", now, keys)).toBeNull();
    expect(await verifyClerkToken(await sign({ sub: "u", iss: ISSUER, exp: now - 60 }), now, keys)).toBeNull();
    expect(await verifyClerkToken(await sign({ sub: "u", iss: "https://evil.example", exp: now + 60 }), now, keys)).toBeNull();
    expect(await verifyClerkToken(await sign({ sub: "u", iss: ISSUER, exp: now + 60, azp: "https://evil.example" }), now, keys)).toBeNull();
    expect(await verifyClerkToken(await sign({ sub: "u", iss: ISSUER, exp: now + 60 }, "other"), now, keys)).toBeNull();
    expect(await verifyClerkToken(null, now, keys)).toBeNull();
  });
});

describe("access from Probe", () => {
  it("asks Probe once a minute and trusts only an answer about the same person", async () => {
    const { chopperRole } = await import("../src/server/access");
    let calls = 0;
    const probe = (role: string | null, id = "u1") => (async () => { calls++; return new Response(JSON.stringify({ user: { id }, services: { chopper: role } }), { status: 200 }); }) as unknown as typeof fetch;
    expect(await chopperRole("t", "u1", probe("admin"), 1000)).toBe("admin");
    expect(await chopperRole("t", "u1", probe("member"), 2000)).toBe("admin");
    expect(calls).toBe(1);
    expect(await chopperRole("t", "u2", probe("admin", "someone-else"), 1000)).toBeNull();
    expect(await chopperRole("t", "u3", (async () => new Response("", { status: 401 })) as unknown as typeof fetch, 1000)).toBeNull();
  });
  it("reads the companies someone is in from Probe's answer", async () => {
    const { chopperAccess } = await import("../src/server/access");
    const probe = (async () => new Response(JSON.stringify({ user: { id: "u9" }, services: { chopper: "member" }, orgs: [{ id: "o1", name: "Acme", role: "basic" }, { id: "o2", name: "Bad", role: "god" }] }), { status: 200 })) as unknown as typeof fetch;
    expect(await chopperAccess("t", "u9", probe, 5000)).toEqual({ role: "member", orgs: { o1: { name: "Acme", role: "basic" } } });
  });
});

describe("company kitchens", () => {
  it("are seen by the company's people, edited by owner and Pro, only viewed by Basic", async () => {
    const c = await call("POST", "projects", "bo", { name: "Showroom", doc, org: "acme" });
    expect(c.status).toBe(201);
    const id = c.body.id as string;
    expect((await call("POST", "projects", "cia", { name: "x", doc, org: "acme" })).status).toBe(403);
    expect((await call("POST", "projects", "dag", { name: "x", doc, org: "acme" })).status).toBe(403);
    for (const u of ["anna", "bo", "cia"]) expect((await call("GET", "projects?org=acme", u)).body.projects.map((p: any) => p.id)).toContain(id);
    expect((await call("GET", "projects?org=acme", "dag")).status).toBe(404);
    expect((await call("GET", "projects", "bo")).body.projects.map((p: any) => p.id)).not.toContain(id); // not among bo's own
    expect((await call("GET", `projects/${id}`, "cia")).body.canEdit).toBe(false);
    expect((await call("GET", `projects/${id}`, "anna")).body.canEdit).toBe(true);
    expect((await call("GET", `projects/${id}`, "dag")).status).toBe(404);
    expect((await call("PUT", `projects/${id}`, "cia", { name: "x", doc })).status).toBe(403);
    expect((await call("PUT", `projects/${id}`, "anna", { name: "Showroom 2", doc })).status).toBe(200);
    expect((await call("POST", `projects/${id}/share`, "cia")).status).toBe(403);
    expect((await call("GET", `projects/${id}/versions`, "cia")).status).toBe(200);
  });
  it("move between your own kitchens and a company, and come back from the company's trash", async () => {
    const own = (await call("POST", "projects", "cia", { name: "Mitt kök", doc })).body.id as string;
    expect((await call("POST", `projects/${own}/move`, "cia", { org: "acme" })).status).toBe(403); // Basic can't add to the company
    const mine = (await call("POST", "projects", "anna", { name: "Annas", doc })).body.id as string;
    expect((await call("POST", `projects/${mine}/move`, "anna", { org: "acme" })).status).toBe(200);
    expect((await call("GET", "projects", "anna")).body.projects.map((p: any) => p.id)).not.toContain(mine);
    expect((await call("GET", "projects?org=acme", "cia")).body.projects.map((p: any) => p.id)).toContain(mine);
    expect((await call("DELETE", `projects/${mine}`, "bo")).status).toBe(200);
    const trash = (await call("GET", "trash?org=acme", "cia")).body.deleted;
    const v = trash.find((x: any) => x.project === mine);
    expect(v).toBeTruthy();
    expect((await call("POST", `trash/${v.id}/restore`, "cia")).status).toBe(404);
    expect((await call("POST", `trash/${v.id}/restore`, "bo")).status).toBe(200);
    expect((await call("GET", "projects?org=acme", "anna")).body.projects.map((p: any) => p.id)).toContain(mine);
    expect((await call("POST", `projects/${mine}/move`, "bo", { org: null })).status).toBe(200);
    expect((await call("GET", "projects", "bo")).body.projects.map((p: any) => p.id)).toContain(mine);
  });
});

describe("variant pictures", () => {
  it("stores a JPEG per variant for those who see the kitchen, and serves it back", async () => {
    const id = (await call("POST", "projects", "anna", { name: "Med bild", doc })).body.id as string;
    const jpeg = "data:image/jpeg;base64," + btoa("\xff\xd8\xff\xe0 picture");
    expect((await call("PUT", `projects/${id}/thumbs/v1`, "anna", { jpeg })).status).toBe(200);
    expect((await call("PUT", `projects/${id}/thumbs/nope`, "anna", { jpeg })).status).toBe(404);   // no such variant
    expect((await call("PUT", `projects/${id}/thumbs/v1`, "anna", { jpeg: "data:image/png;base64,AAAA" })).status).toBe(400);
    expect((await call("PUT", `projects/${id}/thumbs/v1`, "bo", { jpeg })).status).toBe(404);       // not his kitchen
    const list = await call("GET", `projects/${id}/thumbs`, "anna");
    expect(Object.keys(list.body.thumbs)).toEqual(["v1"]);
    const res = (await handleApi(new Request(`https://www.nassau.se/chopper/api/projects/${id}/thumbs/v1`, { headers: { "x-user": "anna" } }), deps))!;
    expect(res.headers.get("content-type")).toBe("image/jpeg");
    expect(new Uint8Array(await res.arrayBuffer())[0]).toBe(0xff);
  });
});
