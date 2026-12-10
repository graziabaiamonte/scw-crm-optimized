"use client";

// 📄 IL REPORT MENSILE DEL CLIENTE (28/11/2026, richiesta di Simone): gli
// operativi preparano da soli, con pochi clic, il report che oggi si fa in
// Canva (stessa grafica: copertina, Attività, pagine dei canali, Risultati e
// impatti, Consigli degli esperti, Inside Scalaweb).
//  · ATTIVITÀ: il CRM propone i testi standard dei servizi attivi quel mese
//    (libreria `report_testi`, per prefisso del codice) + «Altre attività»
//    scritte a mano (una tantum o altro). Tutto modificabile.
//  · NUMERI: presi da soli dove c'è il collegamento (Meta, Search Console,
//    Google Ads), a mano per gli altri (LinkedIn, GBP, Brevo, TikTok).
//  · TREND: le variazioni sul mese prima le calcola il CRM dal report del
//    mese prima; le righe si possono cambiare.
//  · CONSIGLIO: si parte da uno della libreria e lo si cambia a piacere.
//  · STATO: bozza → da_approvare (l'operativo lo manda) → approvato (la
//    Proprietà dà l'OK, il PDF va in SharePoint «Condivisa/Brief e Report»).
// Nel database: `report_mensili` e `report_testi` (blocco 152).
import { useSyncExternalStore } from "react";
import { salvaLocale, leggiLocale, onScrittaAltrove } from "@/lib/storage-sicuro";
import { timbra } from "@/lib/timbro";
import { rinominaInElenco } from "@/lib/nome-azienda-copie";
import { firma, chiSeiAdesso } from "@/lib/team-store";

// ── I TIPI ──────────────────────────────────────────────────────────────
export type StatoReport = "bozza" | "da_approvare" | "approvato";
export const STATO_REPORT_LABEL: Record<StatoReport, string> = {
  bozza: "In preparazione",
  da_approvare: "Da approvare",
  approvato: "Approvato",
};

/** Un numero del report. Il valore è testo, come si stampa («1.798»,
 *  «27,48%», «€ 0,14»): i calcoli lo leggono con `numeroDi`. */
export type MetricaReport = { id: string; nome: string; descrizione?: string; valore: string };

export type TipoCanale =
  | "instagram"
  | "facebook"
  | "linkedin"
  | "tiktok"
  | "gbp"
  | "brevo"
  | "sito"
  | "googleads"
  | "campagna";

export type NewsletterReport = { id: string; nome: string; metriche: MetricaReport[] };

export type CanaleReport = {
  id: string;
  tipo: TipoCanale;
  /** «REPORT SOCIAL META» */
  titolo: string;
  /** «INSTAGRAM» (in rosso) */
  sottotitolo: string;
  /** «Settembre 2026» o «10 giugno 2026 - 18 giugno 2026» */
  periodo: string;
  incluso: boolean;
  fonte?: "meta" | "google" | "manuale";
  /** il riquadro in alto a destra (di solito i Follower) */
  inEvidenza?: MetricaReport;
  metriche: MetricaReport[];
  /** demografia (Instagram/Facebook): percentuali come testo */
  uomini?: string;
  donne?: string;
  /** Brevo: le singole newsletter */
  newsletter?: NewsletterReport[];
};

export type AttivitaReport = {
  id: string;
  titolo: string;
  testo: string;
  daTestoId?: string;
  altro?: boolean;
  /** il blocco «Il mese in breve», rifatto dal CRM a richiesta */
  riepilogo?: boolean;
};

/** Il riquadro verde «Trend in crescita» di un canale. */
export type TrendReport = { canaleId: string; titolo: string; righe: string[] };

export type ConsiglioReport = {
  daTestoId?: string;
  titolo: string;
  testo: string;
  evidenza?: string;
  chiusura?: string;
};

export type DatiReport = {
  /** data di emissione «2026-12-05» */
  emissione: string;
  /** come si chiama il cliente sul report (copertina e testata) */
  intestazione: string;
  /** frase d'apertura della pagina Attività (facoltativa) */
  introduzione?: string;
  attivita: AttivitaReport[];
  canali: CanaleReport[];
  trend: TrendReport[];
  consiglio?: ConsiglioReport;
  /** la pagina facoltativa «La crescita da quando siamo insieme» + simulazione */
  crescita?: CrescitaReport;
  /** la nota della Proprietà quando rimanda indietro il report */
  notaRevisione?: string;
};

export type ReportMensile = {
  id: string;
  aziendaId: string;
  aziendaNome?: string;
  /** "2026-11" = il mese dei dati */
  mese: string;
  stato: StatoReport;
  dati: DatiReport;
  inviatoDaNome?: string;
  inviatoAt?: string;
  approvatoDaNome?: string;
  approvatoAt?: string;
  pdfNome?: string;
  pdfUrl?: string;
  creatoDaId?: string;
  creatoDaNome?: string;
  createdAt: string;
  aggiornatoAt?: string;
};

export type TipoTesto = "attivita" | "consiglio";
export type TestoReport = {
  id: string;
  tipo: TipoTesto;
  titolo: string;
  testo?: string;
  /** attività: i prefissi dei codici servizio, «SWGBP, SWCREGBP» */
  prefissi?: string;
  /** consiglio: la riga in rosso (offerta, prezzo) */
  evidenza?: string;
  /** consiglio: la frase finale */
  chiusura?: string;
  ordine: number;
  ritirato?: boolean;
  creatoDaId?: string;
  creatoDaNome?: string;
  createdAt: string;
  aggiornatoAt?: string;
};

// ── I DUE ARCHIVI LOCALI (sincronizzati col database) ───────────────────
function archivio<T extends { id: string }>(KEY: string) {
  const EMPTY: T[] = [];
  let cache: T[] | null = null;
  const orecchie = new Set<() => void>();
  onScrittaAltrove(KEY, () => {
    cache = null;
    orecchie.forEach((l) => l());
  });
  const read = (): T[] => {
    if (cache) return cache;
    if (typeof window === "undefined") return EMPTY;
    try {
      cache = JSON.parse(leggiLocale(KEY) || "[]") as T[];
    } catch {
      cache = [];
    }
    return cache;
  };
  const write = (next: T[]) => {
    cache = timbra(read() as never[], next as never[]) as unknown as T[];
    if (typeof window !== "undefined") salvaLocale(KEY, JSON.stringify(cache));
    orecchie.forEach((l) => l());
  };
  const subscribe = (l: () => void) => {
    orecchie.add(l);
    return () => orecchie.delete(l);
  };
  const use = (): T[] => useSyncExternalStore(subscribe, read, () => EMPTY);
  return { read, write, use };
}

const REPORT = archivio<ReportMensile>("crm-report-mensili");
const TESTI = archivio<TestoReport>("crm-report-testi");

export const useReportMensili = REPORT.use;
export const useTestiReport = TESTI.use;
export const leggiReportMensili = REPORT.read;

export const idReport = (aziendaId: string, mese: string) => `${aziendaId}:${mese}`;

// ── RINOMINA E UNIONE DI UN'AZIENDA (10/12/2026, task L3 del piano «stile
// Jira»). I report mensili mancavano nei PASSI di rinomina-azienda.ts e
// unisci-aziende.ts: rinominando un cliente il nome scritto nel report
// restava quello vecchio, e unendo un doppione i suoi report restavano
// agganciati alla scheda archiviata. Con `prova` contano soltanto.

/** Il nome del cliente scritto nei report, allineato al nome nuovo. */
export function rinominaAziendaInReportMensili(
  aziendaId: string,
  nuovo: string,
  vecchio: string,
  prova = false,
): number {
  const { next, n } = rinominaInElenco(REPORT.read(), aziendaId, nuovo, vecchio, [
    { id: "aziendaId", nome: "aziendaNome" },
  ]);
  if (n > 0 && !prova) REPORT.write(next);
  return n;
}

/** I report del doppione passano all'azienda che resta. ⚠️ Il codice del
 *  report è «azienda:mese» (`idReport`) e la pagina del report lo cerca
 *  così: spostando l'azienda cambia anche il codice (la riga vecchia si
 *  cancella da sola alla spinta, come ogni riga tolta). Se l'azienda che
 *  resta ha GIÀ il suo report di quel mese, quello del doppione resta dov'è
 *  e lo segnala la ricerca dei resti dell'unione: due report dello stesso
 *  mese non si fondono a macchina. */
export function spostaAziendaInReportMensili(
  daId: string,
  inId: string,
  nome: string,
  prova = false,
): number {
  if (!daId || !inId || daId === inId) return 0;
  const tutti = REPORT.read();
  const esistenti = new Set(tutti.map((r) => r.id));
  let n = 0;
  const next = tutti.map((r) => {
    if (r.aziendaId !== daId) return r;
    const id = idReport(inId, r.mese);
    if (esistenti.has(id)) return r;
    esistenti.add(id);
    n++;
    return { ...r, id, aziendaId: inId, ...(nome.trim() ? { aziendaNome: nome.trim() } : {}) };
  });
  if (n > 0 && !prova) REPORT.write(next);
  return n;
}

/** Crea il report (se non c'è) con la proposta del CRM. */
export function creaReport(r: Pick<ReportMensile, "aziendaId" | "aziendaNome" | "mese" | "dati">): string {
  const id = idReport(r.aziendaId, r.mese);
  if (REPORT.read().some((x) => x.id === id)) return id;
  REPORT.write([
    ...REPORT.read(),
    { ...r, id, stato: "bozza", createdAt: new Date().toISOString(), ...firma() },
  ]);
  return id;
}

export function aggiornaDatiReport(id: string, dati: DatiReport) {
  REPORT.write(REPORT.read().map((r) => (r.id === id ? { ...r, dati } : r)));
}

/** Ricomincia da capo: butta la bozza e rifà la proposta (solo bozze). */
export function sostituisciDatiReport(id: string, dati: DatiReport) {
  aggiornaDatiReport(id, dati);
}

/** L'operativo lo manda alla Proprietà. */
export function mandaInApprovazione(id: string) {
  const p = chiSeiAdesso();
  REPORT.write(
    REPORT.read().map((r) =>
      r.id === id
        ? {
            ...r,
            stato: "da_approvare" as const,
            inviatoDaNome: p?.nome,
            inviatoAt: new Date().toISOString(),
            dati: { ...r.dati, notaRevisione: undefined },
          }
        : r,
    ),
  );
}

/** La Proprietà lo rimanda indietro con una nota. */
export function rimandaIndietro(id: string, nota: string) {
  REPORT.write(
    REPORT.read().map((r) =>
      r.id === id
        ? { ...r, stato: "bozza" as const, dati: { ...r.dati, notaRevisione: nota.trim() || undefined } }
        : r,
    ),
  );
}

/** La Proprietà approva: il PDF è già in SharePoint (nome e link). */
export function segnaApprovato(id: string, pdf: { nome: string; url?: string }) {
  const p = chiSeiAdesso();
  REPORT.write(
    REPORT.read().map((r) =>
      r.id === id
        ? {
            ...r,
            stato: "approvato" as const,
            approvatoDaNome: p?.nome,
            approvatoAt: new Date().toISOString(),
            pdfNome: pdf.nome,
            pdfUrl: pdf.url,
          }
        : r,
    ),
  );
}

/** Riapre un report approvato (per correggerlo e ripubblicarlo). */
export function riapriReport(id: string) {
  REPORT.write(REPORT.read().map((r) => (r.id === id ? { ...r, stato: "bozza" as const } : r)));
}

// ── LA LIBRERIA (Super Admin › Report mensile) ──────────────────────────
export function salvaTestoReport(t: TestoReport) {
  const c = TESTI.read();
  TESTI.write(c.some((x) => x.id === t.id) ? c.map((x) => (x.id === t.id ? t : x)) : [...c, t]);
}

export function nuovoTestoReport(tipo: TipoTesto, titolo: string): TestoReport {
  const c = TESTI.read().filter((x) => x.tipo === tipo);
  const t: TestoReport = {
    id: `${tipo === "attivita" ? "att" : "cons"}-${crypto.randomUUID().slice(0, 8)}`,
    tipo,
    titolo: titolo.trim(),
    testo: "",
    ordine: c.reduce((m, x) => Math.max(m, x.ordine), 0) + 1,
    createdAt: new Date().toISOString(),
    ...firma(),
  };
  salvaTestoReport(t);
  return t;
}

// ── I MODELLI DEI CANALI (dai report Canva) ─────────────────────────────
const M = (id: string, nome: string, descrizione: string): MetricaReport => ({ id, nome, descrizione, valore: "" });
const FOLLOWER = M("follower", "Follower", "Numero complessivo di follower che seguono la tua pagina");
const VISUALIZZAZIONI = M(
  "visualizzazioni",
  "Visualizzazioni",
  "Numero totale di volte in cui il contenuto o l'annuncio è stato mostrato (anche più volte alla stessa persona).",
);
const INTERAZIONI = M(
  "interazioni",
  "Interazioni con i contenuti",
  'Numero di "Mi piace" o reazioni, salvataggi, commenti, condivisioni e risposte sui tuoi contenuti',
);
const NUOVI = M("nuovi", "Nuovi follower", "Numero di account che hanno iniziato a seguirti durante il periodo di tempo selezionato.");
const VISITE = M("visite", "Visite", "Numero di volte in cui la tua pagina o il tuo profilo sono stati visitati.");

export const MODELLI_CANALE: Record<
  TipoCanale,
  { titolo: string; sottotitolo: string; inEvidenza?: MetricaReport; metriche: MetricaReport[]; nome: string }
> = {
  instagram: {
    nome: "Instagram",
    titolo: "REPORT SOCIAL META",
    sottotitolo: "INSTAGRAM",
    inEvidenza: FOLLOWER,
    metriche: [
      VISUALIZZAZIONI,
      M("copertura", "Copertura", "Copertura della distribuzione dei tuoi contenuti di Instagram, inclusi i post e le storie"),
      INTERAZIONI,
      VISITE,
      NUOVI,
    ],
  },
  facebook: {
    nome: "Facebook",
    titolo: "REPORT SOCIAL META",
    sottotitolo: "FACEBOOK",
    inEvidenza: FOLLOWER,
    metriche: [
      VISUALIZZAZIONI,
      M("copertura", "Copertura", "Il numero di account che hanno visualizzato i tuoi contenuti almeno una volta"),
      INTERAZIONI,
      VISITE,
      NUOVI,
    ],
  },
  linkedin: {
    nome: "LinkedIn",
    titolo: "REPORT SOCIAL",
    sottotitolo: "LINKEDIN",
    inEvidenza: FOLLOWER,
    metriche: [
      M("impression", "Impression", "Quante volte un tuo contenuto viene mostrato sullo schermo degli utenti"),
      M("visite", "Visite", "Numero di volte in cui la tua pagina o il tuo profilo sono stati visitati."),
      M("reazioni", "Reazioni", "Numero di interazioni sui tuoi contenuti"),
      M("unici", "Visitatori unici", "Numero di utenti distinti che hanno visitato il profilo o la pagina in un determinato periodo."),
      M("ricerche", "Comparse nelle ricerche", "Rappresentano il numero di volte in cui il profilo appare nei risultati di ricerca di LinkedIn."),
      NUOVI,
    ],
  },
  tiktok: {
    nome: "TikTok",
    titolo: "REPORT SOCIAL",
    sottotitolo: "TIKTOK",
    inEvidenza: FOLLOWER,
    metriche: [
      M("visualizzazioni", "Visualizzazioni video", "Quante volte i tuoi video sono stati visti."),
      M("visite", "Visite al profilo", "Numero di volte in cui il tuo profilo è stato visitato."),
      M("mipiace", "Mi piace", "Numero di \"Mi piace\" ricevuti dai tuoi video."),
      M("commenti", "Commenti", "Numero di commenti ricevuti."),
      NUOVI,
    ],
  },
  gbp: {
    nome: "Google Business Profile",
    titolo: "GOOGLE",
    sottotitolo: "BUSINESS PROFILE",
    inEvidenza: M("interazioni", "Interazioni", "Numero complessivo di azioni compiute sulla tua attività di Google"),
    metriche: [
      M("visualizzazioni", "Visualizzazioni", "Numero totale di utenti che hanno visualizzato il profilo della tua attività su Google."),
      M("chiamate", "Chiamate", "Chiamate effettuate dal profilo Google dell'attività."),
      M("indicazioni", "Indicazioni", "Richieste di indicazioni stradali inviate dal profilo della tua attività."),
      M("click", "Click", "Click che indirizzano al sito web eseguiti nel profilo della tua attività"),
    ],
  },
  brevo: {
    nome: "Newsletter Brevo",
    titolo: "REPORT NEWSLETTER",
    sottotitolo: "BREVO",
    metriche: [
      M("destinatari", "Destinatari", "Numero di contatti a cui è stata inviata la campagna"),
      M("aperture", "Aperture", "Numero di destinatari che hanno aperto l'email."),
      M("click", "Click", "Numero di clic unici sui link nell'email."),
      M("disiscrizioni", "Disiscrizioni", "Persone che hanno deciso di cancellarsi dalla tua lista"),
    ],
  },
  sito: {
    nome: "Sito web (Search Console)",
    titolo: "SITO WEB",
    sottotitolo: "GOOGLE SEARCH CONSOLE",
    metriche: [
      M("click", "Clic totali", "Il numero di volte che un utente ha fatto clic per accedere al tuo sito dai risultati di Google."),
      M("impressioni", "Impressioni totali", "Il numero di volte che un utente ha visto un link che rimanda al tuo sito nei risultati di ricerca."),
      M("ctr", "CTR media", "La percentuale di impressioni che hanno generato un clic."),
      M("posizione", "Posizione media", "La posizione media del sito nei risultati di ricerca."),
    ],
  },
  googleads: {
    nome: "Campagne Google Ads",
    titolo: "CAMPAGNA",
    sottotitolo: "GOOGLE ADS",
    metriche: [
      M("impressioni", "Impressioni", "Quante volte gli annunci sono stati mostrati."),
      M("click", "Clic", "Quante volte gli annunci sono stati cliccati."),
      M("ctr", "CTR", "La percentuale di impressioni che hanno generato un clic."),
      M("cpc", "Costo per clic", "Il costo medio di ogni clic."),
      M("conversioni", "Conversioni", "Le azioni di valore compiute dopo il clic (contatti, chiamate, acquisti)."),
      M("spesa", "Spesa", "Il budget speso nel periodo."),
    ],
  },
  campagna: {
    nome: "Campagna Meta",
    titolo: "CAMPAGNA",
    sottotitolo: "META",
    metriche: [
      M("visualizzazioni", "Visualizzazioni", "Numero totale di volte in cui il contenuto o l'annuncio è stato mostrato (anche più volte alla stessa persona)"),
      M("unici", "Visitatori unici", "Il numero di account che hanno visualizzato le tue inserzioni almeno una volta"),
      M("interazioni", "Interazioni", 'Numero di "Mi piace" o reazioni, salvataggi, commenti, condivisioni e risposte sul contenuto'),
      M("clic", "Clic sul link", "Numero di clic effettuati sul link di destinazione della campagna"),
      M("cpc", "Costo per clic", "Il costo medio di ogni clic sul link"),
    ],
  },
};

const MESI = ["Gennaio", "Febbraio", "Marzo", "Aprile", "Maggio", "Giugno", "Luglio", "Agosto", "Settembre", "Ottobre", "Novembre", "Dicembre"];
/** "2026-09" → "Settembre 2026" */
export const meseReport = (mese: string) => `${MESI[+mese.slice(5, 7) - 1]} ${mese.slice(0, 4)}`;

/** Un canale nuovo dal suo modello (valori vuoti). */
export function canaleDaModello(tipo: TipoCanale, mese: string, extra?: Partial<CanaleReport>): CanaleReport {
  const m = MODELLI_CANALE[tipo];
  return {
    id: `${tipo}-${crypto.randomUUID().slice(0, 6)}`,
    tipo,
    titolo: m.titolo,
    sottotitolo: m.sottotitolo,
    periodo: meseReport(mese),
    incluso: true,
    fonte: "manuale",
    inEvidenza: m.inEvidenza ? { ...m.inEvidenza } : undefined,
    metriche: m.metriche.map((x) => ({ ...x })),
    ...extra,
  };
}

// ── I NUMERI COME TESTO ─────────────────────────────────────────────────
/** «1.798» → 1798 · «27,48%» → 27.48 · «€ 0,14» → 0.14 · «» → null */
export function numeroDi(v?: string): number | null {
  if (!v) return null;
  const s = v.replace(/[^\d,.-]/g, "");
  if (!s || s === "-") return null;
  // all'italiana: il punto separa le migliaia, la virgola i decimali
  const n = Number(s.replace(/\./g, "").replace(",", "."));
  return Number.isFinite(n) ? n : null;
}

/** 1798 → «1.798» · 27.48 → «27,48» */
export function testoNumero(n: number, decimali = 0): string {
  // «always»: in italiano i numeri di 4 cifre non avrebbero il punto (1798),
  // nei report invece si scrive sempre 1.798
  return n.toLocaleString("it-IT", {
    minimumFractionDigits: 0,
    maximumFractionDigits: decimali,
    useGrouping: "always",
  } as Intl.NumberFormatOptions);
}

// ── IL TREND SUL MESE PRIMA ─────────────────────────────────────────────
const NOME_PAGINA: Partial<Record<TipoCanale, string>> = {
  instagram: "La pagina Instagram",
  facebook: "La pagina Facebook",
  linkedin: "La pagina LinkedIn",
  tiktok: "Il profilo TikTok",
  gbp: "La scheda Google",
  sito: "Il sito",
};

/** Le righe del riquadro verde: + follower e le variazioni % sul mese
 *  prima delle metriche principali. Senza il mese prima: niente righe. */
export function calcolaTrend(c: CanaleReport, prima?: CanaleReport): TrendReport {
  const righe: string[] = [];
  const titolo = "Trend in crescita";
  if (!prima) return { canaleId: c.id, titolo, righe };
  const ora = (id: string) => numeroDi(c.metriche.find((m) => m.id === id)?.valore);
  const pr = (id: string) => numeroDi(prima.metriche.find((m) => m.id === id)?.valore);
  // follower: differenza assoluta
  const fOra = numeroDi(c.inEvidenza?.valore);
  const fPr = numeroDi(prima.inEvidenza?.valore);
  if (c.inEvidenza?.id === "follower" && fOra != null && fPr != null && fOra !== fPr)
    righe.push(`${fOra > fPr ? "+" : "−"} ${testoNumero(Math.abs(fOra - fPr))} follower`);
  for (const m of c.metriche) {
    if (m.id === "nuovi" || m.id === "follower" || m.id === "ctr" || m.id === "posizione" || m.id === "cpc") continue;
    const a = ora(m.id), b = pr(m.id);
    if (a == null || b == null || b === 0) continue;
    const pct = ((a - b) / b) * 100;
    if (Math.abs(pct) < 0.5) continue;
    righe.push(`${pct > 0 ? "+" : "−"} ${testoNumero(Math.abs(pct), 1)}% ${m.nome.toLowerCase().replace(" con i contenuti", "")}`);
    if (righe.length >= 4) break;
  }
  return { canaleId: c.id, titolo: titoloTrend(righe), righe };
}

// TREND IN CRESCITA O IN DECRESCITA (28/11/2026, richiesta di Simone): se le
// righe che scendono sono più di quelle che salgono, il riquadro diventa
// rosso e dice «Trend in decrescita». Un titolo scritto a mano resta.
export const TITOLI_TREND = ["Trend in crescita", "Trend in decrescita"];
/** +1 se prevale la crescita, -1 se prevale il calo, 0 se pari. */
export function segnoTrend(righe: string[]): number {
  let su = 0, giu = 0;
  for (const r of righe) {
    const t = r.trim();
    if (t.startsWith("+")) su++;
    else if (/^[-−–]/.test(t)) giu++;
  }
  return Math.sign(su - giu);
}
export const titoloTrend = (righe: string[]) => (segnoTrend(righe) < 0 ? "Trend in decrescita" : "Trend in crescita");
/** Il titolo da stampare: quello automatico se non è stato scritto a mano. */
export const titoloTrendDa = (t: TrendReport | undefined, righe: string[]) =>
  !t?.titolo?.trim() || TITOLI_TREND.includes(t.titolo.trim()) ? titoloTrend(righe) : t.titolo;

export const introTrend = (c: CanaleReport) => `${NOME_PAGINA[c.tipo] ?? c.sottotitolo} ha registrato:`;

/** I canali che vanno nella pagina «Risultati e impatti». */
export const canaliRisultati = (d: DatiReport) =>
  d.canali.filter((c) => c.incluso && (c.tipo === "instagram" || c.tipo === "facebook" || c.tipo === "linkedin" || c.tipo === "tiktok"));

// ── LA PROPOSTA DEL CRM ─────────────────────────────────────────────────
export type LavoroPerProposta = {
  servizioCodice?: string;
  titolo: string;
  mese?: string;
  numeroGiro?: number;
  completatoAt?: string;
  sezioni?: LavoroRiepilogo["sezioni"];
};

/** Il testo della libreria che copre un codice servizio (per prefisso). */
export function testiPerCodice(codice: string, testi: TestoReport[]): TestoReport[] {
  const c = codice.toUpperCase();
  return testi.filter(
    (t) =>
      t.tipo === "attivita" &&
      !t.ritirato &&
      (t.prefissi ?? "")
        .split(/[,\s]+/)
        .filter(Boolean)
        .some((p) => c.startsWith(p.toUpperCase())),
  );
}

/** I canali che il cliente usa, dai servizi e dalle risorse agganciate. */
export function canaliProposti(
  codici: string[],
  risorse: { metaPagina?: boolean; instagram?: boolean; metaAds?: boolean; sito?: boolean; googleAds?: boolean },
  mese: string,
): CanaleReport[] {
  const ha = (...pref: string[]) => codici.some((c) => pref.some((p) => c.toUpperCase().startsWith(p)));
  const tipi: TipoCanale[] = [];
  const meta = ha("SWGSM", "SWGSFA", "SWCOMST") || risorse.metaPagina;
  if (meta && (risorse.instagram ?? true)) tipi.push("instagram");
  if (meta) tipi.push("facebook");
  if (ha("SWGSL", "SWGSML")) tipi.push("linkedin");
  if (ha("SWGSMT")) tipi.push("tiktok");
  if (ha("SWGBP", "SWCREGBP")) tipi.push("gbp");
  if (ha("SWMMK", "SWAUTMC", "SWEMS")) tipi.push("brevo");
  if (ha("SWCPMS") && risorse.metaAds) tipi.push("campagna");
  if (ha("SWCGS") || risorse.googleAds) tipi.push("googleads");
  if (ha("SWSEO", "SWBSFA", "SWGEO", "SWGWCS") || risorse.sito) tipi.push("sito");
  return [...new Set(tipi)].map((t) => canaleDaModello(t, mese));
}

/** La prima versione del report: attività dai servizi del mese + canali. */
export function propostaReport(p: {
  mese: string;
  intestazione: string;
  emissione: string;
  lavori: LavoroPerProposta[];
  testi: TestoReport[];
  risorse: Parameters<typeof canaliProposti>[1];
  /** i piani editoriali del cliente (per «Il mese in breve») */
  piani?: PianoRiepilogo[];
}): DatiReport {
  const delMese = p.lavori.filter(
    (l) =>
      l.servizioCodice &&
      l.servizioCodice !== "REPORT" &&
      !l.servizioCodice.startsWith("SWPCY") &&
      (l.mese === p.mese || (l.numeroGiro == null && l.completatoAt?.slice(0, 7) === p.mese)),
  );
  const codici = [...new Set(delMese.map((l) => l.servizioCodice!))];
  const attivita: AttivitaReport[] = [];
  const presi = new Set<string>();
  for (const t of p.testi
    .filter((t) => t.tipo === "attivita" && !t.ritirato)
    .sort((a, b) => a.ordine - b.ordine)) {
    if (presi.has(t.id)) continue;
    if (codici.some((c) => testiPerCodice(c, [t]).length)) {
      presi.add(t.id);
      attivita.push({ id: crypto.randomUUID().slice(0, 8), titolo: t.titolo, testo: t.testo ?? "", daTestoId: t.id });
    }
  }
  // i lavori una tantum chiusi nel mese senza un testo in libreria: titolo
  // in «Altre attività», da completare a mano
  const scoperti = delMese.filter(
    (l) => l.numeroGiro == null && !testiPerCodice(l.servizioCodice!, p.testi).length,
  );
  attivita.push({
    id: crypto.randomUUID().slice(0, 8),
    titolo: "ALTRE ATTIVITÀ",
    testo: scoperti.length ? scoperti.map((l) => `È stato completato: ${l.titolo}.`).join("\n") : "",
    altro: true,
  });
  // IL MESE IN BREVE in cima: tutto quello che il CRM sa del mese
  const breve = riepilogoDelMese(p.mese, p.lavori, p.piani ?? []);
  if (breve) attivita.unshift({ id: crypto.randomUUID().slice(0, 8), titolo: TITOLO_RIEPILOGO, testo: breve, riepilogo: true });
  return {
    emissione: p.emissione,
    intestazione: p.intestazione,
    introduzione:
      "Nel corso del mese abbiamo lavorato su diverse attività operative e strategiche finalizzate a migliorare la presenza online, la visibilità del brand e la continuità della comunicazione digitale.",
    attivita,
    canali: canaliProposti(codici, p.risorse, p.mese),
    trend: [],
  };
}

/** Il 5 del mese dopo (giorno di consegna dei report). */
export function emissioneDi(mese: string): string {
  const [a, m] = mese.split("-").map(Number);
  const d = new Date(a, m, 5);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-05`;
}

/** Nome del file come quelli di oggi: «Report 05-12-26 Bluesynt.pdf». */
export function nomeFileReport(r: Pick<ReportMensile, "dati">): string {
  const [a, m, g] = r.dati.emissione.split("-");
  const pulito = r.dati.intestazione.replace(/[\\/:*?"<>|#%]/g, " ").replace(/\s+/g, " ").trim();
  return `Report ${g}-${m}-${a.slice(2)} ${pulito}.pdf`;
}

/** «**grassetto** normale» → pezzi per la stampa. */
export function pezziGrassetto(riga: string): { testo: string; grassetto: boolean }[] {
  const out: { testo: string; grassetto: boolean }[] = [];
  riga.split(/(\*\*[^*]+\*\*)/).forEach((p) => {
    if (!p) return;
    if (p.startsWith("**") && p.endsWith("**")) out.push({ testo: p.slice(2, -2), grassetto: true });
    else out.push({ testo: p, grassetto: false });
  });
  return out;
}

// ── LA CRESCITA DA QUANDO SIAMO INSIEME + LA SIMULAZIONE (28/11/2026) ───
// Pagina facoltativa prima dei Consigli degli esperti (richiesta di Simone):
// i numeri del primo mese a confronto con quelli di oggi, canale per canale,
// e una simulazione di come potrebbero crescere con la proposta del
// consiglio. Il punto di partenza viene dal primo dato che il CRM conosce:
// la Situazione del cliente (letta dai report di Canva, da febbraio 2026)
// o il primo report mensile fatto nel CRM. Tutto si può correggere.
export type RigaCrescita = { id: string; tipo: TipoCanale; nome: string; da: string; a: string; meseDa?: string };
export type RigaSimulazione = { id: string; tipo?: TipoCanale; nome: string; oggi: string; pct: string };
export type CrescitaReport = {
  incluso: boolean;
  intro?: string;
  righe: RigaCrescita[];
  simTitolo?: string;
  simTesto?: string;
  simOrizzonte?: string;
  sim: RigaSimulazione[];
};

/** I canali della Situazione del cliente hanno nomi un po' diversi. */
const DA_SITUAZIONE: Record<string, { tipo: TipoCanale; metriche?: Record<string, string> }> = {
  instagram: { tipo: "instagram" },
  facebook: { tipo: "facebook" },
  linkedin: { tipo: "linkedin" },
  gbp: { tipo: "gbp" },
  newsletter: { tipo: "brevo" },
  googleads: { tipo: "googleads", metriche: { impression: "impressioni", clic: "click" } },
  seo: { tipo: "sito", metriche: { clic: "click", impression: "impressioni" } },
};

export type StoricoSituazione = {
  mesi: string[];
  canali: { id: string; metriche: { id: string; valori: (number | null)[] }[] }[];
};

/** Le metriche che contano per la crescita (in quest'ordine). */
const METRICHE_CRESCITA: Partial<Record<TipoCanale, string[]>> = {
  instagram: ["follower", "visualizzazioni", "interazioni"],
  facebook: ["follower", "visualizzazioni", "interazioni"],
  linkedin: ["follower", "impression"],
  tiktok: ["follower", "visualizzazioni"],
  gbp: ["visualizzazioni", "interazioni", "chiamate"],
  brevo: ["destinatari", "aperture"],
  sito: ["click", "impressioni"],
  googleads: ["click", "impressioni"],
};

/** Il valore di oggi di una metrica (anche se sta nel riquadro in evidenza). */
function valoreOggi(c: CanaleReport, id: string): MetricaReport | undefined {
  if (c.inEvidenza?.id === id) return c.inEvidenza;
  return c.metriche.find((m) => m.id === id);
}

/** Calcola le righe della crescita: primo dato conosciuto → oggi. */
export function calcolaCrescita(
  d: DatiReport,
  mese: string,
  precedenti: ReportMensile[],
  storico?: StoricoSituazione,
): RigaCrescita[] {
  const righe: RigaCrescita[] = [];
  const vecchi = precedenti.filter((r) => r.mese < mese).sort((a, b) => a.mese.localeCompare(b.mese));
  for (const c of d.canali) {
    if (!c.incluso || c.tipo === "campagna") continue;
    for (const id of METRICHE_CRESCITA[c.tipo] ?? []) {
      const oggi = valoreOggi(c, id);
      if (!oggi || numeroDi(oggi.valore) == null) continue;
      // il primo dato: prima la Situazione (più indietro nel tempo), poi i report del CRM
      let da: { valore: number; mese: string } | undefined;
      for (const sc of storico?.canali ?? []) {
        const map = DA_SITUAZIONE[sc.id];
        if (!map || map.tipo !== c.tipo) continue;
        const sm = sc.metriche.find((m) => (map.metriche?.[m.id] ?? m.id) === id);
        const i = sm ? sm.valori.findIndex((v) => v != null) : -1;
        if (sm && i >= 0 && storico!.mesi[i] < mese) da = { valore: sm.valori[i]!, mese: storico!.mesi[i] };
      }
      for (const r of vecchi) {
        if (da && da.mese <= r.mese) break;
        const rc = r.dati.canali.find((x) => x.tipo === c.tipo && x.incluso);
        const v = rc ? numeroDi(valoreOggi(rc, id)?.valore) : null;
        if (v != null) {
          da = { valore: v, mese: r.mese };
          break;
        }
      }
      if (!da) continue;
      righe.push({
        id: `${c.tipo}-${id}`,
        tipo: c.tipo,
        nome: `${MODELLI_CANALE[c.tipo].nome} · ${oggi.nome.replace(" con i contenuti", "")}`,
        da: testoNumero(da.valore, da.valore % 1 ? 2 : 0),
        a: oggi.valore,
        meseDa: da.mese,
      });
    }
  }
  return righe.slice(0, 8);
}

/** La crescita in percentuale (null se non si può dire). */
export function pctCrescita(da: string, a: string): number | null {
  const x = numeroDi(da), y = numeroDi(a);
  if (x == null || y == null || x === 0) return null;
  return ((y - x) / x) * 100;
}

/** Il valore previsto della simulazione. */
export function previstoSim(r: RigaSimulazione): string {
  const o = numeroDi(r.oggi), p = numeroDi(r.pct);
  if (o == null || p == null) return "";
  const v = o * (1 + p / 100);
  return testoNumero(v, o % 1 ? 2 : 0);
}

/** La prima versione della pagina: crescita calcolata + simulazione sulle
 *  tre metriche più importanti (+20% di partenza, da ritoccare). */
export function propostaCrescita(
  d: DatiReport,
  mese: string,
  precedenti: ReportMensile[],
  storico?: StoricoSituazione,
): CrescitaReport {
  // nella pagina della crescita vanno i numeri CRESCIUTI (gli altri si
  // possono aggiungere a mano, ma non si propongono)
  const righe = calcolaCrescita(d, mese, precedenti, storico).filter((r) => (pctCrescita(r.da, r.a) ?? 0) > 0);
  const primo = righe.reduce<string | undefined>((m, r) => (!m || (r.meseDa && r.meseDa < m) ? r.meseDa : m), undefined);
  const base = righe.length
    ? righe
    : d.canali
        .filter((c) => c.incluso && c.tipo !== "campagna")
        .flatMap((c) =>
          (METRICHE_CRESCITA[c.tipo] ?? []).slice(0, 1).map((id) => {
            const m = valoreOggi(c, id);
            return m?.valore ? { id: `${c.tipo}-${id}`, tipo: c.tipo, nome: `${MODELLI_CANALE[c.tipo].nome} · ${m.nome}`, a: m.valore } : null;
          }),
        )
        .filter((x): x is { id: string; tipo: TipoCanale; nome: string; a: string } => !!x);
  return {
    incluso: true,
    intro: primo
      ? `Da ${meseReport(primo).toLowerCase()} a oggi il lavoro fatto insieme ha portato questi risultati.`
      : "Ecco come sono cresciuti i tuoi canali da quando lavoriamo insieme.",
    righe,
    simTitolo: d.consiglio?.titolo ? `Cosa può succedere con: ${d.consiglio.titolo}` : "Cosa può succedere nei prossimi mesi",
    simTesto:
      "Una stima di come potrebbero crescere i tuoi numeri con la proposta di questo mese, basata sull'andamento dei mesi scorsi e sui risultati che otteniamo di solito con questo servizio.",
    simOrizzonte: "nei prossimi 3 mesi",
    sim: base.slice(0, 4).map((r) => ({ id: r.id, tipo: r.tipo, nome: r.nome, oggi: r.a, pct: "20" })),
  };
}

// ── LO STORICO MESE PER MESE (28/11/2026): i grafici a colonne del PDF ──
// Per ogni numero del report gli ultimi mesi conosciuti: la Situazione del
// cliente (letta dai report di Canva) + i report mensili fatti nel CRM +
// il mese del report. Chiave «tipo:metrica» (es. «instagram:follower»).
export type PuntoSerie = { mese: string; valore: number };

export function serieStoriche(
  d: DatiReport,
  mese: string,
  precedenti: ReportMensile[],
  storico?: StoricoSituazione,
  quanti = 6,
): Record<string, PuntoSerie[]> {
  const out: Record<string, PuntoSerie[]> = {};
  const metti = (chiave: string, m: string, v: number | null | undefined) => {
    if (v == null || !Number.isFinite(v)) return;
    const s = (out[chiave] ??= []);
    const i = s.findIndex((x) => x.mese === m);
    if (i >= 0) s[i] = { mese: m, valore: v };
    else s.push({ mese: m, valore: v });
  };
  for (const sc of storico?.canali ?? []) {
    const map = DA_SITUAZIONE[sc.id];
    if (!map) continue;
    for (const sm of sc.metriche) {
      const id = map.metriche?.[sm.id] ?? sm.id;
      sm.valori.forEach((v, i) => {
        const m = storico!.mesi[i];
        if (m && m < mese) metti(`${map.tipo}:${id}`, m, v);
      });
    }
  }
  for (const r of precedenti.filter((x) => x.mese < mese)) {
    for (const c of r.dati.canali.filter((x) => x.incluso && x.tipo !== "campagna")) {
      if (c.inEvidenza) metti(`${c.tipo}:${c.inEvidenza.id}`, r.mese, numeroDi(c.inEvidenza.valore));
      c.metriche.forEach((m) => metti(`${c.tipo}:${m.id}`, r.mese, numeroDi(m.valore)));
    }
  }
  for (const c of d.canali.filter((x) => x.incluso && x.tipo !== "campagna")) {
    if (c.inEvidenza) metti(`${c.tipo}:${c.inEvidenza.id}`, mese, numeroDi(c.inEvidenza.valore));
    c.metriche.forEach((m) => metti(`${c.tipo}:${m.id}`, mese, numeroDi(m.valore)));
  }
  for (const k of Object.keys(out)) out[k] = out[k].sort((a, b) => a.mese.localeCompare(b.mese)).slice(-quanti);
  return out;
}

// ── IL MESE IN BREVE (28/11/2026, richiesta di Simone): il riepilogo di
// tutto quello che è stato fatto per il cliente nel mese, preso dal CRM:
// i contenuti del piano editoriale (per canale e con gli argomenti), gli
// step completati nel mese progetto per progetto, i lavori una tantum
// chiusi. Diventa il primo blocco delle Attività; si corregge come gli altri.
export type LavoroRiepilogo = {
  titolo: string;
  servizioCodice?: string;
  numeroGiro?: number;
  completatoAt?: string;
  sezioni?: { step: { testo: string; fatto: boolean; fattoAt?: string }[] }[];
};
export type PianoRiepilogo = {
  mese: string;
  servizioNome?: string;
  righe: { stato: string; canali?: string[]; argomento?: string; data?: string }[];
};

const NOME_CANALE_PED: Record<string, string> = {
  facebook: "Facebook", instagram: "Instagram", linkedin: "LinkedIn", tiktok: "TikTok",
  google: "Google", gbp: "Google Business Profile", blog: "Blog", newsletter: "Newsletter",
  telegram: "Telegram", youtube: "YouTube",
};

export const TITOLO_RIEPILOGO = "IL MESE IN BREVE";

export function riepilogoDelMese(mese: string, lavori: LavoroRiepilogo[], piani: PianoRiepilogo[]): string {
  const righe: string[] = [];
  // 1. il piano editoriale del mese
  const contenuti = piani.filter((p) => p.mese === mese).flatMap((p) => p.righe);
  if (contenuti.length) {
    const usciti = contenuti.filter((r) => r.stato === "pubblicato" || r.stato === "programmato");
    const base = usciti.length ? usciti : contenuti;
    const perCanale = new Map<string, number>();
    for (const r of base) for (const c of r.canali ?? []) perCanale.set(c, (perCanale.get(c) ?? 0) + 1);
    const canali = [...perCanale]
      .sort((a, b) => b[1] - a[1])
      .map(([c, n]) => `${NOME_CANALE_PED[c.toLowerCase()] ?? c} ${n}`)
      .join(", ");
    const argomenti = [...new Set(base.map((r) => r.argomento?.trim()).filter((x): x is string => !!x))].slice(0, 5);
    righe.push(
      `- ${usciti.length ? "Pubblicati" : "Preparati"} **${base.length} contenuti** del piano editoriale` +
        (canali ? ` (${canali})` : "") +
        (argomenti.length ? `, sui temi: ${argomenti.join(", ")}.` : "."),
    );
  }
  // 2. gli step completati nel mese, progetto per progetto
  const nelMese = (d?: string) => !!d && d.slice(0, 7) === mese;
  for (const l of lavori) {
    if (l.servizioCodice === "REPORT") continue;
    const fatti = (l.sezioni ?? []).flatMap((s) => s.step).filter((s) => s.fatto && nelMese(s.fattoAt));
    if (!fatti.length) continue;
    // «Pubblicazione post 1…5» → «Pubblicazione post (5)»
    const gruppi = new Map<string, number>();
    for (const s of fatti) {
      const chiave = s.testo.replace(/\s*\d+\s*$/, "").replace(/\s+/g, " ").trim();
      gruppi.set(chiave, (gruppi.get(chiave) ?? 0) + 1);
    }
    const voci = [...gruppi].map(([t, n]) => (n > 1 ? `${t} (${n})` : t));
    const titolo = l.titolo.replace(/\s*·.*$/, "").trim();
    righe.push(`- **${titolo}**: ${voci.slice(0, 6).join(", ")}${voci.length > 6 ? ` e altre ${voci.length - 6} attività` : ""}.`);
  }
  // 3. i lavori una tantum chiusi nel mese
  for (const l of lavori) {
    if (l.numeroGiro == null && l.servizioCodice !== "REPORT" && nelMese(l.completatoAt))
      righe.push(`- Completato il lavoro **${l.titolo.replace(/\s*·.*$/, "").trim()}**.`);
  }
  return [...new Set(righe)].join("\n");
}
