"use client";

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
  codice: string;
  nome: string;
  ricorrenza: Ricorrenza;
  prezzoNetto: number | null;
  quantita: number;
  descrizione?: string; // testo che il cliente legge sotto la voce
  iva?: number; // % IVA della riga (senza indicazione vale il 22%)
  /** Scadenza pattuita per QUESTA voce: parte da quella del preventivo e
   *  poi si può cambiare riga per riga (progetti diversi, tempi diversi). */
  scadenza?: string;
  // Sconto DI RIGA (dall'anagrafica Sconti del Super Admin, oppure scritto a
  // mano). Si salva anche la percentuale, non solo l'id: così un preventivo
  // già inviato non cambia valore se poi quello sconto viene modificato.
  scontoId?: string;
  scontoPct?: number;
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
  inviatoA?: Destinazione;
  inviatoAt?: string;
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

export function addRiga(r: Omit<RigaPreventivo, "quantita">) {
  const d = read();
  const esiste = d.righe.find((x) => x.codice === r.codice);
  const righe = esiste
    ? d.righe.map((x) =>
        x.codice === r.codice ? { ...x, quantita: x.quantita + 1 } : x,
      )
    : // la voce nuova nasce con la scadenza del preventivo
      [...d.righe, { ...r, quantita: 1, scadenza: r.scadenza ?? d.scadenza }];
  write({ ...d, righe, inviatoA: undefined, inviatoAt: undefined });
}

export function setQuantita(codice: string, q: number) {
  const d = read();
  if (q <= 0) {
    write({ ...d, righe: d.righe.filter((x) => x.codice !== codice) });
    return;
  }
  write({
    ...d,
    righe: d.righe.map((x) => (x.codice === codice ? { ...x, quantita: q } : x)),
  });
}

export function removeRiga(codice: string) {
  const d = read();
  write({ ...d, righe: d.righe.filter((x) => x.codice !== codice) });
}

/** Modifica un campo qualsiasi della riga (nome, descrizione, prezzo, IVA…). */
export function aggiornaRiga(codice: string, patch: Partial<RigaPreventivo>) {
  const d = read();
  write({
    ...d,
    righe: d.righe.map((x) => (x.codice === codice ? { ...x, ...patch } : x)),
  });
}

/**
 * Voce scritta a mano, non presa dal listino: prende un codice suo (LIB-…)
 * così resta distinguibile e non si mescola con i servizi dell'anagrafica.
 */
export function addRigaLibera(): string {
  const d = read();
  let codice = `LIB-${crypto.randomUUID().slice(0, 4).toUpperCase()}`;
  // il codice è chiave insieme al preventivo: se per sfortuna esce uguale
  // a una riga già presente, se ne pesca un altro
  while (d.righe.some((x) => x.codice === codice))
    codice = `LIB-${crypto.randomUUID().slice(0, 4).toUpperCase()}`;
  write({
    ...d,
    righe: [
      ...d.righe,
      {
        codice,
        nome: "",
        ricorrenza: "una_tantum",
        prezzoNetto: null,
        quantita: 1,
        scadenza: d.scadenza,
      },
    ],
    inviatoA: undefined,
    inviatoAt: undefined,
  });
  return codice;
}

export function setRicorrenzaRiga(codice: string, ricorrenza: Ricorrenza) {
  const d = read();
  write({
    ...d,
    righe: d.righe.map((x) => (x.codice === codice ? { ...x, ricorrenza } : x)),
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
/** Sconto FINALE, applicato su tutto il preventivo. */
export function setSconto(scontoId: string) {
  write({ ...read(), scontoId });
}

/** Sconto DI RIGA: si salva l'id scelto e la sua percentuale del momento. */
export function setScontoRiga(codice: string, scontoId: string, pct: number) {
  const d = read();
  write({
    ...d,
    righe: d.righe.map((x) =>
      x.codice === codice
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
 * Scadenza generale del preventivo. Si porta dietro le righe: quelle che
 * seguivano la vecchia data si aggiornano, quelle a cui hai messo una data
 * tua restano come stanno.
 */
export function setScadenza(scadenza: string) {
  const d = read();
  const nuova = scadenza || undefined;
  const vecchia = d.scadenza;
  write({
    ...d,
    scadenza: nuova,
    righe: d.righe.map((r) =>
      !r.scadenza || r.scadenza === vecchia ? { ...r, scadenza: nuova } : r,
    ),
  });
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
export function inviaA(dest: Destinazione, at: string) {
  write({ ...read(), inviatoA: dest, inviatoAt: at });
}
/** Le righe nuove tutte insieme: serve al salvataggio, quando le voci
 *  libere vengono registrate in catalogo e cambiano codice. */
export function sostituisciRighe(righe: RigaPreventivo[]) {
  write({ ...read(), righe });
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
export function caricaPreventivo(p: {
  id: string;
  righe: RigaPreventivo[];
  cliente: string;
  contattoId?: string;
  scadenza?: string;
  durataMesi?: number;
  scontoId?: string;
  destinazione?: Destinazione;
  data?: string;
  inviatoAt?: string;
}) {
  write({
    righe: p.righe.map((r) => ({ ...r })),
    cliente: p.cliente,
    clienteId: p.contattoId,
    scadenza: p.scadenza,
    durataMesi: p.durataMesi,
    scontoId: p.scontoId ?? "",
    inviatoA: p.destinazione,
    // la data di invio VERA se c'è; per i record vecchi resta quella storica
    inviatoAt: p.inviatoAt ?? p.data,
    idArchivio: p.id,
  });
}

/**
 * DUPLICA un preventivo dell'archivio (27/08/2026): le voci — con prezzi,
 * descrizioni, IVA, quantità e ricorrenze — diventano una bozza NUOVA,
 * senza cliente e senza date, da riusare per un preventivo simile.
 * Al salvataggio nasce un record SUO (numero, data e stato «Da finire»);
 * l'originale non si tocca. Gli SCONTI non viaggiano con la copia (di riga
 * né finale): erano su misura per quel cliente, e chi duplica senza vedere
 * i prezzi non si accorgerebbe di star scontando — si rimettono a mano.
 */
export function duplicaPreventivo(p: {
  righe: RigaPreventivo[];
  durataMesi?: number;
}) {
  write({
    righe: p.righe.map((r) => ({
      ...r,
      scadenza: undefined,
      scontoId: undefined,
      scontoPct: undefined,
    })),
    cliente: "",
    clienteId: undefined,
    scadenza: undefined,
    durataMesi: p.durataMesi,
    scontoId: "",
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
