"use client";

// Store LOCALE della rete vendita (nomi dei venditori). Nessun database:
// serve ad attribuire i lead e mostrare le performance per venditore.
import { useSyncExternalStore } from "react";
import { salvaLocale, leggiLocale, rimuoviLocale, onScrittaAltrove } from "@/lib/storage-sicuro";

export type Venditore = { id: string; nome: string; createdAt: string };

const KEY = "crm-venditori";
const EMPTY: Venditore[] = [];
let cache: Venditore[] | null = null;
const listeners = new Set<() => void>();
// un'altra scheda ha scritto: si butta la copia in memoria e si rilegge
onScrittaAltrove(KEY, () => {
  cache = null;
  listeners.forEach((l) => l());
});

function read(): Venditore[] {
  if (cache) return cache;
  if (typeof window === "undefined") return EMPTY;
  try {
    cache = JSON.parse(leggiLocale(KEY) || "[]") as Venditore[];
  } catch {
    cache = [];
  }
  return cache;
}

function write(next: Venditore[]) {
  cache = next;
  if (typeof window !== "undefined") {
    salvaLocale(KEY, JSON.stringify(next));
  }
  listeners.forEach((l) => l());
}

export function addVenditore(nome: string) {
  const item: Venditore = {
    id: crypto.randomUUID(),
    nome,
    createdAt: new Date().toISOString(),
  };
  write([...read(), item]);
}

export function removeVenditore(id: string) {
  write(read().filter((v) => v.id !== id));
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

export function useVenditori(): Venditore[] {
  return useSyncExternalStore(
    subscribe,
    () => read(),
    () => EMPTY,
  );
}
