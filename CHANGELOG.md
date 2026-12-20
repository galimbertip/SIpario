# Changelog — Sipario (GPverse)

Schema versioni: **V.major.minor.patch**. Le stesse note sono in `js/versione.js` e l'app le mostra all'avvio dopo un aggiornamento.

## V.0.1.0 — 2026-12-20 — Prima versione: tutto il teatro in un'app sola
- Nasce da AiutoRegistApp V.0.1.5 (copione di regia, appunti, diario, produzione, accessi, offline, annulla) e assorbe Palcoscenico e Stage Planner. Dati nuovi: repo privato `Sipario-dati`, Worker `sipario`.
- **Sezioni per ruolo** (`SEZIONI_PER_RUOLO` in `js/model.js`): regia/admin tutto, attore Copione+Prova+Appunti+Ruoli, tecnico Copione+Appunti+Pianta, sola lettura Copione. «Vedi l'app come…» per l'admin.
- **🎧 Prova** (`js/prova.js`): legge il copione strutturato (tagli esclusi), una voce per personaggio con tono diverso anche con una sola voce italiana; sulle mie battute pausa a tempo / attesa del tocco / lettura / salto; nascondi le mie battute; solo i miei quadri; indicazioni di scena lette dal narratore; velocità; wake lock; ElevenLabs facoltativo (`eleven_multilingual_v2`, chiave solo in localStorage, precarica le prossime 3 battute, ricade sulla voce del dispositivo in caso di errore).
- **🗺 Pianta** (`js/pianta.js`, `js/pianta-svg.js`): una pianta per quadro salvata nel copione (`doc.piante[quadroId]`), coordinate 0..1, misure del palco (`doc.palco`). Nuove operazioni `pianta.salva` e `palco.modifica` (regia, admin, tecnico); accorpare o eliminare un personaggio aggiorna le piante; eliminare un quadro toglie la sua pianta; annullabili con ↶.
- Miniatura della pianta sotto ogni quadro nel copione (cliccabile) e nel PDF di regia; export PNG della pianta.
- Prova e Pianta caricate solo quando si aprono (l'app resta leggera).
- Nuova icona (sipario sfaccettato GPverse), nuova firma in chiaro e codificata.
- Test: `test/pianta.test.mjs`.
