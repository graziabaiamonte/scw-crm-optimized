"use client";
import { spostaInElenco } from "@/lib/nome-azienda-copie";

// DOCUMENTI collegati alle schede del CRM. I file NON entrano nel CRM: si
// salva il COLLEGAMENTO a dove il file già vive (SharePoint dell'azienda),
// così resta una copia sola e sempre aggiornata.
// Col database diventerà la tabella `documents`.
import { useSyncExternalStore } from "react";
import { salvaLocale, leggiLocale, onScrittaAltrove } from "@/lib/storage-sicuro";
import type { TipoContesto } from "@/lib/contesto-store";

export type Documento = {
  id: string;
  link: string; // indirizzo del file su SharePoint
  nome: string; // nome del file
  descrizione?: string; // a cosa serve, scritto da noi
  tipo: TipoContesto; // a quale tipo di scheda è collegato
  contestoId: string; // e a quale scheda in particolare
  aggiuntoDaId?: string;
  aggiuntoDaNome?: string;
  createdAt: string;
};

const KEY = "crm-documenti";
const EMPTY: Documento[] = [];
let cache: Documento[] | null = null;
const listeners = new Set<() => void>();
// un'altra scheda ha scritto: si butta la copia in memoria e si rilegge
onScrittaAltrove(KEY, () => {
  cache = null;
  listeners.forEach((l) => l());
});

function read(): Documento[] {
  if (cache) return cache;
  if (typeof window === "undefined") return EMPTY;
  try {
    cache = JSON.parse(leggiLocale(KEY) || "[]") as Documento[];
  } catch {
    cache = [];
  }
  return cache;
}

function write(next: Documento[]) {
  cache = next;
  if (typeof window !== "undefined") salvaLocale(KEY, JSON.stringify(next));
  listeners.forEach((l) => l());
}

/** Il nome del file ricavato dall'indirizzo, se non lo si scrive a mano. */
export function nomeDaLink(link: string): string {
  try {
    const url = new URL(link);
    // SharePoint mette spesso il file in ?file=... oppure in fondo al percorso
    const daQuery = url.searchParams.get("file") || url.searchParams.get("id");
    const grezzo = daQuery || url.pathname;
    const ultimo = decodeURIComponent(grezzo.split("/").filter(Boolean).pop() ?? "");
    return ultimo || link;
  } catch {
    return link.trim();
  }
}

export function addDocumento(d: Omit<Documento, "id" | "createdAt">): Documento {
  const item: Documento = {
    ...d,
    nome: d.nome.trim() || nomeDaLink(d.link),
    id: crypto.randomUUID(),
    createdAt: new Date().toISOString(),
  };
  write([item, ...read()]);
  return item;
}

export function updateDocumento(id: string, patch: Partial<Documento>) {
  write(read().map((d) => (d.id === id ? { ...d, ...patch } : d)));
}

export function removeDocumento(id: string) {
  write(read().filter((d) => d.id !== id));
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

/** Tutti i documenti, oppure solo quelli collegati a una scheda. */
export function useDocumenti(tipo?: TipoContesto, contestoId?: string): Documento[] {
  const tutti = useSyncExternalStore(
    subscribe,
    () => read(),
    () => EMPTY,
  );
  if (!tipo || !contestoId) return tutti;
  return tutti.filter((d) => d.tipo === tipo && d.contestoId === contestoId);
}

export function documentiDi(tipo: TipoContesto, contestoId: string): Documento[] {
  return read().filter((d) => d.tipo === tipo && d.contestoId === contestoId);
}

/** LA CARTELLA RINOMINATA (13/10/2026): i documenti collegati che stanno
 *  dentro la cartella del cliente passano al nuovo indirizzo. */
export function riscriviLinkCartellaNeiDocumenti(
  vecchio: string,
  nuovo: string,
  prova = false,
): number {
  const da = vecchio.replace(/\/$/, "") + "/";
  const a = nuovo.replace(/\/$/, "") + "/";
  if (da === a) return 0;
  let n = 0;
  const next = read().map((d) => {
    if (!d.link.startsWith(da)) return d;
    n++;
    return { ...d, link: a + d.link.slice(da.length) };
  });
  if (n > 0 && !prova) write(next);
  return n;
}

/** L'UNIONE DI DUE AZIENDE (13/10/2026): i documenti collegati del doppione passano
 *  all'azienda che resta. Con `prova` conta soltanto. */
export function spostaAziendaInDocumenti(
  daId: string,
  inId: string,
  nome: string,
  prova = false,
): number {
  const { next, n } = spostaInElenco(read(), daId, inId, nome, [{ id: "contestoId", tipo: { campo: "tipo", valore: "azienda" } }]);
  if (n > 0 && !prova) write(next);
  return n;
}
