"use client";

// 🧰 I MODELLI PRONTI DEL MENÙ REPORT — i 6 Excel aziendali analizzati il
// 19/08/2026, tradotti in report già configurati: un click nel menù Report
// li crea per l'utente corrente, che poi li ritocca come vuole.
// (Le fonti gated — costi, rendiconto — compaiono solo a chi vede i soldi.)
import type { Report } from "@/lib/report-store";

export type ModelloReport = Omit<
  Report,
  "id" | "createdAt" | "condivisoCon" | "proprietario"
> & { descrizione: string };

export const MODELLI_REPORT: ModelloReport[] = [
  {
    nome: "Avanzamento aziende del mese",
    descrizione:
      "La dashboard della Check-list: progetti e giri con step fatti/totali, avanzamento e ore.",
    tipologia: "Avanzamento progetti",
    fonte: "progetti",
    filtri: [],
    colonne: [
      "cliente",
      "titolo",
      "mese",
      "stato",
      "avanzamento",
      "stepFatti",
      "stepTotali",
      "tempoFatto",
    ],
    forme: ["tabella"],
  },
  {
    nome: "Ore per operatore",
    descrizione:
      "Il foglio «Ore ragazzi»: quanto tempo ha lavorato ciascuno, dagli step spuntati.",
    tipologia: "Avanzamento progetti",
    fonte: "step_fatti",
    filtri: [],
    raggruppa: "operatore",
    metrica: "somma",
    campoSomma: "minuti",
    colonne: [],
    forme: ["grafico", "tabella"],
  },
  {
    nome: "KPI campagne",
    descrizione:
      "L'Analisi Campagne: spesa, CTR, CPL, ROAS e semaforo per ogni campagna.",
    tipologia: "Marketing",
    fonte: "campagne",
    filtri: [],
    colonne: [
      "cliente",
      "piattaforma",
      "mese",
      "spesa",
      "ctr",
      "cpl",
      "roas",
      "semaforo",
    ],
    forme: ["tabella"],
  },
  {
    nome: "Stato PED del mese",
    descrizione:
      "Il PED Recap: tutti i piani mensili con stato, obiettivo e giri di modifiche.",
    tipologia: "Marketing",
    fonte: "piani",
    filtri: [],
    colonne: [
      "cliente",
      "servizio",
      "mese",
      "stato",
      "obiettivo",
      "righe",
      "giriModifiche",
    ],
    forme: ["tabella", "lista"],
  },
  // I REPORT SUI PIANI EDITORIALI (24/08/2026, richiesta dell'utente):
  // «un report di un cliente o più, per vedere i loro piani». Il filtro
  // Azienda parte vuoto (= tutti): ci si scrive il cliente, o più d'uno
  // separati da virgola.
  {
    nome: "Piani editoriali per cliente",
    descrizione:
      "Tutti i piani di un cliente, mese per mese, con stato e giri di modifiche. Scrivi il cliente nel filtro (o più clienti separati da virgola).",
    tipologia: "Marketing",
    fonte: "piani",
    filtri: [{ campo: "cliente", operatore: "contiene", valore: "" }],
    colonne: [
      "cliente",
      "servizio",
      "mese",
      "stato",
      "righe",
      "giriModifiche",
      "approvatoIl",
    ],
    forme: ["tabella", "lista"],
  },
  {
    nome: "Contenuti dei piani editoriali",
    descrizione:
      "Il dettaglio riga per riga: giorno, contenuto, canali, stato e ok del cliente. Scrivi il cliente nel filtro (o più clienti separati da virgola).",
    tipologia: "Marketing",
    fonte: "piano_righe",
    filtri: [{ campo: "cliente", operatore: "contiene", valore: "" }],
    colonne: [
      "cliente",
      "mese",
      "giorno",
      "argomento",
      "contenuto",
      "anteprima",
      "linkMedia",
      "tipologia",
      "canali",
      "stato",
      "okCliente",
    ],
    forme: ["tabella"],
  },
  // 25/08/2026, richiesta dell'utente: il piano approvato «sparisce» col
  // giro — qui si RITROVA. Solo gli approvati (l'ok vero e quello per
  // scadenza), con «Apri il piano» che rientra nella scheda completa,
  // anteprime dei contenuti comprese.
  {
    nome: "Piani approvati (archivio)",
    descrizione:
      "Tutti i piani già approvati dai clienti, che dal giro sono spariti: filtra per azienda, mese o servizio e con «Apri il piano» rientri nel piano completo, anteprime comprese.",
    tipologia: "Marketing",
    fonte: "piani",
    filtri: [{ campo: "stato", operatore: "contiene", valore: "Approvato" }],
    colonne: [
      "cliente",
      "servizio",
      "mese",
      "approvatoIl",
      "firma",
      "righe",
      "giriModifiche",
      "apri",
    ],
    forme: ["tabella"],
  },
  {
    nome: "Piani approvati per azienda",
    descrizione:
      "Il conto dei piani approvati, azienda per azienda: quanta produzione approvata ha ricevuto ciascun cliente.",
    tipologia: "Marketing",
    fonte: "piani",
    filtri: [{ campo: "stato", operatore: "contiene", valore: "Approvato" }],
    raggruppa: "cliente",
    metrica: "conteggio",
    colonne: [],
    forme: ["grafico", "tabella"],
  },
  {
    nome: "Progetti newsletter delle aziende",
    descrizione:
      "Il servizio mail marketing venduto alle aziende (l'Email Marketing Recap): i giri del mese col loro stato. Non c'entra con le newsletter di Scalaweb ai propri contatti.",
    tipologia: "Marketing",
    fonte: "progetti",
    filtri: [{ campo: "servizio", operatore: "contiene", valore: "MMK" }],
    colonne: ["cliente", "mese", "stato", "avanzamento", "stepFatti", "stepTotali"],
    forme: ["tabella"],
  },
  {
    nome: "Rendiconto per azienda",
    descrizione:
      "Il Rendiconto: ore × costo orario + costi esterni contro i ricavi — il profitto mese per mese.",
    tipologia: "Statistiche economiche",
    fonte: "rendiconto",
    filtri: [],
    colonne: [
      "azienda",
      "mese",
      "ore",
      "costoOre",
      "costiEsterni",
      "costiTotali",
      "ricavi",
      "profitto",
    ],
    forme: ["tabella"],
  },
  {
    nome: "Profitto per azienda (grafico)",
    descrizione:
      "Il «Totale progetti» del Rendiconto: chi rende e chi costa, in un colpo d'occhio.",
    tipologia: "Statistiche economiche",
    fonte: "rendiconto",
    filtri: [],
    raggruppa: "azienda",
    metrica: "somma",
    campoSomma: "profitto",
    colonne: [],
    forme: ["grafico"],
  },
  {
    nome: "Venduto per mese",
    descrizione:
      "Il Venduto 2026: le voci dei preventivi accettati, sommate mese per mese.",
    tipologia: "Statistiche economiche",
    fonte: "venduto",
    filtri: [],
    raggruppa: "mese",
    metrica: "somma",
    campoSomma: "valore",
    colonne: [],
    forme: ["grafico", "tabella"],
  },
  /**
   * UN MODELLO SOLO PER LE OPPORTUNITÀ (11/09/2026, scelta dell'utente).
   *
   * Non tre modelli — «per area», «vinte e perse del mese», «perché si
   * perde» — ma uno da cui si arriva a tutti e tre girando i filtri e il
   * raggruppamento, che è poi il modo in cui il motore è fatto. Parte dal
   * conto per AREA perché è la domanda che si fa più spesso; cambiando il
   * raggruppamento in «Stato» si vedono vinte e perse, e tenendo solo le
   * perse e raggruppando per «Motivo perdita» si scopre perché si perde.
   * La vista che serve si mette da parte con «Salva come nuovo» e da lì
   * si appunta in Dashboard.
   */
  {
    nome: "Opportunità dei venditori",
    descrizione:
      "IL QUADRO DEI VENDITORI: i contatti a freddo in movimento, gli stessi che stanno nella sezione «Vendite». Si apre contato per area; cambiando il raggruppamento si vede altro — Stato (vinte e perse), Fase (a che punto siamo), Motivo perdita (perché si perde). La vista che serve si tiene con «Salva come nuovo».",
    tipologia: "Vendite",
    fonte: "opportunita",
    filtri: [],
    raggruppa: "area",
    metrica: "conteggio",
    colonne: ["contatto", "azienda", "area", "stato", "fase", "motivo"],
    forme: ["grafico", "tabella"],
  },
];
