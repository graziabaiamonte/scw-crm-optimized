"use client";

// 🧩 WIDGET DELLA DASHBOARD «OGGI» — ognuno si compone la sua: un widget è
// un report agganciato alla home con un NOME CUSTOM e una FORMA (grafico,
// tabella, lista o solo il totale). Le definizioni stanno qui; i numeri
// escono dai dati vivi quando la dashboard si apre.
import { useSyncExternalStore } from "react";
import { salvaLocale, leggiLocale, onScrittaAltrove } from "@/lib/storage-sicuro";

export type FormaWidget = "grafico" | "tabella" | "lista" | "totale";
export const FORME_WIDGET: FormaWidget[] = [
  "totale",
  "grafico",
  "tabella",
  "lista",
];
export const FORMA_WIDGET_LABELS: Record<FormaWidget, string> = {
  totale: "Totale (numerone)",
  grafico: "Grafico",
  tabella: "Tabella",
  lista: "Lista",
};

export type Widget = {
  id: string;
  nome: string; // il nome customizzato
  reportId: string;
  forma: FormaWidget;
  ordine: number;
  proprietario: string; // persona del team: ognuno vede i suoi
  createdAt: string;
};

const KEY = "crm-widget";
const EMPTY: Widget[] = [];
let cache: Widget[] | null = null;
const listeners = new Set<() => void>();
// un'altra scheda ha scritto: si butta la copia in memoria e si rilegge
onScrittaAltrove(KEY, () => {
  cache = null;
  listeners.forEach((l) => l());
});

function read(): Widget[] {
  if (cache) return cache;
  if (typeof window === "undefined") return EMPTY;
  try {
    cache = JSON.parse(leggiLocale(KEY) || "[]") as Widget[];
  } catch {
    cache = [];
  }
  return cache;
}

function write(next: Widget[]) {
  cache = next;
  if (typeof window !== "undefined") salvaLocale(KEY, JSON.stringify(next));
  listeners.forEach((l) => l());
}

export function addWidget(w: Omit<Widget, "id" | "createdAt" | "ordine">): Widget {
  const suoi = read().filter((x) => x.proprietario === w.proprietario);
  const item: Widget = {
    ...w,
    id: crypto.randomUUID(),
    ordine: suoi.length > 0 ? Math.max(...suoi.map((x) => x.ordine)) + 1 : 0,
    createdAt: new Date().toISOString(),
  };
  write([...read(), item]);
  return item;
}

export function updateWidget(id: string, patch: Partial<Widget>) {
  write(read().map((w) => (w.id === id ? { ...w, ...patch } : w)));
}

export function removeWidget(id: string) {
  write(read().filter((w) => w.id !== id));
}

/** Via tutti i widget di un report (cascata: come fa il database). */
export function rimuoviWidgetDiReport(reportId: string) {
  const next = read().filter((w) => w.reportId !== reportId);
  if (next.length !== read().length) write(next);
}

/** Via tutti i widget di una persona eliminata (cascata dell'utente). */
export function rimuoviWidgetDiPersona(personaId: string) {
  const next = read().filter((w) => w.proprietario !== personaId);
  if (next.length !== read().length) write(next);
}

/** Scambia l'ordine col vicino (frecce ▲▼ nella dashboard). */
export function spostaWidget(id: string, direzione: -1 | 1) {
  const tutti = read();
  const w = tutti.find((x) => x.id === id);
  if (!w) return;
  const suoi = tutti
    .filter((x) => x.proprietario === w.proprietario)
    .sort((a, b) => a.ordine - b.ordine);
  const i = suoi.findIndex((x) => x.id === id);
  const vicino = suoi[i + direzione];
  if (!vicino) return;
  write(
    tutti.map((x) =>
      x.id === w.id
        ? { ...x, ordine: vicino.ordine }
        : x.id === vicino.id
          ? { ...x, ordine: w.ordine }
          : x,
    ),
  );
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

/** I widget di una persona, già in ordine. */
export function useWidget(personaId: string | null): Widget[] {
  const tutti = useSyncExternalStore(
    subscribe,
    () => read(),
    () => EMPTY,
  );
  if (!personaId) return EMPTY;
  return tutti
    .filter((w) => w.proprietario === personaId)
    .sort((a, b) => a.ordine - b.ordine);
}
