// Sipario — disegno della pianta di un quadro in SVG (usato dalla Pianta, dal copione e dalla stampa)
// (c) GPverse — Paolo Galimberti

import { personaggio, palcoPredefinito } from './model.js';

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

// un colore stabile per ogni personaggio
export function colorePers(id) {
  let h = 0; for (const c of String(id)) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return `hsl(${h % 360} 70% 58%)`;
}
export const COLORI_FORMA = { tavolo: '#8a5a33', pedana: '#4a3f72', fondale: '#2d4a6b', quinta: '#3a3346', percorso: '#f0b030' };

// misure del disegno: 1 unità = 1 cm, con un margine per le scritte
export function misure(doc) {
  const p = doc.palco || palcoPredefinito();
  const W = p.larghezza * 100, H = p.profondita * 100, m = Math.max(W, H) * 0.06;
  return { W, H, m, box: [-m, -m * 1.1, W + 2 * m, H + m * 2.95] };
}

// sigla corta per il gettone dell'attore
export const siglaCorta = (s) => { s = String(s || '?'); const parti = s.split(/\s+/); return (parti.length > 1 && /\d/.test(parti.at(-1)) ? parti[0].slice(0, 3) + parti.at(-1) : s.slice(0, 4)); };

export function svgPianta(doc, pianta, { sel = null, interattiva = false, classe = '' } = {}) {
  const { W, H, m, box } = misure(doc);
  const u = Math.max(W, H) / 100; // unità di disegno proporzionata al palco
  const el = pianta?.elementi || [];
  const fondo = [];
  // palco, griglia di un metro, scritte
  fondo.push(`<rect x="0" y="0" width="${W}" height="${H}" rx="${u * 0.8}" class="pi-palco"/>`);
  for (let x = 100; x < W; x += 100) fondo.push(`<line x1="${x}" y1="0" x2="${x}" y2="${H}" class="pi-griglia"/>`);
  for (let y = 100; y < H; y += 100) fondo.push(`<line x1="0" y1="${y}" x2="${W}" y2="${y}" class="pi-griglia"/>`);
  fondo.push(`<line x1="${W / 2}" y1="0" x2="${W / 2}" y2="${H}" class="pi-centro"/>`);
  const fs = u * 3.2;
  fondo.push(`<text x="${W / 2}" y="${-m * 0.35}" class="pi-scritta" font-size="${fs}">FONDO</text>`);
  fondo.push(`<text x="${W / 2}" y="${H + m * 0.75}" class="pi-scritta" font-size="${fs}">PROSCENIO</text>`);
  fondo.push(`<text x="${W / 2}" y="${H + m * 1.6}" class="pi-scritta pi-pubblico" font-size="${fs * 0.9}">▼ PUBBLICO ▼</text>`);
  fondo.push(`<text x="${-m * 0.45}" y="${H / 2}" class="pi-scritta" font-size="${fs * 0.85}" transform="rotate(-90 ${-m * 0.45} ${H / 2})">SX</text>`);
  fondo.push(`<text x="${W + m * 0.45}" y="${H / 2}" class="pi-scritta" font-size="${fs * 0.85}" transform="rotate(90 ${W + m * 0.45} ${H / 2})">DX</text>`);

  const forme = [], percorsi = [], sopra = [];
  for (const e of el) {
    const x = e.x * W, y = e.y * H, s = e.id === sel ? ' pi-sel' : '';
    const dati = interattiva ? ` data-el="${esc(e.id)}"` : '';
    if (e.tipo === 'forma') {
      const w = e.w * W, h = e.h * H;
      forme.push(`<g class="pi-el${s}"${dati} transform="translate(${x} ${y}) rotate(${e.rot || 0})"><rect x="${-w / 2}" y="${-h / 2}" width="${w}" height="${h}" rx="${u * 0.6}" fill="${e.colore || COLORI_FORMA[e.forma] || '#555'}" class="pi-forma"/>${e.etichetta ? `<text y="${u * 1.1}" font-size="${u * 2.6}" class="pi-etich">${esc(e.etichetta)}</text>` : ''}</g>`);
    } else if (e.tipo === 'attore') {
      const p = personaggio(doc, e.pers), col = e.colore || colorePers(e.pers), r = u * 3.4;
      if (e.percorso?.length) {
        const pts = [[x, y], ...e.percorso.map((q) => [q.x * W, q.y * H])].map((q) => q.join(',')).join(' ');
        const mid = 'pi-fr-' + String(e.id).replace(/[^\w-]/g, '');
        percorsi.push(`<marker id="${mid}" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" fill="${col}"/></marker><polyline points="${pts}" fill="none" stroke="${col}" stroke-width="${u * 0.7}" stroke-dasharray="${u * 1.6} ${u * 1.1}" marker-end="url(#${mid})" class="pi-percorso"/>`);
      }
      sopra.push(`<g class="pi-el${s}"${dati} transform="translate(${x} ${y})"><circle r="${r}" fill="${col}" class="pi-attore"/><text y="${u * 0.8}" font-size="${u * 2.15}" class="pi-sigla"${siglaCorta(p?.sigla || '?').length > 3 ? ` textLength="${r * 1.6}" lengthAdjust="spacingAndGlyphs"` : ''}>${esc(siglaCorta(p?.sigla || '?'))}</text>${e.etichetta ? `<text y="${r + u * 3}" font-size="${u * 2.3}" class="pi-etich chiaro">${esc(e.etichetta)}</text>` : ''}</g>`);
    } else if (e.tipo === 'oggetto') {
      sopra.push(`<g class="pi-el${s}"${dati} transform="translate(${x} ${y})"><circle r="${u * 3.2}" class="pi-alone"/><text y="${u * 1.6}" font-size="${u * 4.6}" class="pi-emoji">${esc(e.emoji)}</text>${e.etichetta ? `<text y="${u * 6.2}" font-size="${u * 2.3}" class="pi-etich chiaro">${esc(e.etichetta)}</text>` : ''}</g>`);
    } else {
      sopra.push(`<g class="pi-el${s}"${dati} transform="translate(${x} ${y})"><text font-size="${u * 3}" class="pi-testo">${esc(e.etichetta || 'testo')}</text></g>`);
    }
  }
  return `<svg class="pianta-svg ${classe}" viewBox="${box.join(' ')}" xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid meet">
    <defs></defs>
    ${fondo.join('')}${forme.join('')}${percorsi.join('')}${sopra.join('')}</svg>`;
}

// stili inline per esportare il disegno da solo (PNG): stessi colori dell'app
export const STILE_SVG = `.pi-palco{fill:#2a2419;stroke:#f0b030;stroke-width:4}.pi-griglia{stroke:#f0b03022;stroke-width:2}.pi-centro{stroke:#f0b03055;stroke-width:2;stroke-dasharray:14 10}
.pi-scritta{fill:#9a94b4;text-anchor:middle;font-family:system-ui,sans-serif;font-weight:700;letter-spacing:.15em}.pi-forma{stroke:#0008;stroke-width:3}
.pi-attore{stroke:#120c26;stroke-width:4}.pi-sigla{fill:#120c26;text-anchor:middle;font-family:system-ui,sans-serif;font-weight:800}
.pi-etich{fill:#ece8f4;text-anchor:middle;font-family:system-ui,sans-serif;font-weight:600}.pi-alone{fill:#ffffff14}
.pi-emoji{text-anchor:middle}.pi-testo{fill:#ffd36e;text-anchor:middle;font-family:system-ui,sans-serif;font-style:italic;font-weight:600}`;
