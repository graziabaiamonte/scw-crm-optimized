"use client";

// NUMERO PROGRESSIVO delle anagrafiche (la colonna "N." degli elenchi).
// Ogni record riceve un numero automatico la prima volta che il CRM lo vede e
// se lo tiene per sempre: il numero è legato all'ID e NON cambia più, nemmeno
// se cancelli qualcosa o riordini l'elenco (i numeri non si riciclano).
// I record già esistenti vengono numerati in ordine di creazione (il più
// vecchio è l'1). Col database diventerà una sequenza SQL per tabella.
import { useEffect, useSyncExternalStore } from "react";
import { salvaLocale, leggiLocale, onScrittaAltrove } from "@/lib/storage-sicuro";

export type Registro =
  | "aziende"
  | "contatti"
  | "servizi"
  | "preventivi"
  | "ticket";

// Sigla davanti al numero, una per anagrafica: AZ-0014, CONT-0003, PS-0091…
export const PREFISSO: Record<Registro, string> = {
  aziende: "AZ",
  contatti: "CONT",
  servizi: "PS",
  preventivi: "PREV",
  ticket: "TK",
};

type Voce = { ultimo: number; numeri: Record<string, number> };
type Mappa = Partial<Record<Registro, Voce>>;

const KEY = "crm-progressivi";
const VUOTO: Record<string, number> = {};
let cache: Mappa | null = null;
const listeners = new Set<() => void>();
// un'altra scheda ha scritto: si butta la copia in memoria e si rilegge
onScrittaAltrove(KEY, () => {
  cache = null;
  listeners.forEach((l) => l());
});

function read(): Mappa {
  if (cache) return cache;
  if (typeof window === "undefined") return {};
  try {
    cache = JSON.parse(leggiLocale(KEY) || "{}") as Mappa;
  } catch {
    cache = {};
  }
  return cache;
}

function write(next: Mappa) {
  cache = next;
  if (typeof window !== "undefined") {
    salvaLocale(KEY, JSON.stringify(next));
  }
  listeners.forEach((l) => l());
}

/** Il codice come si legge negli elenchi: sigla + 4 cifre, es. AZ-0007. */
export function formattaCodice(registro: Registro, n?: number): string {
  return n ? `${PREFISSO[registro]}-${String(n).padStart(4, "0")}` : "—";
}

export function numeroDi(registro: Registro, id: string): number | undefined {
  return read()[registro]?.numeri[id];
}

/**
 * Dà un numero a tutti gli elementi che non ce l'hanno ancora, in ordine di
 * creazione. Se sono già tutti numerati non scrive niente (così si può
 * chiamare a ogni render senza far ripartire nulla).
 */
export function garantisciNumeri(
  registro: Registro,
  elementi: { id: string; createdAt?: string }[],
): void {
  const mappa = read();
  const voce: Voce = mappa[registro] ?? { ultimo: 0, numeri: {} };
  const nuovi = elementi.filter((e) => e.id && voce.numeri[e.id] == null);
  if (nuovi.length === 0) return;
  // il più vecchio prende il numero più basso; senza data si tiene l'ordine
  // in cui arrivano (per il catalogo servizi è l'ordine del listino)
  const ordinati = [...nuovi].sort((a, b) =>
    a.createdAt && b.createdAt ? a.createdAt.localeCompare(b.createdAt) : 0,
  );
  const numeri = { ...voce.numeri };
  let ultimo = voce.ultimo;
  for (const e of ordinati) numeri[e.id] = ++ultimo;
  write({ ...mappa, [registro]: { ultimo, numeri } });
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

function leggiRegistro(registro: Registro): Record<string, number> {
  return read()[registro]?.numeri ?? VUOTO;
}

/**
 * Numeri di un registro, assegnandoli al volo a chi ancora non ce l'ha.
 * Da usare nelle pagine di elenco: `const numeri = useNumeri("aziende", tutte)`.
 */
export function useNumeri(
  registro: Registro,
  elementi: { id: string; createdAt?: string }[],
): Record<string, number> {
  const numeri = useSyncExternalStore(
    subscribe,
    () => leggiRegistro(registro),
    () => VUOTO,
  );
  useEffect(() => {
    garantisciNumeri(registro, elementi);
  }, [registro, elementi]);
  return numeri;
}
