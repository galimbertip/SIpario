// Sipario — ruoli per copione e note riservate (modello)
import assert from 'node:assert';
import { ruoloNelCopione, gestisceCopione, vedeNota, filtraPer, applica, normalizza, puo } from '../js/model.js';
import { caricaCopione } from './fixture.mjs';

const voce = { id: 'cabc12', creatore: 'lorenza', stato: 'attivo', membri: { marco: { ruolo: 'tecnico', pers: [] }, anna: { ruolo: 'attore', pers: ['madre'] }, x: { ruolo: 'admin' } } };
assert.equal(ruoloNelCopione({ utente: 'paolo', ruolo: 'admin' }, voce), 'admin');
assert.equal(ruoloNelCopione({ utente: 'davide', ruolo: 'regia' }, voce), 'regia');
assert.equal(ruoloNelCopione({ utente: 'lorenza', ruolo: 'membro' }, voce), 'regia', 'chi crea fa la regia del suo copione');
assert.equal(ruoloNelCopione({ utente: 'marco', ruolo: 'membro' }, voce), 'tecnico');
assert.equal(ruoloNelCopione({ utente: 'marco', ruolo: 'tecnico' }, voce), 'tecnico', 'vecchi ruoli globali = membro');
assert.equal(ruoloNelCopione({ utente: 'x', ruolo: 'membro' }, voce), null, 'admin non si assegna dentro un copione');
assert.equal(ruoloNelCopione({ utente: 'nessuno', ruolo: 'membro' }, voce), null);
const attesa = { ...voce, stato: 'attesa' };
assert.equal(ruoloNelCopione({ utente: 'marco', ruolo: 'membro' }, attesa), null, 'in attesa: gli invitati non lo vedono');
assert.equal(ruoloNelCopione({ utente: 'lorenza', ruolo: 'membro' }, attesa), 'regia');
assert.equal(ruoloNelCopione({ utente: 'davide', ruolo: 'regia' }, attesa), 'regia');
assert.ok(gestisceCopione({ utente: 'lorenza', ruolo: 'membro' }, voce));
assert.ok(!gestisceCopione({ utente: 'anna', ruolo: 'membro' }, voce));

// note riservate
const ctxA = { utente: 'Anna', uid: 'anna', ruolo: 'attore', ora: '2026-12-21T10:00:00Z' };
let doc = normalizza(caricaCopione()); const b = doc.blocchi.find((x) => x.tipo === 'battuta');
doc = applica(doc, [{ op: 'nota.aggiungi', blocco: b.id, tipo: 'attore', testo: 'segreto', vis: 'privata' }, { op: 'nota.aggiungi', blocco: b.id, tipo: 'attore', testo: 'alla regia', vis: 'regia' }], ctxA).doc;
const n = doc.note.at(-2);
assert.equal(n.chiId, 'anna'); assert.equal(n.vis, 'privata');
assert.ok(!doc.registro.some((r) => /segreto|alla regia/.test(r.desc)), 'il registro non riporta il testo riservato');
const vede = (io) => filtraPer(doc, io).note.map((x) => x.testo).filter((t) => ['segreto', 'alla regia'].includes(t)).sort();
assert.deepEqual(vede({ uid: 'anna', nome: 'Anna', ruolo: 'attore' }), ['alla regia', 'segreto']);
assert.deepEqual(vede({ uid: 'davide', nome: 'Davide', ruolo: 'regia' }), ['alla regia']);
assert.deepEqual(vede({ uid: 'marco', nome: 'Marco', ruolo: 'tecnico' }), []);
assert.ok(vedeNota({ testo: 'vecchia' }, { uid: 'z', ruolo: 'lettore' }), 'le note senza visibilità sono di tutti');
assert.equal(puo('regia', { op: 'nota.elimina', id: n.id }, doc, 'Davide', 'davide'), false, 'la regia non tocca una nota privata altrui');
assert.equal(puo('attore', { op: 'nota.modifica', id: n.id }, doc, 'Anna', 'anna'), true);
assert.throws(() => applica(doc, [{ op: 'nota.aggiungi', blocco: b.id, tipo: 'attore', testo: 'x', vis: 'boh' }], ctxA), /Visibilità/);
const d2 = applica(doc, [{ op: 'nota.modifica', id: n.id, vis: 'tutti' }], ctxA).doc;
assert.equal(d2.note.find((x) => x.id === n.id).vis, undefined);
assert.equal(puo('regia', { op: 'copione.importa' }, doc, 'D', 'd'), true);
assert.equal(puo('tecnico', { op: 'copione.importa' }, doc, 'M', 'm'), false);
console.log('RUOLI/NOTE OK');
