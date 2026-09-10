"use client";

// LE AREE OPERATIVE DI SCALAWEB (25/08/2026) — Privacy, Siti Web, Grafica,
// Business Intelligence… I nomi NON sono definitivi: per questo sono un
// elenco gestito (si rinominano quando si vuole e i contatti restano
// agganciati per id, non per nome). Ogni CONTATTO può stare in una o più
// aree: servono a MIRARE le newsletter («manda a tutti quelli di Privacy»).
// Da non confondere con la tipologia delle newsletter, che raggruppa le
// campagne per altri criteri.
// Nel database è la tabella `aree_operative` (+ colonna aree_operative
// sui contatti).
import { useSyncExternalStore } from "react";
import { salvaLocale, leggiLocale, onScrittaAltrove } from "@/lib/storage-sicuro";

export type AreaOperativa = {
  id: string;
  nome: string;
  createdAt: string;
};

const KEY = "crm-aree-operative";
const EMPTY: AreaOperativa[] = [];
let cache: AreaOperativa[] | null = null;
const listeners = new Set<() => void>();
// un'altra scheda ha scritto: si butta la copia in memoria e si rilegge
onScrittaAltrove(KEY, () => {
  cache = null;
  listeners.forEach((l) => l());
});

function read(): AreaOperativa[] {
  if (cache) return cache;
  if (typeof window === "undefined") return EMPTY;
  try {
    cache = JSON.parse(leggiLocale(KEY) || "[]") as AreaOperativa[];
  } catch {
    cache = [];
  }
  return cache;
}

function write(next: AreaOperativa[]) {
  cache = next;
  if (typeof window !== "undefined") salvaLocale(KEY, JSON.stringify(next));
  listeners.forEach((l) => l());
}

export function addAreaOperativa(nome: string): AreaOperativa | null {
  const pulito = nome.trim();
  if (!pulito) return null;
  // stesso nome (maiuscole a parte) = stessa area: niente doppioni
  const gia = read().find(
    (a) => a.nome.toLowerCase() === pulito.toLowerCase(),
  );
  if (gia) return gia;
  const item: AreaOperativa = {
    id: crypto.randomUUID(),
    nome: pulito,
    createdAt: new Date().toISOString(),
  };
  write([...read(), item].sort((a, b) => a.nome.localeCompare(b.nome)));
  return item;
}

export function rinominaAreaOperativa(id: string, nome: string) {
  const pulito = nome.trim();
  if (!pulito) return;
  write(
    read()
      .map((a) => (a.id === id ? { ...a, nome: pulito } : a))
      .sort((a, b) => a.nome.localeCompare(b.nome)),
  );
}

export function removeAreaOperativa(id: string) {
  write(read().filter((a) => a.id !== id));
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

export function useAreeOperative(): AreaOperativa[] {
  return useSyncExternalStore(
    subscribe,
    () => read(),
    () => EMPTY,
  );
}

/** Lettura secca per moduli non-React. */
export function areeTutte(): AreaOperativa[] {
  return read();
}

/** I nomi (leggibili) di un elenco di id — le aree cancellate spariscono. */
export function nomiAree(ids?: string[]): string[] {
  if (!ids || ids.length === 0) return [];
  const perId = new Map(read().map((a) => [a.id, a.nome]));
  return ids
    .map((id) => perId.get(id))
    .filter((n): n is string => !!n);
}
