"use client";

// Store LOCALE degli appuntamenti fissati dal calendario (eventi propri del
// calendario, distinti dagli appuntamenti dei contatti). Diventerà `events`.
import { useSyncExternalStore } from "react";
import type { Argomento } from "@/lib/argomenti";
import { salvaLocale, leggiLocale, rimuoviLocale } from "@/lib/storage-sicuro";
import { addNotifica } from "@/lib/notifiche-store";

export type Evento = Argomento & {
  id: string;
  titolo: string;
  quando: string; // ISO data/ora
  // `collegato*` (da Argomento) dice a COSA è legato: azienda, contatto,
  // servizio, preventivo o voce di preventivo. `contatto*` resta l'aggancio
  // all'azienda, ricavato dall'argomento.
  contattoId?: string;
  contattoNome?: string;
  personaIds?: string[]; // partecipanti (team)
  personaNomi?: string[];
  note?: string;
  creatoDaId?: string;
  creatoDaNome?: string;
  fatto: boolean;
  createdAt: string;
};

const KEY = "crm-eventi";
const EMPTY: Evento[] = [];
let cache: Evento[] | null = null;
const listeners = new Set<() => void>();

function read(): Evento[] {
  if (cache) return cache;
  if (typeof window === "undefined") return EMPTY;
  try {
    cache = JSON.parse(leggiLocale(KEY) || "[]") as Evento[];
  } catch {
    cache = [];
  }
  return cache;
}

function write(next: Evento[]) {
  cache = next;
  if (typeof window !== "undefined") {
    salvaLocale(KEY, JSON.stringify(next));
  }
  listeners.forEach((l) => l());
}

export function addEvento(e: Omit<Evento, "id" | "createdAt" | "fatto">) {
  const item: Evento = {
    ...e,
    id: crypto.randomUUID(),
    fatto: false,
    createdAt: new Date().toISOString(),
  };
  write([item, ...read()]);
  // Notifica alle persone coinvolte (tranne chi lo ha creato).
  const dest = (item.personaIds ?? []).filter((id) => id !== item.creatoDaId);
  if (dest.length > 0) {
    addNotifica({
      tipo: "evento",
      testo: `${item.creatoDaNome ?? "Qualcuno"} ti ha coinvolto in: ${item.titolo}`,
      daNome: item.creatoDaNome,
      perIds: dest,
      href: "/calendario",
    });
  }
}

/** Modifica un impegno (usata dal calendario per spostarlo trascinandolo). */
export function updateEvento(id: string, patch: Partial<Evento>) {
  write(read().map((e) => (e.id === id ? { ...e, ...patch } : e)));
}

export function toggleEventoFatto(id: string) {
  write(read().map((e) => (e.id === id ? { ...e, fatto: !e.fatto } : e)));
}

export function removeEvento(id: string) {
  write(read().filter((e) => e.id !== id));
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

export function useEventi(): Evento[] {
  return useSyncExternalStore(
    subscribe,
    () => read(),
    () => EMPTY,
  );
}
