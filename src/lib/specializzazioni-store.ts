"use client";

// ANAGRAFICA SPECIALIZZAZIONI. Sono le competenze con cui si instrada il
// lavoro: un prodotto/servizio può richiederne una o più, e allora il suo
// progetto lo vedono solo gli utenti che ce l'hanno.
// Al primo avvio si popola con quelle di fabbrica (grafica, marketing…);
// da lì il capo può aggiungerne, rinominarle o toglierle.
import { useSyncExternalStore } from "react";
import { salvaLocale, leggiLocale, onScrittaAltrove } from "@/lib/storage-sicuro";
import { CAPABILITIES, CAPABILITY_LABELS, type Capability } from "@/lib/roles";

export type Specializzazione = {
  id: Capability;
  nome: string;
  createdAt: string;
};

const KEY = "crm-specializzazioni";
const EMPTY: Specializzazione[] = [];
let cache: Specializzazione[] | null = null;
const listeners = new Set<() => void>();
// un'altra scheda ha scritto: si butta la copia in memoria e si rilegge
onScrittaAltrove(KEY, () => {
  cache = null;
  listeners.forEach((l) => l());
});

// Quelle di partenza: gli id restano quelli storici, così i servizi e gli
// utenti già configurati non perdono niente.
function diFabbrica(): Specializzazione[] {
  return CAPABILITIES.map((c) => ({
    id: c,
    nome: CAPABILITY_LABELS[c],
    createdAt: new Date().toISOString(),
  }));
}

function read(): Specializzazione[] {
  if (cache) return cache;
  if (typeof window === "undefined") return EMPTY;
  try {
    const salvate = leggiLocale(KEY);
    cache = salvate ? (JSON.parse(salvate) as Specializzazione[]) : diFabbrica();
    if (!salvate) salvaLocale(KEY, JSON.stringify(cache));
  } catch {
    cache = diFabbrica();
  }
  return cache;
}

function write(next: Specializzazione[]) {
  cache = next;
  if (typeof window !== "undefined") salvaLocale(KEY, JSON.stringify(next));
  listeners.forEach((l) => l());
}

/** Id leggibile ricavato dal nome: "Foto e Video" → "foto-e-video". */
function idDaNome(nome: string): string {
  return nome
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

export function addSpecializzazione(nome: string): Specializzazione | null {
  if (!nome.trim()) return null;
  const id = idDaNome(nome);
  if (!id || read().some((s) => s.id === id)) return null;
  const item: Specializzazione = {
    id,
    nome: nome.trim(),
    createdAt: new Date().toISOString(),
  };
  write([...read(), item]);
  return item;
}

export function updateSpecializzazione(id: string, nome: string) {
  write(read().map((s) => (s.id === id ? { ...s, nome } : s)));
}

export function removeSpecializzazione(id: string) {
  write(read().filter((s) => s.id !== id));
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

export function useSpecializzazioni(): Specializzazione[] {
  return useSyncExternalStore(
    subscribe,
    () => read(),
    () => EMPTY,
  );
}

/** Il nome da mostrare per una specializzazione (anche se non c'è più). */
export function nomeSpecializzazione(
  id: Capability,
  lista: Specializzazione[],
): string {
  return (
    lista.find((s) => s.id === id)?.nome ??
    CAPABILITY_LABELS[id] ??
    String(id)
  );
}
