"use client";

// GLI ARGOMENTI DEL PIANO EDITORIALE (29/09/2026) — la tendina «Argomento»
// delle righe dei piani mensili (Tecnico, Educativo, Trend di settore…).
// Prima era un elenco fisso nel codice; ora è un'anagrafica che si governa
// da Super Admin › Argomenti piano, come le aree operative: nei piani si
// sceglie soltanto.
// Le righe dei piani portano il NOME dell'argomento, non l'id: lo leggono
// così anche il modulo online del cliente e la stampa. Rinominare qui non
// riscrive le righe già fatte.
// Nel database è la tabella `argomenti_piano` (blocco 61).
import { useSyncExternalStore } from "react";
import { salvaLocale, leggiLocale, onScrittaAltrove } from "@/lib/storage-sicuro";

export type ArgomentoPiano = {
  id: string;
  nome: string;
  createdAt: string;
};

const KEY = "crm-argomenti-piano";
const EMPTY: ArgomentoPiano[] = [];
let cache: ArgomentoPiano[] | null = null;
const listeners = new Set<() => void>();
// un'altra scheda ha scritto: si butta la copia in memoria e si rilegge
onScrittaAltrove(KEY, () => {
  cache = null;
  listeners.forEach((l) => l());
});

function read(): ArgomentoPiano[] {
  if (cache) return cache;
  if (typeof window === "undefined") return EMPTY;
  try {
    cache = JSON.parse(leggiLocale(KEY) || "[]") as ArgomentoPiano[];
  } catch {
    cache = [];
  }
  return cache;
}

function write(next: ArgomentoPiano[]) {
  cache = next;
  if (typeof window !== "undefined") salvaLocale(KEY, JSON.stringify(next));
  listeners.forEach((l) => l());
}

export function addArgomentoPiano(nome: string): ArgomentoPiano | null {
  const pulito = nome.trim();
  if (!pulito) return null;
  // stesso nome (maiuscole a parte) = stesso argomento: niente doppioni
  const gia = read().find(
    (a) => a.nome.toLowerCase() === pulito.toLowerCase(),
  );
  if (gia) return gia;
  const item: ArgomentoPiano = {
    id: crypto.randomUUID(),
    nome: pulito,
    createdAt: new Date().toISOString(),
  };
  write([...read(), item].sort((a, b) => a.nome.localeCompare(b.nome)));
  return item;
}

export function rinominaArgomentoPiano(id: string, nome: string) {
  const pulito = nome.trim();
  if (!pulito) return;
  write(
    read()
      .map((a) => (a.id === id ? { ...a, nome: pulito } : a))
      .sort((a, b) => a.nome.localeCompare(b.nome)),
  );
}

export function removeArgomentoPiano(id: string) {
  write(read().filter((a) => a.id !== id));
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

export function useArgomentiPiano(): ArgomentoPiano[] {
  return useSyncExternalStore(
    subscribe,
    () => read(),
    () => EMPTY,
  );
}
