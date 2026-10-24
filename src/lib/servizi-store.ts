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
import { salvaLocale, leggiLocale, rimuoviLocale, onScrittaAltrove } from "@/lib/storage-sicuro";
import catalogo from "@/data/catalogo.json";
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
  /** SCADENZA TECNICA (24/10/2026, blocco 111): i rinnovi di questo
   *  prodotto (hosting, dominio, email, licenze, PrivacyLab…) li vedono
   *  nelle Scadenze anche gli operativi, non solo la Proprietà. */
  scadenzaTecnica?: boolean;
  /** GLI STEP DEL RINNOVO (24/10/2026, blocco 113): per i prodotti annuali,
   *  il lavoro di ogni anno dopo il primo (diverso dall'attivazione). */
  stepRinnovo?: string[];
  custom?: boolean; // creato a mano (non dal catalogo)
  // RITIRATO DAL CATALOGO (10/09/2026): non si vede più nell'elenco né nella
  // ricerca del preventivo, ma resta in vita per i preventivi e i progetti
  // che lo usano. Si può rimettere in catalogo.
  ritirato?: boolean;
  ritiratoIl?: string;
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
// Dal 28/08/2026 il mensile è solo una CADENZA: un giro per ogni mese
// venduto. Le vecchie tappe «15 + 5» (giorni per preparare il piano e
// giorni per l'ok del cliente) sono state tolte ovunque su richiesta
// dell'utente: il piano non ha più scadenze proprie e non blocca il lavoro.

/** Questo servizio genera i giri mensili? Solo l'interruttore, nessun
 *  indovinello: se è spento, è spento. */
export function ricorrenteMensileDi(s: Servizio): boolean {
  return s.ricorrenteMensile === true;
}

export const nuovoIdSezione = () => crypto.randomUUID();

// ── I MODELLI DI FABBRICA NON CI SONO PIÙ (01/09/2026) ──────────────────
// Qui stavano ~380 righe di check-list inventate: un elenco per «area»
// indovinata dal nome del servizio e uno per «famiglia» indovinata dal
// codice. Servivano a far sembrare completo un prodotto che nessuno aveva
// compilato — ed è esattamente il guaio che l'utente ha visto: un lavoro
// nella Sveglia senza niente da fare. Chi vuole partire da qualcosa di
// già scritto copia le sezioni da un altro prodotto, che è un gesto
// consapevole. Se dovessero servire, stanno nella storia di git.
// ── SEZIONI DI LAVORO ───────────────────────────────────────────────────
// Sono la struttura vera del servizio. I servizi vecchi (e i template di
// fabbrica) hanno ancora i tre campi separati: qui diventano tre sezioni,
// così l'utente le vede e le può cambiare come tutte le altre.
// ⚠️ NIENTE STEP INVENTATI (01/09/2026, richiesta dell'utente). Prima, un
// prodotto senza sezioni si prendeva da solo una check-list di fabbrica,
// indovinata dal suo nome o dal codice: sembrava a posto e nessuno aveva
// mai deciso cosa si fa davvero per venderlo. Adesso qui si legge SOLO
// quello che è scritto sulla scheda; se non c'è niente, non c'è niente —
// e la scheda non si lascia salvare finché qualcuno non lo scrive (o lo
// copia da un altro prodotto).
const vecchiSottoTask = (s: Servizio): string[] => s.sottoTask ?? [];
const vecchioAvvio = (s: Servizio): string[] => s.checklistAvvio ?? [];
const vecchiaChiusura = (s: Servizio): string[] => s.checklistChiusura ?? [];

/**
 * Le sezioni del servizio, sempre con la bloccante per prima. I servizi
 * vecchi hanno ancora i tre campi separati (avvio → lavorazione →
 * chiusura): qui diventano tre sezioni, ma solo se hanno davvero dentro
 * qualcosa. Un servizio senza niente torna un elenco VUOTO: è il segnale
 * che la scheda va completata.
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
    // niente sezioni vuote, nemmeno la bloccante: una sezione senza step è
    // proprio il progetto-fantasma che si voleva togliere di mezzo
  ].filter((sez) => sez.step.length > 0);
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
// un'altra scheda ha scritto: si butta la copia in memoria e si rilegge
onScrittaAltrove(KEY, () => {
  cache = null;
  listeners.forEach((l) => l());
});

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

/** Lo toglie dalla vista, non dal mondo: i collegamenti continuano a funzionare. */
export function ritiraServizio(id: string) {
  write(
    read().map((s) =>
      s.id === id
        ? { ...s, ritirato: true, ritiratoIl: new Date().toISOString() }
        : s,
    ),
  );
}

/** Torna visibile nell'elenco e nella ricerca del preventivo. */
export function rimettiInCatalogo(id: string) {
  write(
    read().map((s) =>
      s.id === id ? { ...s, ritirato: false, ritiratoIl: undefined } : s,
    ),
  );
}

// Lookup per codice (per preventivo → compiti, Blocco 5).
export function getServizioByCodice(codice: string): Servizio | undefined {
  return read().find((s) => s.codice === codice);
}

/** LA SEO BASE COMPRESA NEI SITI A CANONE (03/10/2026, richiesta
 *  dell'utente): ogni sito venduto a canone mensile — categoria «Sito web
 *  Canone» (Sito Vetrina, E-commerce, Landing Page) — comprende ogni mese
 *  un giro di «Ottimizzazione SEO base». Il servizio SEO base sta a
 *  catalogo ritirato (non si vende da solo) col suo codice; blocco 68. */
export const CODICE_SEO_BASE = "SWSEOBASE";
export function comprendeSeoBase(s: Pick<Servizio, "categoria">): boolean {
  return (s.categoria ?? "").trim().toLowerCase() === "sito web canone";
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
