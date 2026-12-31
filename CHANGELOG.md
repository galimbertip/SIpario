# Changelog — Sipario (GPverse)

Schema versioni: **V.major.minor.patch**. Le stesse note sono in `js/versione.js` e l'app le mostra all'avvio dopo un aggiornamento.

## V.0.3.1 — 2026-12-31 — Togliere un copione sbagliato
- «I miei copioni»: pulsanti ✏️ Rinomina (chi gestisce il copione) e 🗑 Togli dall'elenco su ogni copione, con conferma; se era il copione aperto, si chiude.
- Nuova regola `eliminaCopione()` in `js/model.js`: istituzionali sempre, creatore solo finché il copione è `attesa`. Il Worker la usa (`POST /api/copioni/modifica` con `elimina`) e manda `eliminabile` nell'elenco. Il file resta nel repo dati.
- Test nel worker per creatore/copione approvato.

## V.0.3.0 — 2026-12-31 — 🪄 Formattazione automatica dei copioni
- Nuovo `js/analisi.js` (puro, testato in Node): da righe di testo o paragrafi di Word a copione nel formato GPverse (`.gpc`), poi `leggiGpc`. Riconosce marcatori GPverse, titoli di Word (il livello di atti e quadri si deduce dalle parole «ATTO…»/«QUADRO…/SCENA…»; il primo titolo è il titolo del copione), «Personaggi (ed interpreti)» con «NOME - interprete», alias «(come …)» e «(coro)», «Adattamento e regia: …», «di Autore», battute «RUOLO:» / «RUOLO.» / «RUOLO —» / RUOLO in grassetto (+ tab o due punti) / nome da solo sulla riga / «Ruolo:», azioni tra parentesi anche dopo il nome, paragrafi in corsivo o tra parentesi = indicazioni, prima indicazione dopo un titolo = descrizione, barrato = taglio, «(Chi c'è in scena: …)».
- I dubbi diventano **domande** (`domande[]`), mai decisioni: etichetta che compare una volta, stesso personaggio scritto in modi diversi o con un refuso (solo se uno dei due è raro), personaggio che parla ma non è nell'elenco, alias dell'elenco (stesso personaggio o due con lo stesso interprete), riga senza nome dopo un'indicazione o un titolo, riga che sembra un'indicazione dentro una battuta, titolo dubbio, SCENE e QUADRI insieme. Finché c'è una domanda aperta le righe dubbie restano fuori e l'import non parte. Risposte per id o per gruppo (`gruppo:…`).
- Nuovo `js/formattazione.js` (caricato solo quando serve): procedura guidata per la regia/admin con contesto, risposta probabile evidenziata ma non scelta, «stessa risposta per tutti i casi uguali», Indietro, Interrompi/Riprendi; riepilogo modificabile (titolo, autore, adattamento, nomi e interpreti), anteprima e download del `.gpc`.
- Import: il Word esportato da Sipario (stile «Battuta») e i testi già in formato GPverse passano diretti; tutto il resto passa dalla formattazione. Nuovo «📋 Incolla il testo».
- Verificato sul copione reale di *Nozze di sangue* (Google Docs → Word): 959 battute identiche al vecchio import, 19 dubbi, 5 risposte con «tutti i casi uguali».
- Test: `test/analisi.test.mjs` con copioni in impaginazioni diverse (`test/copioni/`) e un Word costruito nel test.

## V.0.2.2 — 2026-12-21 — Torna da solo al server giusto
- Se `/api/copioni` risponde 404 e il dispositivo usa un indirizzo salvato a mano diverso da `config.js`, l'app prova il server della compagnia: se è multi-copione toglie l'indirizzo salvato e la vecchia sessione e ricarica. Altrimenti mostra l'indirizzo in uso e il pulsante «Usa il server della compagnia».

## V.0.2.1 — 2026-12-21 — Il server non si perde più
- Nuovo `js/config.js` con l'indirizzo del Worker della compagnia (`https://sipario.galimberti-p.workers.dev`): l'app si collega da sola su ogni dispositivo. `LS 'server'` resta solo per un indirizzo diverso; `""` = modalità locale scelta apposta. Chi aveva un copione locale e nessun server resta in locale.
- `navigator.storage.persist()` all'avvio, per non far cancellare accesso e copie offline dal browser.
- `aggiornaOra()` cancella solo le cache `sipario*`: le app GPverse condividono l'origine `galimbertip.github.io` e prima si cancellavano a vicenda le copie offline.

## V.0.2.0 — 2026-12-21 — Ognuno il suo account, tanti copioni
- **Multi-copione**: nel repo dati `indice.json` (copioni, creatore, stato, membri con ruolo e personaggi) e `copioni/<id>.json` (uno per copione, con il suo storico). Immagini in `assets/<copione>/`. Variabile `PERCORSO` non più usata.
- **Ruoli su due livelli**: in compagnia (`RUOLI_GLOBALI`: admin, regia = istituzionali; membro) e nel copione (`RUOLI_COPIONE`: regia, tecnico, attore, lettore). `ruoloNelCopione()` in `js/model.js`: gli istituzionali vedono tutto; chi crea un copione ne fa la regia; un copione `attesa` lo vedono solo creatore e istituzionali.
- Worker: `GET /api/copioni`, `POST /api/copioni/nuovo|approva|membro|modifica`, `GET /api/persone`, `GET|POST /api/preferenze`; `/api/copione`, `/api/op`, `/api/versione`, `/api/storico`, `/api/asset` vogliono il copione (`c`). L'approvazione accessi assegna il ruolo di compagnia (ed eventualmente invita in un copione).
- **Note riservate** (`vis`: tutti / regia / privata, `chiId` = account di chi scrive): `filtraPer()` toglie dal copione inviato le note che non si possono vedere (anche dalle versioni vecchie); registro e messaggi di commit non riportano il testo delle note riservate; la regia non può modificare o eliminare una nota che non vede; un re-import non cancella le note riservate altrui.
- App: schermata **📚 I miei copioni** (apri, nuovo, porta qui il copione locale, ⏳ da approvare, 🔑 accessi per l'admin); **👥 Compagnia di questo copione** in Altro; scelta «Chi la vede» quando si scrive una nota e dopo; tocca il titolo in alto per tornare all'elenco. Cache, coda offline e impostazioni della Prova (personaggi e voci) sono per copione.
- Preferenze della Prova sincronizzate con l'account (tranne la chiave ElevenLabs).
- La regia di un copione (non solo l'admin) può importare e ripristinare tutto il copione.
- Test: `test/worker.test.mjs` riscritto (tre account, due copioni, note riservate), nuovo `test/ruoli.test.mjs`.

## V.0.1.0 — 2026-12-20 — Prima versione: tutto il teatro in un'app sola
- Nasce da AiutoRegistApp V.0.1.5 (copione di regia, appunti, diario, produzione, accessi, offline, annulla) e assorbe Palcoscenico e Stage Planner. Dati nuovi: repo privato `Sipario-dati`, Worker `sipario`.
- **Sezioni per ruolo** (`SEZIONI_PER_RUOLO` in `js/model.js`): regia/admin tutto, attore Copione+Prova+Appunti+Ruoli, tecnico Copione+Appunti+Pianta, sola lettura Copione. «Vedi l'app come…» per l'admin.
- **🎧 Prova** (`js/prova.js`): legge il copione strutturato (tagli esclusi), una voce per personaggio con tono diverso anche con una sola voce italiana; sulle mie battute pausa a tempo / attesa del tocco / lettura / salto; nascondi le mie battute; solo i miei quadri; indicazioni di scena lette dal narratore; velocità; wake lock; ElevenLabs facoltativo (`eleven_multilingual_v2`, chiave solo in localStorage, precarica le prossime 3 battute, ricade sulla voce del dispositivo in caso di errore).
- **🗺 Pianta** (`js/pianta.js`, `js/pianta-svg.js`): una pianta per quadro salvata nel copione (`doc.piante[quadroId]`), coordinate 0..1, misure del palco (`doc.palco`). Nuove operazioni `pianta.salva` e `palco.modifica` (regia, admin, tecnico); accorpare o eliminare un personaggio aggiorna le piante; eliminare un quadro toglie la sua pianta; annullabili con ↶.
- Miniatura della pianta sotto ogni quadro nel copione (cliccabile) e nel PDF di regia; export PNG della pianta.
- Prova e Pianta caricate solo quando si aprono (l'app resta leggera).
- Nuova icona (sipario sfaccettato GPverse), nuova firma in chiaro e codificata.
- Test: `test/pianta.test.mjs`.
