// Sipario — 🪄 formattazione automatica dei copioni caricati
// (c) GPverse — Paolo Galimberti
//
// Prende un copione in qualunque impaginazione (Word, testo, testo incollato) e lo riscrive nel formato
// GPverse (.gpc, vedi FORMATO.md): atti, quadri, descrizioni, chi c'è in scena, battute con la sigla,
// azioni tra parentesi, indicazioni di scena, elenco dei personaggi con gli interpreti.
//
// Regola d'oro: quello che è sicuro lo fa da solo; quello che è dubbio NON lo decide: diventa una
// domanda per la regia (o l'admin). Finché c'è una domanda senza risposta, il copione non si importa.
//
//   const a = analizza(righe, risposte)   → { domande: [...da rispondere], gpc, riepilogo, meta, personaggi }
//   risposte = { [idDomanda]: valore, ['gruppo:' + gruppo]: valore }   (valore uguale per tutti i casi simili)
//
// È puro (niente DOM): gira nel browser e nei test.

const SENZA_ACCENTI = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '');
const ARTICOLI = /^(LA|LO|IL|I|GLI|LE|L'|L’|UN|UNA|UNO|THE|EL|LOS|LAS)\s+/;
// chiave di confronto di un nome: maiuscolo, senza accenti, articoli e punteggiatura
export function chiave(s) {
  let k = SENZA_ACCENTI(String(s || '')).toUpperCase().replace(/\(.*?\)/g, ' ').replace(/[’]/g, "'");
  k = k.replace(/^L'\s*/, '').replace(ARTICOLI, '').replace(/[^A-Z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
  return k;
}
// sigla nel formato GPverse: maiuscolo, solo lettere/numeri/spazi/apostrofo/punto/trattino
export function siglaDa(s) {
  let x = String(s || '').toUpperCase().replace(/[’]/g, "'").replace(/\s+/g, ' ').trim();
  x = x.replace(/[^A-ZÀÈÉÌÒÙ0-9 '.\-ÁÍÓÚÂÊÎÔÛÄËÏÖÜÑÇ]/g, '');
  x = x.replace(/[ÁÂÄ]/g, 'A').replace(/[ÊË]/g, 'E').replace(/[ÍÎÏ]/g, 'I').replace(/[ÓÔÖ]/g, 'O').replace(/[ÚÛÜ]/g, 'U').replace(/Ñ/g, 'N').replace(/Ç/g, 'C');
  x = x.replace(/^[^A-ZÀÈÉÌÒÙ0-9]+/, '').replace(/[ .\-']+$/, '').slice(0, 38).trim();
  return x || 'PERSONAGGIO';
}
function lev(a, b) {
  if (Math.abs(a.length - b.length) > 2) return 9;
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[a.length][b.length];
}
const volte = (n) => `${n} ${n === 1 ? 'volta' : 'volte'}`;
const corto = (s, n = 70) => { s = String(s || '').replace(/\s+/g, ' ').trim(); return s.length > n ? s.slice(0, n - 1) + '…' : s; };

// ---------------------------------------------------------------- dalle sorgenti alle righe
// riga = { t: testo, h: livello titolo (0 = no, 1 atto, 2 quadro, 3 dubbio), lab: etichetta in grassetto prima del tab (Word),
//          cors: tutta in corsivo, barr: tutta barrata, titoloDoc: è il titolo del documento, rient: riga rientrata }
export function righeDaTesto(testo) {
  return String(testo || '').replace(/\r\n?/g, '\n').replace(/\u00a0/g, ' ').split('\n').map((raw) => ({ t: raw.trim(), rient: /^[ \t]+\S/.test(raw) }));
}
export function righeDaParagrafi(P) {
  const out = [];
  for (const p of P) {
    if (/^(Nota|Firma)$/i.test(p.stile)) continue;
    const pieni = p.runs.filter((r) => r.t.trim());
    const pezzi = String(p.testo || '').replace(/\u00a0/g, ' ').split('\n'); // a capo dentro il paragrafo (versi)
    const st = p.stile || '';
    const h = /^(Heading|Titolo|Intestazione)\s?1$/i.test(st) ? 1 : /^(Heading|Titolo|Intestazione)\s?2$/i.test(st) ? 2 : /^(Heading|Titolo|Intestazione)\s?[3-6]$/i.test(st) ? 3 : 0;
    const base = { cors: pieni.length > 0 && pieni.every((r) => r.i), barr: pieni.length > 0 && pieni.every((r) => r.s), titoloDoc: /^(Title|Titolo|Titolodellibro)$/i.test(st), sottotitolo: /^(Subtitle|Sottotitolo)$/i.test(st) };
    // RUOLO in grassetto + tab + battuta (impaginazione classica da Word)
    let lab = null;
    if (p.runs[0]?.b && /^[^\t\n]{1,40}\t/.test(p.testo)) lab = p.testo.split('\t')[0].trim();
    else if (pieni[0]?.b && !pieni.every((r) => r.b)) { // RUOLO in grassetto seguito da testo normale
      const g = []; for (const r of p.runs) { if (!r.b && r.t.trim()) break; g.push(r.t); }
      const cand = g.join('').trim().replace(/[:.]\s*$/, '');
      if (cand && cand.length <= 40 && cand.split(/\s+/).length <= 5) lab = cand;
    }
    pezzi.forEach((t, i) => {
      if (i === 0 && lab) {
        const dopo = t.slice(t.indexOf(lab) + lab.length);
        out.push({ ...base, h, t: t.trim(), lab, resto: (dopo.startsWith('\t') ? dopo.slice(1) : dopo.replace(/^\s*:?\s*/, '')).trim() });
      }
      else out.push({ ...base, h: i ? 0 : h, t: t.trim(), rient: i > 0 });
    });
  }
  return out;
}

// ---------------------------------------------------------------- riconoscimento di una riga da sola
const RE_ATTO = /^(?:(?:ATTO|ACT|PARTE|TEMPO)\b\s*[\wÀ-ÿ]*|(?:PRIMO|SECONDO|TERZO|QUARTO|QUINTO|ULTIMO|UNICO)\s+(?:ATTO|TEMPO))\s*[.:—–-]?\s*(.{0,40})$/i;
const RE_QUADRO = /^(?:QUADRO|SCENA|SCENE|SC\.)\b\s*[\wÀ-ÿ]*\s*[.:—–-]?\s*(.{0,60})$/i;
const RE_ELENCO = /^(?:I\s+)?(?:PERSONAGGI|PERSONE|INTERPRETI|DRAMATIS PERSONAE|CAST)(?:\s+(?:E|ED)\s+(?:INTERPRETI|ATTORI))?\s*:?\s*$/i;
// righe di intestazione tipo «Adattamento e regia: …», «Traduzione: …»
const RE_METATESTO = /^(adattamento|traduzione|riduzione|versione|regia|testo|drammaturgia|musiche|scene|costumi|luci)(?:\s+(?:e|ed)\s+[a-zà-ÿ]+)?\s*:\s*\S/i;
const RE_INSCENA = /^\(?\s*(?:chi c.?è in scena|in scena|sono in scena)\s*:/i;
// RUOLO: testo — RUOLO. testo — RUOLO — testo (RUOLO in maiuscolo, al massimo 5 parole, con eventuale (azione))
const RE_MAIUS = /^([A-ZÀ-Ý][A-ZÀ-Ý0-9'’.\- ]{0,38}?)\s*(\([^)]{1,60}\))?\s*(\+)?\s*([:.]|\s[—–-]\s|—)\s*(.*)$/;
// Ruolo: testo (iniziale maiuscola, con i due punti)
const RE_NOME = /^([A-ZÀ-Ý][a-zà-ÿ'’]+(?:\s+(?:[A-ZÀ-Ý][a-zà-ÿ'’]+|di|de|del|della|dello|dei|degli|delle|e|\d+)){0,3})\s*(\([^)]{1,60}\))?\s*:\s+(.+)$/;
const RE_SOLO = /^([A-ZÀ-Ý][A-ZÀ-Ý0-9'’.\- ]{0,38}?)\s*(\([^)]{1,60}\))?\s*[:.]?\s*$/;
const PAROLE_NON_RUOLO = /^(NOTA|NOTE|FINE|SIPARIO|BUIO|PAUSA|SILENZIO|MUSICA|INTERVALLO|PROLOGO|EPILOGO|FINALE|TITOLO|AUTORE|REGIA|TRADUZIONE|ADATTAMENTO|ATTENZIONE|P\.S|PS)$/;
const AZIONE = /^(entra|entrano|esce|escono|rientra|rientrano|si (?:alza|alzano|siede|siedono|volta|voltano|avvicina|avvicinano|allontana|allontanano|ferma|fermano|gira|girano|abbracciano|guardano|sente|sentono|ode|odono|spegne|spengono|accende|accendono|ritira|ritirano)|pausa|buio|silenzio|cambio (?:di )?(?:luce|scena)|musica|sipario|cala il sipario|campanello|bussano|bussa|squilla)\b/i;
const sembraAzione = (t) => AZIONE.test(t) && /[.)]$/.test(t.trim()) && !/[?!]/.test(t) && t.length <= 160;

function riconosci(r) {
  let t = r.t; const x = { ...r };
  if (/^~~\s*/.test(t)) { x.barr = true; t = t.replace(/^~~\s*/, ''); x.t = t; }
  if (!t) return { ...x, k: 'vuota' };
  let m;
  // marcatori del formato GPverse: sicuri
  if ((m = t.match(/^%%\s*([a-zàè]+)\s*:\s*(.*)$/i))) return { ...x, k: 'meta', campo: m[1].toLowerCase(), val: m[2].trim() };
  if ((m = t.match(/^=\s*([^|]+)\|?([^|]*)\|?(.*)$/))) return { ...x, k: 'castgpc', sigla: m[1].trim(), nome: m[2].trim(), interprete: m[3].trim() };
  if ((m = t.match(/^##\s*(.+)$/))) return { ...x, k: 'quadro', titolo: m[1].trim(), sicuro: true };
  if ((m = t.match(/^#\s*(.+)$/))) return { ...x, k: 'atto', titolo: m[1].trim(), sicuro: true };
  if ((m = t.match(/^>\s*(.+)$/))) return { ...x, k: 'descr', testo: m[1].trim() };
  if ((m = t.match(/^@\s*(.+)$/))) return { ...x, k: 'inscena', nomi: m[1].split(',').map((s) => s.trim()).filter(Boolean) };
  if ((m = t.match(/^\/\/\s*(.+)$/))) return { ...x, k: 'nota', testo: m[1].trim() };
  if (/^\[.*\]?$/.test(t) && t.startsWith('[')) return { ...x, k: 'did', testo: t.replace(/^\[|\]$/g, '').trim() };
  // titoli di Word
  if (r.titoloDoc) return { ...x, k: 'titoloDoc', testo: t };
  if (RE_ELENCO.test(t)) return { ...x, k: 'elenco' };
  if (RE_METATESTO.test(t) && t.length <= 120) return { ...x, k: 'metatesto', campo: t.split(':')[0].trim(), val: t.slice(t.indexOf(':') + 1).trim() };
  if (r.h && t.length <= 80) { // titolo di Word: atto o quadro secondo le parole; se non dice niente, lo decide il livello (più avanti)
    if (RE_ATTO.test(t)) return { ...x, k: 'atto', titolo: t, livello: r.h };
    if (RE_QUADRO.test(t)) return { ...x, k: 'quadro', titolo: t, livello: r.h, scena: /^SCEN|^SC\./i.test(t), parola: true };
    if (!RE_INSCENA.test(t)) return { ...x, k: 'titoloH', titolo: t, livello: r.h };
  }
  if (RE_INSCENA.test(t)) return { ...x, k: 'inscena', nomi: t.replace(/^[^:]*:/, '').replace(/\)\s*$/, '').split(/,|\se\s/).map((s) => s.trim()).filter(Boolean) };
  if (t.length <= 60 && (m = t.match(RE_ATTO)) && !/[a-z]{3,}\s+[a-z]{3,}\s+[a-z]{3,}/.test(t.replace(RE_ATTO, '$1'))) return { ...x, k: 'atto', titolo: t, parola: true };
  if (t.length <= 80 && (m = t.match(RE_QUADRO))) return { ...x, k: 'quadro', titolo: t, parola: true, scena: /^SCEN|^SC\./i.test(t) };
  // battute
  if (r.lab) return { ...x, k: 'spk', lab: r.lab, testo: r.resto || '', forte: true, word: true };
  if (/^\(.*\)$/.test(t) && !/\)\s*\S.*\(/.test(t)) return { ...x, k: 'did', testo: t.slice(1, -1).trim(), parentesi: true };
  if (r.cors) return { ...x, k: 'did', testo: t, corsivo: true };
  if ((m = t.match(RE_MAIUS)) && m[1].trim().split(/\s+/).length <= 5 && !/^[IVXLC]+$/.test(m[1].trim())) {
    const lab = m[1].trim(), forte = m[4] === ':';
    if (m[5] || m[2]) return { ...x, k: 'spk', lab, azione: m[2] || '', segue: !!m[3], testo: m[5] || '', forte, sep: m[4].trim() };
  }
  if ((m = t.match(RE_NOME)) && !/^(nota|note|attenzione|p\.?s)$/i.test(m[1])) return { ...x, k: 'spk', lab: m[1], azione: m[2] || '', testo: m[3], forte: false, minuscolo: true };
  if (t.length <= 40 && (m = t.match(RE_SOLO)) && t === t.toUpperCase() && /[A-Z]/.test(SENZA_ACCENTI(t)) && m[1].trim().split(/\s+/).length <= 4) return { ...x, k: 'solo', lab: m[1].trim(), azione: m[2] || '' };
  return { ...x, k: 'testo', testo: t };
}

// ---------------------------------------------------------------- analisi
export function analizza(righeIn, risposte = {}) {
  const R = righeIn.map(riconosci);
  // livelli dei titoli di Word: se «ATTO …» è un Titolo 2, ogni Titolo 2 è un atto (e così per i quadri)
  const livAtto = new Set(R.filter((r) => r.k === 'atto' && r.livello).map((r) => r.livello));
  const livQuadro = new Set(R.filter((r) => r.k === 'quadro' && r.livello).map((r) => r.livello));
  const primoTesto = R.findIndex((r) => r.k !== 'vuota');
  const primaBattuta = R.findIndex((r) => r.k === 'spk');
  R.forEach((r, i) => {
    if (r.k !== 'titoloH') return;
    if (i === primoTesto && (primaBattuta < 0 || i < primaBattuta)) { r.k = 'titoloDoc'; r.testo = r.t; return; } // la prima riga del documento è il titolo
    if (livAtto.has(r.livello) && !livQuadro.has(r.livello)) r.k = 'atto';
    else if (livQuadro.has(r.livello) && !livAtto.has(r.livello)) r.k = 'quadro';
    else if (!livAtto.size && !livQuadro.size && r.livello <= 2) r.k = r.livello === 1 ? 'atto' : 'quadro'; // nessuna parola-guida: Titolo 1 = atto, Titolo 2 = quadro
    else { r.k = 'titoloDubbio'; r.testo = r.t; }
  });
  const domande = [], viste = new Set();
  const risposta = (d) => (risposte[d.id] !== undefined ? risposte[d.id] : d.gruppo && risposte['gruppo:' + d.gruppo] !== undefined ? risposte['gruppo:' + d.gruppo] : undefined);
  // fa una domanda (una volta sola per id) e restituisce la risposta, se c'è
  const chiedi = (d) => { const v = risposta(d); if (v === undefined && !viste.has(d.id)) { viste.add(d.id); domande.push(d); } return v; };
  const contesto = (i) => { const out = []; for (let j = Math.max(0, i - 2); j <= Math.min(R.length - 1, i + 2); j++) if (R[j].k !== 'vuota') out.push({ t: R[j].t, qui: j === i }); return out; };

  // --- 1. intestazione ed elenco dei personaggi (tutto prima del primo atto/quadro/battuta sicura)
  const meta = { titolo: '', autore: '', adattamento: '' }; const cast = [];
  // l'elenco dei personaggi va dal titolo «Personaggi» alla prima riga vuota dopo almeno un nome
  const iElenco = R.findIndex((r) => r.k === 'elenco');
  let fineElenco = -1;
  if (iElenco >= 0) { fineElenco = iElenco; for (let j = iElenco + 1; j < R.length; j++) { if (R[j].k === 'vuota') { if (j > iElenco + 1) break; continue; } if (['atto', 'quadro'].includes(R[j].k)) break; fineElenco = j; } }
  const iStrutt = R.findIndex((r) => r.k === 'atto' || r.k === 'quadro');
  const iBatt = R.findIndex((r, i) => i > fineElenco && r.k === 'spk' && (r.forte || r.word));
  let inizio = Math.min(...[iStrutt, iBatt].filter((x) => x >= 0), R.length);
  if (iElenco >= inizio) fineElenco = -1;
  for (let i = 0; i < inizio; i++) {
    const r = R[i]; r.testa = true;
    if (r.k === 'meta') { if (['titolo', 'autore', 'adattamento'].includes(r.campo)) meta[r.campo] = r.val; continue; }
    if (r.k === 'metatesto') { if (/adattamento|traduzione|riduzione|versione|drammaturgia/i.test(r.campo) && !meta.adattamento) meta.adattamento = r.val; else r.intestazione = true; continue; }
    if (r.k === 'castgpc') { cast.push({ nome: r.nome || r.sigla, sigla: r.sigla, interprete: r.interprete, riga: i }); continue; }
    if (r.k === 'vuota' || r.k === 'elenco') continue;
    if (iElenco >= 0 && i > iElenco && i <= fineElenco) { // una riga dell'elenco: NOME - interprete / NOME, descrizione / NOME: descrizione
      const t = r.t.replace(/^[-•*·]\s*/, '').replace(/\s+[-–—]\s*$/, '');
      const mm = t.match(/^(.*?)\s+[-–—]\s+(.*)$/) || t.match(/^(.*?)\s*[:,]\s+(.*)$/);
      const nome = (mm ? mm[1] : t).trim(), dopo = (mm ? mm[2] : '').trim();
      // se dopo il nome c'è un nome proprio breve è l'interprete, altrimenti è una descrizione
      const interprete = dopo && dopo.split(/\s+/).length <= 3 && /^[A-ZÀ-Ý]/.test(dopo) && !/[.!?]$/.test(dopo) ? dopo : '';
      if (nome && nome.length <= 60) cast.push({ nome, interprete, desc: interprete ? '' : dopo, riga: i });
      continue;
    }
    if (r.k === 'titoloDoc' || (!meta.titolo && (r.k === 'testo' || r.k === 'solo' || r.k === 'titoloDubbio' || r.k === 'did'))) { if (!meta.titolo) { meta.titolo = r.t; continue; } }
    const tl = r.t;
    if (/^(di|by|de)\s+\S/i.test(tl) && !meta.autore) { meta.autore = tl.replace(/^(di|by|de)\s+/i, '').trim(); continue; }
    if (/^(adattamento|traduzione|riduzione|versione)\b/i.test(tl) && !meta.adattamento) { meta.adattamento = tl.replace(/^[^:]*:\s*/, '').replace(/^(adattamento|traduzione|riduzione|versione)\s+(di|a cura di)\s+/i, '').trim() || tl; continue; }
    if (r.sottotitolo && !meta.autore) { meta.autore = tl.replace(/^(di|by)\s+/i, ''); continue; }
    r.intestazione = true; // altra riga di intestazione: resta fuori dal copione (lo diciamo nel riepilogo)
  }

  // --- 2. etichette dei personaggi: quante volte compare ognuna
  const conta = new Map(); // chiave -> { n, forme: Map(forma->n), forte }
  const nota = (lab, forte) => { const k = chiave(lab); if (!k) return; const e = conta.get(k) || { n: 0, forme: new Map(), forte: false }; e.n++; const f = lab.toUpperCase().replace(/\s+/g, ' ').replace(/[:.]+$/, '').trim(); e.forme.set(f, (e.forme.get(f) || 0) + 1); e.forte ||= forte; conta.set(k, e); };
  for (let i = inizio; i < R.length; i++) {
    const r = R[i];
    if (r.k === 'spk') nota(r.lab, !!r.forte);
    if (r.k === 'solo') { const s = R.slice(i + 1).find((y) => y.k !== 'vuota'); if (s && ['testo', 'did'].includes(s.k)) nota(r.lab, false); }
  }
  const chiaviCast = new Map(cast.map((c) => [chiave(c.sigla || c.nome), c]));
  // alias nell'elenco: "LA MORTE (come mendicante)"
  for (const c of cast) {
    const tra = c.nome.match(/\(([^)]+)\)/)?.[1]?.trim() || '';
    if (/^coro$/i.test(tra)) c.coro = true;
    else if (tra) c.alias = chiave(tra.replace(/^(come|anche|detto|detta|travestit[ao] da)\s+/i, ''));
  }
  const inElenco0 = (k) => chiaviCast.get(k) || null;
  const aliasDi = (k) => (chiaviCast.get(k) ? null : cast.find((c) => c.alias === k) || null);
  const inElenco = (k) => inElenco0(k) || aliasDi(k);

  // --- 3. a chi corrisponde ogni etichetta (personaggio: chiave definitiva), con le domande sui dubbi
  const persDi = new Map(); // chiave etichetta -> chiave personaggio ('' = non è un personaggio)
  const nomeEtichetta = (k) => [...conta.get(k).forme.entries()].sort((a, b) => b[1] - a[1])[0][0];
  const accettate = [...conta.keys()].filter((k) => conta.get(k).n >= 2 || inElenco(k));
  for (const k of conta.keys()) {
    const e = conta.get(k), forma = nomeEtichetta(k);
    if (PAROLE_NON_RUOLO.test(k)) { persDi.set(k, ''); continue; }
    if (e.n >= 2 || inElenco(k)) {
      persDi.set(k, k);
      const c = aliasDi(k);
      if (c) { // «LA MORTE (come mendicante)» e nel testo «MENDICANTE»: stesso personaggio o due personaggi con lo stesso interprete?
        const v = chiedi({ id: 'alias:' + k, tipo: 'alias', titolo: `Nell'elenco c'è «${c.nome}» e nel testo parla «${forma}» (${volte(e.n)}). Come li tengo?`,
          contesto: contesto(R.findIndex((r, j) => j >= inizio && (r.k === 'spk' || r.k === 'solo') && chiave(r.lab) === k)),
          opzioni: [{ v: 'stesso', testo: `🔗 Un solo personaggio: tutte le battute sotto «${c.nome.replace(/\s*\(.*?\)\s*/g, ' ').trim()}»` }, { v: 'separato', testo: `🎭 Due personaggi, con lo stesso interprete${c.interprete ? ' (' + c.interprete + ')' : ''}` }] });
        if (v === 'separato') (c.aliasSep ||= []).push(k);
      }
      continue;
    }
    // compare una volta sola e non è nell'elenco: è un personaggio?
    const simili = accettate.filter((a) => a !== k && (lev(a, k) <= (k.length >= 8 ? 2 : 1) || a.startsWith(k + ' ') || k.startsWith(a + ' ')));
    const i = R.findIndex((r, j) => j >= inizio && (r.k === 'spk' || r.k === 'solo') && chiave(r.lab) === k);
    const v = chiedi({ id: 'etichetta:' + k, tipo: 'etichetta', titolo: `«${forma}» compare una volta sola${cast.length ? ' e non è nell\'elenco dei personaggi' : ''}. È un personaggio?`, contesto: contesto(i),
      opzioni: [{ v: 'nuovo', testo: '🎭 Sì, è un personaggio' }, ...simili.map((a) => ({ v: 'come:' + a, testo: `🔗 È ${nomeEtichetta(a)} scritto in un altro modo` })), { v: 'no', testo: '✖ No: è testo, non un nome' }],
      suggerita: simili.length === 1 ? 'come:' + simili[0] : undefined });
    if (v === undefined) continue;
    persDi.set(k, v === 'nuovo' ? k : v === 'no' ? '' : v.slice(5));
  }
  // stesso personaggio scritto in modi diversi (con o senza articolo, o con un refuso)
  const chiaviP = [...new Set([...persDi.values()].filter(Boolean))];
  for (let a = 0; a < chiaviP.length; a++) for (let b = a + 1; b < chiaviP.length; b++) {
    const ka = chiaviP[a], kb = chiaviP[b]; if (!conta.has(ka) || !conta.has(kb)) continue;
    if (inElenco(ka) && inElenco(kb) && inElenco(ka) !== inElenco(kb)) continue; // l'elenco li tiene distinti
    const na = conta.get(ka).n, nb = conta.get(kb).n, min = Math.min(ka.length, kb.length);
    const refuso = min >= 5 && lev(ka, kb) <= (min >= 8 ? 2 : 1) && !/\d/.test(ka + kb) && Math.min(na, nb) <= Math.max(2, Math.max(na, nb) * 0.05); // SPOSA e SPOSO no: parlano tutti e due spesso
    const prefisso = (ka.startsWith(kb + ' ') || kb.startsWith(ka + ' ')) && !/\d$/.test(ka) && !/\d$/.test(kb);
    if (!refuso && !prefisso) continue;
    const [grande, piccolo] = na >= nb ? [ka, kb] : [kb, ka];
    if (risposta({ id: 'etichetta:' + piccolo }) === 'nuovo' || risposta({ id: 'etichetta:' + grande }) === 'nuovo') continue; // la regia ha già detto che è un personaggio a sé
    const v = chiedi({ id: `unisci:${piccolo}|${grande}`, tipo: 'unisci', titolo: `«${nomeEtichetta(piccolo)}» (${volte(conta.get(piccolo).n)}) e «${nomeEtichetta(grande)}» (${volte(conta.get(grande).n)}) sono lo stesso personaggio?`,
      contesto: contesto(R.findIndex((r, j) => j >= inizio && (r.k === 'spk' || r.k === 'solo') && chiave(r.lab) === piccolo)),
      opzioni: [{ v: 'si', testo: `🔗 Sì, è sempre ${nomeEtichetta(grande)}` }, { v: 'no', testo: '🎭 No, sono due personaggi' }] });
    if (v === 'si') for (const [k, p] of persDi) if (p === piccolo) persDi.set(k, grande);
  }
  // personaggi che parlano ma non sono nell'elenco (se l'elenco c'è)
  if (cast.length) for (const k of new Set(persDi.values())) {
    if (!k || inElenco(k) || !conta.has(k)) continue;
    if (risposta({ id: 'etichetta:' + k }) === 'nuovo') continue; // già detto: è un personaggio in più
    const cand = cast.filter((c) => { const ck = chiave(c.sigla || c.nome); return ck.startsWith(k + ' ') || k.startsWith(ck + ' ') || ck.endsWith(' ' + k) || (lev(ck, k) <= 1 && conta.get(k).n <= 2); });
    const v = chiedi({ id: 'elenco:' + k, tipo: 'elenco', titolo: `«${nomeEtichetta(k)}» parla ${volte(conta.get(k).n)} ma non è nell'elenco dei personaggi. Chi è?`,
      contesto: contesto(R.findIndex((r, j) => j >= inizio && (r.k === 'spk' || r.k === 'solo') && persDi.get(chiave(r.lab)) === k)),
      opzioni: [...cand.map((c) => ({ v: 'cast:' + chiave(c.sigla || c.nome), testo: `🔗 È «${c.nome}» dell'elenco` })), { v: 'nuovo', testo: '➕ Un personaggio in più: aggiungilo' }],
      suggerita: cand.length === 1 ? 'cast:' + chiave(cand[0].sigla || cand[0].nome) : undefined });
    if (v && v.startsWith('cast:')) { const c = chiaviCast.get(v.slice(5)) || cast.find((x) => chiave(x.sigla || x.nome) === v.slice(5)); if (c) { c.alias2 = (c.alias2 || []); c.alias2.push(k); } }
  }
  const castDi = (k) => (cast.some((c) => c.aliasSep?.includes(k)) ? null : inElenco(k) || cast.find((c) => c.alias2?.includes(k)) || null);

  // SCENA e QUADRO insieme: cosa sono le scene?
  const ciSonoScene = R.some((r) => r.k === 'quadro' && r.scena), ciSonoQuadri = R.some((r) => r.k === 'quadro' && r.parola && !r.scena);
  let scene = 'quadro';
  if (ciSonoScene && ciSonoQuadri) {
    const v = chiedi({ id: 'scene', tipo: 'scene', titolo: 'Nel copione ci sono sia QUADRI sia SCENE. Come tratto le SCENE?', contesto: contesto(R.findIndex((r) => r.scena)),
      opzioni: [{ v: 'quadro', testo: '## Ogni scena è un quadro a sé' }, { v: 'did', testo: '[ ] Le scene sono indicazioni dentro il quadro' }] });
    scene = v || 'quadro';
  }

  // --- 4. il copione, riga per riga
  const blocchi = []; // { tipo, ... } nel nostro formato
  let ultimo = null, ultimoPers = null;
  const nuovaBattuta = (pk, testo, extra = {}) => { const b = { tipo: 'battuta', pk, testo, ...extra }; blocchi.push(b); ultimo = b; ultimoPers = pk; return b; };
  const aggiungi = (b) => { blocchi.push(b); ultimo = b; return b; };
  const testoAzione = (azione, testo) => (azione ? azione + ' ' : '') + (testo || '');
  for (let i = inizio; i < R.length; i++) {
    const r = R[i];
    if (r.k === 'vuota' || r.k === 'meta' || r.k === 'castgpc' || r.k === 'elenco') continue;
    if (r.k === 'metatesto') { if (!meta.adattamento && /adattamento|traduzione/i.test(r.campo)) meta.adattamento = r.val; r.intestazione = true; continue; }
    const tag = r.barr ? { tagliato: true } : {};
    if (r.k === 'atto') { aggiungi({ tipo: 'atto', titolo: r.titolo, ...tag }); continue; }
    if (r.k === 'quadro') {
      if (r.scena && scene === 'did') { aggiungi({ tipo: 'didascalia', testo: r.titolo, ...tag }); continue; }
      aggiungi({ tipo: 'quadro', titolo: r.titolo, presenti: [], ...tag }); continue;
    }
    if (r.k === 'descr') { if (ultimo?.tipo === 'descrizione') ultimo.testo += '\n' + r.testo; else aggiungi({ tipo: 'descrizione', testo: r.testo, ...tag }); continue; }
    if (r.k === 'inscena') { const q = [...blocchi].reverse().find((b) => b.tipo === 'quadro'); if (q) q.presentiNomi = [...(q.presentiNomi || []), ...r.nomi]; continue; }
    if (r.k === 'nota') { if (ultimo) (ultimo.note ||= []).push(r.testo); continue; }
    if (r.k === 'titoloDoc') { if (!meta.titolo) meta.titolo = r.t; continue; }
    if (r.k === 'did' && r.parentesi && ultimo?.tipo === 'battuta' && ultimo.aCapo && !ultimo.testo.replace(/^\(.*?\)\s*/, '').trim()) { ultimo.testo = (ultimo.testo ? ultimo.testo + ' ' : '') + '(' + r.testo + ')'; continue; }
    if (r.k === 'did') {
      // subito dopo il titolo di un atto o di un quadro è la descrizione dell'ambiente (regola del formato GPverse)
      if (ultimo && (ultimo.tipo === 'quadro' || ultimo.tipo === 'atto') && !r.parentesi) aggiungi({ tipo: 'descrizione', testo: r.testo, ...tag });
      else if (ultimo?.tipo === 'descrizione' && blocchi.at(-2) && ['quadro', 'atto'].includes(blocchi.at(-2).tipo) && !r.parentesi) ultimo.testo += '\n' + r.testo;
      else aggiungi({ tipo: 'didascalia', testo: r.testo, ...tag });
      continue;
    }
    if (r.k === 'spk' || r.k === 'solo') {
      const k = chiave(r.lab), pk = persDi.has(k) ? persDi.get(k) : undefined;
      if (pk === undefined) { aggiungi({ tipo: 'sospeso', testo: r.t }); continue; } // in attesa della risposta
      if (pk) {
        if (r.k === 'spk') { nuovaBattuta(pk, testoAzione(r.azione, r.testo), { segue: r.segue, ...tag }); continue; }
        // nome da solo su una riga: la battuta è nelle righe sotto
        nuovaBattuta(pk, r.azione || '', { ...tag, aCapo: true }); continue;
      }
      // non è un personaggio: la riga torna testo normale
    }
    if (r.k === 'titoloDubbio' || (r.k === 'solo' && !conta.has(chiave(r.lab)))) {
      const v = chiedi({ id: 'titolo:' + i, tipo: 'titolo', gruppo: 'titolo', titolo: `«${corto(r.t, 50)}» è un titolo?`, contesto: contesto(i),
        opzioni: [{ v: 'quadro', testo: '## Titolo di un quadro (o scena)' }, { v: 'atto', testo: '# Titolo di un atto' }, { v: 'did', testo: '[ ] Indicazione di scena' }, ...(ultimo?.tipo === 'battuta' ? [{ v: 'seguito', testo: `💬 Fa parte della battuta di ${nomeEtichetta(ultimo.pk) || ultimo.pk}` }] : [])] });
      if (v === undefined) { aggiungi({ tipo: 'sospeso', testo: r.t }); continue; }
      if (v === 'quadro') aggiungi({ tipo: 'quadro', titolo: r.t, presenti: [] });
      else if (v === 'atto') aggiungi({ tipo: 'atto', titolo: r.t });
      else if (v === 'did') aggiungi({ tipo: 'didascalia', testo: r.t });
      else if (ultimo?.tipo === 'battuta') ultimo.testo += (ultimo.testo ? '\n' : '') + r.t;
      continue;
    }
    // testo normale
    const t = r.k === 'testo' ? r.testo : r.t;
    if (ultimo?.tipo === 'battuta') {
      if (ultimo.aCapo && !ultimo.testo.replace(/^\(.*?\)\s*/, '')) { ultimo.testo = (ultimo.testo ? ultimo.testo + ' ' : '') + t; continue; } // prima riga sotto il nome
      if (!r.rient && sembraAzione(t)) { // sembra un'indicazione di scena senza parentesi
        const v = chiedi({ id: 'azione:' + i, tipo: 'azione', gruppo: 'azione', titolo: 'Questa riga è un pezzo di battuta o un\'indicazione di scena?', contesto: contesto(i),
          opzioni: [{ v: 'seguito', testo: `💬 Battuta: la dice ${nomeEtichetta(ultimo.pk) || ultimo.pk}` }, { v: 'did', testo: '[ ] Indicazione di scena' }] });
        if (v === undefined) { aggiungi({ tipo: 'sospeso', testo: t }); continue; }
        if (v === 'did') { aggiungi({ tipo: 'didascalia', testo: t }); continue; }
      }
      ultimo.testo += '\n' + t; continue; // regola del formato: riga senza segni dopo una battuta = seguito
    }
    if (ultimo?.tipo === 'sospeso') { ultimo.testo += '\n' + t; continue; }
    // riga orfana (dopo un titolo, una descrizione o un'indicazione): chi la dice?
    const dopo = ultimo?.tipo || 'inizio';
    const opz = [];
    if (ultimoPers) opz.push({ v: 'riprende', testo: `💬 ${nomeEtichetta(ultimoPers) || ultimoPers} riprende a parlare` });
    opz.push({ v: 'did', testo: '[ ] Indicazione di scena' });
    if (dopo === 'quadro' || dopo === 'atto' || dopo === 'descrizione') opz.push({ v: 'descr', testo: '> Descrizione dell\'ambiente' });
    for (const pk of [...new Set(persDi.values())].filter((x) => x && x !== ultimoPers)) opz.push({ v: 'di:' + pk, testo: `🎭 La dice ${nomeEtichetta(pk) || pk}`, piccola: true });
    const v = chiedi({ id: 'orfana:' + i, tipo: 'orfana', gruppo: 'orfana-' + dopo, titolo: `Di chi è questa riga? Viene dopo ${({ didascalia: 'un\'indicazione di scena', descrizione: 'la descrizione dell\'ambiente', quadro: 'il titolo di un quadro', atto: 'il titolo di un atto', inizio: 'l\'inizio del copione' })[dopo] || 'un altro blocco'} e non ha il nome di chi parla.`,
      contesto: contesto(i), opzioni: opz, suggerita: dopo === 'didascalia' && ultimoPers ? 'riprende' : dopo === 'quadro' || dopo === 'atto' ? 'descr' : undefined });
    if (v === undefined) { aggiungi({ tipo: 'sospeso', testo: t }); continue; }
    if (v === 'riprende' && ultimoPers) nuovaBattuta(ultimoPers, t, { segue: true });
    else if (v.startsWith('di:')) nuovaBattuta(v.slice(3), t);
    else if (v === 'descr') { if (ultimo?.tipo === 'descrizione') ultimo.testo += '\n' + t; else aggiungi({ tipo: 'descrizione', testo: t }); }
    else aggiungi({ tipo: 'didascalia', testo: t });
  }

  // --- 5. personaggi definitivi: prima quelli dell'elenco, poi gli altri nell'ordine in cui parlano
  const personaggi = []; const perChiave = new Map();
  const assicura = (k, c) => {
    if (perChiave.has(k)) return perChiave.get(k);
    const forme = conta.get(k);
    const sigla = siglaDa(c?.sigla || (forme ? nomeEtichetta(k).replace(ARTICOLI, '') : c?.nome || k));
    let s = sigla; while (personaggi.some((p) => p.sigla === s)) s += ' 2';
    const p = { k, sigla: s, nome: c?.nome?.replace(/\s*\(.*?\)\s*/g, ' ').trim() || (forme ? nomeEtichetta(k) : '') || s, interprete: c?.interprete || '', battute: 0 };
    personaggi.push(p); perChiave.set(k, p); return p;
  };
  const chiaveDiCast = (c) => chiave(c.sigla || c.nome);
  for (const c of cast) {
    // se nel testo il personaggio compare con una sigla diversa dall'elenco, usa la sigla del testo
    const tutte = [...new Set(persDi.values())].filter((k) => k && castDi(k) === c);
    const usata = tutte.find((k) => inElenco0(k) === c) || tutte[0];
    const p = assicura(usata || chiaveDiCast(c), usata && conta.get(usata) ? { ...c, sigla: c.sigla || nomeEtichetta(usata).replace(ARTICOLI, '') } : c);
    for (const k of [...new Set(persDi.values())]) if (k && castDi(k) === c) perChiave.set(k, p);
  }
  for (const c of cast) for (const k of c.aliasSep || []) if (conta.has(k)) assicura(k, { sigla: nomeEtichetta(k).replace(ARTICOLI, ''), nome: `${nomeEtichetta(k)} (${c.nome.replace(/\s*\(.*?\)\s*/g, ' ').trim().toLowerCase()})`, interprete: c.interprete });
  for (const b of blocchi) if (b.tipo === 'battuta') { const p = perChiave.get(b.pk) || assicura(b.pk, null); p.battute++; b.p = p; }

  // chi c'è in scena: quelli scritti nel copione + chi parla (lo calcola anche l'app)
  const persDaNome = (nm) => { const k = chiave(nm); return perChiave.get(persDi.get(k) ?? k) || personaggi.find((p) => chiave(p.nome) === k || chiave(p.sigla) === k) || null; };
  for (const q of blocchi.filter((b) => b.tipo === 'quadro')) q.presentiP = [...new Set((q.presentiNomi || []).map(persDaNome).filter(Boolean))];

  // --- 6. il copione nel formato GPverse
  const gpc = [];
  if (meta.titolo) gpc.push(`%% titolo: ${meta.titolo}`);
  if (meta.autore) gpc.push(`%% autore: ${meta.autore}`);
  if (meta.adattamento) gpc.push(`%% adattamento: ${meta.adattamento}`);
  gpc.push('');
  for (const p of personaggi) gpc.push(`= ${p.sigla} | ${p.nome} | ${p.interprete}`);
  gpc.push('');
  const pulito = (s) => String(s || '').replace(/\s+/g, ' ').trim();
  for (const b of blocchi) {
    const x = b.tagliato ? '~~ ' : '';
    if (b.tipo === 'atto') gpc.push('', `${x}# ${pulito(b.titolo)}`);
    else if (b.tipo === 'quadro') { gpc.push('', `${x}## ${pulito(b.titolo)}`); if (b.presentiP?.length) gpc.push('@ ' + b.presentiP.map((p) => p.sigla).join(', ')); }
    else if (b.tipo === 'descrizione') gpc.push(...b.testo.split('\n').map((t) => `${x}> ${pulito(t)}`));
    else if (b.tipo === 'didascalia') gpc.push(`${x}[${pulito(b.testo).replace(/[\[\]]/g, '')}]`);
    else if (b.tipo === 'battuta') {
      const [prima, ...resto] = b.testo.split('\n').map((t) => t.trim()).filter((t, j) => t || j === 0);
      gpc.push(`${x}${b.p.sigla}${b.segue ? '+' : ''}: ${prima || ''}`, ...resto.map((t) => '    ' + t.replace(/^(#|>|@|\[|\/\/|%%|=)/, ' $1')));
    } else if (b.tipo === 'sospeso') continue;
    for (const n of b.note || []) gpc.push(`// ${n}`);
  }

  const n = (t) => blocchi.filter((b) => b.tipo === t).length;
  return {
    domande, meta, personaggi: personaggi.map(({ k, ...p }) => p),
    gpc: gpc.join('\n').replace(/\n{3,}/g, '\n\n').trim() + '\n',
    riepilogo: { atti: n('atto'), quadri: n('quadro'), battute: n('battuta'), indicazioni: n('didascalia'), descrizioni: n('descrizione'), tagli: blocchi.filter((b) => b.tagliato).length,
      intestazioneScartata: R.filter((r) => r.intestazione).map((r) => r.t), righe: R.filter((r) => r.k !== 'vuota').length },
  };
}

// già nel formato GPverse? (allora non serve l'analisi)
export const eGpc = (testo) => /^%%\s*titolo\s*:/im.test(testo) || (/^##?\s+\S/m.test(testo) && /^[A-ZÀ-Ý][A-ZÀ-Ý0-9 '.\-]{0,38}:\s/m.test(testo) && /^(\[|>|@|=)/m.test(testo));
