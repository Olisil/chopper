// "Koppla till Claude": en nyckel som låter Claude (eller en annan AI-agent med MCP) läsa och rita kök
// som du, direkt i konversationen. Nyckeln visas en gång; den gäller så länge du har tillgång till Chopper
// och tills du tar bort den här.
import { listAgentKeys, createAgentKey, removeAgentKey } from '../lib/services.ts';

const fmt = t => t ? new Date(t).toLocaleDateString('sv-SE', {day: 'numeric', month: 'short', year: 'numeric'}) : 'aldrig';

export async function connectDialog({openModal, toast, esc}) {
  openModal('Koppla till Claude', '<p class="hint">Hämtar…</p>', [['Stäng', null]]);
  const m = document.getElementById('modal'); m.classList.add('wide');
  m.addEventListener('close', () => m.classList.remove('wide'), {once: true});
  const body = () => m.querySelector('.mbody');
  // BASE_URL är "/chopper" i Webflow Cloud (utan snedstreck på slutet) och "/chopper/" lokalt
  const endpoint = new URL(`${import.meta.env.BASE_URL.replace(/\/?$/, "/")}api/mcp`, location.origin).href;
  const copy = (text, what) => navigator.clipboard?.writeText(text).then(() => toast(`${what} är kopierad`), () => toast('Det gick inte att kopiera'));

  function draw(keys, fresh = null) {
    body().innerHTML = `
      <p>Med en nyckel kan Claude läsa och rita dina kök direkt i en konversation: lägga in rum, skåp, vitvaror och fronter, prova varianter, läsa Choppers kontroller och ta fram inköpslistan. Claude arbetar som du, i dina egna kök och i företagens kök där du är ägare eller Pro. Varje ändring sparas med en säkerhetskopia, och ett öppet Chopper-fönster visar ändringarna när det får fokus.</p>
      ${fresh ? `<div class="ck-new">
        <p><b>Din nya nyckel visas bara nu.</b> Lägg till Chopper som egen connector i Claude med den här adressen (nyckeln ingår):</p>
        <div class="ck-line"><code>${esc(endpoint)}/${esc(fresh)}</code><button class="z-tool" type="button" data-copy="url">Kopiera</button></div>
        <p class="hint">I Claude Code:</p>
        <div class="ck-line"><code>claude mcp add --transport http chopper ${esc(endpoint)} --header "Authorization: Bearer ${esc(fresh)}"</code><button class="z-tool" type="button" data-copy="cmd">Kopiera</button></div>
        <p class="hint">Den som har adressen kan ändra dina kök. Dela den inte, och ta bort nyckeln här om den kommit på villovägar.</p></div>` : ''}
      <h3>Nycklar</h3>
      ${keys.length ? `<ul class="plist people">${keys.map(k => `<li><span class="ch-initial">⚿</span><span class="grow"><b>${esc(k.name)}</b><small class="muted">${esc(k.prefix)}… · skapad ${fmt(k.created)} · senast använd ${fmt(k.last_used)}</small></span><button class="z-tool" type="button" data-del="${esc(k.id)}">Ta bort</button></li>`).join('')}</ul>` : '<p class="hint">Inga nycklar än.</p>'}
      <div class="ch-invite"><input class="z-input" id="ck-name" value="Claude" maxlength="60" aria-label="Namn på nyckeln"><button class="z-btn z-btn-primary z-btn-sm" type="button" data-new>Skapa nyckel</button></div>
      <p class="hint">Fråga sedan Claude till exempel: ”Rita ett kök i Chopper: 420 × 320 cm, fönster mitt på södra väggen, bänkskåp med diskbänk längs norra väggen och en köksö med häll.”</p>`;
    body().dataset.fresh = fresh || '';
  }
  try { draw(await listAgentKeys()); } catch (e) { body().innerHTML = `<p class="info">Nycklarna kunde inte hämtas (${esc(e.message)}).</p>`; return; }

  body().addEventListener('click', async e => {
    const b = e.target.closest('button'); if (!b) return;
    const fresh = body().dataset.fresh;
    if (b.dataset.copy === 'url') return copy(`${endpoint}/${fresh}`, 'Adressen');
    if (b.dataset.copy === 'cmd') return copy(`claude mcp add --transport http chopper ${endpoint} --header "Authorization: Bearer ${fresh}"`, 'Kommandot');
    try {
      if (b.hasAttribute('data-new')) { const r = await createAgentKey(body().querySelector('#ck-name').value.trim() || 'Claude'); draw(r.keys, r.key); }
      else if (b.dataset.del) { draw(await removeAgentKey(b.dataset.del)); toast('Nyckeln är borttagen'); }
    } catch (err) { toast(err.message); }
  });
}
