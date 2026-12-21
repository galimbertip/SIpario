// Sipario — versione e storia delle versioni (schema V.major.minor.patch)
// (c) GPverse — Paolo Galimberti
// A ogni rilascio aggiornare: VERSIONE, STORIA e CHANGELOG.md
// All'avvio l'app confronta VERSIONE con l'ultima vista sul dispositivo e mostra le novità.

export const VERSIONE = 'V.0.2.2';
export const NOME = 'Sipario';
export const MARCHIO = 'GPverse';

export const STORIA = [
  {
    versione: 'V.0.2.2', data: '2026-12-21', titolo: 'Torna da solo al server giusto',
    novita: [
      'Se un dispositivo era collegato a mano a un server vecchio, Sipario se ne accorge e torna al server della compagnia (basta rifare l\'accesso una volta)',
      'Altrimenti mostra a quale indirizzo è collegato, con il pulsante «Usa il server della compagnia»',
    ],
  },
  {
    versione: 'V.0.2.1', data: '2026-12-21', titolo: 'Il server non si perde più',
    novita: [
      'L\'indirizzo del server della compagnia è scritto dentro l\'app: ogni dispositivo è collegato da solo, senza link da mandare, e nessun aggiornamento lo può far perdere',
      'Sipario chiede al browser di tenere i suoi dati (accesso e copie offline) anche quando fa pulizia',
      '«Forza aggiornamento» ora svuota solo la cache di Sipario, non quelle delle altre app GPverse',
      'Chi usava la modalità locale ci resta; per collegarsi al server: Altro → Collega al server',
    ],
  },
  {
    versione: 'V.0.2.0', data: '2026-12-21', titolo: 'Ognuno il suo account, tanti copioni',
    novita: [
      '📚 I miei copioni: ognuno entra con il suo account e trova i copioni in cui è invitato, con il suo ruolo in ognuno (puoi essere attore in uno e regia in un altro)',
      'Admin e Regia della compagnia vedono tutti i copioni; chi non lo è può creare un copione, che resta in attesa finché la regia non lo approva',
      '👥 Compagnia di questo copione (in Altro): la regia invita le persone, sceglie il loro ruolo e i loro personaggi',
      'Note riservate: quando scrivi una nota scegli chi la vede: 👥 tutti, 🎬 solo la regia, 🔒 solo tu. Le note che non puoi vedere non arrivano nemmeno sul tuo telefono',
      'Le impostazioni della Prova (voci, velocità, modalità) seguono il tuo account su ogni dispositivo; la chiave ElevenLabs resta solo dove l\'hai messa',
      'Tocca il titolo in alto per tornare all\'elenco dei copioni',
      'Serve aggiornare il portinaio (Cloudflare Worker): vedi INSTALLA.md',
    ],
  },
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
