"use client";

// 💶 IL CONTO DEL CLIENTE (07/11/2026, richiesta dell'utente): «mi viene molto
// difficile sistemare il pagato non pagato acconti… qualcosa di più dinamico,
// scrivibile a mano la quantità pagata».
//
// Un MOVIMENTO è un incasso come è arrivato davvero: un bonifico, legato di
// solito a una fattura. Si scrive una riga sola (cliente, data, importo,
// fattura) e il CRM lo DISTRIBUISCE da solo sulle voci dovute più vecchie
// (vedi `distribuisciMovimenti` in redditivita.ts). Se il bonifico è per una
// voce precisa, la si indica: va lì per prima, il resto sul più vecchio.
// Correggere = cambiare o togliere il movimento: tutto si ricalcola.
//
// I pagamenti segnati voce per voce fino al 07/11/2026 sono diventati
// movimenti col blocco 125 (uno per cliente e giorno, con le stesse voci
// assegnate): quello che risultava pagato non è cambiato.
// Nel database: `movimenti`, solo la Proprietà.
import { useSyncExternalStore } from "react";
import { salvaLocale, leggiLocale, onScrittaAltrove } from "@/lib/storage-sicuro";
import { timbra } from "@/lib/timbro";
import { firma } from "@/lib/team-store";
import { spostaInElenco } from "@/lib/nome-azienda-copie";

/** Una parte del movimento data a mano a una voce da incassare. */
export type Assegnazione = {
  /** l'id della voce da incassare: `<rigaId>:<periodo>` */
  voceId: string;
  importo: number;
};

export type Movimento = {
  id: string;
  aziendaId: string;
  /** "YYYY-MM-DD" */
  data: string;
  importo: number;
  fattura?: string;
  metodo?: string;
  nota?: string;
  assegnazioni?: Assegnazione[];
  creatoDaId?: string;
  creatoDaNome?: string;
  createdAt: string;
  aggiornatoAt?: string;
};

const KEY = "crm-movimenti";
const EMPTY: Movimento[] = [];
let cache: Movimento[] | null = null;
const orecchie = new Set<() => void>();
onScrittaAltrove(KEY, () => {
  cache = null;
  orecchie.forEach((l) => l());
});

function read(): Movimento[] {
  if (cache) return cache;
  if (typeof window === "undefined") return EMPTY;
  try {
    cache = JSON.parse(leggiLocale(KEY) || "[]") as Movimento[];
  } catch {
    cache = [];
  }
  return cache;
}

function write(next: Movimento[]) {
  cache = timbra(read(), next) as Movimento[];
  if (typeof window !== "undefined") salvaLocale(KEY, JSON.stringify(cache));
  orecchie.forEach((l) => l());
}

function subscribe(l: () => void) {
  orecchie.add(l);
  return () => orecchie.delete(l);
}

export function useMovimenti(): Movimento[] {
  return useSyncExternalStore(subscribe, read, () => EMPTY);
}

const tondo = (n: number) => Math.round(n * 100) / 100;

export function aggiungiMovimento(
  m: Omit<Movimento, "id" | "createdAt" | "creatoDaId" | "creatoDaNome">,
): Movimento {
  const item: Movimento = {
    ...firma(),
    ...m,
    importo: tondo(m.importo),
    id: crypto.randomUUID(),
    createdAt: new Date().toISOString(),
  };
  write([item, ...read()]);
  return item;
}

export function cambiaMovimento(id: string, patch: Partial<Omit<Movimento, "id">>) {
  write(
    read().map((m) =>
      m.id === id ? { ...m, ...patch, ...(patch.importo != null ? { importo: tondo(patch.importo) } : {}) } : m,
    ),
  );
}

export function togliMovimento(id: string) {
  write(read().filter((m) => m.id !== id));
}

/** L'UNIONE DI DUE AZIENDE: i movimenti del doppione passano a quella che resta. */
export function spostaAziendaInMovimenti(daId: string, inId: string, nome: string, prova = false): number {
  const { next, n } = spostaInElenco(read(), daId, inId, nome, [{ id: "aziendaId" }]);
  if (n > 0 && !prova) write(next);
  return n;
}
