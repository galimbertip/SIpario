// Sipario — versione e storia delle versioni (schema V.major.minor.patch)
// (c) GPverse — Paolo Galimberti
// A ogni rilascio aggiornare: VERSIONE, STORIA e CHANGELOG.md
// All'avvio l'app confronta VERSIONE con l'ultima vista sul dispositivo e mostra le novità.

export const VERSIONE = 'V.0.1.0';
export const NOME = 'Sipario';
export const MARCHIO = 'GPverse';

export const STORIA = [
  {
    versione: 'V.0.1.0', data: '2026-12-20', titolo: 'Prima versione: tutto il teatro in un\'app sola',
    novita: [
      'Sipario riunisce AiutoRegistApp, Palcoscenico e Stage Planner: un solo copione, sempre aggiornato, per regia, attori e tecnici',
      'Ognuno vede le sezioni del suo ruolo: la regia tutto, gli attori copione e Prova, i tecnici copione e Pianta',
      '🎧 Prova: il copione letto ad alta voce, con una voce per ogni personaggio. Sulle tue battute l\'app si ferma, le legge o tace. Scorre da sola e tiene lo schermo acceso',
      'Voci del telefono gratis, oppure ElevenLabs con la tua chiave (resta solo su questo dispositivo)',
      '🗺 Pianta: la planimetria di ogni quadro, con attori e oggetti di scena da trascinare. Si salva nel copione ed esce nel copione di regia e in PNG',
      'Copione di regia completo: modifiche in prova con anteprima, appunti al volo e dettati, note, diario e versioni, produzione, titoli di coda e locandina',
      'Accessi con nome utente e codice a 6 cifre; ruoli admin, regia, tecnico, attore, sola lettura',
      'Funziona anche senza rete e si può annullare l\'ultima modifica',
    ],
  },
];
