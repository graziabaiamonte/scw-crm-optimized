"use client";

// Store LOCALE del FEED NOTIFICHE (stile vtenext): "X ha assegnato a te Y".
// Ogni voce ha i destinatari e lo stato letto PER PERSONA; entrare nella
// voce la segna come letta anche senza gestirla.
import { useSyncExternalStore } from "react";
import { salvaLocale, leggiLocale, rimuoviLocale, onScrittaAltrove } from "@/lib/storage-sicuro";

export type TipoNotifica =
  | "task"
  | "compito"
  | "nota"
  | "evento"
  | "ticket"
  | "azienda"
  | "contatto"
  | "servizio"
  | "preventivo"
  | "password";

export const TIPO_NOTIFICA_LABELS: Record<TipoNotifica, string> = {
  task: "Task",
  compito: "Compito",
  nota: "Nota",
  evento: "Evento",
  ticket: "Notifica",
  azienda: "Azienda",
  contatto: "Contatto",
  servizio: "Prodotto/Servizio",
  preventivo: "Preventivo",
  password: "Password",
};

export type Notifica = {
  id: string;
  tipo: TipoNotifica;
  testo: string; // es. "Gianluca ti ha assegnato: Restyling sito ACME"
  daNome?: string;
  perIds: string[]; // destinatari (persone del team)
  gruppoNome?: string; // se assegnata via gruppo
  href?: string; // dove porta "Dettagli"
  /** Impronta anti-doppione per le notifiche AUTOMATICHE (es. la ricorrenza
   *  di un contatto: una all'anno e basta). Le notifiche a mano non la hanno. */
  chiave?: string;
  lettoDa: string[]; // chi l'ha letta
  createdAt: string;
};

const KEY = "crm-notifiche";
const EMPTY: Notifica[] = [];
let cache: Notifica[] | null = null;
const listeners = new Set<() => void>();
// un'altra scheda ha scritto: si butta la copia in memoria e si rilegge
onScrittaAltrove(KEY, () => {
  cache = null;
  listeners.forEach((l) => l());
});

function read(): Notifica[] {
  if (cache) return cache;
  if (typeof window === "undefined") return EMPTY;
  try {
    cache = JSON.parse(leggiLocale(KEY) || "[]") as Notifica[];
  } catch {
    cache = [];
  }
  return cache;
}

function write(next: Notifica[]) {
  cache = next;
  if (typeof window !== "undefined") {
    salvaLocale(KEY, JSON.stringify(next));
  }
  listeners.forEach((l) => l());
}

export function addNotifica(
  n: Omit<Notifica, "id" | "createdAt" | "lettoDa">,
) {
  if (n.perIds.length === 0) return;
  const item: Notifica = {
    ...n,
    id: crypto.randomUUID(),
    lettoDa: [],
    createdAt: new Date().toISOString(),
  };
  // Le più recenti in cima; teniamo al massimo 200 voci.
  write([item, ...read()].slice(0, 200));
}

/**
 * Aggiunge la notifica SOLO se non esiste già una voce con la stessa chiave:
 * è il lucchetto delle notifiche automatiche (ricorrenze), che altrimenti
 * rispunterebbero a ogni apertura del CRM.
 */
export function addNotificaSeNuova(
  chiave: string,
  n: Omit<Notifica, "id" | "createdAt" | "lettoDa" | "chiave">,
) {
  if (read().some((x) => x.chiave === chiave)) return;
  addNotifica({ ...n, chiave } as Omit<Notifica, "id" | "createdAt" | "lettoDa">);
}

export function segnaNotificaLetta(id: string, personaId: string) {
  write(
    read().map((n) =>
      n.id === id && !n.lettoDa.includes(personaId)
        ? { ...n, lettoDa: [...n.lettoDa, personaId] }
        : n,
    ),
  );
}

/** Rimette una notifica tra quelle DA LEGGERE. */
export function segnaNotificaNonLetta(id: string, personaId: string) {
  write(
    read().map((n) =>
      n.id === id
        ? { ...n, lettoDa: n.lettoDa.filter((x) => x !== personaId) }
        : n,
    ),
  );
}

/** Letta/non letta con un colpo solo (il pallino fa da interruttore). */
export function cambiaStatoLettura(
  id: string,
  personaId: string,
  letta: boolean,
) {
  if (letta) segnaNotificaLetta(id, personaId);
  else segnaNotificaNonLetta(id, personaId);
}

export function segnaTutteLette(personaId: string) {
  write(
    read().map((n) =>
      n.perIds.includes(personaId) && !n.lettoDa.includes(personaId)
        ? { ...n, lettoDa: [...n.lettoDa, personaId] }
        : n,
    ),
  );
}

/** Rimette TUTTE le notifiche della persona tra quelle da leggere. */
export function segnaTutteNonLette(personaId: string) {
  write(
    read().map((n) =>
      n.perIds.includes(personaId)
        ? { ...n, lettoDa: n.lettoDa.filter((x) => x !== personaId) }
        : n,
    ),
  );
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

// Le notifiche destinate a una persona (le più recenti prima).
export function useNotifiche(personaId: string | null): Notifica[] {
  const all = useSyncExternalStore(
    subscribe,
    () => read(),
    () => EMPTY,
  );
  if (!personaId) return EMPTY;
  return all.filter((n) => n.perIds.includes(personaId));
}
