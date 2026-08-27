"use client";

// Store LOCALE dell'anagrafica PRODOTTI/SERVIZI (gestibile, non più solo il
// catalogo statico). Al primo avvio si popola dal catalogo Excel (91 servizi).
// Ogni servizio ha:
//  - SOTTO-TASK template: i COMPITI che il CRM propone all'operativo quando
//    prende in carico la task nata dal preventivo accettato;
//  - CHECK-LIST DOPPIE (veloci, punti cardine): AVVIO — senza compilarla non
//    si procede col lavoro — e CHIUSURA — senza non si dà l'ok definitivo;
//  - TEMPO DI REALIZZO stimato con la formula del capo:
//        ore = (prezzo − 40%) ÷ 35   (35 €/h = costo del personale)
//    con possibilità di override manuale (solo Admin).
import { useSyncExternalStore } from "react";
import { salvaLocale, leggiLocale, rimuoviLocale } from "@/lib/storage-sicuro";
import catalogo from "@/data/catalogo.json";
import { areaDiServizio } from "@/lib/roles";
import { firma } from "@/lib/team-store";
import type { Capability } from "@/lib/roles";

export const COSTO_ORARIO = 35; // €/h costo del personale
export const MARGINE = 0.4; // 40% tolto dal prezzo prima del calcolo ore

/**
 * Una SEZIONE di lavoro del servizio: un gruppo di step. Le sezioni sono
 * quante se ne vuole e si spostano in ordine di priorità; la PRIMA è sempre
 * la check-list di AVVIO ed è bloccante: finché i suoi step non sono tutti
 * fatti, le altre sezioni restano chiuse.
 */
export type SezioneServizio = {
  id: string;
  nome: string;
  bloccante?: boolean; // vero solo sulla prima (avvio)
  step: string[];
};

export type Servizio = {
  id: string; // = codice
  codice: string;
  nome: string;
  categoria?: string;
  ricorrenza?: string;
  descrizione?: string;
  prezzoNetto?: number | null; // prezzo di VENDITA al cliente
  prezzoAcquisto?: number | null; // quanto costa a noi (fornitore/licenza)
  /** Le sezioni di lavoro (nuovo modello). Se manca si ricava dai campi sotto. */
  sezioni?: SezioneServizio[];
  sottoTask: string[]; // (vecchio) compiti proposti all'operativo
  checklistAvvio?: string[]; // (vecchio) punti cardine PRIMA di iniziare
  checklistChiusura?: string[]; // (vecchio) punti per l'ok definitivo
  tempoOverride?: number; // ore impostate a mano (vince sulla formula)
  custom?: boolean; // creato a mano (non dal catalogo)
  assegnatiA?: string[]; // persone/gruppi del CRM da tenere informati
  /**
   * CHI LAVORA questo servizio. Quando il preventivo viene accettato, il
   * progetto lo vedono i membri di questo GRUPPO; se è indicata anche una
   * specializzazione, solo chi ce l'ha.
   */
  gruppoId?: string;
  specializzazioni?: Capability[];
  /**
   * LAVORO CHE SI RIPETE OGNI MESE. Se acceso, il preventivo accettato non
   * genera un progetto solo ma un GIRO per ogni mese di durata del contratto
   * (social, campagne ADS, mail marketing, Google Business Profile…).
   * È un interruttore a sé: NON si deduce da categoria, nome o descrizione,
   * così domani ci si mette qualsiasi altro servizio senza toccare il codice.
   */
  ricorrenteMensile?: boolean;
  /**
   * LE TAPPE DEL PIANO, dentro il mese che precede quello di lavoro (regola
   * dell'azienda, 17/08/2026):
   * - dal 1° al giorno `giorniPreparazione` (15) gli operativi preparano il
   *   piano del mese successivo e lo mandano al cliente;
   * - il cliente ha altri `giorniOkCliente` (5) giorni per dare l'ok;
   * - i giorni che restano fino a fine mese servono alle modifiche, e poi il
   *   lavoro va ufficialmente in calendario.
   */
  giorniPreparazione?: number;
  giorniOkCliente?: number;
  /**
   * CAMPAGNA PUBBLICITARIA. Interruttore VERO sulla scheda — mai dedotto da
   * nome o descrizione, stessa regola delle figure: se acceso, i progetti e
   * i giri nati da questo servizio portano il riquadro «Dati campagna»
   * (obiettivo, periodo, budget, risultati) e finiscono nei report KPI.
   */
  campagna?: boolean;
  /** Piattaforma della campagna (Meta, Google, LinkedIn, TikTok…). */
  piattaforma?: string;
  // Chi ha creato il servizio a mano: firmato dallo store, serve ai report
  creatoDaId?: string;
  creatoDaNome?: string;
};

// ── CAMPAGNE PUBBLICITARIE ──────────────────────────────────────────────
export const PIATTAFORME_CAMPAGNA = [
  "Meta",
  "Google",
  "LinkedIn",
  "TikTok",
  "Altro",
] as const;

/** Questo servizio è una campagna? Solo l'interruttore, nessun indovinello. */
export function eCampagna(s: Servizio): boolean {
  return s.campagna === true;
}

// ── TIPO DI CONTRATTO ───────────────────────────────────────────────────
// Due soli casi: chi si paga a rate tutti i mesi e chi si paga una volta.
// Serve ad abbinare il contratto giusto al preventivo accettato.
export type TipoContratto = "rateale" | "una_tantum";
export const TIPO_CONTRATTO_LABELS: Record<TipoContratto, string> = {
  rateale: "Rateale/Mensile",
  una_tantum: "Una Tantum",
};

/**
 * Quale dei due modelli Word di contratto si allega. NON è un campo a sé:
 * si ricava dal PAGAMENTO del servizio (`ricorrenza`), perché in azienda un
 * lavoro una tantum non si fa mai pagare a rate (confermato dall'utente il
 * 17/08/2026). Quindi: qualsiasi canone ⇒ Rateale/Mensile, una tantum ⇒
 * Una Tantum. Prima c'era una tendina in anagrafica che diceva la stessa
 * cosa del Pagamento: è stata eliminata.
 */
export function tipoContrattoDi(s: Servizio): TipoContratto {
  const pagamento = (s.ricorrenza ?? "").trim().toLowerCase().replace(/\s+/g, "_");
  return pagamento && pagamento !== "una_tantum" ? "rateale" : "una_tantum";
}

// ── LAVORO RICORRENTE MENSILE ───────────────────────────────────────────
// Le tappe di fabbrica: primi 15 giorni del mese per preparare e mandare il
// piano, poi 5 giorni al cliente per l'ok, e il resto del mese per le
// eventuali modifiche prima di mandare il lavoro in calendario.
export const GIORNI_PREPARAZIONE_DEFAULT = 15;
export const GIORNI_OK_CLIENTE_DEFAULT = 5;

/** Questo servizio genera i giri mensili? Solo l'interruttore, nessun
 *  indovinello: se è spento, è spento. */
export function ricorrenteMensileDi(s: Servizio): boolean {
  return s.ricorrenteMensile === true;
}

/** Entro che giorno del mese il piano va preparato e mandato al cliente. */
export function giorniPreparazioneDi(s: Servizio): number {
  const n = s.giorniPreparazione;
  return n != null && n > 0 ? Math.round(n) : GIORNI_PREPARAZIONE_DEFAULT;
}

/** Quanti giorni ha il cliente per rispondere, dopo l'invio. */
export function giorniOkClienteDi(s: Servizio): number {
  const n = s.giorniOkCliente;
  return n != null && n > 0 ? Math.round(n) : GIORNI_OK_CLIENTE_DEFAULT;
}

export const nuovoIdSezione = () => crypto.randomUUID();

// ── Check-list di default per area (finché il capo non le personalizza) ──
// Veloci: ricordano all'operatore i punti cardine del servizio.
const CHECKLIST_DEFAULT: Record<
  string,
  { avvio: string[]; chiusura: string[] }
> = {
  grafica: {
    avvio: [
      "Brief e materiali del cliente ricevuti",
      "Formato, misure e obiettivo confermati",
      "Logo, colori e font del brand raccolti",
    ],
    chiusura: [
      "Controllo qualità e refusi fatto",
      "Approvazione del cliente ricevuta",
      "File finali consegnati nei formati giusti",
    ],
  },
  sviluppo: {
    avvio: [
      "Accessi ricevuti (hosting, dominio, pannelli)",
      "Brief, contenuti e struttura confermati",
      "Ambiente di lavoro pronto",
    ],
    chiusura: [
      "Test su desktop e mobile superati",
      "Backup fatto e messa online verificata",
      "Ok definitivo del cliente ricevuto",
    ],
  },
  marketing: {
    avvio: [
      "Obiettivo e target confermati",
      "Accessi a canali e strumenti ricevuti",
      "Piano condiviso col referente",
    ],
    chiusura: [
      "Pubblicazione/attivazione verificata",
      "Tracciamenti e monitoraggio attivi",
      "Esito comunicato al referente",
    ],
  },
};

// ── Template "di fabbrica" per FAMIGLIA di servizi (dal codice) ─────────
// Compiti proposti + check-list specifiche: valgono finché il capo non
// personalizza il singolo servizio dalla scheda in Prodotti/Servizi.
type TemplateFamiglia = {
  match: RegExp; // sul codice servizio
  sottoTask: string[];
  avvio: string[];
  chiusura: string[];
};

const TEMPLATE_FAMIGLIE: TemplateFamiglia[] = [
  {
    // Sito vetrina / sito custom / landing page
    match: /^SW(SIT|LANP)/,
    sottoTask: [
      "Creazione hosting e dominio",
      "Installazione e configurazione template",
      "Struttura pagine e menu",
      "Inserimento testi",
      "Inserimento immagini e loghi",
      "Ottimizzazione mobile e velocità",
      "Messa online e test finale",
    ],
    avvio: [
      "Accessi hosting/dominio ricevuti",
      "Testi, immagini e logo del cliente ricevuti",
      "Struttura del sito confermata col cliente",
    ],
    chiusura: [
      "Test su desktop e mobile superati",
      "Moduli di contatto provati (email in arrivo)",
      "Backup fatto e sito online",
      "Ok definitivo del cliente ricevuto",
    ],
  },
  {
    // E-commerce
    match: /^SWECO/,
    sottoTask: [
      "Creazione hosting e dominio",
      "Installazione piattaforma e-commerce",
      "Configurazione pagamenti e spedizioni",
      "Caricamento prodotti (schede, prezzi, foto)",
      "Impostazione IVA, resi e documenti legali",
      "Test ordine completo di prova",
      "Messa online",
    ],
    avvio: [
      "Accessi hosting/dominio ricevuti",
      "Listino prodotti con prezzi e foto ricevuto",
      "Metodi di pagamento e spedizione decisi col cliente",
    ],
    chiusura: [
      "Ordine di prova completato (pagamento ed email ok)",
      "Test su desktop e mobile superati",
      "Backup fatto e negozio online",
      "Ok definitivo del cliente ricevuto",
    ],
  },
  {
    // Hosting e dominio
    match: /^SWHDS/,
    sottoTask: [
      "Registrazione/trasferimento dominio",
      "Configurazione hosting e DNS",
      "Attivazione certificato SSL",
      "Configurazione caselle email",
      "Verifica finale raggiungibilità",
    ],
    avvio: [
      "Dati intestatario dominio ricevuti",
      "Accessi al vecchio provider ricevuti (se trasferimento)",
    ],
    chiusura: [
      "Sito/dominio raggiungibile con SSL attivo",
      "Email di prova inviata e ricevuta",
      "Credenziali consegnate al cliente",
    ],
  },
  {
    // Modifiche strutturali/testuali e gestione web
    match: /^SW(MSW|MTW|GW)/,
    sottoTask: [
      "Elenco modifiche richieste",
      "Backup del sito",
      "Esecuzione modifiche",
      "Verifica su desktop e mobile",
    ],
    avvio: [
      "Elenco modifiche confermato col cliente",
      "Accessi al sito ricevuti",
      "Backup fatto",
    ],
    chiusura: [
      "Modifiche verificate su desktop e mobile",
      "Nessun errore sulle altre pagine",
      "Ok del cliente ricevuto",
    ],
  },
  {
    // Assistenza tecnica / intervento a ore
    match: /^(SWASST|SWIAO)/,
    sottoTask: [
      "Diagnosi del problema",
      "Backup prima dell'intervento",
      "Intervento risolutivo",
      "Verifica e monitoraggio",
    ],
    avvio: [
      "Problema riprodotto e diagnosticato",
      "Accessi necessari ricevuti",
      "Backup fatto",
    ],
    chiusura: ["Problema risolto e verificato", "Cliente informato dell'esito"],
  },
  {
    // SEO / blog SEO
    match: /^SW(SEO|BSFA)/,
    sottoTask: [
      "Analisi keyword e concorrenza",
      "Ottimizzazione on-page (titoli, meta, contenuti)",
      "Ottimizzazione tecnica (velocità, indicizzazione)",
      "Link interni e struttura",
      "Report posizionamento",
    ],
    avvio: [
      "Accessi a sito e Search Console ricevuti",
      "Keyword obiettivo condivise col cliente",
    ],
    chiusura: [
      "Ottimizzazioni pubblicate",
      "Sito indicizzato senza errori in Search Console",
      "Report inviato al cliente",
    ],
  },
  {
    // Campagne pubblicitarie Google / LinkedIn / Meta
    match: /^SW(CGS|CPLS|CPMS)/,
    sottoTask: [
      "Definizione obiettivo e pubblico",
      "Struttura campagna e gruppi annunci",
      "Creazione annunci (testi e grafiche)",
      "Impostazione budget e tracciamenti",
      "Lancio campagna",
      "Monitoraggio e ottimizzazione prima settimana",
    ],
    avvio: [
      "Accesso all'account pubblicitario ricevuto",
      "Budget confermato col cliente",
      "Obiettivo e pubblico definiti",
    ],
    chiusura: [
      "Campagna attiva e spesa regolare",
      "Tracciamento conversioni verificato",
      "Report/esito comunicato al cliente",
    ],
  },
  {
    // Gestione social LinkedIn / Meta / community Telegram
    // NB: qui NON ci sono più "Piano editoriale del mese", "Approvazione del
    // cliente" e "Piano editoriale approvato dal cliente": erano doppioni
    // della sezione «Piano di <mese>», che ogni giro mensile porta già
    // davanti a tutto (preparare il piano + ok del cliente). Si spuntavano
    // due volte le stesse due cose.
    match: /^SW(GSL|GSM|CTD)/,
    sottoTask: [
      "Creazione contenuti (grafiche e testi)",
      "Programmazione post",
      "Interazione e risposta ai messaggi",
      "Report mensile",
    ],
    avvio: ["Accessi ai profili social ricevuti"],
    chiusura: [
      "Post del periodo pubblicati/programmati",
      "Messaggi e commenti gestiti",
      "Report inviato al cliente",
    ],
  },
  {
    // Google Business Profile
    match: /^SWGBP/,
    sottoTask: [
      "Verifica/rivendicazione della scheda",
      "Ottimizzazione informazioni e categorie",
      "Caricamento foto",
      "Pubblicazione post e offerte",
      "Gestione recensioni",
    ],
    avvio: [
      "Accesso o delega alla scheda ricevuti",
      "Dati attività confermati (orari, contatti, servizi)",
    ],
    chiusura: [
      "Scheda completa e verificata",
      "Recensioni gestite",
      "Cliente informato dell'esito",
    ],
  },
  {
    // Email marketing
    match: /^SWMMK/,
    sottoTask: [
      "Configurazione piattaforma e liste",
      "Template grafico email",
      "Redazione contenuti",
      "Invio di prova e verifica",
      "Invio/programmazione campagna",
      "Report aperture e click",
    ],
    // La lista a volte la prepariamo noi e la facciamo approvare, a volte
    // (più raramente) la manda il cliente: la voce copre i due casi. Non è
    // un doppione dell'ok sul piano del mese — qui si parla della partenza.
    avvio: [
      "Lista contatti pronta, nostra o del cliente, con consensi privacy",
      "Contenuti e offerta di partenza concordati col cliente",
    ],
    chiusura: [
      "Email di prova verificata (link e grafica ok)",
      "Campagna inviata/programmata",
      "Report inviato al cliente",
    ],
  },
  {
    // Strategia / pianificazione operazioni
    match: /^SWSEM/,
    sottoTask: [
      "Analisi situazione e obiettivi",
      "Ricerca e benchmark",
      "Stesura strategia/piano",
      "Presentazione al cliente",
      "Revisione e consegna definitiva",
    ],
    avvio: [
      "Obiettivi e budget condivisi col cliente",
      "Materiali e dati ricevuti",
    ],
    chiusura: ["Piano presentato al cliente", "Versione definitiva consegnata"],
  },
  {
    // Brand identity
    match: /^SWBID/,
    sottoTask: [
      "Ricerca e moodboard",
      "Proposte logo (2-3 varianti)",
      "Revisioni col cliente",
      "Palette colori e font",
      "Manuale del brand",
      "Consegna file in tutti i formati",
    ],
    avvio: [
      "Brief e valori del brand raccolti",
      "Riferimenti ed esempi graditi al cliente ricevuti",
    ],
    chiusura: [
      "Logo approvato dal cliente",
      "File consegnati (vettoriale, PNG, versioni b/n)",
      "Manuale del brand consegnato",
    ],
  },
  {
    // Grafica per stampa: biglietti, flyer, brochure, roll-up
    match: /^SW(MCBT|MCFL|MCBR|MCRU|SFAI)/,
    sottoTask: [
      "Bozza grafica",
      "Revisione col cliente",
      "Esecutivo di stampa (margini e abbondanze)",
      "Invio in stampa / consegna file",
    ],
    avvio: [
      "Testi, logo e contatti ricevuti",
      "Formato e quantità confermati",
      "Tipografia/metodo di stampa deciso",
    ],
    chiusura: [
      "Bozza approvata dal cliente",
      "Esecutivo verificato (refusi, margini, colori CMYK)",
      "File inviato in stampa o consegnato",
    ],
  },
  {
    // Servizio fotografico
    match: /^SWFOT/,
    sottoTask: [
      "Sopralluogo e organizzazione shooting",
      "Shooting fotografico",
      "Selezione scatti migliori",
      "Post-produzione",
      "Consegna gallery",
    ],
    avvio: [
      "Data e location confermate",
      "Lista soggetti/prodotti da fotografare ricevuta",
    ],
    chiusura: [
      "Selezione approvata dal cliente",
      "Foto ritoccate e consegnate in alta risoluzione",
    ],
  },
  {
    // Video
    match: /^SWVID/,
    sottoTask: [
      "Soggetto e scaletta del video",
      "Riprese",
      "Montaggio",
      "Revisione col cliente",
      "Color/audio e consegna finale",
    ],
    avvio: [
      "Scaletta approvata",
      "Data riprese confermata",
      "Materiali (loghi, musiche) ricevuti",
    ],
    chiusura: [
      "Montaggio approvato dal cliente",
      "Video consegnato nei formati richiesti",
    ],
  },
  {
    // Sviluppo app terze
    match: /^SWAPPT/,
    sottoTask: [
      "Raccolta requisiti e funzionalità",
      "Configurazione piattaforma/app",
      "Personalizzazione grafica",
      "Caricamento contenuti",
      "Test sui dispositivi",
      "Pubblicazione/consegna",
    ],
    avvio: [
      "Requisiti e funzionalità confermati",
      "Accessi e materiali ricevuti",
    ],
    chiusura: [
      "Test sui dispositivi superati",
      "App pubblicata/consegnata",
      "Ok del cliente ricevuto",
    ],
  },
];

function famigliaDi(s: Servizio): TemplateFamiglia | undefined {
  return TEMPLATE_FAMIGLIE.find((f) => f.match.test(s.codice));
}

// ── SEZIONI DI LAVORO ───────────────────────────────────────────────────
// Sono la struttura vera del servizio. I servizi vecchi (e i template di
// fabbrica) hanno ancora i tre campi separati: qui diventano tre sezioni,
// così l'utente le vede e le può cambiare come tutte le altre.
const vecchiSottoTask = (s: Servizio): string[] =>
  s.sottoTask.length > 0 ? s.sottoTask : (famigliaDi(s)?.sottoTask ?? []);
const vecchioAvvio = (s: Servizio): string[] =>
  s.checklistAvvio ??
  famigliaDi(s)?.avvio ??
  CHECKLIST_DEFAULT[areaDiServizio(s.nome)].avvio;
const vecchiaChiusura = (s: Servizio): string[] =>
  s.checklistChiusura ??
  famigliaDi(s)?.chiusura ??
  CHECKLIST_DEFAULT[areaDiServizio(s.nome)].chiusura;

/**
 * Le sezioni del servizio, sempre con la bloccante per prima.
 * Se il servizio non è ancora stato toccato, si ricavano dai tre gruppi
 * storici (avvio → lavorazione → chiusura).
 */
export function sezioniDi(s: Servizio): SezioneServizio[] {
  if (s.sezioni && s.sezioni.length > 0) {
    const bloccanti = s.sezioni.filter((x) => x.bloccante);
    const altre = s.sezioni.filter((x) => !x.bloccante);
    return [...bloccanti, ...altre];
  }
  return [
    {
      id: "avvio",
      nome: "Check-list di AVVIO",
      bloccante: true,
      step: vecchioAvvio(s),
    },
    { id: "lavorazione", nome: "Lavorazione", step: vecchiSottoTask(s) },
    { id: "chiusura", nome: "Check-list di CHIUSURA", step: vecchiaChiusura(s) },
  ].filter((sez) => sez.bloccante || sez.step.length > 0);
}

/** Tutti gli step del servizio, nell'ordine delle sezioni. */
export function stepTotali(s: Servizio): number {
  return sezioniDi(s).reduce((n, sez) => n + sez.step.length, 0);
}

// La sezione bloccante (di avvio): è sempre la prima.
export function sezioneAvvioDi(s: Servizio): SezioneServizio | undefined {
  return sezioniDi(s).find((x) => x.bloccante);
}

// ── Viste "vecchie" sulle sezioni, per il motore già in funzione ────────
// Avvio = la sezione bloccante; i compiti proposti = tutti gli altri step.
export function checklistAvvioDi(s: Servizio): string[] {
  return sezioneAvvioDi(s)?.step ?? [];
}
export function sottoTaskDi(s: Servizio): string[] {
  return sezioniDi(s)
    .filter((x) => !x.bloccante)
    .flatMap((x) => x.step);
}

// Ore stimate: override se presente, altrimenti la formula sul prezzo.
export function oreStimate(s: Servizio): number | null {
  if (s.tempoOverride != null) return s.tempoOverride;
  if (s.prezzoNetto == null) return null;
  return Math.round(((s.prezzoNetto * (1 - MARGINE)) / COSTO_ORARIO) * 10) / 10;
}

type VoceCatalogo = {
  codice: string;
  nome: string;
  categoria?: string;
  ricorrenza?: string;
  descrizione?: string;
  prezzoNetto?: number | null;
};

function seed(): Servizio[] {
  return (catalogo as VoceCatalogo[]).map((v) => ({
    id: v.codice,
    codice: v.codice,
    nome: v.nome,
    categoria: v.categoria,
    ricorrenza: v.ricorrenza,
    descrizione: v.descrizione,
    prezzoNetto: v.prezzoNetto,
    sottoTask: [],
  }));
}

const KEY = "crm-servizi";
const EMPTY: Servizio[] = [];
let cache: Servizio[] | null = null;
const listeners = new Set<() => void>();

// ── LE FIGURE CHE SERVONO, famiglia per famiglia ────────────────────────
// Deciso col capo il 18/08/2026: basta indovinare dal nome al volo — le
// figure necessarie diventano un DATO sulla scheda («Chi lo lavora»), e
// possono essere PIÙ D'UNA (il social vuole la grafica E il marketing).
// Questa tabella riempie le schede ancora vuote, una volta sola: quello
// che poi il capo cambia a mano vince sempre, perché il campo non è più
// vuoto e qui non si tocca.
const FIGURE_DEFAULT: { match: RegExp; figure: Capability[] }[] = [
  // Grafica pura: brand, materiale cartaceo, foto e video
  { match: /^SW(BID|MCBT|MCFL|MCBR|MCRU|SFAI|FOT|VID)/, figure: ["grafica"] },
  // Siti, e-commerce, landing, app: codice + aspetto
  { match: /^SW(SIT|ECO|LANP|APPT)/, figure: ["sviluppo", "grafica"] },
  // Tecnica pura: hosting, gestione web, modifiche strutturali, assistenza
  { match: /^SW(HD|GW|MSW|ASST|IAO)/, figure: ["sviluppo"] },
  // Testi sul sito: il copy è marketing, la mano sul sito è sviluppo
  { match: /^SWMTW/, figure: ["sviluppo", "marketing"] },
  // SEO e blog: contenuti (marketing) + interventi sul sito (sviluppo)
  { match: /^SW(SEO|BSFA)/, figure: ["marketing", "sviluppo"] },
  // Social e campagne visive: contenuti e creatività insieme
  { match: /^SW(GSL|GSM|CPM|CPL|MMK)/, figure: ["marketing", "grafica"] },
  // Marketing puro: Google Ads, GBP, Telegram, strategia, telefonate
  { match: /^(SW(CG|CTD|GBP|SEM)|TEL)/, figure: ["marketing"] },
];

/** Le figure di default per un servizio del catalogo (undefined = boh). */
function figureDiFabbrica(codice: string): Capability[] | undefined {
  return FIGURE_DEFAULT.find((f) => f.match.test(codice))?.figure;
}

// ── CAMPAGNE DI FABBRICA ────────────────────────────────────────────────
// Stessa filosofia delle figure (19/08/2026): la spunta «È una campagna» è
// un DATO sulla scheda; questa tabella accende una volta sola i servizi del
// catalogo che sono chiaramente campagne, poi comanda solo il campo (se il
// capo la spegne, spenta resta: si riempie solo dove non è mai stato deciso).
const CAMPAGNE_DEFAULT: { match: RegExp; piattaforma: string }[] = [
  { match: /^SWCGS/, piattaforma: "Google" },
  { match: /^SWCPLS/, piattaforma: "LinkedIn" },
  { match: /^SWCPMS/, piattaforma: "Meta" },
];

/** Accende «È una campagna» dove non è mai stato deciso. True se ha cambiato. */
function compilaCampagne(elenco: Servizio[]): boolean {
  let cambiato = false;
  for (const s of elenco) {
    if (s.campagna !== undefined) continue; // deciso a mano: non si tocca
    const fabbrica = CAMPAGNE_DEFAULT.find((c) => c.match.test(s.codice));
    if (fabbrica) {
      s.campagna = true;
      if (!s.piattaforma) s.piattaforma = fabbrica.piattaforma;
      cambiato = true;
    }
  }
  return cambiato;
}

/**
 * Riempie «Chi lo lavora» dove è ancora vuoto. Torna true se ha cambiato
 * qualcosa (e allora va risalvato).
 */
function compilaFigure(elenco: Servizio[]): boolean {
  let cambiato = false;
  for (const s of elenco) {
    if (s.specializzazioni && s.specializzazioni.length > 0) continue;
    const figure = figureDiFabbrica(s.codice);
    if (figure) {
      s.specializzazioni = [...figure];
      cambiato = true;
    }
  }
  return cambiato;
}

function read(): Servizio[] {
  if (cache) return cache;
  if (typeof window === "undefined") return EMPTY;
  try {
    const raw = leggiLocale(KEY);
    if (raw) {
      cache = JSON.parse(raw) as Servizio[];
      // le schede vuote si riempiono coi valori di fabbrica, una volta
      const daFigure = compilaFigure(cache);
      const daCampagne = compilaCampagne(cache);
      if (daFigure || daCampagne) salvaLocale(KEY, JSON.stringify(cache));
    } else {
      cache = seed();
      compilaFigure(cache);
      compilaCampagne(cache);
      salvaLocale(KEY, JSON.stringify(cache));
    }
  } catch {
    cache = [];
  }
  return cache;
}

function write(next: Servizio[]) {
  cache = next;
  if (typeof window !== "undefined") {
    salvaLocale(KEY, JSON.stringify(next));
  }
  listeners.forEach((l) => l());
}

export function addServizio(
  s: Omit<Servizio, "id" | "sottoTask" | "custom"> & { sottoTask?: string[] },
): Servizio {
  const item: Servizio = {
    ...firma(),
    ...s,
    id: s.codice,
    sottoTask: s.sottoTask ?? [],
    custom: true,
  };
  write([item, ...read()]);
  return item;
}

export function updateServizio(id: string, patch: Partial<Servizio>) {
  write(read().map((s) => (s.id === id ? { ...s, ...patch } : s)));
}

export function removeServizio(id: string) {
  write(read().filter((s) => s.id !== id));
}

// Lookup per codice (per preventivo → compiti, Blocco 5).
export function getServizioByCodice(codice: string): Servizio | undefined {
  return read().find((s) => s.codice === codice);
}

/** Lookup per NOME (maiuscole e spazi non contano): serve alle voci libere
 *  del preventivo per agganciarsi a un servizio già in catalogo senza
 *  creare doppioni. Legge il dato FRESCO, non una fotografia. */
export function getServizioByNome(nome: string): Servizio | undefined {
  const cerca = nome.trim().toLowerCase();
  if (!cerca) return undefined;
  return read().find((s) => s.nome.trim().toLowerCase() === cerca);
}

/**
 * Codice per un servizio nato da una VOCE LIBERA del preventivo
 * (27/08/2026): «NUOVO-» + le iniziali del nome, con un numero se il
 * codice è già preso. Riconoscibile in Prodotti/Servizi come scheda da
 * completare (ore, gruppo, sezioni di lavoro…).
 */
export function codicePerNuovoServizio(nome: string): string {
  const iniziali =
    nome
      .trim()
      .split(/\s+/)
      .map((p) => p.replace(/[^a-z0-9]/gi, "").charAt(0))
      .join("")
      .toUpperCase()
      .slice(0, 6) || "SERV";
  const base = `NUOVO-${iniziali}`;
  if (!getServizioByCodice(base)) return base;
  let n = 2;
  while (getServizioByCodice(`${base}${n}`)) n++;
  return `${base}${n}`;
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

export function useServizi(): Servizio[] {
  return useSyncExternalStore(
    subscribe,
    () => read(),
    () => EMPTY,
  );
}
