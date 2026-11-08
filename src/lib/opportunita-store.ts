"use client";
import { spostaInElenco } from "@/lib/nome-azienda-copie";
import { rinominaInElenco } from "@/lib/nome-azienda-copie";

// LE OPPORTUNITÀ (09/09/2026) — un contatto a freddo (o un'azienda) che si
// muove su una delle nostre AREE OPERATIVE: Privacy, Siti Web, Grafica…
// Un contatto può avere più opportunità aperte, una per area, e ognuna ha
// la sua TIMELINE: gli step fatti e quelli in programma (sono le voci del
// diario, `interazioni-store`, agganciate con `opportunitaId`).
// Si chiude «vinta» (di solito con un preventivo accettato) o «persa» (col
// motivo, che serve alle statistiche). Nel database è la tabella
// `opportunita` (blocco 28).
import { useSyncExternalStore } from "react";
import { salvaLocale, leggiLocale, onScrittaAltrove } from "@/lib/storage-sicuro";
import { firma } from "@/lib/team-store";

export type StatoOpportunita = "aperta" | "vinta" | "persa";

export const STATI_OPPORTUNITA: StatoOpportunita[] = ["aperta", "vinta", "persa"];
export const STATO_OPPORTUNITA_LABELS: Record<StatoOpportunita, string> = {
  aperta: "Aperta",
  vinta: "Vinta",
  persa: "Persa",
};
export const STATO_OPPORTUNITA_BADGE: Record<StatoOpportunita, string> = {
  aperta: "bg-blue-100 text-blue-700",
  vinta: "bg-emerald-100 text-emerald-700",
  persa: "bg-red-100 text-red-700",
};

/**
 * LA FASE (decisa con l'utente il 09/09/2026, cinque più le chiusure):
 * risponde a «dove siamo con questo?». Due sole si mettono a mano
 * (Qualificato, In negoziazione); le altre si muovono da sole: il primo
 * step scritto porta a In contatto, un preventivo per l'azienda porta a
 * Preventivo, Accettato SÌ/NO chiudono vinta/persa. Le fasi scartate
 * apposta: «Incontro fissato» è uno step in programma, «Da ricontattare»
 * è il «risentire il», «in preparazione/presentato» lo dice il preventivo.
 */
export type FaseOpportunita =
  | "nuovo"
  | "in_contatto"
  | "qualificato"
  | "preventivo"
  | "negoziazione";

export const FASI_OPPORTUNITA: FaseOpportunita[] = [
  "nuovo",
  "in_contatto",
  "qualificato",
  "preventivo",
  "negoziazione",
];
export const FASE_LABELS: Record<FaseOpportunita, string> = {
  nuovo: "Nuovo",
  in_contatto: "In contatto",
  qualificato: "Qualificato",
  preventivo: "Preventivo",
  negoziazione: "In negoziazione",
};
export const FASE_BADGE: Record<FaseOpportunita, string> = {
  nuovo: "bg-slate-100 text-slate-600",
  in_contatto: "bg-sky-100 text-sky-700",
  qualificato: "bg-violet-100 text-violet-700",
  preventivo: "bg-amber-100 text-amber-800",
  negoziazione: "bg-orange-100 text-orange-800",
};
/** le fasi che mette il venditore a mano; le altre si muovono da sole */
export const FASI_A_MANO: FaseOpportunita[] = ["qualificato", "negoziazione"];

export type Opportunita = {
  id: string;
  /** la persona (tabella `contatti`) — quasi sempre c'è */
  personaId?: string;
  personaNome?: string;
  /** l'azienda (tabella `aziende`) — quella della persona, o da sola */
  aziendaId?: string;
  aziendaNome?: string;
  /** l'area operativa su cui ci si muove (id + nome fotografato) */
  areaId?: string;
  areaNome: string;
  stato: StatoOpportunita;
  /** a che punto è, finché è aperta (manca = Nuovo) */
  fase?: FaseOpportunita;
  motivoPerdita?: string;
  note?: string;
  /** quanto vale in euro, anche a occhio (08/11/2026, blocco 126) */
  valore?: number;
  /** da dove arriva il contatto: passaparola, sito, fiera… (blocco 126) */
  fonte?: string;
  /** il preventivo che l'ha chiusa, se c'è */
  preventivoId?: string;
  apertaIl: string; // ISO
  chiusaIl?: string; // ISO
  creatoDaId?: string;
  creatoDaNome?: string;
  createdAt: string;
};

const KEY = "crm-opportunita";
const EMPTY: Opportunita[] = [];
let cache: Opportunita[] | null = null;
const listeners = new Set<() => void>();
// un'altra scheda ha scritto: si butta la copia in memoria e si rilegge
onScrittaAltrove(KEY, () => {
  cache = null;
  listeners.forEach((l) => l());
});

function read(): Opportunita[] {
  if (cache) return cache;
  if (typeof window === "undefined") return EMPTY;
  try {
    cache = JSON.parse(leggiLocale(KEY) || "[]") as Opportunita[];
  } catch {
    cache = [];
  }
  return cache;
}

function write(next: Opportunita[]) {
  cache = next;
  if (typeof window !== "undefined") salvaLocale(KEY, JSON.stringify(next));
  listeners.forEach((l) => l());
}

export function addOpportunita(
  o: Omit<Opportunita, "id" | "createdAt" | "apertaIl" | "stato"> & {
    stato?: StatoOpportunita;
  },
): Opportunita {
  const adesso = new Date().toISOString();
  const item: Opportunita = {
    ...firma(),
    ...o,
    stato: o.stato ?? "aperta",
    id: crypto.randomUUID(),
    apertaIl: adesso,
    createdAt: adesso,
  };
  write([item, ...read()]);
  return item;
}

export function updateOpportunita(id: string, patch: Partial<Opportunita>) {
  write(read().map((o) => (o.id === id ? { ...o, ...patch } : o)));
}

export function removeOpportunita(id: string) {
  write(read().filter((o) => o.id !== id));
}

/** La fase di un'opportunità aperta (manca = Nuovo). */
export function faseDi(o: Opportunita): FaseOpportunita {
  return o.fase ?? "nuovo";
}

/** Com'è messa, in una parola: la fase se è aperta, altrimenti Vinta/Persa. */
export function faseLeggibile(o: Opportunita): string {
  return o.stato === "aperta"
    ? FASE_LABELS[faseDi(o)]
    : STATO_OPPORTUNITA_LABELS[o.stato];
}

/**
 * Le fasi AUTOMATICHE vanno solo in avanti: se il venditore ha già messo
 * «Qualificato», il primo step scritto non lo riporta a «In contatto».
 */
export function avanzaFase(id: string, fase: FaseOpportunita) {
  const o = read().find((x) => x.id === id);
  if (!o || o.stato !== "aperta") return;
  if (FASI_OPPORTUNITA.indexOf(fase) > FASI_OPPORTUNITA.indexOf(faseDi(o)))
    updateOpportunita(id, { fase });
}

/** Le opportunità di una persona o di un'azienda: quando si cancella lei. */
export function rimuoviOpportunitaDi(di: {
  personaId?: string;
  aziendaId?: string;
}) {
  const resto = read().filter(
    (o) =>
      !(
        (di.personaId && o.personaId === di.personaId) ||
        (di.aziendaId && o.aziendaId === di.aziendaId)
      ),
  );
  if (resto.length !== read().length) write(resto);
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

/** Tutte le opportunità (dalla più recente). */
export function useOpportunita(): Opportunita[] {
  return useSyncExternalStore(
    subscribe,
    () => read(),
    () => EMPTY,
  );
}

/** Lettura secca per moduli non-React. */
export function opportunitaTutte(): Opportunita[] {
  return read();
}

/** Le opportunità di una persona o di un'azienda (aperte prima). */
export function opportunitaDi(
  tutte: Opportunita[],
  di: { personaId?: string; aziendaId?: string },
): Opportunita[] {
  return tutte
    .filter(
      (o) =>
        (di.personaId && o.personaId === di.personaId) ||
        (di.aziendaId && o.aziendaId === di.aziendaId),
    )
    .sort(
      (a, b) =>
        (a.stato === "aperta" ? 0 : 1) - (b.stato === "aperta" ? 0 : 1) ||
        b.apertaIl.localeCompare(a.apertaIl),
    );
}

/** L'AZIENDA RINOMINATA (13/10/2026): il nome nuovo anche in le opportunità.
 *  Con `prova` conta soltanto (il riquadro di conferma lo mostra prima). */
export function rinominaAziendaInOpportunita(
  aziendaId: string,
  nuovo: string,
  vecchio: string,
  prova = false,
): number {
  const { next, n } = rinominaInElenco(read(), aziendaId, nuovo, vecchio, [{ id: "aziendaId", nome: "aziendaNome" }]);
  if (n > 0 && !prova) write(next);
  return n;
}

/** L'UNIONE DI DUE AZIENDE (13/10/2026): le opportunità del doppione passano
 *  all'azienda che resta. Con `prova` conta soltanto. */
export function spostaAziendaInOpportunita(
  daId: string,
  inId: string,
  nome: string,
  prova = false,
): number {
  const { next, n } = spostaInElenco(read(), daId, inId, nome, [{ id: "aziendaId", nome: "aziendaNome" }]);
  if (n > 0 && !prova) write(next);
  return n;
}
