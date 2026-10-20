"use client";

// 🎯 GLI OBIETTIVI DEI CLIENTI (18/10/2026, passo 1, richiesta dell'utente):
// «gli obiettivi si fissano col cliente PRIMA del preventivo e per ogni
// obiettivo il CRM ci indica quali prodotti/servizi». Qui:
//  · la LIBRERIA degli obiettivi, ognuno coi suoi prodotti (dal modulo
//    Doc SW01 e quelli aggiunti da noi). La legge chi fa i preventivi, la
//    cambia la Proprietà da Super Admin › Obiettivi (blocco 97);
//  · gli obiettivi di UN preventivo (grado, budget, traguardo), salvati sul
//    preventivo stesso;
//  · lo STAGE dal budget, con le soglie del modulo SW01.
import { useSyncExternalStore } from "react";
import { salvaLocale, leggiLocale, onScrittaAltrove } from "@/lib/storage-sicuro";
import { timbra } from "@/lib/timbro";
import { firma } from "@/lib/team-store";
import type { Servizio } from "@/lib/servizi-store";
import type { RispostePrivacy } from "@/lib/privacy-preventivo";

export type TipoCollegamento = "modulo" | "proposta";

export type ObiettivoLibreria = {
  id: string;
  nome: string;
  descrizione?: string;
  /** cosa si misura (es. «Lead al mese, costo per lead») */
  indicatore?: string;
  /** da dove si prende il numero (es. «Search Console, Meta») */
  fonte?: string;
  /** è uno dei quattro obiettivi del modulo Doc SW01 */
  daModulo?: boolean;
  ordine: number;
  servizi: { codice: string; tipo: TipoCollegamento }[];
  ritirato?: boolean;
  creatoDaId?: string;
  creatoDaNome?: string;
  createdAt: string;
  aggiornatoAt?: string;
};

/** L'obiettivo speciale dei servizi «di partenza» (analisi e strategia):
 *  si propongono insieme a qualunque obiettivo. */
export const ID_PARTENZA = "partenza";

const KEY = "crm-obiettivi-libreria";
const EMPTY: ObiettivoLibreria[] = [];
let cache: ObiettivoLibreria[] | null = null;
const orecchie = new Set<() => void>();
onScrittaAltrove(KEY, () => {
  cache = null;
  orecchie.forEach((l) => l());
});
function read(): ObiettivoLibreria[] {
  if (cache) return cache;
  if (typeof window === "undefined") return EMPTY;
  try {
    cache = JSON.parse(leggiLocale(KEY) || "[]") as ObiettivoLibreria[];
  } catch {
    cache = [];
  }
  return cache;
}
function write(next: ObiettivoLibreria[]) {
  cache = timbra(read(), next);
  if (typeof window !== "undefined") salvaLocale(KEY, JSON.stringify(cache));
  orecchie.forEach((l) => l());
}
const subscribe = (l: () => void) => {
  orecchie.add(l);
  return () => orecchie.delete(l);
};

/** La libreria completa (anche i ritirati), in ordine. */
export function useLibreriaObiettivi(): ObiettivoLibreria[] {
  const tutti = useSyncExternalStore(subscribe, read, () => EMPTY);
  return [...tutti].sort((a, b) => a.ordine - b.ordine || a.nome.localeCompare(b.nome, "it"));
}

export function aggiungiObiettivo(nome: string): ObiettivoLibreria {
  const tutti = read();
  const item: ObiettivoLibreria = {
    ...firma(),
    id: crypto.randomUUID(),
    nome: nome.trim(),
    ordine: Math.max(0, ...tutti.map((o) => o.ordine)) + 1,
    servizi: [],
    createdAt: new Date().toISOString(),
  };
  write([...tutti, item]);
  return item;
}

export function aggiornaObiettivo(
  id: string,
  patch: Partial<Pick<ObiettivoLibreria, "nome" | "descrizione" | "indicatore" | "fonte" | "ritirato" | "ordine">>,
) {
  write(read().map((o) => (o.id === id ? { ...o, ...patch } : o)));
}

/** Collega o scollega un prodotto a un obiettivo. */
export function collegaProdotto(id: string, codice: string, collega: boolean) {
  write(
    read().map((o) => {
      if (o.id !== id) return o;
      const c = o.servizi.some((s) => s.codice === codice);
      if (collega && !c)
        return { ...o, servizi: [...o.servizi, { codice, tipo: "proposta" as const }] };
      if (!collega && c) return { ...o, servizi: o.servizi.filter((s) => s.codice !== codice) };
      return o;
    }),
  );
}

// ── GLI OBIETTIVI DI UN PREVENTIVO ───────────────────────────────────────
/** Il grado del modulo SW01: 2 poco · 3 abbastanza · 4 molto · 5 completamente
 *  («per nulla» = obiettivo non scelto). */
export type Grado = 2 | 3 | 4 | 5;
export const GRADI: { valore: Grado; nome: string }[] = [
  { valore: 2, nome: "Poco" },
  { valore: 3, nome: "Abbastanza" },
  { valore: 4, nome: "Molto" },
  { valore: 5, nome: "Completamente" },
];

export type ObiettivoScelto = {
  obiettivoId: string;
  nome: string;
  grado: Grado;
  indicatore?: string;
  /** il valore di oggi e quello da raggiungere: testo, così vale anche
   *  «+30%» o «20 lead al mese» */
  oggi?: string;
  traguardo?: string;
  /** "YYYY-MM" */
  entro?: string;
};

export type ObiettiviPreventivo = {
  budgetUnaTantum?: number;
  budgetMensile?: number;
  voci: ObiettivoScelto[];
  /** le risposte alle domande sulla privacy (20/10/2026, privacy-preventivo.ts) */
  privacy?: RispostePrivacy;
};

// ── LO STAGE DAL BUDGET (soglie del modulo SW01) ────────────────────────
/** Una tantum 1.500–3.000 → S1, 3.000–5.000 → S2, oltre → S3;
 *  mensile 200–350 → S1, 350–500 → S2, oltre → S3. */
export function stageDaBudget(budget: number | undefined, mensile: boolean): number | undefined {
  if (!budget || budget <= 0) return undefined;
  if (mensile) return budget < 350 ? 1 : budget < 500 ? 2 : 3;
  return budget < 3000 ? 1 : budget < 5000 ? 2 : 3;
}

/** «SWGSMS2» → famiglia «SWGSM», stage 2 (codice senza stage: stage 0). */
export function famigliaDi(codice: string): { famiglia: string; stage: number } {
  const m = /^(.*?)S(\d+)$/.exec(codice);
  return m ? { famiglia: m[1], stage: Number(m[2]) } : { famiglia: codice, stage: 0 };
}

const ricorrente = (s: Servizio) => !!s.ricorrenteMensile || (s.ricorrenza ?? "una_tantum") !== "una_tantum";

export type Proposta = {
  servizio: Servizio;
  /** gli obiettivi che lo chiedono */
  obiettivi: string[];
  /** almeno uno di questi obiettivi è «molto» o «completamente» */
  consigliato: boolean;
  /** lo stage scelto dal budget (se c'è un budget e la famiglia ha stage) */
  stageDaBudget?: number;
};

/**
 * I PRODOTTI DA PROPORRE per gli obiettivi scelti: per ogni famiglia di
 * prodotti (lo stesso servizio nei suoi Stage) UNO solo, allo Stage che
 * dice il budget (se manca, il più vicino sotto; senza budget lo Stage 1).
 * Gli obiettivi «poco» non propongono niente, come nel modulo SW01.
 */
export function proposteDegliObiettivi(
  scelti: ObiettivoScelto[],
  libreria: ObiettivoLibreria[],
  servizi: Servizio[],
  budget: { unaTantum?: number; mensile?: number },
): Proposta[] {
  const perCodice = new Map(servizi.filter((s) => !s.ritirato).map((s) => [s.codice, s]));
  const famiglie = new Map<string, { codici: Servizio[]; obiettivi: Set<string>; consigliato: boolean }>();
  for (const sc of scelti) {
    if (sc.grado < 3) continue;
    const ob = libreria.find((o) => o.id === sc.obiettivoId);
    if (!ob || ob.ritirato) continue;
    for (const c of ob.servizi) {
      const s = perCodice.get(c.codice);
      if (!s) continue;
      const { famiglia } = famigliaDi(s.codice);
      const f = famiglie.get(famiglia) ?? { codici: [], obiettivi: new Set<string>(), consigliato: false };
      if (!f.codici.some((x) => x.codice === s.codice)) f.codici.push(s);
      f.obiettivi.add(ob.nome);
      f.consigliato ||= sc.grado >= 4;
      famiglie.set(famiglia, f);
    }
  }
  const out: Proposta[] = [];
  for (const f of famiglie.values()) {
    const ordinati = f.codici.sort((a, b) => famigliaDi(a.codice).stage - famigliaDi(b.codice).stage);
    const mensile = ricorrente(ordinati[0]);
    const stage = stageDaBudget(mensile ? budget.mensile : budget.unaTantum, mensile);
    let scelto = ordinati[0];
    if (stage && ordinati.length > 1)
      scelto = [...ordinati].reverse().find((s) => famigliaDi(s.codice).stage <= stage) ?? ordinati[0];
    out.push({
      servizio: scelto,
      obiettivi: [...f.obiettivi],
      consigliato: f.consigliato,
      stageDaBudget: ordinati.length > 1 ? stage : undefined,
    });
  }
  return out.sort(
    (a, b) => Number(b.consigliato) - Number(a.consigliato) || a.servizio.nome.localeCompare(b.servizio.nome, "it"),
  );
}
