// Sipario — 📚 I miei copioni, 👥 compagnia di un copione, preferenze personali dell'account
// (c) GPverse — Paolo Galimberti
// Ogni account ha i suoi copioni, con un ruolo diverso in ognuno. Admin e Regia della compagnia
// ("istituzionali") vedono tutti i copioni e approvano quelli creati dagli altri.

import { A, apriCopione, elencoCopioni } from './app.js';
import { RUOLI, RUOLI_GLOBALI, RUOLI_COPIONE } from './model.js';
import { LS, PREF_SINCRONIZZATE, StoreRemoto } from './store.js';
import { SERVER } from './config.js';
import { $, $$, esc, toast, quando, finestra, conferma, chiediTesto } from './ui.js';

// ---------------------------------------------------------------- elenco
export async function elenco(v) {
  v.innerHTML = '<div class="scheda vuoto"><p class="nota-dim">Carico i tuoi copioni…</p></div>';
  let lista;
  try { lista = await A.store.copioni(); }
  catch (e) {
    if (e.codice === 401) return (await import('./viste.js')).accesso(v);
    if (e.codice === 404) {
      // questo dispositivo usa un indirizzo salvato a mano, diverso da quello della compagnia: se quello della compagnia è aggiornato, torno lì da solo
      const diverso = SERVER && A.store.url !== SERVER.replace(/\/+$/, '');
      if (diverso) {
        try { const i = await new StoreRemoto(SERVER).info(); if (i.multicopione) { LS.del('server'); LS.del('sessione'); toast('Torno al server della compagnia: rifai l\'accesso una volta', false, 5000); setTimeout(() => location.reload(), 1200); return; } } catch { /* non raggiungibile: lo dico sotto */ }
      }
      v.innerHTML = `<div class="scheda vuoto"><h2>🛠 Il portinaio è da aggiornare</h2><p>Questo dispositivo è collegato a <b>${esc(A.store.url)}</b>, che è di una versione precedente e non conosce ancora «I miei copioni».</p>
        ${diverso ? `<p>Il server della compagnia è <b>${esc(SERVER)}</b>.</p><button class="btn oro" id="usaComp">Usa il server della compagnia</button>` : '<p>Aggiornalo seguendo INSTALLA.md → «Aggiornare il portinaio» (2 minuti).</p>'}</div>`;
      $('#usaComp') && ($('#usaComp').onclick = () => { LS.del('server'); LS.del('sessione'); location.reload(); });
      return;
    }
    v.innerHTML = `<div class="scheda vuoto"><h2>Server non raggiungibile</h2><p>${esc(e.message)}</p><button class="btn" id="rip">Riprova</button></div>`;
    $('#rip').onclick = () => elenco(v); return;
  }
  const io = A.io, ist = A.istituzionale, g = io.ruoloGlobale;
  const attesa = lista.filter((c) => c.stato !== 'attivo');
  const vediAttesa = ist ? attesa.filter((c) => c.creatore !== io.utente) : [];
  const resto = lista.filter((c) => !vediAttesa.includes(c)).sort((a, b) => (a.titolo || '').localeCompare(b.titolo || ''));
  const inCoda = (id) => (LS.get('coda.' + id, []) || []).length;
  const puoTogliere = (c) => c.eliminabile ?? (ist || (c.creatore === io.utente && c.stato !== 'attivo')); // ?? = portinaio vecchio
  const carta = (c) => `<div class="voce cop ${c.id === LS.get('ultimoCopione') ? 'ultimo' : ''}" data-apri="${c.id}">
      <div class="testa-voce"><b>${esc(c.titolo || 'Senza titolo')}</b><span class="tag ruolo-${c.ruolo}">${esc(RUOLI[c.ruolo]?.nome || c.ruolo)}</span>
        ${c.stato !== 'attivo' ? '<span class="tag oro">⏳ in attesa di approvazione</span>' : ''}${inCoda(c.id) ? `<span class="tag">📴 ${inCoda(c.id)} da inviare</span>` : ''}
        <span class="quando">${c.nMembri} in compagnia</span></div>
      ${c.gestisce || puoTogliere(c) ? `<div class="riga cop-azioni">${c.gestisce ? `<button class="btn piccolo" data-rinomina="${c.id}">✏️ Rinomina</button>` : ''}${puoTogliere(c) ? `<button class="btn piccolo rosso" data-elimina="${c.id}">🗑 Togli dall'elenco</button>` : ''}</div>` : ''}
      ${c.stato !== 'attivo' && c.creatore === io.utente && !ist ? '<p class="nota-dim" style="margin:4px 0 0">Lo vedi solo tu (e la regia della compagnia) finché non viene approvato: intanto puoi già prepararlo.</p>' : ''}
    </div>`;
  const loc = LS.get('copioneLocale');
  v.innerHTML = `
    <div class="scheda"><h2>📚 I miei copioni</h2>
      <p class="nota-dim">${esc(io.nome)} · <b>${esc(RUOLI_GLOBALI[g]?.nome || g)}</b>${ist ? ' — vedi tutti i copioni della compagnia' : ' — vedi i copioni in cui sei stato invitato'}</p>
      <div class="lista">${resto.map(carta).join('') || `<p class="vuoto">${ist ? 'Ancora nessun copione: creane uno.' : 'Non sei ancora in nessun copione: chiedi alla regia di invitarti.'}</p>`}</div>
      <div class="riga" style="margin-top:12px"><button class="btn oro" id="nuovo">＋ Nuovo copione</button>
        ${loc?.blocchi?.length ? `<button class="btn" id="daLocale">⬆ Porta qui «${esc(loc.titolo || 'copione locale')}»</button>` : ''}</div>
      ${ist ? '' : '<p class="nota-dim">Un copione che crei tu resta in attesa finché la regia della compagnia non lo approva.</p>'}
    </div>
    ${vediAttesa.length ? `<div class="scheda" style="border-color:var(--acc)"><h2>⏳ Da approvare (${vediAttesa.length})</h2>
      <div class="lista">${vediAttesa.map((c) => `<div class="voce attesa"><div class="testa-voce"><b>${esc(c.titolo)}</b><span class="nota-dim">creato da @${esc(c.creatore)}</span><span class="quando">${quando(c.creato)}</span></div>
        <div class="riga" style="margin-top:6px"><button class="btn piccolo" data-apri="${c.id}">👁 Apri</button><button class="btn piccolo oro" data-approva="${c.id}">✔ Approva</button><button class="btn piccolo rosso" data-rifiuta="${c.id}">✖ Rifiuta</button></div></div>`).join('')}</div></div>` : ''}
    ${g === 'admin' ? '<div class="scheda" id="accessi"><h2>🔑 Accessi</h2><p class="nota-dim">Carico…</p></div>' : ''}
    <div class="scheda"><div class="riga"><button class="btn" id="esci">Esci da questo dispositivo</button><button class="btn" data-azione="locale">Modalità locale</button><span class="spazio"></span><span class="nota-dim">${esc(A.store.url)}</span></div></div>
    <footer class="firma">GPverse · Sipario</footer>`;

  v.onclick = async (e) => {
    const ap = e.target.closest('[data-apri]'); if (ap && !e.target.closest('button:not([data-apri])')) { LS.set('ultimoCopione', ap.dataset.apri); return apriCopione(ap.dataset.apri); }
    const ren = e.target.closest('[data-rinomina]');
    if (ren) {
      const c = lista.find((x) => x.id === ren.dataset.rinomina);
      const t = await chiediTesto('Nuovo nome del copione', c?.titolo || ''); if (!t || t === c?.titolo) return;
      try { await A.store.modificaCopione(c.id, { titolo: t }); toast('Rinominato ✓'); } catch (er) { toast(er.message, true); } return elenco(v);
    }
    const el = e.target.closest('[data-elimina]');
    if (el) {
      const c = lista.find((x) => x.id === el.dataset.elimina);
      if (!await conferma('Togli il copione dall\'elenco', `<p>«<b>${esc(c?.titolo || '')}</b>» sparisce dall'elenco per tutti (${c?.nMembri || 0} in compagnia).</p><p class="nota-dim">Il file resta nel repo dati con tutto lo storico: se serve, si recupera.</p>`, 'Togli dall\'elenco', 'rosso')) return;
      try {
        await A.store.modificaCopione(c.id, { elimina: true });
        if (A.store.c === c.id) A.store.apri(null);
        if (LS.get('ultimoCopione') === c.id) LS.del('ultimoCopione');
        toast('Copione tolto dall\'elenco');
      } catch (er) { toast(er.message, true); }
      return elenco(v);
    }
    const ok = e.target.closest('[data-approva]');
    if (ok) { try { await A.store.approvaCopione(ok.dataset.approva, true); toast('✔ Copione approvato: ora lo vede chi è invitato'); } catch (er) { toast(er.message, true); } return elenco(v); }
    const no = e.target.closest('[data-rifiuta]');
    if (no && await conferma('Rifiuta il copione', '<p>Il copione sparisce dall\'elenco (il file resta nel repo dati, si può recuperare).</p>', 'Rifiuta', 'rosso')) {
      try { await A.store.approvaCopione(no.dataset.rifiuta, false); toast('Copione rifiutato'); } catch (er) { toast(er.message, true); } return elenco(v);
    }
  };
  $('#nuovo').onclick = async () => {
    const t = await chiediTesto('Titolo del nuovo copione', '', { segnaposto: 'es. Nozze di sangue' }); if (!t) return;
    try {
      const c = await A.store.nuovoCopione(t);
      toast(c.stato === 'attivo' ? '✔ Copione creato' : '✔ Creato: resta in attesa finché la regia non lo approva', false, 4000);
      LS.set('ultimoCopione', c.id); apriCopione(c.id);
    } catch (e) { toast(e.message, true); }
  };
  $('#daLocale') && ($('#daLocale').onclick = async () => {
    if (!await conferma('Porta sul server il copione locale', `<p>Creo un nuovo copione «${esc(loc.titolo || 'copione locale')}» con quello che avevi in modalità locale (${loc.blocchi.length} blocchi).</p>`, 'Crea')) return;
    try { const c = await A.store.nuovoCopione(loc.titolo || 'Copione', loc); toast('✔ Copione portato sul server'); apriCopione(c.id); } catch (e) { toast(e.message, true); }
  });
  $('#esci').onclick = async () => { if (await conferma('Esci', '<p>Per rientrare servirà un nuovo codice approvato dall\'admin.</p>', 'Esci', 'rosso')) { await A.store.esci(); location.reload(); } };
  if ($('#accessi')) (await import('./viste.js')).pannelloAccessi();
}

// ---------------------------------------------------------------- compagnia del copione aperto (in Altro)
export async function compagnia(box) {
  if (!box) return;
  let lista, persone;
  try { [lista, persone] = await Promise.all([A.store.copioni(), A.store.persone()]); }
  catch (e) { box.innerHTML = `<h2>👥 Compagnia di questo copione</h2><p class="nota-dim">${esc(e.message)}</p>`; return; }
  const c = lista.find((x) => x.id === A.store.c); if (!c || !box.isConnected) return;
  const membri = c.membri || {}, nomeDi = (u) => persone.find((p) => p.utente === u)?.nome || u;
  const ist = persone.filter((p) => p.ruolo !== 'membro');
  const sigle = (ids) => ids.map((id) => A.doc.personaggi.find((p) => p.id === id)?.sigla).filter(Boolean).join(', ');
  const opz = (sel) => RUOLI_COPIONE.map((r) => `<option value="${r}" ${r === sel ? 'selected' : ''}>${esc(RUOLI[r].nome)}</option>`).join('');
  box.innerHTML = `<h2>👥 Compagnia di questo copione</h2>
    <p class="nota-dim">Ognuno ha qui il suo ruolo (può essere diverso negli altri copioni). Vedono sempre tutto anche: ${ist.map((p) => `<b>${esc(p.nome)}</b> (${esc(RUOLI_GLOBALI[p.ruolo].nome.toLowerCase())})`).join(', ') || '—'}.</p>
    ${c.stato !== 'attivo' ? '<p class="tag oro" style="display:inline-block">⏳ Copione in attesa di approvazione: gli invitati lo vedranno dopo</p>' : ''}
    <div class="lista">${Object.entries(membri).map(([u, m]) => `<div class="voce"><div class="testa-voce"><b>${esc(nomeDi(u))}</b><span class="nota-dim">@${esc(u)}</span>${m.pers?.length ? `<span class="tag">🎭 ${esc(sigle(m.pers))}</span>` : ''}</div>
      <div class="riga" style="margin-top:6px"><select data-ruolo-m="${esc(u)}" style="max-width:160px">${opz(m.ruolo)}</select><button class="btn piccolo" data-pers-m="${esc(u)}">🎭 Personaggi</button><button class="btn piccolo rosso" data-togli="${esc(u)}">Togli</button></div></div>`).join('') || '<p class="nota-dim">Nessuno invitato.</p>'}</div>
    <button class="btn oro" id="invita" style="margin-top:10px">＋ Invita una persona</button>`;
  const salva = async (u, ruolo, pers) => { try { await A.store.membro(c.id, u, ruolo, pers); toast(ruolo ? 'Fatto ✓' : 'Tolto dal copione'); } catch (e) { toast(e.message, true); } compagnia(box); };
  box.onchange = (e) => { const s = e.target.closest('[data-ruolo-m]'); if (s) salva(s.dataset.ruoloM, s.value, membri[s.dataset.ruoloM].pers); };
  box.onclick = async (e) => {
    const t = e.target.closest('[data-togli]');
    if (t && await conferma('Togli dal copione', `<p>${esc(nomeDi(t.dataset.togli))} non vedrà più questo copione. Il suo account resta.</p>`, 'Togli', 'rosso')) salva(t.dataset.togli, null);
    const p = e.target.closest('[data-pers-m]');
    if (p) { const v = await scegliPers(nomeDi(p.dataset.persM), membri[p.dataset.persM].pers || []); if (v) salva(p.dataset.persM, membri[p.dataset.persM].ruolo, v); }
    if (e.target.closest('#invita')) {
      const libere = persone.filter((x) => !membri[x.utente] && x.ruolo === 'membro');
      if (!libere.length) return toast('Tutti gli account sono già nel copione (chi non c\'è ancora deve prima chiedere l\'accesso)', true, 4000);
      const r = await finestra({
        titolo: '＋ Invita nel copione',
        html: `<label class="campo">Chi</label><select id="iu">${libere.map((x) => `<option value="${esc(x.utente)}">${esc(x.nome)} (@${esc(x.utente)})</option>`).join('')}</select>
          <label class="campo">Ruolo in questo copione</label><select id="ir">${opz('attore')}</select>
          <label class="campo">Personaggi (facoltativo)</label><div class="azioni">${A.doc.personaggi.map((x) => `<label class="toggle"><input type="checkbox" value="${x.id}"> ${esc(x.sigla)}</label>`).join('')}</div>`,
        pulsanti: [{ testo: 'Annulla', valore: null }, { testo: 'Invita', classe: 'oro', valore: (d) => ({ u: d.querySelector('#iu').value, r: d.querySelector('#ir').value, p: [...d.querySelectorAll('input:checked')].map((x) => x.value) }) }],
        onApri: (d) => d.querySelectorAll('label.toggle input').forEach((i) => (i.onchange = () => i.parentElement.classList.toggle('on', i.checked))),
      });
      if (r) salva(r.u, r.r, r.p);
    }
  };
}
function scegliPers(nome, scelti) {
  return finestra({
    titolo: 'Personaggi di ' + esc(nome),
    html: `<div class="azioni">${A.doc.personaggi.map((p) => `<label class="toggle ${scelti.includes(p.id) ? 'on' : ''}"><input type="checkbox" value="${p.id}" ${scelti.includes(p.id) ? 'checked' : ''}> ${esc(p.sigla)}</label>`).join('')}</div>`,
    pulsanti: [{ testo: 'Annulla', valore: null }, { testo: 'Salva', classe: 'oro', valore: (d) => [...d.querySelectorAll('input:checked')].map((x) => x.value) }],
    onApri: (d) => d.querySelectorAll('label.toggle input').forEach((i) => (i.onchange = () => i.parentElement.classList.toggle('on', i.checked))),
  });
}

// rinomina / togli dall'elenco il copione aperto (in Altro)
export async function gestisciCopione(azione) {
  const c = A.store.cio;
  if (azione === 'rinomina') {
    const t = await chiediTesto('Nome del copione nell\'elenco', c?.titolo || A.doc.titolo); if (!t) return;
    try { await A.store.modificaCopione(A.store.c, { titolo: t }); toast('Rinominato ✓'); } catch (e) { toast(e.message, true); }
  }
  if (azione === 'elimina' && await conferma('Togli il copione dall\'elenco', '<p>Nessuno lo vedrà più nell\'elenco. Il file resta nel repo dati con tutto lo storico, quindi si può recuperare.</p>', 'Togli dall\'elenco', 'rosso')) {
    try { await A.store.modificaCopione(A.store.c, { elimina: true }); A.store.apri(null); elencoCopioni(); } catch (e) { toast(e.message, true); }
  }
}

// ---------------------------------------------------------------- preferenze personali (seguono l'account)
let timerPref = null, inArrivo = false;
export async function sincronizzaPreferenze() {
  if (A.store?.tipo !== 'remoto' || !A.store.io) return;
  const r = await A.store.preferenze();
  if (r.ts && r.ts > LS.get('prefTs', '')) {
    inArrivo = true;
    try { for (const [k, v] of Object.entries(r.dati || {})) if (PREF_SINCRONIZZATE(k)) LS.set(k, v); } finally { inArrivo = false; }
    LS.set('prefTs', r.ts);
  }
  // da qui in poi ogni cambio a una preferenza sincronizzata parte (con calma) verso l'account
  LS.alCambio = (k) => {
    if (inArrivo || !PREF_SINCRONIZZATE(k)) return;
    clearTimeout(timerPref);
    timerPref = setTimeout(async () => {
      const dati = {};
      for (let i = 0; i < localStorage.length; i++) { const kk = localStorage.key(i); if (kk?.startsWith('sip.') && PREF_SINCRONIZZATE(kk.slice(4))) dati[kk.slice(4)] = LS.get(kk.slice(4)); }
      try { const s = await A.store.salvaPreferenze(dati); inArrivo = true; LS.set('prefTs', s.ts); } catch { /* riproverà al prossimo cambio */ } finally { inArrivo = false; }
    }, 3000);
  };
}
