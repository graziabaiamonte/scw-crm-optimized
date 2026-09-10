"use client";

// Store LOCALE degli SCONTI — anagrafica gestita dal capo in Super Admin,
// usata poi nel preventivo: su una singola riga (prodotto/servizio) e/o come
// sconto finale su tutto. Lo sconto è una percentuale: non svela il prezzo.
import { useSyncExternalStore } from "react";
import { salvaLocale, leggiLocale, rimuoviLocale, onScrittaAltrove } from "@/lib/storage-sicuro";

export type Sconto = {
  id: string;
  nome: string; // descrizione del tipo di sconto, es. "Cliente storico"
  percentuale: number; // 0-100
  note?: string;
  createdAt: string;
};

const KEY = "crm-sconti";
const EMPTY: Sconto[] = [];
let cache: Sconto[] | null = null;
const listeners = new Set<() => void>();
// un'altra scheda ha scritto: si butta la copia in memoria e si rilegge
onScrittaAltrove(KEY, () => {
  cache = null;
  listeners.forEach((l) => l());
});

function read(): Sconto[] {
  if (cache) return cache;
  if (typeof window === "undefined") return EMPTY;
  try {
    cache = JSON.parse(leggiLocale(KEY) || "[]") as Sconto[];
  } catch {
    cache = [];
  }
  return cache;
}

function write(next: Sconto[]) {
  cache = next;
  if (typeof window !== "undefined") {
    salvaLocale(KEY, JSON.stringify(next));
  }
  listeners.forEach((l) => l());
}

export function addSconto(s: { nome: string; percentuale: number; note?: string }) {
  const item: Sconto = {
    ...s,
    id: crypto.randomUUID(),
    createdAt: new Date().toISOString(),
  };
  write([item, ...read()]);
}

export function updateSconto(id: string, patch: Partial<Omit<Sconto, "id">>) {
  write(read().map((s) => (s.id === id ? { ...s, ...patch } : s)));
}

export function removeSconto(id: string) {
  write(read().filter((s) => s.id !== id));
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

export function useSconti(): Sconto[] {
  return useSyncExternalStore(
    subscribe,
    () => read(),
    () => EMPTY,
  );
}
