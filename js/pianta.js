// Sipario — 🗺 Pianta: la planimetria di ogni quadro, con attori e oggetti da trascinare
// (c) GPverse — Paolo Galimberti
// Le posizioni sono in proporzione al palco (0..1): si vedono uguali su telefono, PC e in stampa.
// Le modifiche restano in bozza finché non premi Salva (o cambi quadro / sezione: allora si salvano da sole).

import { A, esegui, vai } from './app.js';
import { blocco, inScena, dove, puo, OGGETTI_PIANTA, FORME_PIANTA, clona } from './model.js';
import { svgPianta, colorePers, siglaCorta, misure, STILE_SVG } from './pianta-svg.js';
import { LS } from './store.js';
import { $, $$, esc, toast, finestra, conferma, chiediTesto, scarica, nomeFile } from './ui.js';

const S = { quadro: LS.get('pianta.quadro', null), elementi: [], nota: '', sporco: false, sel: null, modo: null };
let vistaEl = null;

const quadri = () => A.doc.blocchi.filter((b) => b.tipo === 'quadro');
const puoScrivere = () => puo(A.ruolo, { op: 'pianta.salva' }, A.doc, A.io?.nome);
const nuovoIdEl = () => 'e' + Date.now().toString(36).slice(-5) + Math.random().toString(36).slice(2, 5);

function caricaBozza(qid) {
  const p = A.doc.piante?.[qid];
  S.quadro = qid; S.elementi = clona(p?.elementi || []); S.nota = p?.nota || ''; S.sporco = false; S.sel = null; S.modo = null;
  LS.set('pianta.quadro', qid);
}

// salva la bozza se ci sono modifiche (chiamata anche quando si cambia sezione)
export async function salvaSeServe() {
  if (!S.sporco || !S.quadro || !blocco(A.doc, S.quadro)) return true;
  const r = await esegui([{ op: 'pianta.salva', quadro: S.quadro, elementi: S.elementi, nota: S.nota }]);
  if (r) { S.sporco = false; toast('🗺 Pianta salvata ✓'); }
  return !!r;
}

// apre la pianta di un quadro (es. dal copione)
export function apriQuadro(qid) { if (S.quadro !== qid) { S.sporco = false; caricaBozza(qid); } vai('pianta'); }

export function disegna(v) {
  vistaEl = v;
  const doc = A.doc, qs = quadri();
  if (!qs.length) { v.innerHTML = '<div class="scheda vuoto"><h2>🗺 Pianta</h2><p>Il copione non ha ancora quadri: la pianta si disegna per ogni quadro (## QUADRO …).</p></div>'; return; }
  if (!S.quadro || !blocco(doc, S.quadro)) caricaBozza(qs[0].id);
  else if (!S.sporco) caricaBozza(S.quadro); // nessuna modifica in sospeso: prendo la versione aggiornata
  const q = blocco(doc, S.quadro), scrive = puoScrivere();
  const presenti = inScena(doc, q.id);
  const sulPalco = new Set(S.elementi.filter((e) => e.tipo === 'attore').map((e) => e.pers));
  const gettone = (p) => `<button class="pi-gettone ${sulPalco.has(p.id) ? 'usato' : ''}" data-pers="${p.id}" style="--c:${colorePers(p.id)}" title="${esc(p.nome || p.sigla)}"><span>${esc(siglaCorta(p.sigla))}</span>${esc(p.sigla)}</button>`;
  const altri = doc.personaggi.filter((p) => !presenti.includes(p.id));
  const { box } = misure(doc);
  const opz = qs.map((b) => `<option value="${b.id}" ${b.id === q.id ? 'selected' : ''}>${doc.piante?.[b.id]?.elementi?.length ? '🗺 ' : '· '}${esc(b.titolo)} — ${esc(dove(doc, b.id).split(' · ')[0] || '')}</option>`).join('');
  v.innerHTML = `
    <div class="strumenti">
      <button class="btn piccolo" id="piPrec" title="Quadro precedente">◀</button>
      <select id="piQ" class="cresci">${opz}</select>
      <button class="btn piccolo" id="piSucc" title="Quadro successivo">▶</button>
      ${scrive ? `<button class="btn piccolo ${S.sporco ? 'oro' : ''}" id="piSalva" ${S.sporco ? '' : 'disabled'}>💾 Salva</button>` : ''}
      <button class="btn piccolo" id="piMenu">⋯</button>
    </div>
    <p class="nota-dim pi-info">${esc(doc.palco.larghezza)} × ${esc(doc.palco.profondita)} m · in scena: ${presenti.map((id) => esc(doc.personaggi.find((p) => p.id === id)?.sigla)).join(', ') || '—'}${S.sporco ? ' · <b style="color:var(--acc)">modifiche non salvate</b>' : ''}</p>
    <div class="pianta-wrap ${S.modo === 'percorso' ? 'modo-percorso' : ''}" id="piWrap" style="aspect-ratio:${box[2]} / ${box[3]};width:min(100%, calc((100dvh - 250px) * ${(box[2] / box[3]).toFixed(3)}));min-width:min(100%, 300px)">${svgPianta(doc, { elementi: S.elementi }, { sel: S.sel, interattiva: scrive })}</div>
    <div id="piSel"></div>
    ${scrive ? `<div class="scheda pi-tavolozza">
      <h3>🎭 In scena in questo quadro</h3><div class="pi-gettoni">${presenti.map((id) => gettone(doc.personaggi.find((p) => p.id === id))).join('') || '<span class="nota-dim">nessuno</span>'}</div>
      ${altri.length ? `<details><summary class="nota-dim">Altri personaggi (${altri.length})</summary><div class="pi-gettoni">${altri.map(gettone).join('')}</div></details>` : ''}
      <h3>🧺 Oggetti di scena</h3><div class="pi-oggetti">${OGGETTI_PIANTA.map((o) => `<button data-ogg="${o.emoji}" data-nome="${esc(o.nome)}" title="${esc(o.nome)}">${o.emoji}<small>${esc(o.nome)}</small></button>`).join('')}</div>
      <h3>🏗 Scena</h3><div class="azioni">${Object.entries(FORME_PIANTA).filter(([k]) => k !== 'percorso').map(([k, n]) => `<button class="btn piccolo" data-forma="${k}">▭ ${n}</button>`).join('')}<button class="btn piccolo" data-testo="1">✍️ Scritta</button></div>
      <label class="campo">Nota della pianta (es. cambio scena, buio, chi sposta cosa)</label><textarea id="piNota" rows="2">${esc(S.nota)}</textarea>
    </div>` : `<p class="nota-dim">Sola lettura: la pianta la modificano regia e tecnici.</p>${S.nota ? `<div class="scheda"><b>Nota:</b> ${esc(S.nota)}</div>` : ''}`}
    <footer class="firma">GPverse · Sipario</footer>`;
  disegnaSel();
  collega(scrive);
}

function rinfresca() { if (vistaEl && A.vista === 'pianta') disegna(vistaEl); }
function cambiato() { S.sporco = true; rinfresca(); }

// barra dell'elemento selezionato
function disegnaSel() {
  const box = $('#piSel'); if (!box) return;
  const e = S.elementi.find((x) => x.id === S.sel);
  if (!e || !puoScrivere()) { box.innerHTML = ''; return; }
  const nome = e.tipo === 'attore' ? A.doc.personaggi.find((p) => p.id === e.pers)?.sigla : e.tipo === 'forma' ? FORME_PIANTA[e.forma] : e.tipo === 'oggetto' ? e.emoji + ' ' + (e.etichetta || '') : 'Scritta';
  const b = (k, t) => `<button class="btn piccolo" data-sk="${k}">${t}</button>`;
  box.innerHTML = `<div class="pi-barra"><b>${esc(nome || '')}</b>
    ${e.tipo === 'forma' ? b('ruota', '⟳ 15°') + b('largo', '↔＋') + b('stretto', '↔－') + b('alto', '↕＋') + b('basso', '↕－') : ''}
    ${e.tipo === 'attore' ? (S.modo === 'percorso' ? b('fine', '✔ Fine percorso') : b('percorso', '👣 Percorso')) + (e.percorso?.length ? b('noPerc', '✖ Togli percorso') : '') : ''}
    ${b('etich', '🏷 Scritta')}${b('dup', '⧉ Duplica')}${b('del', '🗑')}
    ${S.modo === 'percorso' ? '<span class="nota-dim">Tocca il palco per aggiungere le tappe del movimento</span>' : ''}</div>`;
  box.onclick = async (ev) => {
    const k = ev.target.closest('[data-sk]')?.dataset.sk; if (!k) return;
    if (k === 'ruota') e.rot = ((e.rot || 0) + 15) % 360;
    if (k === 'largo') e.w = Math.min(1, e.w * 1.2); if (k === 'stretto') e.w = Math.max(0.02, e.w / 1.2);
    if (k === 'alto') e.h = Math.min(1, e.h * 1.2); if (k === 'basso') e.h = Math.max(0.02, e.h / 1.2);
    if (k === 'percorso') { S.modo = 'percorso'; e.percorso ||= []; return rinfresca(); }
    if (k === 'fine') { S.modo = null; return cambiato(); }
    if (k === 'noPerc') { delete e.percorso; S.modo = null; }
    if (k === 'etich') { const t = await chiediTesto('Scritta sotto l\'elemento', e.etichetta || '', { segnaposto: 'es. tavolo della cucina' }); if (t === null) return; e.etichetta = t; if (e.tipo === 'testo' && !t) return; }
    if (k === 'dup') { const c = { ...clona(e), id: nuovoIdEl(), x: Math.min(1, e.x + 0.05), y: Math.min(1, e.y + 0.05) }; delete c.percorso; S.elementi.push(c); S.sel = c.id; }
    if (k === 'del') { S.elementi = S.elementi.filter((x) => x.id !== e.id); S.sel = null; S.modo = null; }
    cambiato();
  };
}

function aggiungi(el) {
  const n = S.elementi.length;
  el.id = nuovoIdEl(); el.x ??= 0.5 + ((n % 5) - 2) * 0.08; el.y ??= 0.55 + (Math.floor(n / 5) % 3 - 1) * 0.12;
  S.elementi.push(el); S.sel = el.id; cambiato();
}

// coordinate del palco (0..1) da un evento puntatore
function punto(svg, ev) {
  const { W, H } = misure(A.doc);
  const pt = svg.createSVGPoint(); pt.x = ev.clientX; pt.y = ev.clientY;
  const p = pt.matrixTransform(svg.getScreenCTM().inverse());
  return { x: Math.max(0, Math.min(1, p.x / W)), y: Math.max(0, Math.min(1, p.y / H)) };
}

function collega(scrive) {
  const doc = A.doc, qs = quadri(), i = qs.findIndex((b) => b.id === S.quadro);
  const cambiaQuadro = async (qid) => { if (!qid || qid === S.quadro) return; if (!(await salvaSeServe())) return rinfresca(); caricaBozza(qid); rinfresca(); };
  $('#piQ').onchange = (e) => cambiaQuadro(e.target.value);
  $('#piPrec').onclick = () => cambiaQuadro(qs[i - 1]?.id);
  $('#piSucc').onclick = () => cambiaQuadro(qs[i + 1]?.id);
  $('#piMenu').onclick = () => menu(scrive);
  if (!scrive) return;
  $('#piSalva').onclick = salvaSeServe;
  const nota = $('#piNota'); nota.oninput = () => { S.nota = nota.value; if (!S.sporco) { S.sporco = true; const b = $('#piSalva'); b.disabled = false; b.classList.add('oro'); } };
  $$('[data-pers]').forEach((b) => (b.onclick = () => {
    const gia = S.elementi.find((e) => e.tipo === 'attore' && e.pers === b.dataset.pers);
    if (gia) { S.sel = gia.id; return rinfresca(); }
    aggiungi({ tipo: 'attore', pers: b.dataset.pers });
  }));
  $$('[data-ogg]').forEach((b) => (b.onclick = () => aggiungi({ tipo: 'oggetto', emoji: b.dataset.ogg, etichetta: '' })));
  $$('[data-forma]').forEach((b) => (b.onclick = () => {
    const f = b.dataset.forma, dim = { tavolo: [0.16, 0.1], pedana: [0.3, 0.18], fondale: [0.9, 0.04], quinta: [0.03, 0.18] }[f];
    aggiungi({ tipo: 'forma', forma: f, w: dim[0], h: dim[1], rot: 0, etichetta: '', ...(f === 'fondale' ? { y: 0.04 } : f === 'quinta' ? { x: 0.03 } : {}) });
  }));
  $('[data-testo]').onclick = async () => { const t = await chiediTesto('Scritta sul palco', '', { segnaposto: 'es. ingresso, botola, buio' }); if (t) aggiungi({ tipo: 'testo', etichetta: t }); };

  // trascinare gli elementi; toccare il palco per deselezionare o (in modo percorso) aggiungere tappe
  const svg = $('#piWrap svg'); let presa = null;
  svg.addEventListener('pointerdown', (ev) => {
    const g = ev.target.closest('[data-el]');
    if (S.modo === 'percorso') {
      const e = S.elementi.find((x) => x.id === S.sel);
      if (e && (!g || g.dataset.el !== e.id)) { (e.percorso ||= []).push(punto(svg, ev)); S.sporco = true; rinfresca(); }
      return;
    }
    if (!g) { if (S.sel) { S.sel = null; rinfresca(); } return; }
    const e = S.elementi.find((x) => x.id === g.dataset.el); if (!e) return;
    ev.preventDefault(); svg.setPointerCapture(ev.pointerId);
    const p = punto(svg, ev);
    presa = { e, g, dx: e.x - p.x, dy: e.y - p.y, mosso: false, x0: ev.clientX, y0: ev.clientY };
    if (S.sel !== e.id) { S.sel = e.id; $$('.pi-sel', svg).forEach((x) => x.classList.remove('pi-sel')); g.classList.add('pi-sel'); disegnaSel(); }
  });
  svg.addEventListener('pointermove', (ev) => {
    if (!presa) return;
    if (!presa.mosso && Math.hypot(ev.clientX - presa.x0, ev.clientY - presa.y0) < 4) return;
    presa.mosso = true;
    const p = punto(svg, ev), { W, H } = misure(A.doc), e = presa.e;
    e.x = Math.max(0, Math.min(1, p.x + presa.dx)); e.y = Math.max(0, Math.min(1, p.y + presa.dy));
    presa.g.setAttribute('transform', `translate(${e.x * W} ${e.y * H})${e.tipo === 'forma' ? ` rotate(${e.rot || 0})` : ''}`);
  });
  const lascia = () => { if (presa?.mosso) { presa = null; cambiato(); } else presa = null; };
  svg.addEventListener('pointerup', lascia); svg.addEventListener('pointercancel', lascia);
}

async function menu(scrive) {
  const doc = A.doc, qs = quadri(), i = qs.findIndex((b) => b.id === S.quadro);
  const prec = qs.slice(0, i).reverse().find((b) => doc.piante?.[b.id]?.elementi?.length);
  const k = await finestra({
    titolo: '🗺 Pianta', foglio: true, pulsanti: [],
    html: `<div class="azioni">
      ${scrive && prec ? `<button class="btn" data-k="copia">⧉ Riparti dalla pianta di «${esc(prec.titolo)}»</button>` : ''}
      ${scrive ? '<button class="btn" data-k="palco">📐 Misure del palco</button>' : ''}
      <button class="btn" data-k="png">🖼 Scarica come immagine (PNG)</button>
      <button class="btn" data-k="copione">📜 Vai a questo quadro nel copione</button>
      ${scrive && S.elementi.length ? '<button class="btn rosso" data-k="svuota">🗑 Svuota la pianta</button>' : ''}</div>`,
    onApri: (d) => d.querySelectorAll('[data-k]').forEach((x) => (x.onclick = () => d.chiudi(x.dataset.k))),
  });
  if (k === 'copia') {
    // attori che non sono in scena in questo quadro restano fuori
    const qui = new Set(inScena(doc, S.quadro));
    S.elementi = clona(doc.piante[prec.id].elementi).filter((e) => e.tipo !== 'attore' || qui.has(e.pers)).map((e) => { delete e.percorso; return e; });
    S.sel = null; cambiato(); toast('Copiata: sposta quello che cambia, poi Salva');
  }
  if (k === 'palco') {
    const v = await finestra({
      titolo: '📐 Misure del palco',
      html: `<p class="nota-dim">Valgono per tutte le piante. Le posizioni sono in proporzione, quindi non si spostano.</p><div class="riga"><div class="cresci"><label class="campo">Larghezza (m)</label><input type="number" id="pl" step="0.5" min="2" max="60" value="${doc.palco.larghezza}"></div><div class="cresci"><label class="campo">Profondità (m)</label><input type="number" id="pp" step="0.5" min="2" max="60" value="${doc.palco.profondita}"></div></div>`,
      pulsanti: [{ testo: 'Annulla', valore: null }, { testo: 'Salva', classe: 'oro', valore: (d) => ({ larghezza: +d.querySelector('#pl').value, profondita: +d.querySelector('#pp').value }) }],
    });
    if (v) await esegui([{ op: 'palco.modifica', ...v }]);
  }
  if (k === 'png') esportaPng();
  if (k === 'copione') { await salvaSeServe(); A.sel = S.quadro; vai('copione'); setTimeout(() => $('#b-' + S.quadro)?.scrollIntoView({ block: 'start' }), 60); }
  if (k === 'svuota' && await conferma('Svuota la pianta', '<p>Tolgo tutti gli elementi di questo quadro (finché non salvi puoi ancora cambiare quadro… e si salva vuota).</p>', 'Svuota', 'rosso')) { S.elementi = []; S.sel = null; cambiato(); }
}

// PNG: il disegno con titolo del quadro, su sfondo scuro GPverse
async function esportaPng() {
  const doc = A.doc, q = blocco(doc, S.quadro);
  const svgTxt = svgPianta(doc, { elementi: S.elementi }).replace('<defs>', `<defs><style>${STILE_SVG}</style>`);
  const img = new Image();
  img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svgTxt);
  try { await img.decode(); } catch { return toast('Non riesco a creare l\'immagine in questo browser', true); }
  const { box } = misure(doc), L = 2000, Hd = Math.round(L * box[3] / box[2]), top = 150;
  const c = document.createElement('canvas'); c.width = L; c.height = Hd + top + 60;
  const x = c.getContext('2d');
  x.fillStyle = '#0e0d16'; x.fillRect(0, 0, c.width, c.height);
  x.drawImage(img, 0, top, L, Hd);
  x.fillStyle = '#f0b030'; x.font = '800 56px system-ui, sans-serif'; x.textAlign = 'left';
  x.fillText(`${q.titolo}`, 60, 80);
  x.fillStyle = '#9a94b4'; x.font = '32px system-ui, sans-serif';
  x.fillText(`${doc.produzione?.titolo || doc.titolo} · ${dove(doc, q.id).split(' · ')[0] || ''} · palco ${doc.palco.larghezza}×${doc.palco.profondita} m`, 60, 128);
  x.font = '24px system-ui, sans-serif'; x.textAlign = 'right'; x.fillText('GPverse · Sipario', L - 40, c.height - 24);
  if (S.nota) { x.textAlign = 'left'; x.fillStyle = '#ece8f4'; x.fillText('Nota: ' + S.nota.slice(0, 140), 60, c.height - 24); }
  c.toBlob((b) => scarica(nomeFile(`Pianta ${q.titolo}`) + '.png', b, 'image/png'), 'image/png');
}
