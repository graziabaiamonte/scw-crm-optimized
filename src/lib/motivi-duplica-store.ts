"use client";

// I MOTIVI DELLE DUPLICHE (01/10/2026) — perché uno step calendarizzato
// viene duplicato: «Modifica chiesta dal cliente dopo l'approvazione»,
// «Errore nostro da correggere»… Si governano da Super Admin › Motivi
// duplica; nel modulo «Duplica» del calendario si sceglie soltanto (più
// una nota libera). La copia tiene il NOME della voce (`motivoTipo`), così
// i report raggruppano per motivo anche se un domani la voce si rinomina.
// Nel database è la tabella `motivi_duplica` (blocco 63).
import { useSyncExternalStore } from "react";
import { salvaLocale, leggiLocale, onScrittaAltrove } from "@/lib/storage-sicuro";

export type MotivoDuplica = {
  id: string;
  nome: string;
  createdAt: string;
};

/** Le voci di partenza: valgono finché l'anagrafica non è arrivata dal
 *  database, così la tendina non resta mai vuota. */
export const MOTIVI_DUPLICA_DI_PARTENZA = [
  "Modifica chiesta dal cliente dopo l'approvazione",
  "Errore nostro da correggere",
  "Aggiornamento o nuova versione",
  "Lavoro in più non previsto",
];

const KEY = "crm-motivi-duplica";
const EMPTY: MotivoDuplica[] = [];
let cache: MotivoDuplica[] | null = null;
const listeners = new Set<() => void>();
// un'altra scheda ha scritto: si butta la copia in memoria e si rilegge
onScrittaAltrove(KEY, () => {
  cache = null;
  listeners.forEach((l) => l());
});

function read(): MotivoDuplica[] {
  if (cache) return cache;
  if (typeof window === "undefined") return EMPTY;
  try {
    cache = JSON.parse(leggiLocale(KEY) || "[]") as MotivoDuplica[];
  } catch {
    cache = [];
  }
  return cache;
}

function write(next: MotivoDuplica[]) {
  cache = next;
  if (typeof window !== "undefined") salvaLocale(KEY, JSON.stringify(next));
  listeners.forEach((l) => l());
}

export function addMotivoDuplica(nome: string): MotivoDuplica | null {
  const pulito = nome.trim();
  if (!pulito) return null;
  // stesso nome (maiuscole a parte) = stesso motivo: niente doppioni
  const gia = read().find(
    (a) => a.nome.toLowerCase() === pulito.toLowerCase(),
  );
  if (gia) return gia;
  const item: MotivoDuplica = {
    id: crypto.randomUUID(),
    nome: pulito,
    createdAt: new Date().toISOString(),
  };
  write([...read(), item].sort((a, b) => a.nome.localeCompare(b.nome)));
  return item;
}

export function rinominaMotivoDuplica(id: string, nome: string) {
  const pulito = nome.trim();
  if (!pulito) return;
  write(
    read()
      .map((a) => (a.id === id ? { ...a, nome: pulito } : a))
      .sort((a, b) => a.nome.localeCompare(b.nome)),
  );
}

export function removeMotivoDuplica(id: string) {
  write(read().filter((a) => a.id !== id));
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

export function useMotiviDuplica(): MotivoDuplica[] {
  return useSyncExternalStore(
    subscribe,
    () => read(),
    () => EMPTY,
  );
}
