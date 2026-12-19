/**
 * Chopper starts here: sign-in with the Nassau account (the same Clerk sign-in as Probe, with Google),
 * then Probe is asked whether this person may use Chopper. With access the planner opens; without it
 * a short note says so. Probe's service switcher and admin live in the header, as in Probe.
 */
import "./app.css";
import "./planner/planner.css";
import { clerkInstance, currentUser, DEV_MODE, loadAuth, onAuth, signOut } from "./lib/auth";
import { fetchServices, PROBE, type Services } from "./lib/services";
import { chopperMark, themeButton } from "./planner/shell.js";

const root = document.getElementById("root")!;
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

function frame(main: string, right = "") {
  root.innerHTML = `<div class="ch-page">
    <header class="z-app-header">
      <a class="z-logo ch-logo" href="./" aria-label="Chopper">${chopperMark()}<span class="ch-word">Chopper</span><span class="ch-tag">by Nassau</span></a>
      <div class="z-spacer"></div>${right}${themeButton()}
    </header>
    <main class="z-auth">${main}</main>
  </div>`;
}

let signInEl: HTMLElement | null = null;
function showSignIn() {
  frame(`<div class="ch-auth"><p class="ch-auth-lead">Logga in med ditt Nassau-konto, samma som i Probe.</p><div id="ch-signin"></div></div>`);
  signInEl = document.getElementById("ch-signin");
  const c = clerkInstance();
  if (!c || !signInEl) return;
  const here = location.href.split("#")[0];
  const mount = () => {
    if (!signInEl) return;
    try { c.unmountSignIn(signInEl); } catch { /* not mounted */ }
    try { c.unmountSignUp(signInEl); } catch { /* not mounted */ }
    if (location.hash.startsWith("#/sign-up")) c.mountSignUp(signInEl, { routing: "hash", signInUrl: "#/", forceRedirectUrl: here });
    else c.mountSignIn(signInEl, { routing: "hash", signUpUrl: "#/sign-up", forceRedirectUrl: here });
  };
  mount();
  window.addEventListener("hashchange", () => {
    const want = location.hash.startsWith("#/sign-up") ? "up" : "in";
    if (signInEl?.dataset.kind !== want) { signInEl!.dataset.kind = want; mount(); }
  });
}

function showNoAccess(s: Services | null, error?: string) {
  const name = s?.user.name || s?.user.email || currentUser()?.name || "";
  frame(`<div class="z-card ch-gate">
      <span class="z-waffle-mark chopper big">${chopperMark(true)}</span>
      <h1 class="z-h1">${error ? "Chopper kunde inte starta" : "Du har inte tillgång till Chopper"}</h1>
      <p class="muted">${error ? esc(error) : `Du är inloggad${name ? ` som ${esc(name)}` : ""}. Chopper är bara öppet för inbjudna. Be en administratör att bjuda in dig med den e-postadress du loggar in med.`}</p>
      <div class="row">
        ${error ? `<button class="z-btn z-btn-primary" id="retry">Försök igen</button>` : ""}
        <a class="z-btn z-btn-secondary" href="${PROBE}/start">Till Nassaus tjänster</a>
        <button class="z-btn z-btn-secondary" id="out">Logga ut</button>
      </div>
    </div>`);
  document.getElementById("out")?.addEventListener("click", async () => { await signOut(); location.reload(); });
  document.getElementById("retry")?.addEventListener("click", () => boot());
}

let started = false;
async function boot() {
  const c = await loadAuth();
  if (!DEV_MODE && !c) {
    frame(`<div class="z-card ch-gate"><h1 class="z-h1">Inloggningen går inte att nå</h1><p class="muted">Chopper använder Nassaus inloggning, som bara fungerar på nassau.se. Ladda om sidan om en stund.</p></div>`);
    return;
  }
  if (!currentUser()) return showSignIn();
  let s: Services;
  try {
    s = await fetchServices();
  } catch (e) {
    return showNoAccess(null, `Probe, som håller reda på vem som har tillgång, svarade inte (${(e as Error).message}).`);
  }
  if (!s.services.chopper) return showNoAccess(s);
  if (started) return;
  started = true;
  const { start } = await import("./planner/app.js");
  await start(root, {
    services: s,
    mountUserButton: (el: HTMLElement) => clerkInstance()?.mountUserButton(el, { afterSignOutUrl: location.href.split("?")[0] }),
  });
}

// Signing in or out elsewhere (another tab, the user button) starts over.
let was = "";
onAuth(() => {
  const now = currentUser()?.id || "";
  if (was && now !== was) location.reload();
  if (!was && now && !started && signInEl) boot();
  was = now;
});
boot();
