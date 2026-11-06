"use client";
import type { ObiettiviPreventivo } from "@/lib/obiettivi-store";

// Store LOCALE del "preventivo in composizione" (bozza). Nessun database.
import { useSyncExternalStore } from "react";
import { salvaLocale, leggiLocale, rimuoviLocale } from "@/lib/storage-sicuro";

export type Ricorrenza =
  | "una_tantum"
  | "mensile"
  | "trimestrale"
  | "semestrale"
  | "annuale";
export type Destinazione = "cliente" | "capo" | "venditore";

export const RICORRENZE: Ricorrenza[] = [
  "una_tantum",
  "mensile",
  "trimestrale",
  "semestrale",
  "annuale",
];
export const RIC_LABELS: Record<Ricorrenza, string> = {
  una_tantum: "Una tantum",
  mensile: "Canone mensile",
  trimestrale: "Canone trimestrale",
  semestrale: "Canone semestrale",
  annuale: "Canone annuale",
};

export type RigaPreventivo = {
  // LA CHIAVE DELLA RIGA (10/09/2026): prima era il codice prodotto, quindi
  // lo stesso prodotto non poteva stare su due righe — «Aggiungi» sommava la
  // quantità. Ora ogni riga ha una chiave sua: lo stesso servizio può
  // comparire più volte con descrizione e prezzo diversi (richiesta utente).
  id?: string;
  codice: string;
  nome: string;
  ricorrenza: Ricorrenza;
  prezzoNetto: number | null;
  quantita: number;
  descrizione?: string; // testo che il cliente legge sotto la voce
  /** CODICE DI RIFERIMENTO (19/09/2026, richiesta dell'utente): un codice
   *  libero scritto a mano accanto a quello del prodotto — il riferimento
   *  del cliente, del fornitore, di un ordine. Solo testo, niente logica. */
  codiceRiferimento?: string;
  iva?: number; // % IVA della riga (senza indicazione vale il 22%)
  // Sconto DI RIGA (dall'anagrafica Sconti del Super Admin, oppure scritto a
  // mano). Si salva anche la percentuale, non solo l'id: così un preventivo
  // già inviato non cambia valore se poi quello sconto viene modificato.
  scontoId?: string;
  scontoPct?: number;
  /** IL PERIODO DELLA VOCE corretto a mano (24/10/2026, blocco 109): senza,
   *  si calcola dal pagamento e dalle date del contratto (periodo-voce.ts).
   *  Non cambia prezzi, PDF, giri né step. */
  periodo?: PeriodoVoce;
  /** LA SCADENZA DELLA VOCE (06/11/2026, blocco 124): facoltativa. I suoi
   *  progetti nascono con questa data in sveglia («quando?»); se cambia, si
   *  spostano quelli ancora aperti. Senza, restano senza data («quando?»).
   *  I giri mensili non la usano. */
  scadenza?: string;
};

/** Ogni quanto si ripete una voce (il suo periodo, non il pagamento). */
export type OgniVoce = "una_volta" | "mese" | "trimestre" | "semestre" | "anno";
export type PeriodoVoce = {
  ogni?: OgniVoce;
  /** date «aaaa-mm-gg» scritte a mano: vincono su quelle del contratto */
  inizio?: string;
  fine?: string;
  /** «va bene così» detto una volta dalla Proprietà */
  confermatoDa?: string;
  confermatoAt?: string;
  /** LE RISPOSTE DELLA CODA DECISIONI (24/10/2026, fase 5): per ogni
   *  rinnovo («perData», aaaa-mm-gg) cosa si è risposto e chi */
  esiti?: EsitoVoce[];
  /** la voce disdetta: dal rinnovo di questa data non si rinnova più */
  disdettaDal?: string;
};

export type EsitoVoce = {
  perData: string;
  domanda: "disdetta" | "privacy";
  /** disdetta: «confermato» | «disdetto» · privacy: «uguali» | «cambiati» | «teniamo» */
  esito: string;
  daNome?: string;
  at: string;
};

// IVA: 22% è quella normale; le altre servono per i casi particolari.
export const IVA_DEFAULT = 22;
export const ALIQUOTE_IVA = [22, 10, 5, 4, 0];

// ── VALIDITÀ DELL'OFFERTA (regola di casa, 24/08/2026) ──────────────────
// Ogni preventivo vale 15 GIORNI dalla data di emissione: la data si
// CALCOLA (niente campo da compilare), così vale per tutti i preventivi,
// anche quelli già emessi.
export const GIORNI_VALIDITA_OFFERTA = 15;
export function validitaOfferta(dataEmissione: string | Date): Date {
  const d = new Date(dataEmissione);
  d.setDate(d.getDate() + GIORNI_VALIDITA_OFFERTA);
  return d;
}

export const ivaDi = (r: RigaPreventivo) => r.iva ?? IVA_DEFAULT;

/** Imponibile di una riga: prezzo × quantità meno il suo sconto di riga. */
export function imponibileRiga(r: RigaPreventivo): number {
  const lordo = (r.prezzoNetto ?? 0) * r.quantita;
  return lordo * (1 - (r.scontoPct ?? 0) / 100);
}

/** Importo totale della riga: imponibile + la sua IVA. */
export function totaleRiga(r: RigaPreventivo): number {
  return imponibileRiga(r) * (1 + ivaDi(r) / 100);
}

/** Imponibile di tutte le righe (sconti di riga applicati, sconto finale no). */
export function imponibileRighe(righe: RigaPreventivo[]): number {
  return righe.reduce((s, r) => s + imponibileRiga(r), 0);
}

/**
 * I totali del preventivo: imponibile, sconto finale, IVA (calcolata riga per
 * riga sulla sua aliquota) e totale da pagare. Unico punto di verità, usato
 * dal costruttore, dai PDF, dall'elenco e dai report.
 */
export function totaliPreventivo(
  righe: RigaPreventivo[],
  scontoFinalePct = 0,
) {
  const fattore = 1 - (scontoFinalePct || 0) / 100;
  let imponibile = 0;
  let iva = 0;
  for (const r of righe) {
    const imp = imponibileRiga(r) * fattore;
    imponibile += imp;
    iva += (imp * ivaDi(r)) / 100;
  }
  const lordo = imponibileRighe(righe);
  return {
    lordo, // prima dello sconto finale
    sconto: lordo - imponibile,
    imponibile, // dopo lo sconto finale
    iva,
    totale: imponibile + iva,
  };
}

export type Preventivo = {
  righe: RigaPreventivo[];
  cliente: string; // nome (azienda/referente)
  clienteId?: string; // collegamento all'anagrafica Contatto
  scadenza?: string; // ISO (data): entro quando il lavoro andrà ESEGUITO
  /** Durata del contratto in MESI: è il numero che finisce nella zona verde
   *  del contratto compilato (vedi contratto-compila.ts). */
  durataMesi?: number;
  scontoId: string; // sconto FINALE su tutto ("" = nessuno)
  // SCONTO FINALE SCRITTO A MANO (10/09/2026, richiesta utente: «1,91%»,
  // che in tendina non c'è): vale quando scontoId = SCONTO_PERSONALIZZATO
  scontoPct?: number;
  inviatoA?: Destinazione;
  inviatoAt?: string;
  /**
   * SENZA I RAGGRUPPAMENTI PER PAGAMENTO (21/09/2026, richiesta dell'utente).
   * Di norma il documento divide le voci in «Una tantum», «Canone annuale»…
   * e il riepilogo fa un totale per ciascuno. Con questo acceso le voci
   * escono tutte di seguito, nell'ordine del preventivo, e il riepilogo fa
   * un totale unico. È una scelta DI QUESTO preventivo: si salva con lui e
   * si cambia risalvandolo.
   */
  senzaRaggruppamenti?: boolean;
  /**
   * CONDIZIONI DI PAGAMENTO (21/09/2026, richiesta dell'utente): il testo
   * che va in fondo al documento. Arriva precompilato — prima si guarda
   * l'anagrafica del cliente, poi lo standard di Super Admin — ma qui si
   * può cambiare, e salvando diventa di QUESTO preventivo: cambiare domani
   * lo standard non tocca i preventivi già fatti.
   */
  condizioniPagamento?: string;
  /** la MODALITÀ DI PAGAMENTO scelta dalla tendina (25/10/2026, fase 3):
   *  il testo qui sopra lo scrive lei */
  modalitaId?: string;
  /** gli obiettivi del cliente (18/10/2026): da qui il CRM propone i prodotti */
  obiettivi?: ObiettiviPreventivo;
  /** se presente si sta MODIFICANDO un preventivo già in archivio */
  idArchivio?: string;
};

const KEY = "crm-preventivo-draft";
const EMPTY: Preventivo = { righe: [], cliente: "", clienteId: undefined, scontoId: "" };
let cache: Preventivo | null = null;
const listeners = new Set<() => void>();

function read(): Preventivo {
  if (cache) return cache;
  if (typeof window === "undefined") return EMPTY;
  try {
    cache = {
      ...EMPTY,
      ...(JSON.parse(leggiLocale(KEY) || "{}") as Partial<Preventivo>),
    };
    cache = { ...cache, righe: conChiave(cache.righe) };
  } catch {
    cache = { ...EMPTY };
  }
  return cache ?? EMPTY;
}

function write(next: Preventivo) {
  cache = next;
  if (typeof window !== "undefined")
    salvaLocale(KEY, JSON.stringify(next));
  listeners.forEach((l) => l());
}

// SEMPRE UNA RIGA NUOVA (10/09/2026): lo stesso prodotto può comparire più
// volte, con la sua variante di descrizione e il suo prezzo. Prima, se il
// codice c'era già, si limitava ad aumentare la quantità.
export function addRiga(r: Omit<RigaPreventivo, "quantita">, quantita = 1) {
  const d = read();
  const righe = [...d.righe, { ...r, id: crypto.randomUUID(), quantita: Math.max(1, quantita) }];
  write({ ...d, righe, inviatoA: undefined, inviatoAt: undefined });
}

export function setQuantita(rigaId: string, q: number) {
  const d = read();
  if (q <= 0) {
    write({ ...d, righe: d.righe.filter((x) => x.id !== rigaId) });
    return;
  }
  write({
    ...d,
    righe: d.righe.map((x) => (x.id === rigaId ? { ...x, quantita: q } : x)),
  });
}

export function removeRiga(rigaId: string) {
  const d = read();
  write({ ...d, righe: d.righe.filter((x) => x.id !== rigaId) });
}

/** Modifica un campo qualsiasi della riga (nome, descrizione, prezzo, IVA…). */
export function aggiornaRiga(rigaId: string, patch: Partial<RigaPreventivo>) {
  const d = read();
  write({
    ...d,
    righe: d.righe.map((x) => (x.id === rigaId ? { ...x, ...patch } : x)),
  });
}

// La «voce libera» (codici LIB-…) NON esiste più (27/08/2026, richiesta
// utente): un prodotto nuovo si CREA in Prodotti/Servizi con la scheda
// completa — ore, gruppo, sezioni servono ai progetti calendarizzati — e
// si torna al preventivo con la voce già collegata (?aggiungi=<codice>).
// Le righe LIB- dei preventivi vecchi restano leggibili come sempre.

export function setRicorrenzaRiga(rigaId: string, ricorrenza: Ricorrenza) {
  const d = read();
  write({
    ...d,
    righe: d.righe.map((x) => (x.id === rigaId ? { ...x, ricorrenza } : x)),
  });
}

// Testo libero: scollega dall'anagrafica.
export function setCliente(cliente: string) {
  write({ ...read(), cliente, clienteId: undefined });
}
// Collega il preventivo a un contatto esistente (nome + id).
export function collegaContatto(clienteId: string, cliente: string) {
  write({ ...read(), clienteId, cliente });
}
/** La voce «Personalizzato» della tendina dello sconto finale. */
export const SCONTO_PERSONALIZZATO = "personalizzato";

/** La percentuale dello sconto finale, da dove viene (anagrafica o a mano). */
export function pctScontoFinale(
  p: Pick<Preventivo, "scontoId" | "scontoPct">,
  sconti: { id: string; percentuale: number }[],
): number {
  if (p.scontoId === SCONTO_PERSONALIZZATO) return p.scontoPct ?? 0;
  return sconti.find((s) => s.id === p.scontoId)?.percentuale ?? 0;
}

/** Sconto FINALE, applicato su tutto il preventivo. */
export function setSconto(scontoId: string) {
  const d = read();
  write({
    ...d,
    scontoId,
    // scegliendo una voce dell'anagrafica la percentuale a mano si azzera
    scontoPct: scontoId === SCONTO_PERSONALIZZATO ? d.scontoPct : undefined,
  });
}

/** Sconto finale scritto a mano: percentuale libera, anche con la virgola. */
export function setScontoPersonalizzato(pct: number | undefined) {
  write({
    ...read(),
    scontoId: SCONTO_PERSONALIZZATO,
    scontoPct: pct == null ? undefined : Math.min(100, Math.max(0, pct)),
  });
}

/** Sconto DI RIGA: si salva l'id scelto e la sua percentuale del momento. */
export function setScontoRiga(rigaId: string, scontoId: string, pct: number) {
  const d = read();
  write({
    ...d,
    righe: d.righe.map((x) =>
      x.id === rigaId
        ? {
            ...x,
            scontoId: scontoId || undefined,
            scontoPct: scontoId ? pct : undefined,
          }
        : x,
    ),
  });
}
/**
 * LA SOLA DATA DEL PREVENTIVO (28/08/2026): «Scadenza esecuzione lavori».
 * È la consegna delle voci una tantum e delle campagne, e la scadenza
 * dell'intero contratto sui canoni — NON la partenza dei giri, che dal
 * 31/08/2026 è il mese in cui si accetta. Le singole voci non hanno più
 * una data loro: c'era, ed è stata tolta perché faceva solo confusione.
 */
export function setScadenza(scadenza: string) {
  write({ ...read(), scadenza: scadenza || undefined });
}
/**
 * Durata del contratto in mesi. Vuoto = non concordata (il contratto non si
 * può compilare senza). Numeri interi, minimo 1.
 */
export function setDurataMesi(mesi: number | null) {
  const d = read();
  write({
    ...d,
    durataMesi: mesi != null && mesi > 0 ? Math.round(mesi) : undefined,
  });
}
/**
 * Il testo delle condizioni di pagamento, in fondo al documento.
 *
 * ⚠️ IL VUOTO SI SCRIVE, NON SI CANCELLA: qui si salva anche la stringa
 * vuota. «Mai compilato» (nulla) e «svuotato apposta» ("") sono due cose
 * diverse — solo sul primo scatta il precompilato dall'anagrafica o dallo
 * standard, altrimenti il testo che hai tolto tornerebbe da solo.
 */
/** Gli obiettivi del cliente (18/10/2026). */
export function setObiettivi(obiettivi: ObiettiviPreventivo | undefined) {
  write({ ...read(), obiettivi });
}
export function setCondizioniPagamento(testo: string) {
  write({ ...read(), condizioniPagamento: testo });
}
/** La modalità di pagamento dalla tendina: il testo del documento lo scrive lei. */
export function setModalitaPagamento(modalitaId: string, testo: string) {
  write({ ...read(), modalitaId, condizioniPagamento: testo });
}
/** Con o senza i raggruppamenti per pagamento nel documento finale. */
export function setSenzaRaggruppamenti(senza: boolean) {
  write({ ...read(), senzaRaggruppamenti: senza || undefined });
}
export function inviaA(dest: Destinazione, at: string) {
  write({ ...read(), inviatoA: dest, inviatoAt: at });
}
/** Aggancia la bozza al record d'archivio appena creato. */
export function setIdArchivio(idArchivio: string) {
  write({ ...read(), idArchivio });
}
export function resetPreventivo() {
  write({ ...EMPTY });
}

/**
 * Riapre un preventivo dell'archivio per modificarlo: i suoi dati diventano
 * la bozza in composizione e restano agganciati al record originale.
 */
// Le righe di ieri (e quelle rilette dal database) non hanno la chiave:
// gliela si dà qui, una volta, prima di lavorarci.
function conChiave(righe: RigaPreventivo[] | undefined): RigaPreventivo[] {
  return (righe ?? []).map((r) => (r.id ? r : { ...r, id: crypto.randomUUID() }));
}

export function caricaPreventivo(p: {
  id: string;
  righe: RigaPreventivo[];
  cliente: string;
  contattoId?: string;
  scadenza?: string;
  durataMesi?: number;
  scontoId?: string;
  scontoPct?: number;
  destinazione?: Destinazione;
  data?: string;
  inviatoAt?: string;
  senzaRaggruppamenti?: boolean;
  condizioniPagamento?: string;
  modalitaId?: string;
  obiettivi?: ObiettiviPreventivo;
}) {
  write({
    righe: conChiave(p.righe),
    cliente: p.cliente,
    clienteId: p.contattoId,
    scadenza: p.scadenza,
    durataMesi: p.durataMesi,
    // la scelta su come impaginarlo viaggia col preventivo
    senzaRaggruppamenti: p.senzaRaggruppamenti || undefined,
    condizioniPagamento: p.condizioniPagamento || undefined,
    modalitaId: p.modalitaId,
    obiettivi: p.obiettivi,
    // un preventivo archiviato senza voce dell'anagrafica ma con una
    // percentuale era stato scontato a mano: si riapre così
    scontoId: p.scontoId ?? (p.scontoPct ? SCONTO_PERSONALIZZATO : ""),
    scontoPct: p.scontoId ? undefined : p.scontoPct || undefined,
    inviatoA: p.destinazione,
    // la data di invio VERA se c'è; per i record vecchi resta quella storica
    inviatoAt: p.inviatoAt ?? p.data,
    idArchivio: p.id,
  });
}

/**
 * DUPLICA un preventivo dell'archivio (27/08/2026): le voci diventano una
 * bozza NUOVA — prezzi, descrizioni, IVA, quantità, ricorrenze e SCONTI,
 * quelli di riga e quello finale (31/08/2026: l'utente li vuole tutti,
 * «si duplichi tutto»). Restano da rimettere solo il cliente e la data.
 * Al salvataggio nasce un record SUO (numero, data e stato «Da finire»);
 * l'originale non si tocca.
 */
export function duplicaPreventivo(p: {
  righe: RigaPreventivo[];
  durataMesi?: number;
  scontoId?: string;
  scontoPct?: number;
}) {
  write({
    // codici NUOVI per le voci (17/10/2026): il codice fisso è della voce di
    // QUEL preventivo, la copia non deve portarsi dietro quelli dell'originale
    righe: (p.righe ?? []).map((r) => ({ ...r, id: crypto.randomUUID() })),
    cliente: "",
    clienteId: undefined,
    scadenza: undefined,
    durataMesi: p.durataMesi,
    // un preventivo archiviato senza voce dell'anagrafica ma con una
    // percentuale era stato scontato a mano: si riapre così
    scontoId: p.scontoId ?? (p.scontoPct ? SCONTO_PERSONALIZZATO : ""),
    scontoPct: p.scontoId ? undefined : p.scontoPct || undefined,
  });
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}
export function usePreventivo(): Preventivo {
  return useSyncExternalStore(
    subscribe,
    () => read(),
    () => EMPTY,
  );
}

// Totali per ricorrenza (netto). L'IVA si applica in visualizzazione.
export function totaliPerRicorrenza(righe: RigaPreventivo[]) {
  const t: Record<Ricorrenza, number> = {
    una_tantum: 0,
    mensile: 0,
    trimestrale: 0,
    semestrale: 0,
    annuale: 0,
  };
  for (const r of righe) {
    if (r.prezzoNetto != null) t[r.ricorrenza] += imponibileRiga(r);
  }
  return t;
}

/** L'AZIENDA RINOMINATA (13/10/2026): anche il preventivo aperto in
 *  bozza prende il nome nuovo. Prima un preventivo aperto PRIMA della
 *  rinomina, salvato DOPO, rimetteva il nome vecchio su preventivo,
 *  progetti e PED. */
export function rinominaAziendaInBozza(
  aziendaId: string,
  nuovo: string,
  _vecchio: string,
  prova = false,
): number {
  const d = read();
  const nome = nuovo.trim();
  if (!nome || d.clienteId !== aziendaId || d.cliente === nome) return 0;
  if (!prova) write({ ...d, cliente: nome });
  return 1;
}

/** L'UNIONE DI DUE AZIENDE (13/10/2026): il preventivo aperto in bozza
 *  passa all'azienda che resta. */
export function spostaAziendaInBozza(
  daId: string,
  inId: string,
  nome: string,
  prova = false,
): number {
  const d = read();
  if (!daId || d.clienteId !== daId || daId === inId) return 0;
  if (!prova) write({ ...d, clienteId: inId, cliente: nome.trim() || d.cliente });
  return 1;
}
