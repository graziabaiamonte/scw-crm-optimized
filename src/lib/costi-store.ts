"use client";
import { spostaInElenco } from "@/lib/nome-azienda-copie";
import { rinominaInElenco } from "@/lib/nome-azienda-copie";

// 💸 COSTI ESTERNI — le uscite attaccate a un'azienda (cliente o progetto
// interno): fatture dei fornitori, spese varie, budget delle campagne.
// Nato il 19/08/2026 dal Rendiconto Excel: è l'ingrediente che mancava per
// calcolare il profitto per cliente (ore × costo orario + QUESTI costi,
// contro i ricavi dei contratti). Li vede e li scrive solo la Proprietà/
// Amministrazione — sono soldi, valgono le stesse regole dei prezzi.
import { useSyncExternalStore } from "react";
import { salvaLocale, leggiLocale, onScrittaAltrove } from "@/lib/storage-sicuro";
import { firma } from "@/lib/team-store";

// 25/10/2026 (fase 4, richiesta dell'utente): anche i software e gli
// abbonamenti, e gli interventi dei collaboratori a partita IVA (blocco 116)
export type TipoCosto = "fornitore" | "collaboratore" | "software" | "varie" | "campagna";

export const TIPI_COSTO: TipoCosto[] = ["fornitore", "collaboratore", "software", "campagna", "varie"];
export const TIPO_COSTO_LABELS: Record<TipoCosto, string> = {
  fornitore: "Fornitore esterno",
  collaboratore: "Collaboratore (partita IVA)",
  software: "Software / abbonamento",
  varie: "Varie",
  campagna: "Budget campagna",
};

export type Costo = {
  id: string;
  aziendaId: string; // a chi è attribuito (Contatto.id dell'azienda)
  aziendaNome?: string; // snapshot leggibile
  data: string; // ISO data: dà anche il mese del Rendiconto
  importo: number; // € (netto)
  descrizione?: string; // "50% ft n. 0001/2026 Gabriele Mortara"
  tipo: TipoCosto;
  progettoId?: string; // aggancio facoltativo al progetto
  /** LA COMMESSA (25/10/2026, fase 4, blocco 115): il preventivo accettato
   *  e, se serve, la sua voce */
  preventivoId?: string;
  rigaId?: string;
  /** SI RIPETE OGNI MESE (25/10/2026, blocco 116): un abbonamento, dal
   *  mese della data fino alla fine del contratto (o fino a oggi) */
  ogniMese?: boolean;
  /** IL CONTO DEL CLIENTE (07/11/2026, blocco 125): chi l'ha fatto e la sua
   *  fattura; per una partita IVA le ore × la tariffa (l'importo è il loro
   *  prodotto); il pagamento al fornitore: «da pagare entro» mette il
   *  promemoria nello scadenziario e nel calendario di Stefano. La
   *  descrizione dice cosa ha fatto. */
  fornitore?: string;
  fattura?: string;
  ore?: number;
  tariffa?: number;
  /** "YYYY-MM-DD" */
  pagareEntro?: string;
  /** "YYYY-MM-DD": vuoto = non ancora pagato al fornitore */
  pagatoIl?: string;
  /** L'ORDINE AL FORNITORE (14/11/2026, blocco 132): questo costo lo scrive
   *  il CRM da un ordine «FSW» legato al preventivo, e lo tiene allineato a
   *  ogni salvataggio dell'ordine (importo, data, voce). Si cambia
   *  dall'ordine, non da qui; il pagamento al fornitore si segna come sempre. */
  ordineId?: string;
  creatoDaId?: string;
  creatoDaNome?: string;
  createdAt: string;
};

const KEY = "crm-costi";
const EMPTY: Costo[] = [];
let cache: Costo[] | null = null;
const listeners = new Set<() => void>();
// un'altra scheda ha scritto: si butta la copia in memoria e si rilegge
onScrittaAltrove(KEY, () => {
  cache = null;
  listeners.forEach((l) => l());
});

function read(): Costo[] {
  if (cache) return cache;
  if (typeof window === "undefined") return EMPTY;
  try {
    cache = JSON.parse(leggiLocale(KEY) || "[]") as Costo[];
  } catch {
    cache = [];
  }
  return cache;
}

function write(next: Costo[]) {
  cache = next;
  if (typeof window !== "undefined") salvaLocale(KEY, JSON.stringify(next));
  listeners.forEach((l) => l());
}

export function addCosto(
  c: Omit<Costo, "id" | "createdAt" | "creatoDaId" | "creatoDaNome">,
): Costo {
  const item: Costo = {
    ...firma(),
    ...c,
    id: crypto.randomUUID(),
    createdAt: new Date().toISOString(),
  };
  write([item, ...read()]);
  return item;
}

export function updateCosto(id: string, patch: Partial<Costo>) {
  write(read().map((c) => (c.id === id ? { ...c, ...patch } : c)));
}

export function removeCosto(id: string) {
  write(read().filter((c) => c.id !== id));
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

/** Tutti i costi, oppure solo quelli di un'azienda. */
export function useCosti(aziendaId?: string): Costo[] {
  const tutti = useSyncExternalStore(
    subscribe,
    () => read(),
    () => EMPTY,
  );
  if (!aziendaId) return tutti;
  return tutti.filter((c) => c.aziendaId === aziendaId);
}

/** Lettura secca per i moduli (report), non per i componenti. */
export function costiDi(aziendaId?: string): Costo[] {
  return aziendaId ? read().filter((c) => c.aziendaId === aziendaId) : read();
}

/** "2026-03" del costo: il mese del Rendiconto. */
export function meseDiCosto(c: Costo): string {
  return (c.data || c.createdAt).slice(0, 7);
}

/** L'AZIENDA RINOMINATA (13/10/2026): il nome nuovo anche in i costi.
 *  Con `prova` conta soltanto (il riquadro di conferma lo mostra prima). */
export function rinominaAziendaInCosti(
  aziendaId: string,
  nuovo: string,
  vecchio: string,
  prova = false,
): number {
  const { next, n } = rinominaInElenco(read(), aziendaId, nuovo, vecchio, [{ id: "aziendaId", nome: "aziendaNome" }]);
  if (n > 0 && !prova) write(next);
  return n;
}

/** L'UNIONE DI DUE AZIENDE (13/10/2026): i costi del doppione passano
 *  all'azienda che resta. Con `prova` conta soltanto. */
export function spostaAziendaInCosti(
  daId: string,
  inId: string,
  nome: string,
  prova = false,
): number {
  const { next, n } = spostaInElenco(read(), daId, inId, nome, [{ id: "aziendaId", nome: "aziendaNome" }]);
  if (n > 0 && !prova) write(next);
  return n;
}
