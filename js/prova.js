// Sipario — 🎧 Prova: il copione letto ad alta voce, una voce per personaggio, per ripassare la parte
// (c) GPverse — Paolo Galimberti
// Legge sempre il copione aggiornato (tagli esclusi). Sulle battute dei "miei" personaggi:
// aspetta il tempo per dirle, aspetta un tocco, le legge, o le salta.
// Voci: quelle del dispositivo (gratis) oppure ElevenLabs con la chiave personale (salvata solo qui).

import { A } from './app.js';
import { inScena, dove, personaggio } from './model.js';
import { colorePers } from './pianta-svg.js';
import { LS } from './store.js';
import { $, $$, esc, ricco, toast, finestra } from './ui.js';

const P = {
  i: 0, attivo: false, gen: 0, timer: null, attesaTocco: null, wake: null, audio: null,
  get opz() {
    return {
      miei: LS.get(kc('prova.miei'), null) ?? [...A.miei], modo: LS.get('prova.modo', 'tempo'), velocita: LS.get('prova.velocita', 1),
      nascondi: LS.get('prova.nascondi', false), indicazioni: LS.get('prova.indicazioni', false), azioni: LS.get('prova.azioni', false),
      soloMiei: LS.get('prova.soloMiei', false), motore: LS.get('prova.motore', 'sistema'), schermo: LS.get('prova.schermo', true),
    };
  },
};
const imposta = (k, v) => LS.set('prova.' + k, v);
// personaggi e voci dipendono dal copione aperto
const kc = (k) => `${k}.${A.store?.c || 'locale'}`;
let vistaEl = null;

// ---------------------------------------------------------------- cosa si legge
// la scaletta: battute e (se scelto) indicazioni, senza tagli; con "solo i miei quadri" tiene i quadri in cui c'è un mio personaggio
function scaletta() {
  const doc = A.doc, o = P.opz, miei = new Set(o.miei);
  const out = []; let quadro = null, tieni = true;
  for (const b of doc.blocchi) {
    if (b.tagliato) continue;
    if (b.tipo === 'atto') { out.push({ b, titolo: true }); continue; }
    if (b.tipo === 'quadro') { quadro = b; tieni = !o.soloMiei || !miei.size || inScena(doc, b.id).some((x) => miei.has(x)); if (tieni) out.push({ b, titolo: true }); continue; }
    if (!tieni) continue;
    if (b.tipo === 'battuta') out.push({ b, mia: miei.has(b.pers) });
    else out.push({ b, did: true });
  }
  return out;
}
const pulisci = (t, azioni) => String(t || '').replace(azioni ? /[()]/g : /\([^)]*\)/g, azioni ? ' ' : ' ').replace(/\s+/g, ' ').trim();

// ---------------------------------------------------------------- voci del dispositivo
let vociSistema = [];
function caricaVoci() {
  if (!('speechSynthesis' in window)) return;
  const tutte = speechSynthesis.getVoices();
  vociSistema = [...tutte.filter((v) => /^it/i.test(v.lang)), ...tutte.filter((v) => !/^it/i.test(v.lang))];
}
if ('speechSynthesis' in window) { caricaVoci(); speechSynthesis.onvoiceschanged = () => { caricaVoci(); if (A.vista === 'prova' && !P.attivo && vistaEl) disegna(vistaEl); }; }

// impostazione voce di un personaggio: { sistema: nomeVoce, tono, eleven: voiceId }
// se non scelta: voce italiana a rotazione e tono diverso per ognuno, così si distinguono anche con una sola voce
function voceDi(persId) {
  const salvate = LS.get(kc('prova.voci'), {}), s = salvate[persId] || {};
  const idx = Math.max(0, A.doc.personaggi.findIndex((p) => p.id === persId));
  const it = vociSistema.filter((v) => /^it/i.test(v.lang));
  const pool = it.length ? it : vociSistema;
  const sistema = vociSistema.find((v) => v.name === s.sistema) || pool[idx % Math.max(1, pool.length)] || null;
  const toni = [1, 0.8, 1.2, 0.9, 1.1, 0.7, 1.3];
  return { sistema, tono: s.tono ?? toni[Math.floor(idx / Math.max(1, pool.length)) % toni.length], eleven: s.eleven || '' };
}
const voceNarratore = () => { const s = LS.get(kc('prova.voci'), {}).__narratore || {}; return { sistema: vociSistema.find((v) => v.name === s.sistema) || vociSistema.find((v) => /^it/i.test(v.lang)) || null, tono: s.tono ?? 1, eleven: s.eleven || '' }; };

function parlaSistema(testo, voce, gen) {
  return new Promise((ok) => {
    if (!('speechSynthesis' in window)) { toast('Questo browser non sa leggere ad alta voce', true); return ok(); }
    const u = new SpeechSynthesisUtterance(testo);
    if (voce.sistema) { u.voice = voce.sistema; u.lang = voce.sistema.lang; } else u.lang = 'it-IT';
    u.pitch = voce.tono; u.rate = P.opz.velocita;
    // Chrome a volte non chiama onend sulle frasi lunghe: controllo di sicurezza
    const stima = (testo.split(/\s+/).length * 0.5 / u.rate + 3) * 1000;
    const t = setTimeout(() => ok(), stima * 2);
    u.onend = u.onerror = () => { clearTimeout(t); ok(); };
    speechSynthesis.speak(u);
    if (gen !== P.gen) speechSynthesis.cancel();
  });
}

// ---------------------------------------------------------------- ElevenLabs (facoltativo)
const cacheEL = new Map();
const chiaveEL = () => LS.get('prova.chiaveEL', '');
async function audioEL(testo, voiceId) {
  const k = voiceId + '|' + testo;
  if (cacheEL.has(k)) return cacheEL.get(k);
  const p = (async () => {
    const r = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voiceId)}`, {
      method: 'POST', headers: { 'xi-api-key': chiaveEL(), 'Content-Type': 'application/json', Accept: 'audio/mpeg' },
      body: JSON.stringify({ text: testo, model_id: 'eleven_multilingual_v2' }),
    });
    if (!r.ok) throw new Error(r.status === 401 ? 'chiave ElevenLabs non valida' : r.status === 429 ? 'crediti ElevenLabs finiti o troppe richieste' : 'ElevenLabs errore ' + r.status);
    return URL.createObjectURL(await r.blob());
  })();
  cacheEL.set(k, p); p.catch(() => cacheEL.delete(k));
  if (cacheEL.size > 80) { const [primo] = cacheEL.keys(); cacheEL.get(primo).then((u) => URL.revokeObjectURL(u)).catch(() => {}); cacheEL.delete(primo); }
  return p;
}
async function parlaEL(testo, voce, gen) {
  const url = await audioEL(testo, voce.eleven);
  if (gen !== P.gen) return;
  return new Promise((ok) => {
    const a = new Audio(url); P.audio = a; a.playbackRate = P.opz.velocita;
    a.onended = a.onerror = () => ok(); a.play().catch(() => ok());
  });
}
async function parla(testo, voce, gen) {
  if (!testo) return;
  if (P.opz.motore === 'eleven' && chiaveEL() && voce.eleven) {
    try { return await parlaEL(testo, voce, gen); } catch (e) { toast('🎧 ' + e.message + ': uso la voce del dispositivo', true, 4000); }
  }
  return parlaSistema(testo, voce, gen);
}
// prepara in anticipo l'audio delle prossime battute (solo ElevenLabs)
function precarica(lista, da) {
  if (P.opz.motore !== 'eleven' || !chiaveEL()) return;
  for (const x of lista.slice(da, da + 3)) {
    if (x.titolo || (x.mia && P.opz.modo !== 'leggi')) continue;
    const v = x.did ? voceNarratore() : voceDi(x.b.pers); const t = pulisci(x.b.testo, P.opz.azioni);
    if (v.eleven && t) audioEL(t, v.eleven).catch(() => {});
  }
}

// ---------------------------------------------------------------- riproduzione
function attesa(ms, gen) { return new Promise((ok) => { P.timerOk = ok; P.timer = setTimeout(ok, ms); }).then(() => gen === P.gen); }
function aspettaTocco(gen) { return new Promise((ok) => { P.attesaTocco = () => ok(gen === P.gen); }); }

async function suona() {
  const gen = ++P.gen; P.attivo = true; schermoAcceso(true); aggiornaControlli();
  const lista = scaletta();
  while (P.attivo && gen === P.gen && P.i < lista.length) {
    const x = lista[P.i], o = P.opz; evidenzia(); precarica(lista, P.i + 1);
    if (x.titolo) { if (o.indicazioni) await parla(x.b.titolo.toLowerCase(), voceNarratore(), gen); }
    else if (x.did) { if (o.indicazioni) await parla(pulisci(x.b.testo, true), voceNarratore(), gen); }
    else if (x.mia && o.modo !== 'leggi') {
      if (o.modo === 'salta') { /* niente */ }
      else if (o.modo === 'tocco') { mostraAttesa('Tocca ▶ Avanti quando hai detto la battuta'); if (!(await aspettaTocco(gen))) return; }
      else {
        const parole = pulisci(x.b.testo, false).split(/\s+/).filter(Boolean).length;
        const ms = (1200 + parole * 420) / o.velocita;
        mostraAttesa('Tocca a te…', ms);
        if (!(await attesa(ms, gen))) return;
      }
      nascondiAttesa();
    } else await parla(pulisci(x.b.testo, o.azioni), voceDi(x.b.pers), gen);
    if (gen !== P.gen || !P.attivo) return;
    P.i++;
    if (!x.titolo && !(x.did && !o.indicazioni)) await attesa(250, gen);
  }
  if (gen === P.gen && P.i >= lista.length) { ferma(); toast('🎭 Fine: sipario!'); P.i = 0; }
}

export function ferma() {
  P.gen++; P.attivo = false;
  clearTimeout(P.timer); const t = P.timerOk; P.timerOk = null; t?.(); P.attesaTocco?.(); P.attesaTocco = null;
  if ('speechSynthesis' in window) speechSynthesis.cancel();
  if (P.audio) { P.audio.pause(); P.audio = null; }
  nascondiAttesa(); schermoAcceso(false); aggiornaControlli();
}
function vaiA(i) { const eraAttivo = P.attivo; ferma(); P.i = Math.max(0, Math.min(i, scaletta().length - 1)); evidenzia(true); if (eraAttivo) suona(); }

async function schermoAcceso(si) {
  try {
    if (si && P.opz.schermo && 'wakeLock' in navigator && !P.wake) P.wake = await navigator.wakeLock.request('screen');
    if (!si && P.wake) { await P.wake.release(); P.wake = null; }
  } catch { P.wake = null; }
}
document.addEventListener('visibilitychange', () => { if (!document.hidden && P.attivo) { P.wake = null; schermoAcceso(true); } });

// ---------------------------------------------------------------- interfaccia
function mostraAttesa(testo, ms) {
  const el = $('#prAttesa'); if (!el) return;
  el.hidden = false; el.querySelector('span').textContent = testo;
  const bar = el.querySelector('i'); bar.style.transition = 'none'; bar.style.width = '0';
  if (ms) requestAnimationFrame(() => { bar.style.transition = `width ${ms}ms linear`; bar.style.width = '100%'; });
}
function nascondiAttesa() { const el = $('#prAttesa'); if (el) el.hidden = true; }
function aggiornaControlli() { const b = $('#prPlay'); if (b) b.textContent = P.attivo ? '⏸' : '▶'; }
function evidenzia(scorri = true) {
  const lista = scaletta(), x = lista[P.i];
  $$('#prTesto .attuale').forEach((e) => e.classList.remove('attuale'));
  if (!x) return;
  const el = $('#pr-' + x.b.id); if (!el) return;
  el.classList.add('attuale');
  if (x.mia) el.classList.add('svelata-ora');
  if (scorri) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
  const n = $('#prPos'); if (n) n.textContent = `${P.i + 1}/${lista.length}`;
}

export function disegna(v) {
  vistaEl = v;
  const doc = A.doc, o = P.opz, lista = scaletta(), miei = new Set(o.miei);
  if (!doc.blocchi.some((b) => b.tipo === 'battuta')) { v.innerHTML = '<div class="scheda vuoto"><h2>🎧 Prova</h2><p>Il copione è ancora vuoto.</p></div>'; return; }
  if (P.i >= lista.length) P.i = 0;
  const sig = (id) => personaggio(doc, id)?.sigla || id;
  const nomiMiei = o.miei.map(sig).join(', ');
  const quadri = lista.filter((x) => x.titolo && x.b.tipo === 'quadro');
  const righe = lista.map((x, i) => {
    const b = x.b;
    if (x.titolo) return `<div class="${b.tipo === 'atto' ? 'atto' : 'quadro'}" id="pr-${b.id}" data-i="${i}">${esc(b.titolo)}</div>`;
    if (x.did) return `<div class="${b.tipo === 'descrizione' ? 'descr' : 'did'}" id="pr-${b.id}" data-i="${i}">${ricco(b.testo)}</div>`;
    return `<div class="bat pr-bat${x.mia ? ' mia' : ''}${x.mia && o.nascondi ? ' nascosta' : ''}" id="pr-${b.id}" data-i="${i}" style="--c:${colorePers(b.pers)}"><div class="sig">${esc(sig(b.pers))}</div><div class="txt">${ricco(b.testo)}</div></div>`;
  }).join('');
  v.innerHTML = `
    <div class="scheda pr-testa">
      <div class="riga"><h2 class="cresci" style="margin:0">🎧 Prova la parte</h2><button class="btn piccolo" id="prImp">⚙ Voci e opzioni</button></div>
      <p class="nota-dim" style="margin:6px 0 8px">Io sono: <b>${esc(nomiMiei || 'nessuno (ascolto tutto)')}</b> · sulle mie battute: <b>${{ tempo: 'pausa per dirle', tocco: 'aspetta il mio tocco', leggi: 'le legge', salta: 'le salta' }[o.modo]}</b>${o.motore === 'eleven' && chiaveEL() ? ' · voci ElevenLabs' : ''}</p>
      <div class="azioni pr-scelte">
        <button class="btn piccolo" id="prChi">🎭 Chi sono</button>
        <select id="prModo"><option value="tempo">⏱ Pausa per dirle</option><option value="tocco">👆 Aspetta il tocco</option><option value="leggi">🔊 Leggile</option><option value="salta">⏭ Saltale</option></select>
        <span class="toggle ${o.nascondi ? 'on' : ''}" data-t="nascondi">🙈 Nascondi le mie</span>
        <span class="toggle ${o.soloMiei ? 'on' : ''}" data-t="soloMiei">🎯 Solo i miei quadri</span>
        <span class="toggle ${o.indicazioni ? 'on' : ''}" data-t="indicazioni">🎬 Leggi indicazioni</span>
      </div>
      <select id="prQuadro"><option value="">Parti da…</option>${quadri.map((x) => `<option value="${lista.indexOf(x)}">${esc(x.b.titolo)} — ${esc(dove(doc, x.b.id).split(' · ')[0] || '')}</option>`).join('')}</select>
    </div>
    <div class="copione pr-testo" id="prTesto">${righe || '<p class="vuoto">Nessuna battuta con queste opzioni</p>'}</div>
    <div class="pr-attesa" id="prAttesa" hidden><span></span><b><i></i></b></div>
    <div class="pr-comandi">
      <button id="prIndietro" title="Battuta precedente">⏮</button>
      <button id="prPlay" class="play">${P.attivo ? '⏸' : '▶'}</button>
      <button id="prAvanti" title="Battuta successiva / ho detto la mia">⏭</button>
      <span id="prPos" class="nota-dim">${P.i + 1}/${lista.length}</span>
      <label class="pr-vel">🐢<input type="range" id="prVel" min="0.6" max="1.6" step="0.1" value="${o.velocita}">🐇</label>
    </div>`;
  $('#prModo').value = o.modo;
  $('#prModo').onchange = (e) => { imposta('modo', e.target.value); disegna(v); };
  $('#prVel').oninput = (e) => imposta('velocita', +e.target.value);
  $('#prQuadro').onchange = (e) => { if (e.target.value !== '') vaiA(+e.target.value); e.target.value = ''; };
  $$('[data-t]', v).forEach((t) => (t.onclick = () => { const k = t.dataset.t; imposta(k, !o[k]); const era = P.attivo; ferma(); if (k === 'soloMiei') P.i = 0; disegna(v); if (era) suona(); }));
  $('#prChi').onclick = sceltaMiei;
  $('#prImp').onclick = impostazioni;
  $('#prPlay').onclick = () => (P.attivo ? ferma() : (sbloccaAudio(), suona()));
  $('#prAvanti').onclick = () => { if (P.attesaTocco) { const f = P.attesaTocco; P.attesaTocco = null; f(); } else vaiA(P.i + 1); };
  $('#prIndietro').onclick = () => vaiA(P.i - 1);
  $('#prTesto').onclick = (e) => {
    const r = e.target.closest('[data-i]'); if (!r) return;
    if (r.classList.contains('nascosta') && !r.classList.contains('svelata')) { r.classList.add('svelata'); return; }
    vaiA(+r.dataset.i);
  };
  evidenzia(false);
  if (P.attivo) { const x = lista[P.i]; if (x?.mia && P.attesaTocco) mostraAttesa('Tocca ▶ Avanti quando hai detto la battuta'); }
}

// iOS: la voce parte solo dopo un tocco; una frase vuota la "sveglia"
function sbloccaAudio() { try { if ('speechSynthesis' in window && !sbloccaAudio._ok) { speechSynthesis.speak(new SpeechSynthesisUtterance(' ')); sbloccaAudio._ok = true; } } catch { /* niente */ } }

async function sceltaMiei() {
  const o = P.opz, doc = A.doc;
  const v = await finestra({
    titolo: '🎭 Chi sono in questa prova',
    html: `<p class="nota-dim">Le battute di questi personaggi sono le tue: l'app si ferma per fartele dire. ${A.miei.size ? 'Di partenza sono quelli assegnati a te.' : ''}</p>
      <div class="azioni">${doc.personaggi.map((p) => `<label class="toggle ${o.miei.includes(p.id) ? 'on' : ''}"><input type="checkbox" value="${p.id}" ${o.miei.includes(p.id) ? 'checked' : ''}> ${esc(p.sigla)}</label>`).join('')}</div>`,
    pulsanti: [{ testo: 'Annulla', valore: null }, { testo: 'Nessuno (ascolto tutto)', valore: [] }, { testo: 'Fatto', classe: 'oro', valore: (d) => [...d.querySelectorAll('input:checked')].map((x) => x.value) }],
    onApri: (d) => d.querySelectorAll('label.toggle input').forEach((i) => (i.onchange = () => i.parentElement.classList.toggle('on', i.checked))),
  });
  if (v) { LS.set(kc('prova.miei'), v); ferma(); disegna(vistaEl); }
}

async function impostazioni() {
  ferma(); caricaVoci();
  const o = P.opz, doc = A.doc, salvate = LS.get(kc('prova.voci'), {});
  const opzSis = (nome) => `<option value="">automatica</option>${vociSistema.map((v) => `<option value="${esc(v.name)}" ${v.name === nome ? 'selected' : ''}>${esc(v.name)} (${esc(v.lang)})</option>`).join('')}`;
  let vociEL = LS.get('prova.vociEL', []);
  const opzEL = (id) => `<option value="">— voce del dispositivo —</option>${vociEL.map((v) => `<option value="${esc(v.id)}" ${v.id === id ? 'selected' : ''}>${esc(v.nome)}</option>`).join('')}`;
  const riga = (id, nome) => { const s = salvate[id] || {}; return `<div class="pr-voce" data-v="${id}"><b>${esc(nome)}</b>
    <select data-k="sistema">${opzSis(s.sistema)}</select>
    <label class="nota-dim">tono <input type="range" data-k="tono" min="0.5" max="1.6" step="0.1" value="${s.tono ?? voceDi(id).tono}"></label>
    <select data-k="eleven" class="solo-el">${opzEL(s.eleven)}</select>
    <button class="btn piccolo" data-ascolta="${id}">▶</button></div>`; };
  const r = await finestra({
    titolo: '⚙ Voci e opzioni della prova', larga: true,
    html: `<div class="azioni">
        <label class="toggle ${o.azioni ? 'on' : ''}"><input type="checkbox" id="oAz" ${o.azioni ? 'checked' : ''}> leggi anche le azioni tra parentesi</label>
        <label class="toggle ${o.schermo ? 'on' : ''}"><input type="checkbox" id="oSc" ${o.schermo ? 'checked' : ''}> schermo sempre acceso mentre legge</label></div>
      <label class="campo">Motore delle voci</label>
      <select id="oMot"><option value="sistema" ${o.motore === 'sistema' ? 'selected' : ''}>Voci del dispositivo (gratis, anche offline)</option><option value="eleven" ${o.motore === 'eleven' ? 'selected' : ''}>ElevenLabs (più naturali, servono chiave e crediti)</option></select>
      <div id="oEL" ${o.motore === 'eleven' ? '' : 'hidden'}>
        <label class="campo">Chiave ElevenLabs (elevenlabs.io → Profilo → API Keys). Resta solo su questo dispositivo.</label>
        <div class="riga"><input type="password" id="oKey" class="cresci" value="${esc(chiaveEL())}" autocomplete="off"><button class="btn piccolo" id="oCarica">Carica le voci</button></div>
      </div>
      <h3>Voce di ogni personaggio</h3>
      <p class="nota-dim">${vociSistema.filter((v) => /^it/i.test(v.lang)).length} voci italiane su questo dispositivo. Con poche voci cambia il tono per distinguere i personaggi.</p>
      <div id="oVoci" class="${o.motore === 'eleven' ? 'con-el' : ''}">${riga('__narratore', '🎬 Indicazioni')}${doc.personaggi.map((p) => riga(p.id, p.sigla)).join('')}</div>`,
    pulsanti: [{ testo: 'Annulla', valore: null }, { testo: 'Salva', classe: 'oro', valore: (d) => d }],
    onApri: (d) => {
      const mot = d.querySelector('#oMot');
      mot.onchange = () => { d.querySelector('#oEL').hidden = mot.value !== 'eleven'; d.querySelector('#oVoci').classList.toggle('con-el', mot.value === 'eleven'); };
      d.querySelectorAll('label.toggle input').forEach((i) => (i.onchange = () => i.parentElement.classList.toggle('on', i.checked)));
      d.querySelector('#oCarica').onclick = async () => {
        const key = d.querySelector('#oKey').value.trim(); if (!key) return toast('Incolla prima la chiave', true);
        try {
          const res = await fetch('https://api.elevenlabs.io/v1/voices', { headers: { 'xi-api-key': key } });
          if (!res.ok) throw new Error(res.status === 401 ? 'chiave non valida' : 'errore ' + res.status);
          vociEL = (await res.json()).voices.map((v) => ({ id: v.voice_id, nome: v.name + (v.labels?.gender ? ' · ' + v.labels.gender : '') }));
          LS.set('prova.vociEL', vociEL); LS.set('prova.chiaveEL', key);
          d.querySelectorAll('select[data-k="eleven"]').forEach((s) => { const val = s.value; s.innerHTML = opzEL(val); });
          toast(`${vociEL.length} voci ElevenLabs caricate ✓`);
        } catch (e) { toast('ElevenLabs: ' + e.message, true); }
      };
      d.querySelectorAll('[data-ascolta]').forEach((b) => (b.onclick = async () => {
        const rv = b.closest('[data-v]'), id = rv.dataset.v, nome = vociSistema.find((x) => x.name === rv.querySelector('[data-k="sistema"]').value);
        const voce = { ...voceDi(id), ...(nome ? { sistema: nome } : {}), tono: +rv.querySelector('[data-k="tono"]').value, eleven: rv.querySelector('[data-k="eleven"]').value };
        const p = personaggio(doc, id), prova = id === '__narratore' ? 'Entra la Vicina.' : `Sono ${p?.nome || p?.sigla}.`;
        sbloccaAudio(); window.speechSynthesis?.cancel();
        const prima = LS.get('prova.motore'); LS.set('prova.motore', mot.value); if (mot.value === 'eleven') LS.set('prova.chiaveEL', d.querySelector('#oKey').value.trim());
        await parla(prova, voce, P.gen); LS.set('prova.motore', prima);
      }));
    },
  });
  if (!r) return;
  const nuove = {};
  r.querySelectorAll('[data-v]').forEach((rv) => { nuove[rv.dataset.v] = { sistema: rv.querySelector('[data-k="sistema"]').value, tono: +rv.querySelector('[data-k="tono"]').value, eleven: rv.querySelector('[data-k="eleven"]').value }; });
  LS.set(kc('prova.voci'), nuove);
  imposta('azioni', r.querySelector('#oAz').checked); imposta('schermo', r.querySelector('#oSc').checked);
  imposta('motore', r.querySelector('#oMot').value);
  const key = r.querySelector('#oKey').value.trim(); if (key) LS.set('prova.chiaveEL', key); else LS.del('prova.chiaveEL');
  toast('Opzioni della prova salvate ✓'); disegna(vistaEl);
}
