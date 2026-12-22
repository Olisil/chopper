// "Personer": who may use Chopper, for admins. The list and the invitations live in Probe, the hub for
// Nassau's services, so the same people admin covers Chopper wherever it is opened. When each person last
// used Chopper, and how many kitchens they have made, comes from Chopper itself (api/usage).
import { listPeople, invitePerson, setRole, removePerson, withdrawInvite, orgDetail } from '../lib/services.ts';
import { getUsage } from '../lib/storage.ts';

const ROLE = {
  member: {name: 'Medlem', text: 'Kan öppna Chopper och rita egna kök. Ser bara sina egna kök, och kök i företag hen är med i – inte dina eller andras egna kök.'},
  admin: {name: 'Administratör', text: 'Som medlem, och kan dessutom bjuda in och ta bort personer här. Ser inte heller andras egna kök.'},
};
const ORG_ROLE = {owner: 'ägare', pro: 'Pro', basic: 'Basic'};

const day = t => new Date(t).toLocaleDateString('sv-SE', {day: 'numeric', month: 'short', year: 'numeric'});
/** "idag 14:03", "igår 09:12", "18 dec 2026". */
const when = t => {
  if (!t) return '';
  const d = new Date(t), now = new Date();
  const clock = d.toLocaleTimeString('sv-SE', {hour: '2-digit', minute: '2-digit'});
  const days = Math.round((new Date(now.toDateString()) - new Date(d.toDateString())) / 864e5);
  return days === 0 ? `idag ${clock}` : days === 1 ? `igår ${clock}` : days < 7 ? `${d.toLocaleDateString('sv-SE', {weekday: 'long'})} ${clock}` : day(t);
};

export async function peopleDialog({openModal, toast, esc, orgs = []}) {
  openModal('Personer med tillgång till Chopper', '<p class="hint">Hämtar…</p>', [['Stäng', null]]);
  const m = document.getElementById('modal');
  m.classList.add('wide');
  m.addEventListener('close', () => m.classList.remove('wide'), {once: true});
  const body = () => m.querySelector('.mbody');

  // Side facts, fetched once: use of Chopper, and which of your companies each person is in.
  let usage = {}, inOrgs = {};
  const facts = Promise.all([
    getUsage().then(u => { usage = u; }).catch(() => { usage = null; }),
    ...orgs.map(o => orgDetail(o.id).then(d => {
      for (const p of d.members) (inOrgs[p.user_id] ??= []).push({name: d.org.name || o.name, role: p.role});
    }).catch(() => null)),
  ]);

  const status = p => {
    if (!usage) return '';
    const u = usage[p.user_id];
    if (!u || (!u.last && !u.kitchens)) return `<span class="p-st idle">Har inte öppnat Chopper än</span>`;
    const last = Math.max(u.last ?? 0, u.kitchen_updated ?? 0);
    const bits = [`Senast i Chopper ${when(last)}`];
    bits.push(u.kitchens === 1 ? '1 kök' : `${u.kitchens} kök`);
    if (u.last_mcp) bits.push(`via Claude ${when(u.last_mcp)}`);
    if (u.first) bits.push(`första gången ${day(u.first)}`);
    return `<span class="p-st on">${esc(bits.join(' · '))}</span>`;
  };
  const companies = p => {
    const list = inOrgs[p.user_id];
    if (!list?.length) return '';
    return `<span class="p-org">Ser kök i ${list.map(o => `<b>${esc(o.name)}</b> (${ORG_ROLE[o.role] || o.role}${o.role === 'basic' ? ', bara titta' : ''})`).join(', ')}</span>`;
  };

  let last = null;
  const draw = (data = last) => {
    last = data;
    const sel = body().querySelector('#p-role')?.value || 'member';
    const typed = body().querySelector('#p-email')?.value || '';
    const role = (r, id, locked) => locked ? `<span class="z-chip">${ROLE[r]?.name || r}</span>`
      : `<select data-role="${esc(id)}" aria-label="Roll"><option value="member"${r === 'member' ? ' selected' : ''}>Medlem</option><option value="admin"${r === 'admin' ? ' selected' : ''}>Administratör</option></select>`;
    body().innerHTML = `
      <div class="ch-invite" id="p-invite">
        <input class="z-input" type="email" id="p-email" placeholder="namn@exempel.se" aria-label="E-postadress" value="${esc(typed)}">
        <select id="p-role" aria-label="Roll"><option value="member"${sel === 'member' ? ' selected' : ''}>Medlem</option><option value="admin"${sel === 'admin' ? ' selected' : ''}>Administratör</option></select>
        <button class="z-btn z-btn-primary z-btn-sm" type="button" data-invite>Bjud in</button>
      </div>
      <div class="p-explain">
        <p><b id="p-role-name">${ROLE[sel].name}:</b> <span id="p-role-text">${ROLE[sel].text}</span></p>
        <p class="hint">Den inbjudna får ett mejl och loggar in med samma adress, med Google eller en kod via e-post. Har adressen redan ett Nassau-konto (Probe eller Viztus) får hen tillgång direkt. Vill ni arbeta i samma kök: lägg köket i ett företag (köksmenyn → Företag…), eller skicka en visningslänk.</p>
      </div>
      <h3>Har tillgång</h3>
      <ul class="plist people">${data.members.map(p => `<li>
        ${p.image_url ? `<img src="${esc(p.image_url)}" alt="" width="28" height="28">` : `<span class="ch-initial">${esc((p.name || p.email || '?').slice(0, 1).toUpperCase())}</span>`}
        <span class="grow"><b>${esc(p.name || p.email || p.user_id)}</b><small class="muted">${esc(p.email || '')}${p.owner ? ' · tjänsteägare' : ` · tillagd ${day(p.created)}`}</small>${status(p)}${companies(p)}</span>
        ${role(p.role, p.user_id, p.owner)}
        ${p.owner ? '' : `${p.email && usage && !(usage[p.user_id]?.last || usage[p.user_id]?.kitchens) ? `<button class="z-tool" data-resend="${esc(p.email)}" data-r="${p.role}">Skicka mejl igen</button>` : ''}<button class="z-tool" data-remove="${esc(p.user_id)}" aria-label="Ta bort ${esc(p.name || p.email || '')}">Ta bort</button>`}
      </li>`).join('')}</ul>
      <h3>Inbjudna som inte har loggat in än</h3>
      ${data.invites.length ? `<ul class="plist people">${data.invites.map(i => `<li>
        <span class="ch-initial">@</span><span class="grow"><b>${esc(i.email)}</b><small class="muted">${ROLE[i.role]?.name || i.role} · inbjuden ${day(i.created)}</small><span class="p-st idle">Väntar på första inloggningen – får tillgång då</span></span>
        <button class="z-tool" data-resend="${esc(i.email)}" data-r="${i.role}">Skicka igen</button>
        <button class="z-tool" data-withdraw="${esc(i.id)}">Dra tillbaka</button></li>`).join('')}</ul>`
        : '<p class="hint">Inga väntande inbjudningar. Den som redan har ett Nassau-konto hamnar direkt under Har tillgång.</p>'}`;
  };
  const run = async (f, ok) => {
    try { const d = await f(); draw(d); if (ok) toast(typeof ok === 'function' ? ok(d) : ok); }
    catch (e) { toast(e.message); }
  };
  try { const d = await listPeople(); draw(d); } catch (e) { body().innerHTML = `<p class="hint">${esc(e.message)}</p>`; return; }
  facts.then(() => draw());

  const said = (email, d, again) => {
    const mail = d.mail === 'sent' ? ' och ett mejl om det' : '';
    const warn = d.mail === 'failed' ? ' Mejlet kunde inte skickas – säg till hen själv.' : d.mail === 'off' ? ' Inget mejl skickas härifrån – säg till hen själv.' : '';
    if (again) return d.mail === 'sent' ? `Nytt mejl skickat till ${email}` : `Mejlet till ${email} kunde inte skickas`;
    return (d.granted ? `${email} hade redan ett Nassau-konto och har fått tillgång${mail}.` : `${email} är inbjuden${mail ? ' via mejl' : ''} och får tillgång vid första inloggningen.`) + warn;
  };
  const invite = () => {
    const el = body().querySelector('#p-email'), email = el.value.trim(), r = body().querySelector('#p-role').value;
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { el.focus(); return toast('Skriv en e-postadress'); }
    el.value = '';
    run(() => invitePerson(email, r), d => said(email, d));
  };
  body().addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.id === 'p-email') { e.preventDefault(); invite(); } });
  body().addEventListener('change', e => {
    if (e.target.id === 'p-role') {
      const r = ROLE[e.target.value];
      body().querySelector('#p-role-name').textContent = r.name + ':';
      body().querySelector('#p-role-text').textContent = r.text;
      return;
    }
    const s = e.target.closest('[data-role]'); if (s) run(() => setRole(s.dataset.role, s.value), 'Rollen är ändrad');
  });
  body().addEventListener('click', e => {
    if (e.target.closest('[data-invite]')) return invite();
    const r = e.target.closest('[data-remove]'), w = e.target.closest('[data-withdraw]'), s = e.target.closest('[data-resend]');
    if (r) run(() => removePerson(r.dataset.remove), 'Borttagen');
    if (w) run(() => withdrawInvite(w.dataset.withdraw), 'Inbjudan är tillbakadragen');
    if (s) run(() => invitePerson(s.dataset.resend, s.dataset.r), d => said(s.dataset.resend, d, true));
  });
}
