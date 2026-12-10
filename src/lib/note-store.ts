"use client";

// Store LOCALE delle note tra persone ("lascia una nota a Mario").
// Il destinatario la vede nella campanella e nel calendario finché non la
// segna come letta. Diventerà una tabella `notes` + notifiche vere col DB.
import { useSyncExternalStore } from "react";
import { salvaLocale, leggiLocale, rimuoviLocale, onScrittaAltrove } from "@/lib/storage-sicuro";
import { timbra } from "@/lib/timbro";
import { addNotifica } from "@/lib/notifiche-store";

export type Nota = {
  id: string;
  testo: string;
  daId?: string; // chi la scrive (persona)
  daNome: string;
  aId: string; // destinatario (persona)
  aNome: string;
  quando?: string; // ISO: data a cui si riferisce (comparirà quel giorno in calendario)
  cliente?: string; // riferimento facoltativo a un cliente
  letta: boolean;
  createdAt: string;
  /** Quando è stata cambiata l ultima volta: la mette write() da sé
   *  (vedi timbro.ts). Serve a capire quale copia è la più fresca. */
  aggiornatoAt?: string;
};

const KEY = "crm-note";
const EMPTY: Nota[] = [];
let cache: Nota[] | null = null;
const listeners = new Set<() => void>();
// un'altra scheda ha scritto: si butta la copia in memoria e si rilegge
onScrittaAltrove(KEY, () => {
  cache = null;
  listeners.forEach((l) => l());
});

function read(): Nota[] {
  if (cache) return cache;
  if (typeof window === "undefined") return EMPTY;
  try {
    cache = JSON.parse(leggiLocale(KEY) || "[]") as Nota[];
  } catch {
    cache = [];
  }
  return cache;
}

function write(next: Nota[]) {
  // si timbra quello che è cambiato davvero, prima di sostituire la copia
  // in memoria: `read()` qui dà ancora lo stato di un attimo fa
  const timbrati = timbra(read(), next);
  cache = timbrati;
  if (typeof window !== "undefined") {
    salvaLocale(KEY, JSON.stringify(timbrati));
  }
  listeners.forEach((l) => l());
}

export function addNota(n: Omit<Nota, "id" | "createdAt" | "letta">) {
  const item: Nota = {
    ...n,
    id: crypto.randomUUID(),
    letta: false,
    createdAt: new Date().toISOString(),
  };
  write([item, ...read()]);
  // Notifica al destinatario (feed in alto a destra).
  if (item.aId && item.aId !== item.daId) {
    addNotifica({
      tipo: "nota",
      testo: `${item.daNome} ti ha inviato una nota: ${item.testo.slice(0, 80)}${item.testo.length > 80 ? "…" : ""}`,
      daNome: item.daNome,
      perIds: [item.aId],
      href: "/calendario",
    });
  }
}

/**
 * DUPLICA UNA NOTA su un altro giorno, e volendo a un'altra persona
 * (25/09/2026: «tutto ciò che va a calendario si deve poter duplicare»).
 * La copia nasce da leggere, e il destinatario ne riceve l'avviso come per
 * una nota nuova. Il mittente resta quello dell'originale: è il suo testo.
 */
export function duplicaNota(
  id: string,
  dati: { quando: string; aId: string; aNome: string },
) {
  const orig = read().find((n) => n.id === id);
  if (!orig) return;
  addNota({
    testo: orig.testo,
    daId: orig.daId,
    daNome: orig.daNome,
    aId: dati.aId,
    aNome: dati.aNome,
    quando: dati.quando,
    cliente: orig.cliente,
  });
}

/**
 * IL CLIENTE DELLE NOTE SEGUE L'AZIENDA (10/12/2026, task L3 del piano
 * «stile Jira»). Le note tengono il cliente solo per NOME (`cliente`,
 * niente codice): rinominando o unendo un'azienda il nome scritto qui
 * restava quello vecchio e la nota spariva dalla scheda cliente. Si
 * sostituisce il nome vecchio (stesse lettere, maiuscole e spazi a parte)
 * con quello nuovo. Con `prova` conta soltanto. Lo usano i PASSI di
 * rinomina-azienda.ts e unisci-aziende.ts.
 */
export function rinominaClienteInNote(vecchio: string, nuovo: string, prova = false): number {
  const norma = (s?: string) => (s ?? "").trim().toLowerCase().replace(/\s+/g, " ");
  const da = norma(vecchio);
  const a = nuovo.trim();
  if (!da || !a || da === norma(a)) return 0;
  let n = 0;
  const next = read().map((x) => {
    if (norma(x.cliente) !== da) return x;
    n++;
    return { ...x, cliente: a };
  });
  if (n > 0 && !prova) write(next);
  return n;
}

export function segnaLetta(id: string, letta = true) {
  write(read().map((n) => (n.id === id ? { ...n, letta } : n)));
}

export function removeNota(id: string) {
  write(read().filter((n) => n.id !== id));
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

export function useNote(): Nota[] {
  return useSyncExternalStore(
    subscribe,
    () => read(),
    () => EMPTY,
  );
}
