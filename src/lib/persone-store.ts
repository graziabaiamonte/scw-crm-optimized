"use client";

// Store LOCALE dei CONTATTI (persone/referenti) collegati alle AZIENDE —
// stile vtenext: "Contatti" = persone, "Aziende" = ragioni sociali.
// L'azienda è il record del contatti-store attuale (id = Contatto.id).
// Diventerà la tabella `contacts` (con account_id) con Supabase.
import { useSyncExternalStore } from "react";
import { salvaLocale, leggiLocale, rimuoviLocale } from "@/lib/storage-sicuro";
import { firma } from "@/lib/team-store";

export type PersonaContatto = {
  id: string;
  nome: string; // nome e cognome
  aziendaId?: string; // collegamento all'azienda (Contatto.id)
  aziendaNome?: string; // snapshot leggibile
  ruolo?: string; // es. "Titolare", "Resp. marketing"
  telefono?: string;
  email?: string;
  note?: string;
  assegnatoA?: string; // id persona del team che lo gestisce
  assegnatiA?: string[]; // persone del CRM da tenere informate (Alert)
  // Chi ha inserito il contatto: firmato dallo store, serve ai report
  creatoDaId?: string;
  creatoDaNome?: string;
  createdAt: string;
};

const KEY = "crm-persone";
const EMPTY: PersonaContatto[] = [];
let cache: PersonaContatto[] | null = null;
const listeners = new Set<() => void>();

function read(): PersonaContatto[] {
  if (cache) return cache;
  if (typeof window === "undefined") return EMPTY;
  try {
    cache = JSON.parse(
      leggiLocale(KEY) || "[]",
    ) as PersonaContatto[];
  } catch {
    cache = [];
  }
  return cache;
}

function write(next: PersonaContatto[]) {
  cache = next;
  if (typeof window !== "undefined") {
    salvaLocale(KEY, JSON.stringify(next));
  }
  listeners.forEach((l) => l());
}

export function addPersonaContatto(
  p: Omit<PersonaContatto, "id" | "createdAt">,
): PersonaContatto {
  const item: PersonaContatto = {
    ...firma(),
    ...p,
    id: crypto.randomUUID(),
    createdAt: new Date().toISOString(),
  };
  write([item, ...read()]);
  return item;
}

export function updatePersonaContatto(
  id: string,
  patch: Partial<PersonaContatto>,
) {
  write(read().map((p) => (p.id === id ? { ...p, ...patch } : p)));
}

export function removePersonaContatto(id: string) {
  write(read().filter((p) => p.id !== id));
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

// Tutte le persone (o solo quelle di un'azienda).
export function usePersone(aziendaId?: string): PersonaContatto[] {
  const all = useSyncExternalStore(
    subscribe,
    () => read(),
    () => EMPTY,
  );
  return aziendaId ? all.filter((p) => p.aziendaId === aziendaId) : all;
}
