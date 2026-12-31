// Sipario — formattazione automatica: copioni in impaginazioni diverse → formato GPverse, con domande sui dubbi
import assert from 'node:assert';
import fs from 'node:fs';
import { analizza, righeDaTesto, righeDaParagrafi, chiave, siglaDa, eGpc } from '../js/analisi.js';
import { leggiGpc } from '../js/formato.js';
import { apriDocx, leggiDocx } from '../js/importa-docx.js';
import { documentoWord, zip } from '../js/export.js';
import { caricaCopione } from './fixture.mjs';
import { normalizza } from '../js/model.js';

const leggi = (f) => righeDaTesto(fs.readFileSync(new URL('./copioni/' + f, import.meta.url), 'utf8'));
// risponde alle domande con una tabella di risposte (id → valore); le domande non previste fanno fallire il test
function risolvi(R, risposte, attese) {
  const ris = {}; const fatte = [];
  for (let k = 0; k < 60; k++) {
    const a = analizza(R, ris); if (!a.domande.length) return { a, fatte };
    const d = a.domande[0]; fatte.push(d.id);
    assert.ok(d.id in risposte, 'domanda non prevista: ' + d.id + ' — ' + d.titolo);
    assert.ok(d.opzioni.some((o) => o.v === risposte[d.id]), `opzione ${risposte[d.id]} non offerta per ${d.id}: ${d.opzioni.map((o) => o.v)}`);
    ris[d.id] = risposte[d.id];
  }
  throw new Error('troppe domande');
}
const battute = (doc) => { const s = new Map(doc.personaggi.map((p) => [p.id, p.sigla])); return doc.blocchi.filter((b) => b.tipo === 'battuta').map((b) => `${s.get(b.pers)}${b.segue ? '+' : ''}: ${b.testo}`); };
const tipi = (doc) => doc.blocchi.map((b) => b.tipo[0]).join('');

assert.equal(chiave('La Madre'), 'MADRE'); assert.equal(chiave("L'ARLECCHINO"), 'ARLECCHINO'); assert.equal(chiave('François'), 'FRANCOIS');
assert.equal(siglaDa('Marìa José'), 'MARÌA JOSÉ'); assert.equal(siglaDa('Señora Núñez'), 'SENORA NUNEZ'); assert.equal(siglaDa(' ragazza 1 '), 'RAGAZZA 1');

// 1) RUOLO: testo, con elenco personaggi e interpreti, SCENA come quadro, varianti e refusi
{
  const R = leggi('a-due-punti.txt');
  const prima = analizza(R);
  assert.deepEqual(prima.domande.map((d) => d.id).sort(), ['azione:21', 'etichetta:CRISTINE', 'orfana:12']);
  assert.equal(prima.domande.find((d) => d.id === 'etichetta:CRISTINE').suggerita, 'come:CHRISTINE', 'propone, ma non decide');
  const { a } = risolvi(R, { 'etichetta:CRISTINE': 'come:CHRISTINE', 'orfana:12': 'descr', 'azione:21': 'did' });
  assert.deepEqual(a.meta, { titolo: 'LA CENA DEI CRETINI', autore: 'Francis Veber', adattamento: '' });
  const doc = leggiGpc(a.gpc);
  assert.deepEqual(doc.personaggi.map((p) => [p.sigla, p.nome, p.interprete]), [['PIERRE', 'PIERRE', 'Marco'], ['FRANCOIS', 'FRANÇOIS', 'Luca'], ['CHRISTINE', 'CHRISTINE', 'Sara'], ['DOTTORE', 'IL DOTTORE', '']]);
  assert.equal(tipi(doc), 'aqdbbbdbbbdbbqbbbb');
  const bt = battute(doc);
  assert.equal(bt[0], 'PIERRE: (al telefono) Sì, sì, stasera.');
  assert.equal(bt[3], 'FRANCOIS: Bel posto.\nDavvero bello.', 'riga senza segni dopo una battuta = seguito');
  assert.equal(bt[5], 'PIERRE: Va bene, cara.', '«RUOLO.» vale come «RUOLO:»');
  assert.ok(doc.blocchi.some((b) => b.tipo === 'didascalia' && b.testo === 'Entra il Dottore con la borsa.'), 'la regia ha detto: indicazione');
  assert.deepEqual(bt.slice(-3), ['CHRISTINE: Non ancora!', 'CHRISTINE: Basta.', 'CHRISTINE: Vado.'], '«LA CHRISTINE» e il refuso «CRISTINE» diventano CHRISTINE');
}
// risposta diversa = risultato diverso: niente è deciso dall'app
{
  const { a } = risolvi(leggi('a-due-punti.txt'), { 'etichetta:CRISTINE': 'nuovo', 'orfana:12': 'did', 'azione:21': 'seguito' });
  const doc = leggiGpc(a.gpc);
  assert.ok(doc.personaggi.some((p) => p.sigla === 'CRISTINE'));
  assert.ok(doc.blocchi.some((b) => b.tipo === 'didascalia' && b.testo === 'Un salotto parigino. Sera.'));
  assert.ok(battute(doc).includes('PIERRE: Va bene, cara.\nEntra il Dottore con la borsa.'));
}
// 2) nome da solo sulla riga e battuta sotto (stile sceneggiatura), azione tra parentesi sotto il nome
{
  const R = leggi('b-nome-sopra.txt');
  const { a, fatte } = risolvi(R, { 'etichetta:BALIA': 'nuovo', 'azione:22': 'did' });
  assert.deepEqual(fatte, ['etichetta:BALIA', 'azione:22']);
  const doc = leggiGpc(a.gpc);
  assert.deepEqual(battute(doc), ['ROMEO: Ma piano, che luce irrompe da quella finestra?', 'GIULIETTA: (dal balcone) O Romeo, Romeo, perché sei tu Romeo?', 'ROMEO: Devo ascoltare ancora?', 'GIULIETTA: È solo il tuo nome a essermi nemico.', 'BALIA: Giulietta!', 'ROMEO: Ti prendo in parola.']);
  assert.equal(doc.personaggi.find((p) => p.sigla === 'BALIA').nome, 'LA BALIA');
  assert.equal(tipi(doc), 'aqbbbbbdb');
}
// 3) Ruolo: testo in minuscolo, «Quadro 1»
{
  const { a } = risolvi(leggi('c-minuscolo.txt'), { 'etichetta:PINOCCHIO': 'nuovo', 'orfana:3': 'descr' });
  const doc = leggiGpc(a.gpc);
  assert.equal(doc.titolo, 'Il gatto e la volpe'); assert.equal(tipi(doc), 'qdbbbbbb');
  assert.deepEqual(doc.personaggi.map((p) => p.sigla), ['GATTO', 'VOLPE', 'PINOCCHIO']);
}
// 4) finché manca una risposta, le righe dubbie non finiscono nel copione
{
  const a = analizza(leggi('c-minuscolo.txt'));
  assert.ok(a.domande.length > 0); assert.ok(!a.gpc.includes('Una strada di campagna'));
}
// 5) un copione già nel formato GPverse si riconosce e non serve l'analisi
assert.ok(eGpc(fs.readFileSync(new URL('./esempio.gpc', import.meta.url), 'utf8')));
assert.ok(!eGpc(fs.readFileSync(new URL('./copioni/a-due-punti.txt', import.meta.url), 'utf8')));
{ // e se passa comunque dall'analisi, non fa domande e dà lo stesso copione
  const testo = fs.readFileSync(new URL('./esempio.gpc', import.meta.url), 'utf8');
  const a = analizza(righeDaTesto(testo));
  assert.deepEqual(a.domande, []);
  assert.deepEqual(battute(leggiGpc(a.gpc)), battute(leggiGpc(testo)));
}
// 6) Word qualunque: titoli 1/2, RUOLO in grassetto + tab, RUOLO in grassetto con due punti, paragrafi in corsivo, barrato
{
  const p = (testo, { stile = '', b = false, i = false, s = false } = {}) => `<w:p>${stile ? `<w:pPr><w:pStyle w:val="${stile}"/></w:pPr>` : ''}<w:r><w:rPr>${b ? '<w:b/>' : ''}${i ? '<w:i/>' : ''}${s ? '<w:strike/>' : ''}</w:rPr><w:t xml:space="preserve">${testo}</w:t></w:r></w:p>`;
  const lab = (ruolo, testo, extra = '') => `<w:p><w:r><w:rPr><w:b/></w:rPr><w:t>${ruolo}</w:t></w:r><w:r><w:tab/><w:t xml:space="preserve">${testo}</w:t></w:r>${extra}</w:p>`;
  const lab2 = (ruolo, testo) => `<w:p><w:r><w:rPr><w:b/></w:rPr><w:t xml:space="preserve">${ruolo}: </w:t></w:r><w:r><w:t xml:space="preserve">${testo}</w:t></w:r></w:p>`;
  const body = [p('Le nozze di prova', { stile: 'Title' }), p('di Qualcuno'), p('Primo atto', { stile: 'Heading1' }), p('Quadro uno', { stile: 'Heading2' }),
    p('Una stanza gialla.', { i: true }), lab('SPOSO', 'Madre.'), lab('MADRE', 'Che?'), p('La Madre si alza.', { i: true }), lab2('Sposo', 'Vado alla vigna.'), lab2('Madre', 'Aspetta.'),
    `<w:p><w:r><w:rPr><w:b/><w:strike/></w:rPr><w:t>SPOSO</w:t></w:r><w:r><w:rPr><w:strike/></w:rPr><w:tab/><w:t>Cambiamo discorso.</w:t></w:r></w:p>`].join('');
  const xml = `<?xml version="1.0"?><w:document xmlns:w="w"><w:body>${body}</w:body></w:document>`;
  const buf = zip({ 'word/document.xml': xml });
  const { daSipario, paragrafi } = await apriDocx(buf.buffer);
  assert.equal(daSipario, false);
  const a = analizza(righeDaParagrafi(paragrafi));
  assert.deepEqual(a.domande, [], JSON.stringify(a.domande.map((d) => d.titolo)));
  const doc = leggiGpc(a.gpc);
  assert.equal(doc.titolo, 'Le nozze di prova'); assert.equal(doc.autore, 'Qualcuno');
  assert.equal(tipi(doc), 'aqdbbdbbb');
  assert.deepEqual(battute(doc), ['SPOSO: Madre.', 'MADRE: Che?', 'SPOSO: Vado alla vigna.', 'MADRE: Aspetta.', 'SPOSO: Cambiamo discorso.']);
  assert.ok(doc.blocchi.at(-1).tagliato, 'il barrato diventa un taglio');
}
// 7) il Word esportato da Sipario si riconosce (e si rilegge identico con il lettore di sempre)
{
  const orig = normalizza(caricaCopione());
  const buf = documentoWord(orig);
  assert.equal((await apriDocx(buf)).daSipario, true);
  const senzaRipresa = (l) => l.map((x) => x.replace('+:', ':'));
  assert.deepEqual(senzaRipresa(battute(await leggiDocx(buf))), senzaRipresa(battute(orig)));
}
console.log('FORMATTAZIONE AUTOMATICA OK');
