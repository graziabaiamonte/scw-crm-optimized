"use client";

// Store LOCALE delle interazioni (registro contatti) per ogni cliente/lead.
// Nessun database: salva nel browser. Diventerà la tabella `interactions`.
import { useSyncExternalStore } from "react";
import { salvaLocale, leggiLocale, rimuoviLocale } from "@/lib/storage-sicuro";

export type TipoInterazione = "chiamata" | "email" | "whatsapp" | "nota";

export type Interazione = {
  id: string;
  contattoId: string;
  tipo: TipoInterazione;
  testo?: string;
  data: string; // ISO
};

export const TIPO_INTERAZIONE_LABELS: Record<TipoInterazione, string> = {
  chiamata: "Chiamata",
  email: "Email",
  whatsapp: "WhatsApp",
  nota: "Nota",
};

const KEY = "crm-interazioni";
const EMPTY: Interazione[] = [];
let cache: Interazione[] | null = null;
const listeners = new Set<() => void>();

function read(): Interazione[] {
  if (cache) return cache;
  if (typeof window === "undefined") return EMPTY;
  try {
    cache = JSON.parse(leggiLocale(KEY) || "[]") as Interazione[];
  } catch {
    cache = [];
  }
  return cache;
}

function write(next: Interazione[]) {
  cache = next;
  if (typeof window !== "undefined") {
    salvaLocale(KEY, JSON.stringify(next));
  }
  listeners.forEach((l) => l());
}

export function addInterazione(i: {
  contattoId: string;
  tipo: TipoInterazione;
  testo?: string;
}) {
  const item: Interazione = {
    ...i,
    id: crypto.randomUUID(),
    data: new Date().toISOString(),
  };
  write([item, ...read()]);
}

export function removeInterazione(id: string) {
  write(read().filter((i) => i.id !== id));
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

export function useInterazioni(contattoId: string): Interazione[] {
  const all = useSyncExternalStore(
    subscribe,
    () => read(),
    () => EMPTY,
  );
  return all.filter((i) => i.contattoId === contattoId);
}

/** TUTTE le interazioni, senza filtro: le leggono i Report. */
export function useTutteInterazioni(): Interazione[] {
  return useSyncExternalStore(
    subscribe,
    () => read(),
    () => EMPTY,
  );
}
