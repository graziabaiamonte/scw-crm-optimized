"use client";

// LE OPPORTUNITÀ (09/09/2026) — un contatto a freddo (o un'azienda) che si
// muove su una delle nostre AREE OPERATIVE: Privacy, Siti Web, Grafica…
// Un contatto può avere più opportunità aperte, una per area, e ognuna ha
// la sua TIMELINE: gli step fatti e quelli in programma (sono le voci del
// diario, `interazioni-store`, agganciate con `opportunitaId`).
// Si chiude «vinta» (di solito con un preventivo accettato) o «persa» (col
// motivo, che serve alle statistiche). Nel database è la tabella
// `opportunita` (blocco 28).
import { useSyncExternalStore } from "react";
import { salvaLocale, leggiLocale } from "@/lib/storage-sicuro";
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
  motivoPerdita?: string;
  note?: string;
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
