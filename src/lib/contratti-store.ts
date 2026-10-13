"use client";
import { spostaInElenco } from "@/lib/nome-azienda-copie";
import { rinominaInElenco } from "@/lib/nome-azienda-copie";

// Store LOCALE dei contratti (nasce quando un cliente accetta un preventivo).
// Nessun database: salva nel browser. Diventerà la tabella `contracts`.
import { useSyncExternalStore } from "react";
import { salvaLocale, leggiLocale, rimuoviLocale, onScrittaAltrove } from "@/lib/storage-sicuro";
import type { RigaPreventivo } from "@/lib/preventivo-store";

// Stato "impostato a mano" del contratto. Lo stato mostrato all'utente è però
// quello EFFETTIVO (vedi statoEffettivo) che tiene conto anche della scadenza.
export type StatoContratto =
  | "attivo"
  | "in_scadenza"
  | "scaduto"
  | "rinnovato"
  | "disdetto";

export const STATI_CONTRATTO: StatoContratto[] = [
  "attivo",
  "in_scadenza",
  "scaduto",
  "rinnovato",
  "disdetto",
];

export const STATO_CONTRATTO_LABELS: Record<StatoContratto, string> = {
  attivo: "Attivo",
  in_scadenza: "In scadenza",
  scaduto: "Scaduto",
  rinnovato: "Rinnovato",
  disdetto: "Disdetto",
};

export const STATO_CONTRATTO_BADGE: Record<StatoContratto, string> = {
  attivo: "bg-emerald-100 text-emerald-700",
  in_scadenza: "bg-amber-100 text-amber-700",
  scaduto: "bg-red-100 text-red-700",
  rinnovato: "bg-blue-100 text-blue-700",
  disdetto: "bg-slate-200 text-slate-600",
};

// Giorni prima della scadenza entro cui il contratto è "in scadenza".
export const SOGLIA_SCADENZA_GIORNI = 60;

export type Contratto = {
  id: string;
  contattoId: string; // cliente (Contatto.id)
  clienteNome: string; // snapshot leggibile
  preventivoId?: string; // preventivo accettato (archivio-preventivi)
  oggetto: string;
  righe: RigaPreventivo[]; // voci del contratto (snapshot)
  scontoPct: number;
  dataInizio: string; // ISO (data)
  durataMesi: number;
  dataScadenza: string; // ISO (data) — calcolata da inizio + durata
  rinnovoAutomatico: boolean;
  stato: StatoContratto; // stato manuale (rinnovato/disdetto vincono sempre)
  note?: string;
  createdAt: string;
};

const KEY = "crm-contratti";
const EMPTY: Contratto[] = [];
let cache: Contratto[] | null = null;
const listeners = new Set<() => void>();
// un'altra scheda ha scritto: si butta la copia in memoria e si rilegge
onScrittaAltrove(KEY, () => {
  cache = null;
  listeners.forEach((l) => l());
});

function read(): Contratto[] {
  if (cache) return cache;
  if (typeof window === "undefined") return EMPTY;
  try {
    cache = JSON.parse(leggiLocale(KEY) || "[]") as Contratto[];
  } catch {
    cache = [];
  }
  return cache;
}

function write(next: Contratto[]) {
  cache = next;
  if (typeof window !== "undefined") {
    salvaLocale(KEY, JSON.stringify(next));
  }
  listeners.forEach((l) => l());
}

// Aggiunge durataMesi a una data ISO, restituisce ISO (solo data).
export function calcolaScadenza(dataInizioISO: string, durataMesi: number): string {
  const d = new Date(dataInizioISO);
  d.setMonth(d.getMonth() + durataMesi);
  return d.toISOString();
}

export type NuovoContratto = Omit<
  Contratto,
  "id" | "createdAt" | "dataScadenza"
> & { dataScadenza?: string };

export function addContratto(c: NuovoContratto): Contratto {
  const item: Contratto = {
    ...c,
    dataScadenza: c.dataScadenza ?? calcolaScadenza(c.dataInizio, c.durataMesi),
    id: crypto.randomUUID(),
    createdAt: new Date().toISOString(),
  };
  write([item, ...read()]);
  return item;
}

export function updateContratto(id: string, patch: Partial<Contratto>) {
  write(
    read().map((c) => {
      if (c.id !== id) return c;
      const next = { ...c, ...patch };
      // Se cambiano inizio o durata, ricalcolo la scadenza (se non forzata).
      if (
        (patch.dataInizio != null || patch.durataMesi != null) &&
        patch.dataScadenza == null
      ) {
        next.dataScadenza = calcolaScadenza(next.dataInizio, next.durataMesi);
      }
      return next;
    }),
  );
}

export function removeContratto(id: string) {
  write(read().filter((c) => c.id !== id));
}

// Durate di rinnovo proposte (mesi).
export const DURATE_RINNOVO = [6, 12, 24] as const;

// Rinnova un contratto: il vecchio viene chiuso come "rinnovato" (le sue
// scadenze in calendario risultano fatte) e nasce un NUOVO periodo che parte
// dalla vecchia scadenza e dura `mesi` — la nuova scadenza (col suo preavviso)
// compare automaticamente in calendario. Lo storico resta sul profilo.
export function rinnovaContratto(id: string, mesi: number): Contratto | null {
  const vecchio = read().find((c) => c.id === id);
  if (!vecchio) return null;
  const nuovo: Contratto = {
    ...vecchio,
    id: crypto.randomUUID(),
    oggetto: vecchio.oggetto.replace(/ \(rinnovo\)$/, "") + " (rinnovo)",
    dataInizio: vecchio.dataScadenza,
    durataMesi: mesi,
    dataScadenza: calcolaScadenza(vecchio.dataScadenza, mesi),
    stato: "attivo",
    createdAt: new Date().toISOString(),
  };
  write([
    nuovo,
    ...read().map((c) => (c.id === id ? { ...c, stato: "rinnovato" as StatoContratto } : c)),
  ]);
  return nuovo;
}

// Giorni mancanti alla scadenza (negativi se già scaduto).
export function giorniAllaScadenza(
  c: Contratto,
  oggi: Date = new Date(),
): number {
  const scad = new Date(c.dataScadenza);
  const ms = scad.getTime() - oggi.getTime();
  return Math.ceil(ms / (1000 * 60 * 60 * 24));
}

// Stato EFFETTIVO: rinnovato/disdetto restano; altrimenti si deriva dalla data.
export function statoEffettivo(
  c: Contratto,
  oggi: Date = new Date(),
): StatoContratto {
  if (c.stato === "rinnovato" || c.stato === "disdetto") return c.stato;
  const g = giorniAllaScadenza(c, oggi);
  if (g < 0) return "scaduto";
  if (g <= SOGLIA_SCADENZA_GIORNI) return "in_scadenza";
  return "attivo";
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

// Tutti i contratti (o filtrati per cliente).
export function useContratti(contattoId?: string): Contratto[] {
  const all = useSyncExternalStore(
    subscribe,
    () => read(),
    () => EMPTY,
  );
  return contattoId ? all.filter((c) => c.contattoId === contattoId) : all;
}

/** L'AZIENDA RINOMINATA (13/10/2026): il nome nuovo anche in i contratti.
 *  Con `prova` conta soltanto (il riquadro di conferma lo mostra prima). */
export function rinominaAziendaInContratti(
  aziendaId: string,
  nuovo: string,
  vecchio: string,
  prova = false,
): number {
  const { next, n } = rinominaInElenco(read(), aziendaId, nuovo, vecchio, [{ id: "contattoId", nome: "clienteNome" }]);
  if (n > 0 && !prova) write(next);
  return n;
}

/** L'UNIONE DI DUE AZIENDE (13/10/2026): i contratti del doppione passano
 *  all'azienda che resta. Con `prova` conta soltanto. */
export function spostaAziendaInContratti(
  daId: string,
  inId: string,
  nome: string,
  prova = false,
): number {
  const { next, n } = spostaInElenco(read(), daId, inId, nome, [{ id: "contattoId", nome: "clienteNome" }]);
  if (n > 0 && !prova) write(next);
  return n;
}
