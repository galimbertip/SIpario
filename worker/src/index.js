// Sipario — "portinaio" (Cloudflare Worker)
// (c) GPverse — Paolo Galimberti
//
// - accessi: chi entra chiede l'accesso, riceve un codice a 6 cifre, l'admin lo inserisce e sceglie il ruolo di compagnia
// - sessioni, utenti e preferenze personali in Workers KV
// - TANTI copioni: ognuno è un file JSON nel repo GitHub PRIVATO (copioni/<id>.json), ogni salvataggio è un commit;
//   l'elenco dei copioni, con chi è invitato e con che ruolo, è in indice.json
// - ruoli istituzionali (admin, regia della compagnia) vedono tutti i copioni; gli altri solo quelli in cui sono invitati
// - un copione creato da chi non è istituzionale resta "in attesa" (lo vede solo chi l'ha creato) finché la regia non lo approva
// - le note "solo regia" / "solo io" non escono mai verso chi non le può vedere
// - le operazioni sul copione sono applicate qui con lo stesso modello dell'app (js/model.js)

import { applica, normalizza, nuovoCopione, ErroreOp, RUOLI, RUOLI_GLOBALI, RUOLI_COPIONE, ruoloGlobale, istituzionale, ruoloNelCopione, gestisceCopione, eliminaCopione, filtraPer, vedeNota } from '../../js/model.js';
import { VERSIONE } from '../../js/versione.js';

const FIRMA = 'GPverse — Paolo Galimberti · Sipario';
const DURATA_RICHIESTA = 30 * 60;          // secondi: il codice vale 30 minuti
const DURATA_SESSIONE = 180 * 24 * 3600;   // 180 giorni, poi si rifà l'accesso

// ---------------------------------------------------------------- utilità
const enc = new TextEncoder();
const rnd = (n) => { const a = new Uint8Array(n); crypto.getRandomValues(a); return a; };
const hexb = (a) => [...a].map((x) => x.toString(16).padStart(2, '0')).join('');
const sha256 = async (s) => hexb(new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode(s))));
const codice6 = () => String(100000 + (new DataView(rnd(4).buffer).getUint32(0) % 900000));
const ora = () => new Date().toISOString();
const pulisci = (s, n = 60) => String(s || '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, n);
const nomeUtente = (s) => pulisci(s, 40).toLowerCase().replace(/[^a-z0-9._-]/g, '');

function b64enc(str) { const b = enc.encode(str); let s = ''; for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000)); return btoa(s); }
function b64dec(b64) { const s = atob(b64.replace(/\n/g, '')); const b = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i); return new TextDecoder().decode(b); }

class Http extends Error { constructor(codice, msg) { super(msg); this.codice = codice; } }

function cors(req, env) {
  const o = req.headers.get('Origin') || '';
  const ok = (env.ORIGINI || '').split(',').map((x) => x.trim()).filter(Boolean);
  const vale = ok.includes(o) || /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(o);
  return {
    'Access-Control-Allow-Origin': vale ? o : (ok[0] || '*'),
    'Access-Control-Allow-Methods': 'GET,POST,OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type,Authorization',
    'Access-Control-Max-Age': '86400', Vary: 'Origin',
  };
}
const json = (dati, codice, h) => new Response(JSON.stringify(dati), { status: codice || 200, headers: { 'Content-Type': 'application/json; charset=utf-8', 'X-GPverse': 'GPverse - Paolo Galimberti - Sipario', ...h } });

// ---------------------------------------------------------------- GitHub (repo dati privato)
async function gh(env, metodo, percorso, corpo, accept) {
  const r = await fetch(`https://api.github.com/repos/${env.GITHUB_OWNER}/${env.GITHUB_REPO}${percorso}`, {
    method: metodo,
    headers: { Authorization: `Bearer ${env.GITHUB_TOKEN}`, Accept: accept || 'application/vnd.github+json', 'User-Agent': 'Sipario-GPverse', 'X-GitHub-Api-Version': '2022-11-28', ...(corpo ? { 'Content-Type': 'application/json' } : {}) },
    body: corpo ? JSON.stringify(corpo) : undefined,
  });
  return r;
}
const ramo = (env) => env.GITHUB_BRANCH || 'main';
const enc_ = (p) => p.split('/').map(encodeURIComponent).join('/');
const fileCopione = (id) => `copioni/${id}.json`;
const idValido = (id) => /^c[a-z0-9]{4,20}$/.test(String(id || ''));

// legge un file JSON del repo dati: { dati, sha } (dati null se non c'è)
async function leggiJson(env, percorso, rif) {
  const ref = rif && /^[0-9a-f]{7,40}$/i.test(rif) ? rif : ramo(env);
  const r = await gh(env, 'GET', `/contents/${enc_(percorso)}?ref=${ref}`);
  if (r.status === 404) return { dati: null, sha: null };
  if (!r.ok) throw new Http(502, `GitHub non risponde (${r.status}): controlla token e repo dati`);
  const meta = await r.json();
  let testo;
  if (meta.content && meta.encoding === 'base64') testo = b64dec(meta.content);
  else { // file oltre 1 MB: si scarica grezzo
    const r2 = await gh(env, 'GET', `/contents/${enc_(percorso)}?ref=${ref}`, null, 'application/vnd.github.raw+json');
    if (!r2.ok) throw new Http(502, 'GitHub: lettura fallita');
    testo = await r2.text();
  }
  return { dati: JSON.parse(testo), sha: meta.sha };
}
// scrive; null = qualcun altro ha salvato nel frattempo (si ritenta)
async function scriviJson(env, percorso, dati, sha, messaggio, autore) {
  const corpo = { message: messaggio, content: b64enc(JSON.stringify(dati, null, 1)), branch: ramo(env), committer: { name: `Sipario (${autore})`, email: 'sipario@gpverse.local' } };
  if (sha) corpo.sha = sha;
  const r = await gh(env, 'PUT', `/contents/${enc_(percorso)}`, corpo);
  if (r.status === 409 || r.status === 422) return null;
  if (!r.ok) throw new Http(502, `GitHub: salvataggio fallito (${r.status})`);
  return (await r.json()).content.sha;
}

// ---------------------------------------------------------------- indice dei copioni
// { copioni: [ { id, titolo, creatore, creato, stato: 'attivo'|'attesa', approvatoDa, membri: { utente: { ruolo, pers } } } ] }
async function leggiIndice(env) {
  const { dati, sha } = await leggiJson(env, 'indice.json');
  return { indice: dati && Array.isArray(dati.copioni) ? dati : { copioni: [] }, sha };
}
// modifica l'indice con una funzione; ritenta se nel frattempo qualcuno l'ha cambiato
async function cambiaIndice(env, io, messaggio, fn) {
  for (let t = 0; t < 4; t++) {
    const { indice, sha } = await leggiIndice(env);
    const out = await fn(indice);
    const ok = await scriviJson(env, 'indice.json', indice, sha, `${io.nome}: ${messaggio}`.slice(0, 200), io.utente);
    if (ok) return out;
  }
  throw new Http(503, 'Troppi salvataggi contemporanei, riprova');
}
// il copione chiesto, con il ruolo di chi chiede (errore se non lo può vedere)
async function accessoCopione(env, io, id) {
  if (!idValido(id)) throw new Http(400, 'Copione non indicato');
  const { indice } = await leggiIndice(env);
  const voce = indice.copioni.find((c) => c.id === id);
  if (!voce) throw new Http(404, 'Copione non trovato (forse è stato eliminato)');
  const ruolo = ruoloNelCopione(io, voce);
  if (!ruolo) throw new Http(403, 'Non fai parte di questo copione');
  return { voce, ruolo, pers: voce.membri?.[io.utente]?.pers || [] };
}
const ioNelCopione = (io, a) => ({ uid: io.utente, nome: io.nome || io.utente, ruolo: a.ruolo });
async function leggiCopione(env, id, rif) {
  const { dati, sha } = await leggiJson(env, fileCopione(id), rif);
  return { doc: normalizza(dati || nuovoCopione('Nuovo copione')), sha };
}
// come la vede chi chiede: l'elenco con il suo ruolo; i membri solo a chi gestisce
function voceVista(io, v) {
  const ruolo = ruoloNelCopione(io, v), gestisce = gestisceCopione(io, v);
  return { id: v.id, titolo: v.titolo, stato: v.stato, creatore: v.creatore, creato: v.creato, ruolo, pers: v.membri?.[io.utente]?.pers || [],
    nMembri: Object.keys(v.membri || {}).length, gestisce, eliminabile: eliminaCopione(io, v), ...(gestisce ? { membri: v.membri || {} } : {}) };
}

// ---------------------------------------------------------------- sessioni e utenti
async function chiSei(req, env) {
  const t = (req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '');
  if (!t) throw new Http(401, 'Accesso necessario');
  const s = await env.KV.get('sess:' + await sha256(t), 'json');
  if (!s) throw new Http(401, 'Sessione scaduta o revocata: chiedi di nuovo l\'accesso');
  const u = await env.KV.get('ut:' + s.utente, 'json');
  if (!u || u.revocato) throw new Http(401, 'Accesso revocato');
  return { utente: s.utente, nome: u.nome, ruolo: ruoloGlobale(u.ruolo) };
}
const soloAdmin = (io) => { if (io.ruolo !== 'admin') throw new Http(403, 'Solo l\'admin può farlo'); };
const soloIstituzionale = (io) => { if (!istituzionale(io.ruolo)) throw new Http(403, 'Solo admin e regia della compagnia possono farlo'); };

async function creaSessione(env, utente) {
  const token = hexb(rnd(32)); const h = await sha256(token);
  await env.KV.put('sess:' + h, JSON.stringify({ utente, ts: ora() }), { expirationTtl: DURATA_SESSIONE });
  const u = await env.KV.get('ut:' + utente, 'json');
  u.sessioni = [...(u.sessioni || []).slice(-9), h]; u.ultimoAccesso = ora();
  await env.KV.put('ut:' + utente, JSON.stringify(u));
  return token;
}

async function limite(env, chiave, max, finestra) {
  const k = 'lim:' + chiave; const n = Number(await env.KV.get(k)) || 0;
  if (n >= max) throw new Http(429, 'Troppe richieste, riprova più tardi');
  await env.KV.put(k, String(n + 1), { expirationTtl: finestra });
}
async function tuttiGliUtenti(env) {
  const l = await env.KV.list({ prefix: 'ut:' }); const out = [];
  for (const k of l.keys) { const u = await env.KV.get(k.name, 'json'); if (u) out.push(u); }
  return out.sort((a, b) => (a.nome || '').localeCompare(b.nome || ''));
}
const parametro = (req, k) => new URL(req.url).searchParams.get(k);

// ---------------------------------------------------------------- rotte
const ROTTE = {
  'GET /api/info': async (req, env) => ({ app: 'Sipario', versione: VERSIONE, firma: FIRMA, ruoli: RUOLI, ruoliGlobali: RUOLI_GLOBALI, multicopione: true, configurato: !!(env.GITHUB_TOKEN && env.GITHUB_REPO && env.KV) }),

  // 1) chi vuole entrare chiede l'accesso
  'POST /api/accesso/richiesta': async (req, env, corpo) => {
    await limite(env, 'rich:' + (req.headers.get('CF-Connecting-IP') || 'x'), 10, 3600);
    const utente = nomeUtente(corpo.utente), nome = pulisci(corpo.nome) || utente;
    if (utente.length < 2) throw new Http(400, 'Scegli un nome utente (almeno 2 lettere, senza spazi)');
    const esiste = await env.KV.get('ut:' + utente, 'json');
    // l'admin entra con la sua chiave segreta (impostata con wrangler secret put ADMIN_CHIAVE)
    if (utente === nomeUtente(env.ADMIN_UTENTE)) {
      if (!env.ADMIN_CHIAVE || corpo.chiaveAdmin !== env.ADMIN_CHIAVE) throw new Http(403, 'Per l\'admin serve la chiave segreta');
      await env.KV.put('ut:' + utente, JSON.stringify({ ...(esiste || {}), utente, nome, ruolo: 'admin', revocato: false, creato: esiste?.creato || ora() }));
      return { approvato: true, token: await creaSessione(env, utente), utente, nome, ruolo: 'admin' };
    }
    let codice; for (let i = 0; i < 5; i++) { codice = codice6(); if (!(await env.KV.get('cod:' + codice))) break; }
    const id = hexb(rnd(12)), segreto = hexb(rnd(24));
    const r = { id, segretoH: await sha256(segreto), codice, utente, nome, ts: ora(), stato: 'attesa', ruoloPrima: esiste ? ruoloGlobale(esiste.ruolo) : null };
    await env.KV.put('rich:' + id, JSON.stringify(r), { expirationTtl: DURATA_RICHIESTA });
    await env.KV.put('cod:' + codice, id, { expirationTtl: DURATA_RICHIESTA });
    return { id, segreto, codice, scade: DURATA_RICHIESTA };
  },

  // 2) il telefono di chi aspetta controlla se l'admin ha approvato
  'POST /api/accesso/stato': async (req, env, corpo) => {
    const r = await env.KV.get('rich:' + corpo.id, 'json');
    if (!r || r.segretoH !== await sha256(String(corpo.segreto || ''))) return { stato: 'scaduta' };
    if (r.stato === 'rifiutata') { await env.KV.delete('rich:' + r.id); return { stato: 'rifiutata' }; }
    if (r.stato !== 'approvata') return { stato: 'attesa', codice: r.codice };
    await env.KV.delete('rich:' + r.id); await env.KV.delete('cod:' + r.codice);
    const u = await env.KV.get('ut:' + r.utente, 'json');
    return { stato: 'approvata', token: await creaSessione(env, r.utente), utente: r.utente, nome: u.nome, ruolo: ruoloGlobale(u.ruolo) };
  },

  'GET /api/io': async (req, env) => chiSei(req, env),
  'POST /api/esci': async (req, env) => {
    const t = (req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '');
    if (t) await env.KV.delete('sess:' + await sha256(t)); return { ok: true };
  },
  // preferenze personali dell'account (voci della Prova, ecc.): ti seguono su ogni dispositivo
  'GET /api/preferenze': async (req, env) => { const io = await chiSei(req, env); return (await env.KV.get('pref:' + io.utente, 'json')) || { ts: null, dati: {} }; },
  'POST /api/preferenze': async (req, env, c) => {
    const io = await chiSei(req, env);
    const t = JSON.stringify(c.dati || {}); if (t.length > 40000) throw new Http(413, 'Preferenze troppo grandi');
    const v = { ts: ora(), dati: JSON.parse(t) }; await env.KV.put('pref:' + io.utente, JSON.stringify(v)); return { ts: v.ts };
  },

  // 3) pannello admin: richieste e account (il ruolo qui è quello di compagnia)
  'GET /api/admin/richieste': async (req, env) => {
    soloAdmin(await chiSei(req, env));
    const l = await env.KV.list({ prefix: 'rich:' }); const out = [];
    for (const k of l.keys) { const r = await env.KV.get(k.name, 'json'); if (r && r.stato === 'attesa') out.push({ codice: r.codice, utente: r.utente, nome: r.nome, ts: r.ts, ruoloPrima: r.ruoloPrima }); }
    return out.sort((a, b) => a.ts.localeCompare(b.ts));
  },
  'POST /api/admin/approva': async (req, env, c) => {
    const io = await chiSei(req, env); soloAdmin(io);
    const ruolo = c.ruolo || 'membro'; if (!RUOLI_GLOBALI[ruolo]) throw new Http(400, 'Ruolo non valido');
    const id = await env.KV.get('cod:' + String(c.codice || '').trim());
    const r = id && await env.KV.get('rich:' + id, 'json');
    if (!r || r.stato !== 'attesa') throw new Http(404, 'Codice non trovato o scaduto');
    const u = (await env.KV.get('ut:' + r.utente, 'json')) || { utente: r.utente, creato: ora() };
    Object.assign(u, { nome: r.nome, ruolo, revocato: false, approvatoDa: io.utente, approvato: ora() }); delete u.pers;
    await env.KV.put('ut:' + r.utente, JSON.stringify(u));
    // facoltativo: invitalo subito in un copione
    if (c.copione && RUOLI_COPIONE.includes(c.ruoloCopione)) {
      await cambiaIndice(env, io, `invitato ${u.nome}`, (ind) => { const v = ind.copioni.find((x) => x.id === c.copione); if (v) (v.membri ||= {})[u.utente] = { ruolo: c.ruoloCopione, pers: [] }; });
    }
    r.stato = 'approvata'; await env.KV.put('rich:' + id, JSON.stringify(r), { expirationTtl: DURATA_RICHIESTA });
    return { ok: true, utente: u.utente, nome: u.nome, ruolo };
  },
  'POST /api/admin/rifiuta': async (req, env, c) => {
    soloAdmin(await chiSei(req, env));
    const id = await env.KV.get('cod:' + String(c.codice || '').trim()); const r = id && await env.KV.get('rich:' + id, 'json');
    if (!r) throw new Http(404, 'Codice non trovato o scaduto');
    r.stato = 'rifiutata'; await env.KV.put('rich:' + id, JSON.stringify(r), { expirationTtl: 600 }); await env.KV.delete('cod:' + r.codice);
    return { ok: true };
  },
  'GET /api/admin/utenti': async (req, env) => {
    soloAdmin(await chiSei(req, env));
    const { indice } = await leggiIndice(env);
    return (await tuttiGliUtenti(env)).map((u) => ({ utente: u.utente, nome: u.nome, ruolo: ruoloGlobale(u.ruolo), revocato: !!u.revocato, ultimoAccesso: u.ultimoAccesso || null, dispositivi: (u.sessioni || []).length,
      copioni: indice.copioni.filter((v) => v.membri?.[u.utente] || v.creatore === u.utente).map((v) => ({ id: v.id, titolo: v.titolo, ruolo: v.membri?.[u.utente]?.ruolo || 'regia' })) }));
  },
  'POST /api/admin/utente': async (req, env, c) => {
    const io = await chiSei(req, env); soloAdmin(io);
    const u = await env.KV.get('ut:' + nomeUtente(c.utente), 'json'); if (!u) throw new Http(404, 'Utente non trovato');
    if (u.utente === io.utente && (c.revoca || (c.ruolo && c.ruolo !== 'admin'))) throw new Http(400, 'Non puoi togliere l\'accesso a te stesso');
    if (c.ruolo) { if (!RUOLI_GLOBALI[c.ruolo]) throw new Http(400, 'Ruolo non valido'); u.ruolo = c.ruolo; }
    if (c.nome) u.nome = pulisci(c.nome);
    if (c.revoca) { u.revocato = true; for (const h of u.sessioni || []) await env.KV.delete('sess:' + h); u.sessioni = []; }
    await env.KV.put('ut:' + u.utente, JSON.stringify(u));
    return { ok: true };
  },

  // 4) i copioni
  'GET /api/copioni': async (req, env) => {
    const io = await chiSei(req, env); const { indice } = await leggiIndice(env);
    return { io, copioni: indice.copioni.filter((v) => ruoloNelCopione(io, v)).map((v) => voceVista(io, v)) };
  },
  'POST /api/copioni/nuovo': async (req, env, c) => {
    const io = await chiSei(req, env);
    await limite(env, 'nuovo:' + io.utente, 20, 3600);
    const titolo = pulisci(c.titolo, 120) || 'Nuovo copione';
    const id = 'c' + hexb(rnd(5));
    const doc = normalizza(c.copione ? { ...c.copione } : nuovoCopione(titolo)); if (!c.copione) doc.titolo = titolo;
    const sha = await scriviJson(env, fileCopione(id), doc, null, `${io.nome}: creato il copione «${titolo}»`, io.utente);
    if (!sha) throw new Http(409, 'Riprova');
    const voce = { id, titolo: doc.titolo || titolo, creatore: io.utente, creato: ora(), stato: istituzionale(io.ruolo) ? 'attivo' : 'attesa', membri: {} };
    await cambiaIndice(env, io, `nuovo copione «${voce.titolo}»`, (ind) => { ind.copioni.push(voce); });
    return voceVista(io, voce);
  },
  // la regia della compagnia approva (o rifiuta) un copione creato da chi non è istituzionale
  'POST /api/copioni/approva': async (req, env, c) => {
    const io = await chiSei(req, env); soloIstituzionale(io);
    return cambiaIndice(env, io, `${c.si === false ? 'rifiutato' : 'approvato'} un copione`, (ind) => {
      const v = ind.copioni.find((x) => x.id === c.copione); if (!v) throw new Http(404, 'Copione non trovato');
      if (c.si === false) { ind.copioni = ind.copioni.filter((x) => x !== v); return { ok: true, rimosso: true }; }
      v.stato = 'attivo'; v.approvatoDa = io.utente; v.approvato = ora(); return voceVista(io, v);
    });
  },
  // invita / cambia ruolo / personaggi / togli (ruolo null) una persona in un copione
  'POST /api/copioni/membro': async (req, env, c) => {
    const io = await chiSei(req, env);
    const chi = nomeUtente(c.utente); const u = chi && await env.KV.get('ut:' + chi, 'json'); if (!u) throw new Http(404, 'Persona non trovata');
    if (c.ruolo && !RUOLI_COPIONE.includes(c.ruolo)) throw new Http(400, 'Ruolo non valido');
    return cambiaIndice(env, io, `${c.ruolo ? 'ruolo di ' + u.nome : 'tolto ' + u.nome} in un copione`, (ind) => {
      const v = ind.copioni.find((x) => x.id === c.copione); if (!v) throw new Http(404, 'Copione non trovato');
      if (!gestisceCopione(io, v)) throw new Http(403, 'Solo la regia di questo copione gestisce la compagnia');
      v.membri ||= {};
      if (!c.ruolo) delete v.membri[chi];
      else v.membri[chi] = { ruolo: c.ruolo, pers: Array.isArray(c.pers) ? c.pers.map(String).slice(0, 10) : (v.membri[chi]?.pers || []) };
      return voceVista(io, v);
    });
  },
  'POST /api/copioni/modifica': async (req, env, c) => {
    const io = await chiSei(req, env);
    return cambiaIndice(env, io, c.elimina ? 'tolto un copione dall\'elenco' : 'rinominato un copione', (ind) => {
      const v = ind.copioni.find((x) => x.id === c.copione); if (!v) throw new Http(404, 'Copione non trovato');
      if (c.elimina) { if (!eliminaCopione(io, v)) throw new Http(403, 'Un copione approvato lo toglie solo la regia della compagnia'); ind.copioni = ind.copioni.filter((x) => x !== v); return { ok: true }; } // il file resta nel repo dati
      if (!gestisceCopione(io, v)) throw new Http(403, 'Solo la regia di questo copione');
      if (c.titolo) v.titolo = pulisci(c.titolo, 120); return voceVista(io, v);
    });
  },
  // persone che si possono invitare (per chi gestisce almeno un copione)
  'GET /api/persone': async (req, env) => {
    const io = await chiSei(req, env);
    if (!istituzionale(io.ruolo)) { const { indice } = await leggiIndice(env); if (!indice.copioni.some((v) => gestisceCopione(io, v))) throw new Http(403, 'Non gestisci nessun copione'); }
    return (await tuttiGliUtenti(env)).filter((u) => !u.revocato).map((u) => ({ utente: u.utente, nome: u.nome, ruolo: ruoloGlobale(u.ruolo) }));
  },

  // 5) un copione: lettura, operazioni, storico
  'GET /api/copione': async (req, env) => {
    const io = await chiSei(req, env); const a = await accessoCopione(env, io, parametro(req, 'c'));
    const { doc, sha } = await leggiCopione(env, a.voce.id, parametro(req, 'rif'));
    return { doc: filtraPer(doc, ioNelCopione(io, a)), sha, io: { ruolo: a.ruolo, pers: a.pers }, copione: voceVista(io, a.voce) };
  },
  'GET /api/versione': async (req, env) => {
    const io = await chiSei(req, env); const a = await accessoCopione(env, io, parametro(req, 'c'));
    const r = await gh(env, 'GET', `/contents/${enc_(fileCopione(a.voce.id))}?ref=${ramo(env)}`);
    if (r.status === 404) return { sha: null, ruolo: a.ruolo };
    if (!r.ok) throw new Http(502, 'GitHub non risponde');
    return { sha: (await r.json()).sha, ruolo: a.ruolo };
  },
  'POST /api/op': async (req, env, c) => {
    const io = await chiSei(req, env); const a = await accessoCopione(env, io, c.c);
    const ops = Array.isArray(c.ops) ? c.ops : [];
    if (!ops.length || ops.length > 200) throw new Http(400, 'Nessuna operazione (o troppe)');
    const ioC = ioNelCopione(io, a);
    for (let tentativo = 0; tentativo < 4; tentativo++) {
      const { doc, sha } = await leggiCopione(env, a.voce.id);
      const ctx = { utente: ioC.nome, uid: io.utente, ruolo: a.ruolo, ora: ora() };
      const ris = applica(doc, ops.map((o) => ({ ...o })), ctx);
      // un import sostituisce il copione: le note che chi importa non vede (riservate ad altri) restano
      if (ops.some((o) => o.op === 'copione.importa')) {
        const nascoste = doc.note.filter((n) => !vedeNota(n, ioC)); const ids = new Set(ris.doc.blocchi.map((b) => b.id)), ci = new Set(ris.doc.note.map((n) => n.id));
        for (const n of nascoste) if (ids.has(n.blocco) && !ci.has(n.id)) ris.doc.note.push(n);
      }
      const msg = `${ctx.utente}: ${ris.voci[0].desc}${ris.voci.length > 1 ? ` (+${ris.voci.length - 1})` : ''}`.slice(0, 200);
      const nuovo = await scriviJson(env, fileCopione(a.voce.id), ris.doc, sha, msg, io.utente);
      if (nuovo) {
        // il titolo nell'elenco segue quello del copione
        const t = ris.doc.produzione?.titolo || ris.doc.titolo;
        if (t && t !== a.voce.titolo) await cambiaIndice(env, io, 'titolo aggiornato', (ind) => { const v = ind.copioni.find((x) => x.id === a.voce.id); if (v) v.titolo = t; }).catch(() => {});
        return { shaPrima: sha, sha: nuovo, ctx, voci: ris.voci, ids: ris.ops.map((o) => o._id || null) };
      }
    }
    throw new Http(503, 'Troppi salvataggi contemporanei, riprova');
  },
  // immagini (locandina, foto del palco): nel repo dati, cartella assets/<copione>/
  'POST /api/asset': async (req, env, c) => {
    const io = await chiSei(req, env); const a = await accessoCopione(env, io, c.c);
    if (!['admin', 'regia'].includes(a.ruolo)) throw new Http(403, 'Solo la regia carica immagini');
    const nome = String(c.nome || '').replace(/[^a-zA-Z0-9._-]/g, '').slice(0, 80); if (!/\.(jpe?g|png|webp)$/i.test(nome)) throw new Http(400, 'Formato immagine non valido');
    const dati = String(c.base64 || ''); if (dati.length > 3_800_000) throw new Http(413, 'Immagine troppo grande (max ~2,8 MB)');
    const p = `/contents/assets/${a.voce.id}/${nome}`;
    const vecchio = await gh(env, 'GET', `${p}?ref=${ramo(env)}`);
    const corpo = { message: `${io.nome}: caricata immagine ${nome}`, content: dati, branch: ramo(env), committer: { name: `Sipario (${io.utente})`, email: 'sipario@gpverse.local' } };
    if (vecchio.ok) corpo.sha = (await vecchio.json()).sha;
    const r = await gh(env, 'PUT', p, corpo); if (!r.ok) throw new Http(502, `GitHub: caricamento fallito (${r.status})`);
    return { percorso: `assets/${a.voce.id}/${nome}` };
  },
  'GET /api/asset': async (req, env) => {
    const io = await chiSei(req, env);
    const m = String(parametro(req, 'nome') || '').match(/^assets\/(c[a-z0-9]{4,20})\/([a-zA-Z0-9._-]+)$/);
    if (!m) throw new Http(404, 'Immagine non trovata');
    await accessoCopione(env, io, m[1]);
    const r = await gh(env, 'GET', `/contents/assets/${m[1]}/${m[2]}?ref=${ramo(env)}`, null, 'application/vnd.github.raw+json');
    if (!r.ok) throw new Http(404, 'Immagine non trovata');
    const tipo = /\.png$/i.test(m[2]) ? 'image/png' : /\.webp$/i.test(m[2]) ? 'image/webp' : 'image/jpeg';
    return { __binario: await r.arrayBuffer(), tipo };
  },
  'GET /api/storico': async (req, env) => {
    const io = await chiSei(req, env); const a = await accessoCopione(env, io, parametro(req, 'c'));
    const pg = Math.max(1, Math.min(50, Number(parametro(req, 'n')) || 1));
    const r = await gh(env, 'GET', `/commits?path=${encodeURIComponent(fileCopione(a.voce.id))}&sha=${ramo(env)}&per_page=50&page=${pg}`);
    if (!r.ok) throw new Http(502, 'GitHub non risponde');
    return (await r.json()).map((c) => ({ commit: c.sha, quando: c.commit.committer.date, messaggio: c.commit.message }));
  },
};

export default {
  async fetch(req, env) {
    const h = cors(req, env);
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: h });
    const url = new URL(req.url);
    const rotta = ROTTE[`${req.method} ${url.pathname}`];
    if (!rotta) return json({ errore: 'Non trovato' }, 404, h);
    try {
      let corpo = {};
      if (req.method === 'POST') { const t = await req.text(); if (t.length > 4_000_000) throw new Http(413, 'Richiesta troppo grande'); corpo = t ? JSON.parse(t) : {}; }
      const out = await rotta(req, env, corpo);
      if (out && out.__binario) return new Response(out.__binario, { headers: { 'Content-Type': out.tipo, 'Cache-Control': 'private, max-age=3600', ...h } });
      return json(out, 200, h);
    } catch (e) {
      const codice = e instanceof Http || e instanceof ErroreOp ? e.codice : 500;
      return json({ errore: e.message || 'Errore' }, codice, h);
    }
  },
};
