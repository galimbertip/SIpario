// Sipario — test del portinaio (Worker) con KV e GitHub finti: accessi, tanti copioni, ruoli per copione, note riservate
import { caricaCopione } from './fixture.mjs';
import worker from '../worker/src/index.js';
import assert from 'node:assert';

// KV finta
const mem = new Map();
const KV = { async get(k, t) { const v = mem.get(k); return v == null ? null : t === 'json' ? JSON.parse(v) : v; },
  async put(k, v) { mem.set(k, v); }, async delete(k) { mem.delete(k); },
  async list({ prefix }) { return { keys: [...mem.keys()].filter((k) => k.startsWith(prefix)).map((name) => ({ name })) }; } };
// GitHub finto: tanti file (contents API) + commit per file
const files = new Map(); let commits = 0; const log = [];
globalThis.fetch = async (url, init = {}) => {
  const u = new URL(url), m = init.method || 'GET';
  const pc = u.pathname.match(/\/contents\/(.+)$/);
  if (u.pathname.endsWith('/commits')) return Response.json(log.filter((c) => c.path === u.searchParams.get('path')).reverse().map((c) => ({ sha: c.sha, commit: { message: c.msg, committer: { date: '2026-12-21T10:00:00Z' } } })));
  const p = decodeURIComponent(pc[1]); const f = files.get(p);
  if (m === 'GET') {
    if (!f) return new Response('{}', { status: 404 });
    if ((init.headers?.Accept || '').includes('raw')) return new Response(f.content);
    return Response.json({ sha: f.sha, encoding: 'base64', content: Buffer.from(f.content).toString('base64') });
  }
  const b = JSON.parse(init.body);
  if ((b.sha || null) !== (f?.sha || null)) return new Response('{}', { status: 409 });
  const sha = 's' + (++commits); files.set(p, { content: Buffer.from(b.content, 'base64').toString(), sha }); log.push({ path: p, sha, msg: b.message });
  return Response.json({ content: { sha } });
};
const env = { KV, GITHUB_TOKEN: 't', GITHUB_OWNER: 'o', GITHUB_REPO: 'r', ADMIN_UTENTE: 'paolo', ADMIN_CHIAVE: 'segreta', ORIGINI: 'https://galimbertip.github.io' };
const call = async (m, p, body, token) => { const r = await worker.fetch(new Request('https://w.dev' + p, { method: m, headers: { Origin: 'https://galimbertip.github.io', ...(token ? { Authorization: 'Bearer ' + token } : {}) }, body: body ? JSON.stringify(body) : undefined }), env); return [r.status, r.headers.get('Content-Type')?.includes('json') ? await r.json() : null]; };
const leggi = (id) => JSON.parse(files.get(`copioni/${id}.json`).content);

let [st, r] = await call('GET', '/api/info'); assert.equal(r.configurato, true); assert.equal(r.multicopione, true);
[st, r] = await call('POST', '/api/accesso/richiesta', { utente: 'paolo', nome: 'Paolo' }); assert.equal(st, 403);
[st, r] = await call('POST', '/api/accesso/richiesta', { utente: 'Paolo', nome: 'Paolo', chiaveAdmin: 'segreta' }); assert.equal(r.ruolo, 'admin'); const admin = r.token;

// accesso di altre persone (il ruolo è quello di compagnia)
async function entra(utente, ruolo) {
  let [, rq] = await call('POST', '/api/accesso/richiesta', { utente, nome: utente[0].toUpperCase() + utente.slice(1) });
  assert.match(rq.codice, /^\d{6}$/);
  const [s2] = await call('POST', '/api/admin/approva', { codice: rq.codice, ruolo }, admin); assert.equal(s2, 200);
  const [, ok] = await call('POST', '/api/accesso/stato', { id: rq.id, segreto: rq.segreto }); assert.equal(ok.stato, 'approvata'); assert.equal(ok.ruolo, ruolo);
  return ok.token;
}
const davide = await entra('davide', 'regia');   // regista: istituzionale
const lorenza = await entra('lorenza', 'membro'); // attrice
const marco = await entra('marco', 'membro');     // tecnico luci
[st, r] = await call('POST', '/api/admin/approva', { codice: '000000', ruolo: 'tecnico' }, admin); assert.equal(st, 400);

// la regia crea un copione: è subito attivo
[st, r] = await call('GET', '/api/copioni', null, lorenza); assert.equal(r.copioni.length, 0);
[st, r] = await call('POST', '/api/copioni/nuovo', { titolo: 'Nozze di sangue' }, davide); assert.equal(st, 200, JSON.stringify(r)); assert.equal(r.stato, 'attivo'); assert.equal(r.ruolo, 'regia');
const nozze = r.id;
[st, r] = await call('POST', '/api/op', { c: nozze, ops: [{ op: 'copione.importa', copione: caricaCopione() }] }, davide); assert.equal(st, 200, JSON.stringify(r));
// Lorenza non lo vede finché non è invitata
[st, r] = await call('GET', '/api/copione?c=' + nozze, null, lorenza); assert.equal(st, 403);
[st, r] = await call('POST', '/api/copioni/membro', { copione: nozze, utente: 'lorenza', ruolo: 'attore', pers: ['madre'] }, lorenza); assert.equal(st, 403);
[st, r] = await call('GET', '/api/persone', null, davide); assert.equal(r.length, 4);
[st, r] = await call('POST', '/api/copioni/membro', { copione: nozze, utente: 'lorenza', ruolo: 'attore', pers: ['madre'] }, davide); assert.equal(st, 200); assert.equal(r.membri.lorenza.ruolo, 'attore');
[st, r] = await call('POST', '/api/copioni/membro', { copione: nozze, utente: 'marco', ruolo: 'tecnico' }, davide); assert.equal(st, 200);
[st, r] = await call('POST', '/api/copioni/membro', { copione: nozze, utente: 'marco', ruolo: 'admin' }, davide); assert.equal(st, 400);
[st, r] = await call('GET', '/api/copioni', null, lorenza); assert.equal(r.copioni.length, 1); assert.equal(r.copioni[0].ruolo, 'attore'); assert.deepEqual(r.copioni[0].pers, ['madre']); assert.equal(r.copioni[0].membri, undefined);
[st, r] = await call('GET', '/api/copione?c=' + nozze, null, lorenza); assert.equal(st, 200); assert.equal(r.io.ruolo, 'attore');
const b = r.doc.blocchi.find((x) => x.tipo === 'battuta');

// attore: modifica no, nota attore sì (con visibilità)
[st, r] = await call('POST', '/api/op', { c: nozze, ops: [{ op: 'battuta.modifica', id: b.id, testo: 'x' }] }, lorenza); assert.equal(st, 403);
[st, r] = await call('POST', '/api/op', { c: nozze, ops: [{ op: 'nota.aggiungi', blocco: b.id, tipo: 'attore', testo: 'respiro qui', vis: 'privata' }] }, lorenza); assert.equal(st, 200);
[st, r] = await call('POST', '/api/op', { c: nozze, ops: [{ op: 'nota.aggiungi', blocco: b.id, tipo: 'attore', testo: 'qui mi blocco, ne parliamo', vis: 'regia' }] }, lorenza); assert.equal(st, 200);
[st, r] = await call('POST', '/api/op', { c: nozze, ops: [{ op: 'nota.aggiungi', blocco: b.id, tipo: 'attore', testo: 'per tutti: entro da SX' }] }, lorenza); assert.equal(st, 200);
[st, r] = await call('POST', '/api/op', { c: nozze, ops: [{ op: 'nota.aggiungi', blocco: b.id, tipo: 'luci', testo: 'cambio gelatina', vis: 'regia' }] }, davide); assert.equal(st, 200);
const MIE = ['respiro qui', 'qui mi blocco, ne parliamo', 'per tutti: entro da SX', 'cambio gelatina'];
const note = (doc) => doc.note.map((n) => n.testo).filter((t) => MIE.includes(t)).sort();
[st, r] = await call('GET', '/api/copione?c=' + nozze, null, lorenza); assert.deepEqual(note(r.doc), ['per tutti: entro da SX', 'qui mi blocco, ne parliamo', 'respiro qui']);
[st, r] = await call('GET', '/api/copione?c=' + nozze, null, davide); assert.deepEqual(note(r.doc), ['cambio gelatina', 'per tutti: entro da SX', 'qui mi blocco, ne parliamo']);
[st, r] = await call('GET', '/api/copione?c=' + nozze, null, marco); assert.deepEqual(note(r.doc), ['per tutti: entro da SX']);
// nemmeno nello storico o nel registro compare il testo di una nota riservata
const tuttoIlFile = files.get(`copioni/${nozze}.json`).content;
assert.ok(!log.some((c) => /respiro qui|gelatina|mi blocco/.test(c.msg)), 'testo riservato nei messaggi di commit');
assert.ok(!leggi(nozze).registro.some((v) => /respiro qui|gelatina|mi blocco/.test(v.desc)), 'testo riservato nel registro');
assert.ok(tuttoIlFile.includes('respiro qui')); // nel file dati c'è (repo privato), ma non esce verso chi non può vederla
// la regia non tocca una nota privata altrui; non la vede nemmeno con una versione vecchia
const priv = leggi(nozze).note.find((n) => n.testo === 'respiro qui');
[st, r] = await call('POST', '/api/op', { c: nozze, ops: [{ op: 'nota.elimina', id: priv.id }] }, davide); assert.equal(st, 403);
[st, r] = await call('GET', '/api/storico?c=' + nozze, null, davide); const rif = r[0].commit;
[st, r] = await call('GET', `/api/copione?c=${nozze}&rif=${rif}`, null, davide); assert.ok(!note(r.doc).includes('respiro qui'));
// lei invece la può rendere visibile a tutti
[st, r] = await call('POST', '/api/op', { c: nozze, ops: [{ op: 'nota.modifica', id: priv.id, vis: 'tutti' }] }, lorenza); assert.equal(st, 200);
[st, r] = await call('GET', '/api/copione?c=' + nozze, null, marco); assert.ok(note(r.doc).includes('respiro qui'));
// un re-import della regia non cancella le note riservate che la regia non vede
const priv2 = { op: 'nota.aggiungi', blocco: b.id, tipo: 'attore', testo: 'solo mia 2', vis: 'privata' };
[st, r] = await call('POST', '/api/op', { c: nozze, ops: [priv2] }, lorenza); assert.equal(st, 200);
[st, r] = await call('GET', '/api/copione?c=' + nozze, null, davide);
[st, r] = await call('POST', '/api/op', { c: nozze, ops: [{ op: 'copione.importa', copione: r.doc }] }, davide); assert.equal(st, 200);
assert.ok(leggi(nozze).note.some((n) => n.testo === 'solo mia 2'));

// un membro crea un copione: resta in attesa, lo vedono solo lui e la regia della compagnia
[st, r] = await call('POST', '/api/copioni/nuovo', { titolo: 'Il mio monologo' }, lorenza); assert.equal(r.stato, 'attesa'); assert.equal(r.ruolo, 'regia'); const mono = r.id;
[st, r] = await call('POST', '/api/copioni/membro', { copione: mono, utente: 'marco', ruolo: 'tecnico' }, lorenza); assert.equal(st, 200);
[st, r] = await call('GET', '/api/copioni', null, marco); assert.equal(r.copioni.length, 1, 'marco non vede il copione in attesa');
[st, r] = await call('GET', '/api/copioni', null, davide); assert.equal(r.copioni.length, 2);
[st, r] = await call('POST', '/api/copioni/approva', { copione: mono }, lorenza); assert.equal(st, 403);
[st, r] = await call('POST', '/api/copioni/approva', { copione: mono }, davide); assert.equal(r.stato, 'attivo');
[st, r] = await call('GET', '/api/copioni', null, marco); assert.equal(r.copioni.length, 2);
// Lorenza è regia nel suo copione e attrice in Nozze
[st, r] = await call('GET', '/api/copione?c=' + mono, null, lorenza); assert.equal(r.io.ruolo, 'regia');
// la regia della compagnia può togliere un copione dall'elenco; un membro no
[st, r] = await call('POST', '/api/copioni/modifica', { copione: mono, elimina: true }, lorenza); assert.equal(st, 403);
// chi ha creato un copione ancora in attesa lo può togliere da solo (era sbagliato)
[st, r] = await call('POST', '/api/copioni/nuovo', { titolo: 'Sbagliato' }, marco); const sbagl = r.id; assert.equal(r.eliminabile, true);
[st, r] = await call('GET', '/api/copioni', null, lorenza); assert.equal(r.copioni.find((c) => c.id === mono).eliminabile, false, 'approvato: il creatore non lo toglie più');
[st, r] = await call('POST', '/api/copioni/modifica', { copione: sbagl, elimina: true }, marco); assert.equal(st, 200);
[st, r] = await call('GET', '/api/copioni', null, marco); assert.ok(!r.copioni.some((c) => c.id === sbagl));
[st, r] = await call('POST', '/api/copioni/nuovo', { titolo: 'Da rifiutare' }, marco); const rifiu = r.id;
[st, r] = await call('POST', '/api/copioni/approva', { copione: rifiu, si: false }, davide); assert.equal(r.rimosso, true);
[st, r] = await call('GET', '/api/copioni', null, marco); assert.ok(!r.copioni.some((c) => c.id === rifiu));
// il titolo nell'elenco segue il copione
[st, r] = await call('POST', '/api/op', { c: nozze, ops: [{ op: 'produzione.modifica', titolo: 'Bodas de sangre' }] }, davide);
[st, r] = await call('GET', '/api/copioni', null, lorenza); assert.equal(r.copioni.find((c) => c.id === nozze).titolo, 'Bodas de sangre');

// preferenze personali
[st, r] = await call('POST', '/api/preferenze', { dati: { 'prova.velocita': 1.2 } }, lorenza); assert.equal(st, 200);
[st, r] = await call('GET', '/api/preferenze', null, lorenza); assert.equal(r.dati['prova.velocita'], 1.2);
[st, r] = await call('GET', '/api/preferenze', null, marco); assert.deepEqual(r.dati, {});

// admin: elenco account con i loro copioni; revoca
[st, r] = await call('GET', '/api/admin/utenti', null, admin); assert.equal(r.find((u) => u.utente === 'lorenza').copioni.length, 2);
[st, r] = await call('GET', '/api/admin/utenti', null, davide); assert.equal(st, 403);
[st, r] = await call('POST', '/api/admin/utente', { utente: 'lorenza', revoca: true }, admin); assert.equal(st, 200);
[st, r] = await call('GET', '/api/copioni', null, lorenza); assert.equal(st, 401);

// coda offline (id proposti) e annulla, su un copione
{
  const { opAnnulla, conIdProposti, applica: ap, normalizza: nz } = await import('../js/model.js');
  const d1 = nz(leggi(nozze)); const b0 = d1.blocchi.find((x) => x.tipo === 'battuta');
  const o1 = conIdProposti([{ op: 'blocco.nuovo', tipo: 'didascalia', dopo: b0.id, testo: 'Buio.' }]);
  const o2 = [{ op: 'nota.aggiungi', blocco: 'b' + o1[0].idProposto, tipo: 'luci', testo: 'stacco' }];
  [st, r] = await call('POST', '/api/op', { c: nozze, ops: o1 }, davide); assert.equal(st, 200); assert.equal(r.ids[0], 'b' + o1[0].idProposto);
  [st, r] = await call('POST', '/api/op', { c: nozze, ops: o2 }, davide); assert.equal(st, 200, JSON.stringify(r));
  const prima = nz(leggi(nozze));
  const o3 = conIdProposti([{ op: 'battuta.modifica', id: b0.id, testo: 'Cambiata per prova' }]);
  [st, r] = await call('POST', '/api/op', { c: nozze, ops: o3 }, davide); const ctx3 = r.ctx;
  const inv = opAnnulla(prima, ap(prima, JSON.parse(JSON.stringify(o3)), ctx3).doc, 'test');
  [st, r] = await call('POST', '/api/op', { c: nozze, ops: [inv] }, davide); assert.equal(st, 200, JSON.stringify(r));
  assert.equal(leggi(nozze).blocchi.find((x) => x.id === b0.id).testo, prima.blocchi.find((x) => x.id === b0.id).testo);
  [st, r] = await call('POST', '/api/op', { c: nozze, ops: [inv] }, marco); assert.equal(st, 403); // un tecnico non usa modifica.annulla
  console.log('coda+annulla sul worker OK');
}
[st, r] = await call('POST', '/api/op', { c: 'cnonesiste', ops: [{ op: 'info.modifica', titolo: 'x' }] }, davide); assert.equal(st, 404);
console.log('commit:', commits);
console.log('WORKER OK');
