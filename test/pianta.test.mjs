// Sipario — test di pianta, palco e sezioni per ruolo
import assert from 'node:assert';
import { caricaCopione } from './fixture.mjs';
import { applica, normalizza, puo, opAnnulla, sezioniDi } from '../js/model.js';
import { svgPianta } from '../js/pianta-svg.js';

const ctx = { utente: 'paolo', ruolo: 'admin', ora: '2026-12-20T10:00:00Z' };
const doc0 = normalizza(caricaCopione());
const q = doc0.blocchi.find((b) => b.tipo === 'quadro');
const pers = doc0.personaggi[0].id, pers2 = doc0.personaggi[1].id;
assert.deepEqual(doc0.palco, { larghezza: 10, profondita: 7 });

// salvare una pianta (valori fuori scala vengono riportati dentro il palco)
let r = applica(doc0, [{ op: 'pianta.salva', quadro: q.id, nota: 'buio a fine scena', elementi: [
  { id: 'a', tipo: 'attore', pers, x: 0.3, y: 0.6, percorso: [{ x: 0.5, y: 0.5 }, { x: 2, y: -1 }] },
  { id: 'b', tipo: 'oggetto', emoji: '🪑', x: 0.5, y: 0.5, etichetta: 'sedia' },
  { id: 'c', tipo: 'forma', forma: 'tavolo', x: 0.5, y: 0.4, w: 0.2, h: 0.1, rot: 30 },
  { id: 'c', tipo: 'testo', etichetta: 'botola', x: 0.9, y: 0.9 },
] }], ctx);
let p = r.doc.piante[q.id];
assert.equal(p.elementi.length, 4); assert.equal(p.nota, 'buio a fine scena');
assert.deepEqual(p.elementi[0].percorso[1], { x: 1, y: 0 });
assert.notEqual(p.elementi[2].id, p.elementi[3].id, 'id doppi resi unici');
assert.match(r.voci[0].desc, /Pianta del .*4 elementi/);
// non si fa la pianta di una battuta, né con un personaggio inesistente
assert.throws(() => applica(r.doc, [{ op: 'pianta.salva', quadro: r.doc.blocchi.find((b) => b.tipo === 'battuta').id, elementi: [] }], ctx), /quadro/);
assert.throws(() => applica(r.doc, [{ op: 'pianta.salva', quadro: q.id, elementi: [{ tipo: 'attore', pers: 'nessuno' }] }], ctx), /Personaggio/);

// accorpare un personaggio aggiorna anche la pianta
const acc = applica(r.doc, [{ op: 'pers.accorpa', da: [pers], in: pers2 }], ctx).doc;
assert.equal(acc.piante[q.id].elementi[0].pers, pers2);

// permessi: tecnico sì, attore e sola lettura no
assert.equal(puo('tecnico', { op: 'pianta.salva' }, r.doc, 'x'), true);
assert.equal(puo('tecnico', { op: 'palco.modifica' }, r.doc, 'x'), true);
assert.equal(puo('attore', { op: 'pianta.salva' }, r.doc, 'x'), false);
assert.equal(puo('lettore', { op: 'pianta.salva' }, r.doc, 'x'), false);
assert.throws(() => applica(r.doc, [{ op: 'pianta.salva', quadro: q.id, elementi: [] }], { ...ctx, ruolo: 'attore' }), /ruolo/);

// palco e annulla
const r2 = applica(r.doc, [{ op: 'palco.modifica', larghezza: 12, profondita: 999 }], ctx);
assert.deepEqual(r2.doc.palco, { larghezza: 12, profondita: 7 });
const inv = opAnnulla(r.doc, r2.doc, 'palco');
assert.deepEqual(applica(r2.doc, [inv], ctx).doc.palco, { larghezza: 10, profondita: 7 });
const inv2 = opAnnulla(doc0, r.doc, 'pianta');
assert.ok(!applica(r.doc, [inv2], ctx).doc.piante[q.id], 'annulla toglie la pianta');

// svuotare = togliere; eliminare il quadro toglie la pianta
assert.ok(!applica(r.doc, [{ op: 'pianta.salva', quadro: q.id, elementi: [] }], ctx).doc.piante[q.id]);
assert.ok(!applica(r.doc, [{ op: 'blocco.elimina', id: q.id }], ctx).doc.piante[q.id]);

// disegno
const svg = svgPianta(r.doc, p, { sel: 'a', interattiva: true });
assert.match(svg, /<svg/); assert.match(svg, /data-el="a"/); assert.match(svg, /pi-sel/); assert.match(svg, /PUBBLICO/);

// sezioni per ruolo
assert.deepEqual(sezioniDi('attore'), ['copione', 'prova', 'appunti', 'ruoli', 'altro']);
assert.ok(sezioniDi('tecnico').includes('pianta') && !sezioniDi('tecnico').includes('prova'));
assert.deepEqual(sezioniDi('lettore'), ['copione', 'altro']);
assert.equal(sezioniDi('regia').length, 7);
assert.deepEqual(sezioniDi('sconosciuto'), sezioniDi('lettore'));
console.log('PIANTA OK');
