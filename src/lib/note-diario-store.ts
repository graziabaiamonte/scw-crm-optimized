"use client";
import { spostaInElenco } from "@/lib/nome-azienda-copie";

// 📝 IL DIARIO DELLE NOTE (13/10/2026, richiesta dell'utente: «che si
// possano mettere note in ciascun posto, se servono, e che ogni nota sia
// registrata con chi l'ha inserita, tenendo traccia delle vecchie»).
// Gli step hanno il loro diario dentro lo step (blocco 79); qui ce l'hanno
// tutte le altre cose del calendario: appuntamenti, compiti, consegne dei
// progetti e dei preventivi, azioni dei contatti.
// Una riga per nota (tabella `note_diario`, blocco 86): due persone che
// scrivono insieme sulla stessa cosa non si rubano la nota a vicenda.
// Il campo «Note» delle cose resta com'è: è la descrizione fissa.
import { useSyncExternalStore } from "react";
import { salvaLocale, leggiLocale, onScrittaAltrove } from "@/lib/storage-sicuro";

export type TipoNotaDiario =
  | "evento"
  | "compito"
  | "progetto"
  | "preventivo"
  | "azienda";

export type NotaDiario = {
  id: string;
  tipo: TipoNotaDiario;
  riferimentoId: string;
  testo: string;
  creatoDaId?: string;
  creatoDaNome?: string;
  createdAt: string;
};

const KEY = "crm-note-diario";
const EMPTY: NotaDiario[] = [];
let cache: NotaDiario[] | null = null;
const listeners = new Set<() => void>();
onScrittaAltrove(KEY, () => {
  cache = null;
  listeners.forEach((l) => l());
});

function read(): NotaDiario[] {
  if (cache) return cache;
  if (typeof window === "undefined") return EMPTY;
  try {
    cache = JSON.parse(leggiLocale(KEY) || "[]") as NotaDiario[];
  } catch {
    cache = [];
  }
  return cache;
}

function write(next: NotaDiario[]) {
  cache = next;
  if (typeof window !== "undefined") salvaLocale(KEY, JSON.stringify(next));
  listeners.forEach((l) => l());
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

export function useNoteDiario(): NotaDiario[] {
  return useSyncExternalStore(subscribe, read, () => EMPTY);
}

/** Le note di una cosa, la più vecchia in alto (si legge in ordine di tempo). */
export function noteDi(
  tutte: NotaDiario[],
  tipo: TipoNotaDiario,
  riferimentoId: string,
): NotaDiario[] {
  return tutte
    .filter((n) => n.tipo === tipo && n.riferimentoId === riferimentoId)
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

export function aggiungiNotaDiario(
  tipo: TipoNotaDiario,
  riferimentoId: string,
  testo: string,
  chi: { id?: string; nome?: string } | null,
) {
  const t = testo.trim();
  if (!t) return;
  write([
    ...read(),
    {
      id: crypto.randomUUID(),
      tipo,
      riferimentoId,
      testo: t,
      creatoDaId: chi?.id,
      creatoDaNome: chi?.nome,
      createdAt: new Date().toISOString(),
    },
  ]);
}

/** Toglie una nota (chi l'ha scritta o la Proprietà). */
export function togliNotaDiario(id: string) {
  write(read().filter((n) => n.id !== id));
}

/** L'UNIONE DI DUE AZIENDE (13/10/2026): le note del calendario del doppione passano
 *  all'azienda che resta. Con `prova` conta soltanto. */
export function spostaAziendaInNoteDiario(
  daId: string,
  inId: string,
  nome: string,
  prova = false,
): number {
  const { next, n } = spostaInElenco(read(), daId, inId, nome, [{ id: "riferimentoId", tipo: { campo: "tipo", valore: "azienda" } }]);
  if (n > 0 && !prova) write(next);
  return n;
}
