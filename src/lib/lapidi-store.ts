"use client";

/**
 * 🪦 IL REGISTRO DELLE COSE CANCELLATE (24/09/2026, richiesta dell'utente
 * dopo essersi ritrovato al mattino dei compiti che aveva già tolto).
 *
 * IL PROBLEMA. Il CRM capiva che avevi cancellato qualcosa confrontando
 * l'elenco di adesso con quello che aveva visto un attimo prima — e quel
 * confronto viveva SOLO nella memoria della pagina aperta. Chiudi o
 * ricarica, e il CRM ha dimenticato che quella riga l'avevi buttata. Da
 * lì una riga tolta poteva tornare: bastava un altro computer, o una
 * scheda rimasta aperta, che l'avesse ancora in casa e la rimandasse su.
 *
 * LA CURA. Quando una cancellazione va a buon fine sul database, se ne
 * scrive qui una LAPIDE: «questa riga è morta». Le lapidi si sincronizzano
 * come tutto il resto, quindi ogni browser le impara, e da quel momento
 * quella riga non entra più né nella copia locale né in quella che scende
 * dal database — e se qualcuno l'avesse fatta risorgere, la prima spinta
 * la ricancella.
 *
 * ⚠️ UNA LAPIDE È PER SEMPRE: si scrive SOLO quando il database ha
 * confermato la cancellazione (vedi `sincronizzazione.ts`, subito dopo il
 * delete riuscito), e MAI per una sparizione sospetta — il freno che
 * ferma le cancellazioni di massa viene prima, e qui non arriva niente.
 *
 * ⚠️ NON SI SCRIVONO LAPIDI PER LE LAPIDI: sarebbe un cane che si morde
 * la coda, e una lapide tolta per sbaglio farebbe risorgere una riga.
 */
import { useSyncExternalStore } from "react";
import { salvaLocale, leggiLocale, onScrittaAltrove } from "@/lib/storage-sicuro";

export type Lapide = {
  /** "<chiave dello store>|<id della riga>": così è una riga con un id
   *  suo, e si sincronizza con la stessa macchina di tutte le altre */
  id: string;
  /** lo store da cui è stata tolta, es. "crm-compiti" */
  chiave: string;
  /** l'id della riga tolta */
  rigaId: string;
  quando: string;
  chiId?: string;
  chiNome?: string;
};

export const CHIAVE_LAPIDI = "crm-cancellati";

let cache: Lapide[] | null = null;
/** indice per store, rifatto solo quando l'elenco cambia: `morteDi` lo
 *  chiama a ogni lettura di ogni tabella, non può parsare ogni volta */
let indice: Map<string, Set<string>> | null = null;
const listeners = new Set<() => void>();

onScrittaAltrove(CHIAVE_LAPIDI, () => {
  cache = null;
  indice = null;
  listeners.forEach((l) => l());
});

function read(): Lapide[] {
  if (cache) return cache;
  if (typeof window === "undefined") return [];
  try {
    const v: unknown = JSON.parse(leggiLocale(CHIAVE_LAPIDI) || "[]");
    cache = Array.isArray(v) ? (v as Lapide[]) : [];
  } catch {
    cache = [];
  }
  return cache;
}

function write(next: Lapide[]) {
  cache = next;
  indice = null;
  if (typeof window !== "undefined")
    salvaLocale(CHIAVE_LAPIDI, JSON.stringify(next));
  listeners.forEach((l) => l());
}

function costruisciIndice(): Map<string, Set<string>> {
  if (indice) return indice;
  const m = new Map<string, Set<string>>();
  for (const l of read()) {
    const s = m.get(l.chiave);
    if (s) s.add(l.rigaId);
    else m.set(l.chiave, new Set([l.rigaId]));
  }
  indice = m;
  return m;
}

/** Gli id morti di uno store. Vuoto se non ne è mai stato tolto nessuno. */
export function lapidiDi(chiave: string): Set<string> {
  return costruisciIndice().get(chiave) ?? new Set<string>();
}

/** Questa riga è stata cancellata apposta? */
export function eCancellata(chiave: string, rigaId: string): boolean {
  return lapidiDi(chiave).has(rigaId);
}

/**
 * Scrive le lapidi di un gruppo di righe appena cancellate dal database.
 * Torna quante ne ha aggiunte davvero (le ripetute non si riscrivono).
 */
export function segnaCancellate(
  chiave: string,
  rigaIds: Iterable<string>,
  chi?: { id?: string; nome?: string },
): number {
  if (chiave === CHIAVE_LAPIDI) return 0; // niente lapidi per le lapidi
  const gia = new Set(read().map((l) => l.id));
  const quando = new Date().toISOString();
  const nuove: Lapide[] = [];
  for (const rigaId of rigaIds) {
    const id = `${chiave}|${rigaId}`;
    if (gia.has(id)) continue;
    gia.add(id);
    nuove.push({ id, chiave, rigaId, quando, chiId: chi?.id, chiNome: chi?.nome });
  }
  if (nuove.length === 0) return 0;
  write([...nuove, ...read()]);
  return nuove.length;
}

/**
 * Toglie una lapide: la riga torna «viva» e, se qualcuno ce l'ha ancora,
 * risale. Serve solo per rimediare a una cancellazione sbagliata — non la
 * usa nessuna schermata, si chiama a mano dalla console.
 */
export function riesuma(chiave: string, rigaId: string): boolean {
  const id = `${chiave}|${rigaId}`;
  const prima = read();
  const dopo = prima.filter((l) => l.id !== id);
  if (dopo.length === prima.length) return false;
  write(dopo);
  return true;
}

export function useLapidi(): Lapide[] {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => {
        listeners.delete(l);
      };
    },
    read,
    () => [],
  );
}
