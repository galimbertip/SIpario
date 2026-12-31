# Sipario · GPverse — istruzioni per Claude Code

App teatrale di Paolo Galimberti: **copione di regia + 🎧 Prova a voci + 🗺 Pianta del palco**, multi-utente e multi-copione.
Ha preso il posto di AiutoRegistApp, Palcoscenico e Stage Planner. Si usa da telefono e PC (Linux Mint a casa, Windows 11 in viaggio).
Rispondi a Paolo **in italiano**, con frasi semplici e senza gergo tecnico superfluo.

## Regole fisse di Paolo (valgono per ogni modifica)
- **Tema GPverse** (palette in `css/app.css`, la stessa di GPverse Engine/Atelier).
- **Firma doppia**: in chiaro e codificata in `js/firma.js` (FIRMA_C = XOR con la chiave K, base64). All'avvio l'app verifica che coincidano. Non toglierla e non cambiarne il testo senza ricalcolare FIRMA_C.
- **Versione V.major.minor.patch**. A ogni rilascio aggiorna **tutti e tre**: `VERSIONE` e `STORIA` in `js/versione.js` (l'app mostra le novità all'avvio dopo un aggiornamento), `CHANGELOG.md` e `"version"` in `package.json`. Le novità vanno scritte per Paolo, non per sviluppatori.
- **Leggera**: niente framework né librerie pesanti, solo JS a moduli. Prova e Pianta si caricano solo quando si aprono (`modulo()` in `js/app.js`).
- App nuove: chiedi sempre in quale categoria del **GPverse Nexus** (repo `galimbertip/nexus`) vanno. Sipario sta in **Teatro**.
- Tutte le app GPverse stanno su `galimbertip.github.io` e **condividono cache e localStorage**: un service worker cancella solo le cache che iniziano con il proprio prefisso (`sipario`), e le chiavi di localStorage hanno il prefisso `sip.`.

## Com'è fatta
| file | cosa |
|---|---|
| `index.html`, `css/app.css`, `sw.js` | guscio dell'app, stile, offline (cache `sipario`; i file nuovi vanno aggiunti alla lista in `sw.js` e in `aggiornaOra()` di `app.js`) |
| `js/app.js` | avvio, stato `A`, sezioni per ruolo, copione, appunti, ruoli, note, sincronizzazione |
| `js/viste.js` | accesso, diario, altro, pannello 🔑 Accessi, import/export |
| `js/analisi.js` | 🪄 analisi di un copione in qualunque impaginazione → formato `.gpc`. **Regola di Paolo: sui dubbi non decidere mai, crea una domanda** (`chiedi()`); solo ciò che è sicuro si fa da solo |
| `js/formattazione.js` | procedura guidata delle domande alla regia/admin, riepilogo e anteprima (caricata solo quando serve) |
| `js/copioni.js` | 📚 I miei copioni, 👥 compagnia del copione, preferenze sincronizzate |
| `js/prova.js` | 🎧 lettore a voci (speechSynthesis o ElevenLabs con chiave solo sul dispositivo) |
| `js/pianta.js`, `js/pianta-svg.js` | 🗺 editor della pianta e disegno SVG condiviso con copione e stampa |
| `js/model.js` | **modello dati e operazioni**: gli stessi nel browser e nel Worker. Permessi (`puo`), ruoli, sezioni, visibilità delle note |
| `js/store.js` | `StoreRemoto` (server) e `StoreLocale` (modalità locale), coda offline, `LS` |
| `js/config.js` | indirizzo del server della compagnia (`https://sipario.galimberti-p.workers.dev`), scritto nell'app così nessun dispositivo lo perde |
| `worker/src/index.js` | il "portinaio": Cloudflare Worker (KV per account/sessioni/preferenze, repo GitHub privato `Sipario-dati` per i copioni) |
| `worker/dist/sipario-worker.js` | bundle da incollare su Cloudflare: **rigeneralo** con `npm run build-worker` ogni volta che cambi `worker/src` o `js/model.js`/`js/versione.js` |

### Dati e ruoli
- Repo dati: `indice.json` (copioni, creatore, stato `attivo`/`attesa`, membri `{utente: {ruolo, pers}}`) + `copioni/<id>.json` (uno per copione, ogni salvataggio è un commit) + `assets/<id>/`.
- **Ruolo di compagnia** (`RUOLI_GLOBALI`): `admin` e `regia` sono istituzionali (vedono e gestiscono tutti i copioni, approvano i copioni nuovi); `membro` vede solo dove è invitato.
- **Ruolo nel copione** (`RUOLI_COPIONE`): regia, tecnico, attore, lettore. Chi crea un copione ne fa la regia. Un copione in `attesa` lo vedono solo il creatore e gli istituzionali. Vedi `ruoloNelCopione()`.
- **Note riservate** (`vis`: tutti / regia / privata, `chiId` = account di chi scrive): `filtraPer()` le toglie da tutto ciò che esce dal Worker, anche dalle versioni vecchie. Il loro testo non deve mai finire nel registro o nei messaggi di commit.
- Sezioni per ruolo: `SEZIONI_PER_RUOLO` in `js/model.js`.
- Accesso: nome utente + codice a 6 cifre approvato dall'admin. L'admin entra con la chiave segreta `ADMIN_CHIAVE`, un secret del Worker su Cloudflare (dash.cloudflare.com → Workers & Pages → sipario → Settings → Variables and Secrets).

## Lavorare
- **Test**: `npm test` (modello, formato, export, docx, worker con KV e GitHub finti, annulla, pianta, ruoli). Devono passare prima di ogni push.
- **Provare l'app in locale**: `python3 -m http.server 8765` nella cartella del repo, poi apri `http://localhost:8765/`. Per la modalità server: `npm run server-finto` (Worker finto su `http://localhost:8787`) e nella pagina `localStorage.setItem('sip.server', JSON.stringify('http://localhost:8787'))`. Per la modalità locale: `localStorage.setItem('sip.server', '""')`. L'admin del server finto entra con utente `paolo` e chiave `segreta`.
- Controlla le modifiche all'interfaccia anche a misura di telefono (circa 390 px di larghezza) e verifica che la firma risulti integra.
- Pubblicazione: GitHub Pages dal ramo `main` del repo `galimbertip/SIpario-` (l'app è su `https://galimbertip.github.io/SIpario-/`). Se cambi il Worker, ricorda a Paolo di incollare il nuovo `worker/dist/sipario-worker.js` su Cloudflare (INSTALLA.md → «Aggiornare il portinaio»).
- Documenti per Paolo: `README.md`, `INSTALLA.md` (guida passo passo), `FORMATO.md` (come scrivere un copione a mano).

## Contesto
- Primo uso reale: lo spettacolo **«Nozze di sangue»** (Lorca, regia Davide Puccetti); Paolo è attore e aiuto regista. Sul suo PC c'è il copione in modalità locale, che si porta sul server con «⬆ Porta qui».
- In attesa di risposta da Paolo: Davide va approvato come *Regia della compagnia* o come *Membro* con ruolo Regia solo in quel copione?
