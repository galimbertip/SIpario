// Sipario — 🪄 procedura guidata della formattazione automatica (solo regia e admin)
// (c) GPverse — Paolo Galimberti
// L'analisi (js/analisi.js) fa da sola quello che è sicuro; qui la regia risponde ai dubbi, uno alla volta,
// poi controlla il riepilogo (titolo, autore, personaggi, anteprima) e importa. Nessun dubbio viene deciso dall'app.

import { A } from './app.js';
import { analizza } from './analisi.js';
import { leggiGpc } from './formato.js';
import { $, esc, toast, finestra, conferma, scarica, nomeFile } from './ui.js';

let ripresa = null; // risposte date a un file, se la procedura si interrompe (resta finché l'app è aperta)

const ICONA = { etichetta: '🎭', unisci: '🔗', elenco: '📋', alias: '🎭', orfana: '💬', azione: '🎬', titolo: '🔖', scene: '🔖' };

export async function guida(righe, nomeFileOrig) {
  if (!A.regia) { toast('La formattazione e l\'import dei copioni li fa la regia', true); return null; }
  const firma = nomeFileOrig + '|' + righe.length + '|' + righe.slice(0, 30).map((r) => r.t).join('|').length;
  let risposte = {};
  const storia = []; // per «Indietro»: le chiavi di risposta nell'ordine in cui sono state date
  if (ripresa?.firma === firma && Object.keys(ripresa.risposte).length) {
    const s = await finestra({ titolo: '🪄 Riprendo?', html: `<p>Avevi già risposto a <b>${Object.keys(ripresa.risposte).length}</b> dubbi su questo copione.</p>`,
      pulsanti: [{ testo: 'Ricomincia da capo', valore: 'no' }, { testo: 'Riprendi', classe: 'oro', valore: 'si' }] });
    if (s === null) return null;
    if (s === 'si') { risposte = { ...ripresa.risposte }; storia.push(...ripresa.storia); }
  }
  ripresa = { firma, risposte, storia };

  let a = analizza(righe, risposte);
  const iniziali = a.domande.length;
  // 1) cosa ho capito da solo
  const r0 = a.riepilogo;
  const via = await finestra({
    titolo: '🪄 Formattazione automatica', larga: true,
    html: `<p>Ho letto <b>${esc(nomeFileOrig)}</b> e l'ho riscritto nel formato di Sipario:</p>
      <div class="fm-numeri">${[['atti', r0.atti], ['quadri', r0.quadri], ['battute', r0.battute], ['personaggi', a.personaggi.length], ['indicazioni', r0.indicazioni], ['descrizioni', r0.descrizioni]].map(([k, n]) => `<div><b>${n}</b><span>${k}</span></div>`).join('')}</div>
      ${iniziali ? `<p>Su <b>${iniziali} punt${iniziali === 1 ? 'o' : 'i'}</b> non sono sicuro: non decido io, te li chiedo uno alla volta mostrandoti il testo intorno.</p>` : '<p>Non ho dubbi: tutto è chiaro. Controlla il riepilogo e importa.</p>'}
      <p class="nota-dim">I numeri qui sopra possono cambiare con le tue risposte.</p>`,
    pulsanti: [{ testo: 'Annulla', valore: null }, { testo: iniziali ? 'Iniziamo' : 'Vai al riepilogo', classe: 'oro', valore: 'ok' }],
  });
  if (!via) return null;

  // 2) i dubbi, uno alla volta
  for (;;) {
    a = analizza(righe, risposte);
    if (!a.domande.length) break;
    const d = a.domande[0];
    const fatte = storia.length, totale = fatte + a.domande.length;
    const simili = d.gruppo ? a.domande.filter((x) => x.gruppo === d.gruppo).length : 0;
    const principali = d.opzioni.filter((o) => !o.piccola), altre = d.opzioni.filter((o) => o.piccola);
    const v = await finestra({
      titolo: `${ICONA[d.tipo] || '❓'} Dubbio ${fatte + 1} di ${totale}`, larga: true, pulsanti: [],
      html: `<p class="fm-domanda">${esc(d.titolo)}</p>
        <div class="fm-contesto">${(d.contesto || []).map((c) => `<div class="${c.qui ? 'qui' : ''}">${esc(c.t)}</div>`).join('')}</div>
        <div class="fm-opzioni">${principali.map((o) => `<button class="btn ${o.v === d.suggerita ? 'oro' : ''}" data-v="${esc(o.v)}">${esc(o.testo)}${o.v === d.suggerita ? ' <small>· probabile</small>' : ''}</button>`).join('')}
          ${altre.length ? `<div class="riga"><select id="fmAltra"><option value="">🎭 La dice un altro personaggio…</option>${altre.map((o) => `<option value="${esc(o.v)}">${esc(o.testo.replace(/^🎭 La dice /, ''))}</option>`).join('')}</select></div>` : ''}</div>
        ${simili > 1 ? `<label class="toggle fm-tutti"><input type="checkbox" id="fmTutti"> Stessa risposta per tutti i ${simili} casi uguali che restano</label>` : ''}
        <div class="riga fm-piede"><button class="btn piccolo" data-v="__indietro" ${fatte ? '' : 'disabled'}>◀ Indietro</button><span class="spazio"></span><button class="btn piccolo" data-v="__pausa">⏸ Interrompi</button></div>`,
      onApri: (dlg) => {
        const tutti = () => dlg.querySelector('#fmTutti')?.checked;
        dlg.querySelectorAll('[data-v]').forEach((b) => (b.onclick = () => dlg.chiudi({ v: b.dataset.v, tutti: tutti() })));
        const sel = dlg.querySelector('#fmAltra'); if (sel) sel.onchange = () => sel.value && dlg.chiudi({ v: sel.value, tutti: tutti() });
      },
    });
    if (!v || v.v === '__pausa') {
      const esci = await conferma('Interrompo la formattazione?', '<p>Le risposte date finora restano: se ricarichi lo stesso file (senza chiudere l\'app) riprendi da qui.</p>', 'Interrompi');
      if (esci) return null; continue;
    }
    if (v.v === '__indietro') { const k = storia.pop(); if (k) delete risposte[k]; continue; }
    const k = v.tutti && d.gruppo ? 'gruppo:' + d.gruppo : d.id;
    risposte[k] = v.v; storia.push(k);
  }

  // 3) riepilogo: titolo, autore, personaggi, anteprima
  const doc = leggiGpc(a.gpc), r = a.riepilogo;
  const rig = doc.personaggi.map((p, i) => `<tr><td><b>${esc(p.sigla)}</b></td><td><input type="text" data-nome="${i}" value="${esc(p.nome)}"></td><td><input type="text" data-int="${i}" value="${esc(p.interprete)}" placeholder="interprete"></td><td class="num">${a.personaggi[i]?.battute ?? ''}</td></tr>`).join('');
  const anteprima = a.gpc.split('\n').filter((l) => !/^(%%|=)/.test(l)).join('\n').trim().split('\n').slice(0, 60).join('\n');
  for (;;) {
    const esito = await finestra({
      titolo: '🪄 Riepilogo prima dell\'import', larga: true,
      html: `<div class="riga"><div class="cresci"><label class="campo">Titolo</label><input type="text" id="fmTit" value="${esc(doc.titolo)}"></div><div class="cresci"><label class="campo">Autore</label><input type="text" id="fmAut" value="${esc(doc.autore)}"></div></div>
        <label class="campo">Adattamento / traduzione</label><input type="text" id="fmAda" value="${esc(doc.adattamento)}">
        <div class="fm-numeri piccoli">${[['atti', r.atti], ['quadri', r.quadri], ['battute', r.battute], ['indicazioni', r.indicazioni], ['descrizioni', r.descrizioni], ['tagli', r.tagli]].map(([k, n]) => `<div><b>${n}</b><span>${k}</span></div>`).join('')}</div>
        <h3>🎭 Personaggi (${doc.personaggi.length})</h3>
        <div class="fm-tab"><table><tr><th>sigla</th><th>nome</th><th>interprete</th><th>battute</th></tr>${rig}</table></div>
        ${r.intestazioneScartata.length ? `<p class="nota-dim">Righe dell'intestazione che non entrano nel copione: ${r.intestazioneScartata.map((t) => '«' + esc(t.slice(0, 60)) + '»').join(', ')}</p>` : ''}
        <h3>📜 Anteprima (formato Sipario)</h3><pre class="fm-anteprima">${esc(anteprima)}${a.gpc.split('\n').length > 70 ? '\n…' : ''}</pre>
        <p class="nota-dim">Il copione attuale viene sostituito (resta nello storico). Dopo l'import puoi correggere tutto dal copione.</p>`,
      pulsanti: [{ testo: '⬇ Scarica .gpc', valore: 'gpc' }, { testo: 'Annulla', valore: null }, { testo: 'Importa', classe: 'oro', valore: (dlg) => {
        doc.titolo = dlg.querySelector('#fmTit').value.trim() || doc.titolo; doc.autore = dlg.querySelector('#fmAut').value.trim(); doc.adattamento = dlg.querySelector('#fmAda').value.trim();
        dlg.querySelectorAll('[data-nome]').forEach((i) => { doc.personaggi[+i.dataset.nome].nome = i.value.trim() || doc.personaggi[+i.dataset.nome].sigla; });
        dlg.querySelectorAll('[data-int]').forEach((i) => { doc.personaggi[+i.dataset.int].interprete = i.value.trim(); });
        return 'importa';
      } }],
    });
    if (esito === 'gpc') { scarica(nomeFile(doc.titolo || 'copione') + '.gpc', a.gpc, 'text/plain'); continue; }
    if (esito !== 'importa') return null;
    ripresa = null;
    return doc;
  }
}

// testo incollato (es. copiato da Google Docs o da un PDF)
export async function incolla() {
  return finestra({
    titolo: '📋 Incolla il copione', larga: true,
    html: '<p class="nota-dim">Incolla qui il testo del copione, in qualunque impaginazione: lo formatto io e ti chiedo quello che non è chiaro.</p><textarea id="fmTesto" rows="14" style="width:100%;font-family:inherit"></textarea>',
    pulsanti: [{ testo: 'Annulla', valore: null }, { testo: 'Formatta', classe: 'oro', valore: (d) => d.querySelector('#fmTesto').value.trim() || undefined }],
    onApri: (d) => d.querySelector('#fmTesto').focus(),
  });
}
