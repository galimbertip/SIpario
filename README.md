# Sipario · GPverse

**Il teatro in un'app sola.** Un unico copione, sempre aggiornato, che la regia modifica in prova, gli attori ripassano a voce e i tecnici usano per la pianta del palco. Si usa da telefono e da PC.

Sipario riunisce e sostituisce tre app: **AiutoRegistApp** (copione di regia), **Palcoscenico** (lettore a voci) e **Stage Planner** (planimetrie).

Versione attuale: vedi `js/versione.js` (schema **V.major.minor.patch**), storia in `CHANGELOG.md`. All'avvio l'app mostra le novità della versione.

> GPverse — Sipario — ideata e firmata da Paolo Galimberti

## Account e copioni

Ognuno entra con **il suo account** (nome utente + codice approvato dall'admin) e trova **📚 I miei copioni**: quelli in cui è invitato, con il suo ruolo in ognuno. **Admin** e **Regia della compagnia** sono ruoli istituzionali: vedono tutti i copioni e approvano quelli creati dagli altri, che restano *in attesa* fino all'approvazione. Le note si scrivono scegliendo chi le vede: 👥 tutti, 🎬 solo regia, 🔒 solo io; quelle riservate non escono mai dal server verso chi non può vederle. Le impostazioni della Prova seguono l'account su ogni dispositivo.

## Ognuno vede il suo (in ogni copione)

| ruolo | sezioni |
|---|---|
| **Admin / Regia** | Copione · Appunti · Prova · Pianta · Ruoli · Diario · Altro |
| **Attore** | Copione · Prova · Appunti (le sue proposte) · Ruoli · Altro |
| **Tecnico** | Copione · Appunti · Pianta · Altro |
| **Sola lettura** | Copione · Altro |

L'admin può controllare cosa vedono gli altri da **Altro → Vedi l'app come…** (cambia solo le sezioni, non i permessi).

## Cosa fa

| | |
|---|---|
| 📜 **Copione** | ogni battuta è una scheda (ruolo, testo, azioni tra parentesi). Modifica, dividi, unisci, sposta, cambia personaggio, taglia e ripristina, **senza mai rifare l'impaginazione**. Sotto ogni quadro, la sua pianta in piccolo |
| ✎ **Appunti al volo** | in prova premi **✎ Appunto** (o 🎙 per dettare): l'appunto si aggancia alla battuta e segna chi l'ha detto. Chi non è della regia manda **proposte di modifica** |
| 🎧 **Prova** | il copione letto ad alta voce, **una voce per personaggio**. Sulle tue battute: pausa per dirle, aspetta il tocco, le legge o le salta. Nascondi le tue battute per memorizzarle, solo i quadri in cui ci sei, velocità, schermo sempre acceso. Voci del dispositivo (gratis) o **ElevenLabs** con la tua chiave, che resta sul dispositivo |
| 🗺 **Pianta** | la planimetria di ogni quadro: attori (presi dal copione), oggetti di scena, tavoli, pedane, fondali, quinte, scritte e **percorsi dei movimenti**. Si trascina col dito, si riparte dalla pianta del quadro prima, misure del palco in metri, export PNG; esce nel PDF di regia |
| 🎭 **Ruoli** | rinomina, accorpa, dividi, interpreti, statistiche; "chi c'è in scena" calcolato per ogni quadro |
| 📝 **Note** | regia, movimenti, luci, audio, oggetti di scena, note degli attori, agganciate alla battuta |
| 📔 **Diario** | prove, modifiche, note e **versioni con un nome**. Da una versione si confronta e si **ripristina un solo quadro o una sola battuta** |
| 🎟 **Produzione** | titolo, troupe, **titoli di coda** (anche a scorrimento), **locandina** con testi trascinabili, export PNG |
| 🪄 **Formattazione automatica** | importa un copione in qualunque impaginazione (Word, testo, testo incollato) e lo riscrive nel formato di Sipario; sui punti dubbi **chiede alla regia** invece di decidere |
| ⬇ **Uscite** | Word (attori / regia), PDF (regia con le piante), Gobbo Digitale (.txt / .json), formato GPverse `.gpc`, backup |
| 🔑 **Accessi** | nome utente + codice a 6 cifre che l'admin approva; ruoli *admin, regia, tecnico, attore, sola lettura* |
| 📴 **Offline** | senza rete le modifiche restano in coda e partono al ritorno; ↶ annulla l'ultima modifica |

Il formato dei campi e il modo di scrivere un copione a mano sono descritti in **[FORMATO.md](FORMATO.md)**.

## Come è fatta

```
 telefono / PC ──► GitHub Pages (questa app, statica)
                         │  https
                         ▼
             Cloudflare Worker "portinaio"  (worker/)
             · accessi, codici, ruoli  → Workers KV
             · applica le modifiche con lo stesso modello dell'app (js/model.js)
                         │  token GitHub (segreto)
                         ▼
             repo PRIVATO  Sipario-dati
             · copione.json   (ogni salvataggio = un commit → storico completo)
             · assets/        (locandina, immagini)
```

Il testo del copione **non** sta in questo repo (pubblico): sta nel repo dati privato.

Senza server l'app funziona in **modalità locale** (dati nel browser, istantanee in IndexedDB): utile per provarla o per lavorare da soli.

## Installazione (una volta sola)

> **Senza riga di comando**: segui **[INSTALLA.md](INSTALLA.md)** (tutto dal browser, 15–20 minuti). Qui sotto la versione con Node.js.

### 1. L'app su GitHub Pages
Repo `SIpario-` → **Settings → Pages** → *Deploy from a branch* → `main` / `(root)`.
L'app sarà su `https://galimbertip.github.io/SIpario-/`.

### 2. Il repo dati privato
Crea un repo **privato** `galimbertip/Sipario-dati` (vuoto va benissimo).

Poi un **token** GitHub: *Settings → Developer settings → Fine-grained tokens → Generate*:
- Repository access: *Only select repositories* → `Sipario-dati`
- Permissions → Repository → **Contents: Read and write**

### 3. Il Worker su Cloudflare (gratis)
Serve un account Cloudflare e Node.js sul PC.
```bash
cd worker
npx wrangler login
npx wrangler kv namespace create KV        # copia l'id in wrangler.toml (INCOLLA_QUI_ID_KV)
npx wrangler secret put GITHUB_TOKEN       # incolla il token del punto 2
npx wrangler secret put ADMIN_CHIAVE       # una frase segreta tua, per entrare come admin
npx wrangler deploy                        # ti dà l'indirizzo https://sipario.<tuo>.workers.dev
```
In `wrangler.toml` controlla `ADMIN_UTENTE` (il tuo nome utente) e `ORIGINI` (l'indirizzo di GitHub Pages).

### 4. Primo accesso
1. Apri l'app → **Altro → Dove sono i dati** → incolla l'indirizzo del Worker → *Collega al server*.
2. Scrivi nome e nome utente (quello di `ADMIN_UTENTE`), spunta *sono l'admin* e inserisci la chiave segreta.
3. **Altro → Importa** il copione (file `.json` di Sipario o `.gpc`).

### 5. Far entrare gli altri
Ognuno apre l'app, scrive nome e nome utente e riceve un **codice a 6 cifre**. Te lo dice, tu vai in **Altro → Accessi**, inserisci il codice, scegli il ruolo → è dentro. Da lì puoi cambiare ruolo, assegnare i personaggi (che gli vengono evidenziati) o revocare l'accesso.

## Sviluppo

```bash
npm test                 # modello, formato .gpc, export Word/Gobbo, Worker (con KV e GitHub finti)
npm run server-finto     # Worker in locale su :8787 con KV e GitHub finti
python3 -m http.server   # l'app su :8000 → Altro → server http://localhost:8787
```
Nessuna dipendenza, nessun passaggio di build: moduli ES nel browser, come GPverse Engine.

| file | cosa c'è |
|---|---|
| `js/model.js` | modello dati e **operazioni** (le stesse nel browser e nel Worker), permessi e sezioni per ruolo |
| `js/analisi.js`, `js/formattazione.js` | 🪄 formattazione automatica: analisi del copione (pura, testata) e procedura guidata con le domande alla regia |
| `js/copioni.js` | 📚 I miei copioni, 👥 compagnia di un copione, preferenze dell'account |
| `js/prova.js` | 🎧 Prova: lettura a voci (caricata solo quando apri la sezione) |
| `js/pianta.js`, `js/pianta-svg.js` | 🗺 Pianta: editor (caricato solo quando serve) e disegno SVG condiviso con copione e stampa |
| `js/formato.js` | formato GPverse Copione `.gpc` (lettura/scrittura) |
| `js/export.js` | Word (.docx senza librerie), Gobbo, titoli di coda |
| `js/store.js` | server (Worker) o modalità locale |
| `js/app.js`, `js/viste.js`, `js/ui.js` | interfaccia |
| `js/versione.js`, `js/firma.js` | versione, novità, firma GPverse (in chiaro e codificata) |
| `worker/` | il portinaio Cloudflare |

A ogni rilascio: aggiornare `VERSIONE` e `STORIA` in `js/versione.js` e `CHANGELOG.md`. Chi ha l'app aperta riceve l'avviso di aggiornamento e, al riavvio, la finestra con le novità.

---
GPverse — Paolo Galimberti
