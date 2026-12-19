/**
 * Nassau sign-in: the same Clerk production instance as Probe (clerk.nassau.se). The browser
 * bundle is loaded from Clerk's own frontend API, so no secret and no npm package is needed; the
 * worker checks the session token against the instance's public keys (src/server/jwt.ts).
 * Production keys only work on nassau.se and its subdomains: anywhere else (localhost, a
 * webflow.io preview) sign-in is simply unavailable and the app keeps its work in the browser.
 */
export const CLERK_PUBLISHABLE_KEY = "pk_live_Y2xlcmsubmFzc2F1LnNlJA";
export const CLERK_FRONTEND = "https://clerk.nassau.se";
const SRC = `${CLERK_FRONTEND}/npm/@clerk/clerk-js@6/dist/clerk.browser.js`;
// Since clerk-js 6 the sign-in box and the user button come in a separate bundle, passed to load().
const UI_SRC = `${CLERK_FRONTEND}/npm/@clerk/ui@1/dist/ui.browser.js`;

function script(src: string, attrs: Record<string, string> = {}): Promise<void> {
  return new Promise((resolve, reject) => {
    const s = document.createElement("script");
    s.src = src;
    s.async = true;
    s.crossOrigin = "anonymous";
    Object.assign(s.dataset, attrs);
    s.onload = () => resolve();
    s.onerror = () => reject(new Error(`Could not load ${src}`));
    document.head.appendChild(s);
  });
}

/** Local development (localhost): no Clerk, a pretend admin, and the dev API in vite.config.ts. */
export const DEV_MODE = typeof location !== "undefined" && /^(localhost|127\.0\.0\.1)$/.test(location.hostname);

export interface User {
  id: string;
  name: string;
  image: string | null;
}

/* Minimal shape of the Clerk browser object that the app uses. */
interface ClerkLike {
  load(opts?: unknown): Promise<void>;
  user: null | { id: string; fullName: string | null; firstName: string | null; username: string | null; imageUrl: string; primaryEmailAddress?: { emailAddress: string } | null };
  session: null | { getToken(): Promise<string | null> };
  addListener(f: () => void): () => void;
  openSignIn(opts?: unknown): void;
  openUserProfile(opts?: unknown): void;
  mountSignIn(el: HTMLElement, opts?: unknown): void;
  mountSignUp(el: HTMLElement, opts?: unknown): void;
  unmountSignIn(el: HTMLElement): void;
  unmountSignUp(el: HTMLElement): void;
  mountUserButton(el: HTMLElement, opts?: unknown): void;
  signOut(): Promise<void>;
}

let clerk: ClerkLike | null = null;
let ready: Promise<ClerkLike | null> | null = null;
let state: "loading" | "ready" | "unavailable" | "dev" = "loading";
const subs = new Set<() => void>();
const emit = () => subs.forEach((f) => f());

const onNassau = () => /(^|\.)nassau\.se$/.test(location.hostname);

export function loadAuth(): Promise<ClerkLike | null> {
  if (ready) return ready;
  ready = new Promise((resolve) => {
    if (DEV_MODE) {
      state = "dev";
      emit();
      return resolve(null);
    }
    if (!onNassau()) {
      state = "unavailable";
      emit();
      return resolve(null);
    }
    Promise.all([script(UI_SRC), script(SRC, { clerkPublishableKey: CLERK_PUBLISHABLE_KEY })])
      .then(async () => {
        const w = window as unknown as { Clerk: ClerkLike; __internal_ClerkUICtor?: unknown };
        const c = w.Clerk;
        await c.load({ ui: { ClerkUI: w.__internal_ClerkUICtor } });
        clerk = c;
        state = "ready";
        c.addListener(emit);
        emit();
        resolve(c);
      })
      .catch(() => {
        state = "unavailable";
        emit();
        resolve(null);
      });
  });
  return ready;
}

export const authState = () => state;

export function currentUser(): User | null {
  if (state === "dev") return { id: "dev", name: "Utvecklare", image: null };
  const u = clerk?.user;
  if (!u) return null;
  return { id: u.id, name: u.fullName || u.firstName || u.username || u.primaryEmailAddress?.emailAddress || "Konto", image: u.imageUrl || null };
}

export async function sessionToken(): Promise<string | null> {
  if (state === "dev") return "dev";
  if (!clerk?.session) return null;
  try {
    return await clerk.session.getToken();
  } catch {
    return null;
  }
}

export const clerkInstance = () => clerk;

export function signIn() {
  clerk?.openSignIn({});
}
export function openProfile() {
  clerk?.openUserProfile({});
}
export async function signOut() {
  await clerk?.signOut();
}

export function onAuth(f: () => void): () => void {
  subs.add(f);
  return () => {
    subs.delete(f);
  };
}
