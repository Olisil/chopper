/**
 * Checks a Clerk session token (RS256 JWT) against the public keys of the Nassau Clerk instance.
 * No secret is needed: the keys are published at <frontend API>/.well-known/jwks.json. They are
 * kept in memory for an hour per running instance.
 */
export const ISSUER = "https://clerk.nassau.se";
const JWKS_URL = `${ISSUER}/.well-known/jwks.json`;
// Pages the token may come from (Clerk puts the page's origin in `azp`).
const ORIGINS = [/^https:\/\/([a-z0-9-]+\.)*nassau\.se$/, /^http:\/\/localhost(:\d+)?$/];

type Jwk = JsonWebKey & { kid?: string };
let keys: { at: number; list: Jwk[] } | null = null;

async function jwks(force = false): Promise<Jwk[]> {
  if (!force && keys && Date.now() - keys.at < 3600_000) return keys.list;
  const r = await fetch(JWKS_URL, { headers: { accept: "application/json" } });
  if (!r.ok) throw new Error(`jwks ${r.status}`);
  const j = (await r.json()) as { keys: Jwk[] };
  keys = { at: Date.now(), list: j.keys };
  return j.keys;
}

const b64 = (s: string) => {
  const t = s.replace(/-/g, "+").replace(/_/g, "/");
  const bin = atob(t + "===".slice((t.length + 3) % 4));
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
};
const json = (s: string) => JSON.parse(new TextDecoder().decode(b64(s)));

export interface Claims {
  sub: string;
  iss: string;
  exp: number;
  nbf?: number;
  azp?: string;
}

/** Returns the user id, or null when the token is missing, expired or not from Nassau's Clerk. */
export async function verifyClerkToken(token: string | null, now = Date.now() / 1000, fetchKeys = jwks): Promise<string | null> {
  if (!token) return null;
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  let header: { alg: string; kid?: string }, claims: Claims;
  try {
    header = json(parts[0]);
    claims = json(parts[1]);
  } catch {
    return null;
  }
  if (header.alg !== "RS256") return null;
  if (claims.iss !== ISSUER || typeof claims.sub !== "string" || !claims.sub) return null;
  if (typeof claims.exp !== "number" || claims.exp < now - 5) return null;
  if (claims.nbf && claims.nbf > now + 5) return null;
  if (claims.azp && !ORIGINS.some((o) => o.test(claims.azp!))) return null;
  let list = await fetchKeys();
  let jwk = list.find((k) => k.kid === header.kid);
  if (!jwk) {
    list = await fetchKeys(true);
    jwk = list.find((k) => k.kid === header.kid);
  }
  if (!jwk) return null;
  const key = await crypto.subtle.importKey("jwk", { kty: jwk.kty, n: jwk.n, e: jwk.e, alg: "RS256", ext: true }, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["verify"]);
  const ok = await crypto.subtle.verify("RSASSA-PKCS1-v1_5", key, b64(parts[2]), new TextEncoder().encode(`${parts[0]}.${parts[1]}`));
  return ok ? claims.sub : null;
}
