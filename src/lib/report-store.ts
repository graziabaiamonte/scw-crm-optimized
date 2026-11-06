"use client";

// 📊 REPORT SALVATI — le definizioni, non i risultati: i numeri escono
// sempre dai dati vivi (fonti-report.ts) al momento in cui si guarda.
// Ogni report ha un PROPRIETARIO: lo vede lui, chi ce l'ha in condivisione
// e l'amministratore (che può anche crearne per un utente specifico).
// Raggruppati per TIPOLOGIA libera ("Statistiche economiche", "Avanzamento
// progetti"…): la lista a cascata del menù Report.
import { useSyncExternalStore } from "react";
import { salvaLocale, leggiLocale, onScrittaAltrove } from "@/lib/storage-sicuro";
import { rimuoviWidgetDiReport, rimuoviWidgetDiPersona } from "@/lib/widget-store";
import type { FiltroReport } from "@/lib/fonti-report";

export type FormaReport = "grafico" | "tabella" | "lista";
export const FORME_REPORT: FormaReport[] = ["grafico", "tabella", "lista"];
export const FORMA_LABELS: Record<FormaReport, string> = {
  grafico: "Grafico",
  tabella: "Tabella",
  lista: "Lista",
};

// Il MODELLO del grafico (20/08/2026, richiesta dell'utente): barre
// orizzontali di fabbrica, torta per le parti di un tutto.
export type TipoGrafico = "barre" | "torta";
export const TIPI_GRAFICO: TipoGrafico[] = ["barre", "torta"];
export const TIPO_GRAFICO_LABELS: Record<TipoGrafico, string> = {
  barre: "Barre",
  torta: "Torta",
};

export type ModoNote = "no" | "ultima" | "tutte";

export type Report = {
  id: string;
  nome: string;
  /** il raggruppamento libero della lista a cascata */
  tipologia?: string;
  fonte: string;
  filtri: FiltroReport[];
  raggruppa?: string;
  metrica?: "conteggio" | "somma";
  campoSomma?: string;
  colonne: string[];
  forme: FormaReport[];
  /** come si disegna il grafico (senza indicazione: barre) */
  tipoGrafico?: TipoGrafico;
  /** LE NOTE di progetti e step (05/11/2026): nessuna, solo l'ultima o
   *  tutta la storia. Solo per le fonti che hanno note. */
  note?: ModoNote;
  /** ANCHE APPUNTAMENTI E COMPITI (05/11/2026): di fabbrica no */
  agenda?: boolean;
  /** il SECONDO raggruppamento, dentro il primo (06/11/2026) */
  raggruppa2?: string;
  /** con chi è condiviso (id del team) */
  condivisoCon: string[];
  /** di chi è (id del team) */
  proprietario: string;
  createdAt: string;
};

const KEY = "crm-report";
const EMPTY: Report[] = [];
let cache: Report[] | null = null;
const listeners = new Set<() => void>();
// un'altra scheda ha scritto: si butta la copia in memoria e si rilegge
onScrittaAltrove(KEY, () => {
  cache = null;
  listeners.forEach((l) => l());
});

// I campi rinominati il 20/08/2026 (via il doppione minuti/ore): i report
// salvati prima si aggiornano da soli, una volta, alla lettura.
const RINOMINE: Record<string, Record<string, string>> = {
  step_fatti: { ore: "minuti" },
  progetti: { oreFatte: "tempoFatto" },
};

function rinomina(r: Report): Report {
  const mappa = RINOMINE[r.fonte];
  if (!mappa) return r;
  const nuovo = (id: string) => mappa[id] ?? id;
  return {
    ...r,
    colonne: [...new Set(r.colonne.map(nuovo))],
    raggruppa: r.raggruppa ? nuovo(r.raggruppa) : r.raggruppa,
    campoSomma: r.campoSomma ? nuovo(r.campoSomma) : r.campoSomma,
    filtri: r.filtri.map((f) => ({ ...f, campo: nuovo(f.campo) })),
  };
}

function read(): Report[] {
  if (cache) return cache;
  if (typeof window === "undefined") return EMPTY;
  try {
    const grezzi = JSON.parse(leggiLocale(KEY) || "[]") as Report[];
    cache = grezzi.map(rinomina);
    // se la rinomina ha cambiato qualcosa, si salva (e si spinge) una volta
    if (JSON.stringify(cache) !== JSON.stringify(grezzi))
      salvaLocale(KEY, JSON.stringify(cache));
  } catch {
    cache = [];
  }
  return cache;
}

function write(next: Report[]) {
  cache = next;
  if (typeof window !== "undefined") salvaLocale(KEY, JSON.stringify(next));
  listeners.forEach((l) => l());
}

export function addReport(r: Omit<Report, "id" | "createdAt">): Report {
  const item: Report = {
    ...r,
    id: crypto.randomUUID(),
    createdAt: new Date().toISOString(),
  };
  write([item, ...read()]);
  return item;
}

export function updateReport(id: string, patch: Partial<Report>) {
  write(read().map((r) => (r.id === id ? { ...r, ...patch } : r)));
}

export function removeReport(id: string) {
  write(read().filter((r) => r.id !== id));
  // come nel database (on delete cascade): senza report, via i suoi widget —
  // se restassero, la sincronizzazione li vedrebbe rifiutati (chiave esterna)
  rimuoviWidgetDiReport(id);
}

/**
 * CASCATA DELL'UTENTE ELIMINATO (lezione del 19/08: il database cancella a
 * cascata i report di chi sparisce, e il browser deve fare lo stesso, sennò
 * gli orfani locali vengono rifiutati a ogni spinta). Via i report di cui
 * era proprietario (coi loro widget), via il suo nome dalle condivisioni.
 */
export function rimuoviReportDiPersona(personaId: string) {
  const tutti = read();
  const suoi = tutti.filter((r) => r.proprietario === personaId);
  suoi.forEach((r) => rimuoviWidgetDiReport(r.id));
  rimuoviWidgetDiPersona(personaId);
  write(
    tutti
      .filter((r) => r.proprietario !== personaId)
      .map((r) =>
        r.condivisoCon.includes(personaId)
          ? { ...r, condivisoCon: r.condivisoCon.filter((x) => x !== personaId) }
          : r,
      ),
  );
}

export function getReport(id: string): Report | undefined {
  return read().find((r) => r.id === id);
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

export function useReport(): Report[] {
  return useSyncExternalStore(
    subscribe,
    () => read(),
    () => EMPTY,
  );
}

/** I report che QUESTA persona può vedere: i suoi, i condivisi con lei,
 *  e tutti se è amministratore (le regole del database dicono lo stesso). */
export function visibiliA(
  tutti: Report[],
  personaId: string | null,
  isAdmin: boolean,
): Report[] {
  if (isAdmin) return tutti;
  if (!personaId) return [];
  return tutti.filter(
    (r) => r.proprietario === personaId || r.condivisoCon.includes(personaId),
  );
}

/** Le tipologie in uso (per la lista a cascata e i suggerimenti). */
export function tipologieDi(report: Report[]): string[] {
  const set = new Set<string>();
  report.forEach((r) => {
    if (r.tipologia?.trim()) set.add(r.tipologia.trim());
  });
  return [...set].sort((a, b) => a.localeCompare(b));
}

/** L'AZIENDA RINOMINATA (13/10/2026): nei filtri dei report salvati il
 *  nome scritto per intero diventa quello nuovo (anche dentro un elenco
 *  «Spatium, Veco»). Prima un filtro «Azienda contiene <vecchio>» smetteva
 *  di trovare senza dire niente, e con lui il widget della dashboard. */
export function rinominaAziendaNeiReport(
  _aziendaId: string,
  nuovo: string,
  vecchio: string,
  prova = false,
): number {
  const v = vecchio.trim().toLowerCase();
  const nome = nuovo.trim();
  if (!v || !nome || v === nome.toLowerCase()) return 0;
  let n = 0;
  const next = read().map((r) => {
    let cambiato = false;
    const filtri = r.filtri.map((f) => {
      if (!f.valore) return f;
      const pezzi = f.valore.split(",");
      if (!pezzi.some((p) => p.trim().toLowerCase() === v)) return f;
      cambiato = true;
      return {
        ...f,
        valore: pezzi
          .map((p) => (p.trim().toLowerCase() === v ? p.replace(p.trim(), nome) : p))
          .join(","),
      };
    });
    if (!cambiato) return r;
    n++;
    return { ...r, filtri };
  });
  if (n > 0 && !prova) write(next);
  return n;
}
