"use client";

// Store LOCALE dei COMPITI: attività da completare ENTRO una data (senza
// orario) — vivono nella banda "Giornata" del calendario. Li crea l'operativo
// prendendo in carico una TASK nata dal preventivo (o a mano dal calendario).
import { useSyncExternalStore } from "react";
import { salvaLocale, leggiLocale, rimuoviLocale } from "@/lib/storage-sicuro";
import { addNotifica } from "@/lib/notifiche-store";
import type { Argomento } from "@/lib/argomenti";

export type VoceChecklist = { testo: string; fatto: boolean };

export type Compito = Argomento & {
  id: string;
  titolo: string;
  entroData: string; // ISO (solo data): il compito va fatto ENTRO questo giorno
  // (il vecchio `scadenzaMassima` è stato tolto: il compito lo si mette a
  // calendario nel giorno entro cui va fatto, non c'è nessun altro limite)
  assegnatoA?: string; // persona del team
  assegnatoNome?: string;
  cliente?: string;
  taskId?: string; // task/lavoro padre (la task contenitore da cui nasce)
  // ── Compiti nati da una TASK del preventivo ──
  preventivoId?: string; // preventivo di origine
  servizioCodice?: string;
  area?: string; // grafica | marketing | sviluppo
  oreStimate?: number; // dal tempo di realizzo (eventualmente ritoccato dall'Admin)
  oreEffettive?: number; // OBBLIGATORIE alla conclusione (per i report)
  conclusoAt?: string; // quando è stato concluso (per lo storico cliente)
  // ── CHECK-LIST DOPPIE (bloccanti) ──
  checklistAvvio?: VoceChecklist[]; // di AVVIO: senza compilarla non si procede
  checklistChiusura?: VoceChecklist[]; // di FINE: senza non si dà l'ok definitivo
  checklist?: VoceChecklist[]; // (legacy) unica checklist dei compiti vecchi:
  // viene trattata come checklist di chiusura
  note?: string;
  fatto: boolean;
  creatoDaId?: string;
  creatoDaNome?: string;
  createdAt: string;
};

// Check-list di AVVIO completa? Finché non lo è, il CRM non fa procedere
// col lavoro (né spuntare la chiusura, né concludere).
export function avvioCompleto(c: Compito): boolean {
  return !c.checklistAvvio || c.checklistAvvio.every((v) => v.fatto);
}

// Check-list di CHIUSURA completa? (comprende la checklist legacy)
export function chiusuraCompleta(c: Compito): boolean {
  const nuova = !c.checklistChiusura || c.checklistChiusura.every((v) => v.fatto);
  const legacy = !c.checklist || c.checklist.every((v) => v.fatto);
  return nuova && legacy;
}

const KEY = "crm-compiti";
const EMPTY: Compito[] = [];
let cache: Compito[] | null = null;
const listeners = new Set<() => void>();

function read(): Compito[] {
  if (cache) return cache;
  if (typeof window === "undefined") return EMPTY;
  try {
    cache = JSON.parse(leggiLocale(KEY) || "[]") as Compito[];
  } catch {
    cache = [];
  }
  return cache;
}

function write(next: Compito[]) {
  cache = next;
  if (typeof window !== "undefined") {
    salvaLocale(KEY, JSON.stringify(next));
  }
  listeners.forEach((l) => l());
}

export function addCompito(c: Omit<Compito, "id" | "createdAt" | "fatto">) {
  const item: Compito = {
    ...c,
    id: crypto.randomUUID(),
    fatto: false,
    createdAt: new Date().toISOString(),
  };
  write([item, ...read()]);
  if (item.assegnatoA && item.assegnatoA !== item.creatoDaId) {
    addNotifica({
      tipo: "compito",
      testo: `${item.creatoDaNome ?? "Qualcuno"} ti ha assegnato il compito: ${item.titolo}`,
      daNome: item.creatoDaNome,
      perIds: [item.assegnatoA],
      href: "/calendario",
    });
  }
  return item;
}

export function updateCompito(id: string, patch: Partial<Compito>) {
  write(read().map((c) => (c.id === id ? { ...c, ...patch } : c)));
}

export function toggleCompito(id: string) {
  write(
    read().map((c) =>
      c.id === id
        ? {
            ...c,
            fatto: !c.fatto,
            conclusoAt: !c.fatto ? new Date().toISOString() : undefined,
          }
        : c,
    ),
  );
}

export function removeCompito(id: string) {
  write(read().filter((c) => c.id !== id));
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

export function useCompiti(): Compito[] {
  return useSyncExternalStore(
    subscribe,
    () => read(),
    () => EMPTY,
  );
}
