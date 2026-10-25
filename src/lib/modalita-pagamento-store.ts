"use client";

// 💶 LE MODALITÀ DI PAGAMENTO (25/10/2026, fase 3 del checkup, decisione D6
// dell'utente). La Proprietà crea in Super Admin i MODELLI (standard o su
// misura per un cliente), fatti di RATE: percentuale + momento + metodo.
// Nel preventivo si sceglie solo dalla tendina, niente testo libero: il
// testo del PDF lo scrive il modello. Le rate dicono anche come si divide
// l'incasso delle voci una tantum (prima era sempre 50 e 50).
//  · momenti: all'ordine, a fine lavori, a 30/60/90 giorni DALL'ORDINE
//    (la data della fattura il CRM la saprà con Fatture in Cloud)
//  · metodi: un elenco che la Proprietà allunga da sé (Super Admin)
//  · canoni: maturano mese per mese come prima; il modello dice il metodo
// Tabella `modalita_pagamento` (blocco 114): la leggono tutti (serve alla
// tendina), la scrive solo la Proprietà.
import { useSyncExternalStore } from "react";
import { salvaLocale, leggiLocale, onScrittaAltrove } from "@/lib/storage-sicuro";

export type MomentoRata = "ordine" | "fine_lavori" | "giorni_30" | "giorni_60" | "giorni_90";

export const MOMENTI: Record<MomentoRata, string> = {
  ordine: "all'ordine",
  fine_lavori: "a fine lavori",
  giorni_30: "a 30 giorni dall'ordine",
  giorni_60: "a 60 giorni dall'ordine",
  giorni_90: "a 90 giorni dall'ordine",
};

export type Rata = { pct: number; momento: MomentoRata; metodo: string };

export type ModalitaPagamento = {
  id: string;
  nome: string;
  rate: Rata[];
  /** come si pagano i canoni (maturano mese per mese) */
  metodoCanoni?: string;
  /** una riga in più in fondo al testo, es. «Prezzi Iva Esclusa.» */
  nota?: string;
  /** quella proposta di base nei preventivi nuovi */
  standard?: boolean;
  /** su misura per un cliente: proposta solo a lui, prima dello standard */
  clienteId?: string;
  attiva?: boolean;
  creatoDaId?: string;
  creatoDaNome?: string;
  createdAt: string;
};

/** I metodi di partenza: la Proprietà ne aggiunge altri in Super Admin. */
export const METODI_PREDEFINITI = ["Ri.Ba.", "Bonifico", "SDD / RID"];

/** Il modello di oggi per i preventivi senza modalità: 50 e 50 con Ri.Ba. */
export const ID_STANDARD = "standard-50-50";
export const RATE_DI_SEMPRE: Rata[] = [
  { pct: 50, momento: "ordine", metodo: "Ri.Ba." },
  { pct: 50, momento: "fine_lavori", metodo: "Ri.Ba." },
];

const KEY = "crm-modalita-pagamento";
const EMPTY: ModalitaPagamento[] = [];
let cache: ModalitaPagamento[] | null = null;
const listeners = new Set<() => void>();
onScrittaAltrove(KEY, () => {
  cache = null;
  listeners.forEach((l) => l());
});

function read(): ModalitaPagamento[] {
  if (cache) return cache;
  if (typeof window === "undefined") return EMPTY;
  try {
    cache = JSON.parse(leggiLocale(KEY) || "[]") as ModalitaPagamento[];
  } catch {
    cache = [];
  }
  return cache;
}

function write(next: ModalitaPagamento[]) {
  cache = next;
  if (typeof window !== "undefined") salvaLocale(KEY, JSON.stringify(next));
  listeners.forEach((l) => l());
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

export function useModalitaPagamento(): ModalitaPagamento[] {
  return useSyncExternalStore(subscribe, read, () => EMPTY);
}
export const elencoModalita = () => read();

export function salvaModalita(m: ModalitaPagamento) {
  const altre = read().filter((x) => x.id !== m.id);
  // lo standard è uno solo
  const sistemate = m.standard ? altre.map((x) => (x.standard ? { ...x, standard: false } : x)) : altre;
  write([...sistemate, m]);
}

/** Le rate sommano 100? Torna il problema da mostrare, o "". */
export function problemaRate(rate: Rata[]): string {
  if (rate.length === 0) return "Serve almeno una rata.";
  const tot = Math.round(rate.reduce((n, r) => n + (Number(r.pct) || 0), 0) * 100) / 100;
  if (tot !== 100) return `Le rate sommano ${tot}%: devono fare 100%.`;
  if (rate.some((r) => !r.metodo?.trim())) return "Ogni rata vuole il suo metodo.";
  return "";
}

/** Il testo che finisce in fondo al preventivo. */
export function testoModalita(m: Pick<ModalitaPagamento, "rate" | "metodoCanoni" | "nota">): string {
  // una frase per rata, col punto una volta sola (i metodi come «Ri.Ba.»
  // finiscono già col punto)
  const punto = (t: string) => (t.endsWith(".") ? t : `${t}.`);
  const pezzi: string[] = [];
  if (m.rate.length === 1 && m.rate[0].pct === 100)
    pezzi.push(punto(`Pagamento ${MOMENTI[m.rate[0].momento]} con ${m.rate[0].metodo}`));
  else
    m.rate.forEach((r, i) =>
      pezzi.push(
        punto(
          i === m.rate.length - 1 && r.momento === "fine_lavori"
            ? `Saldo a fine lavori con ${r.metodo}`
            : `${r.pct}% ${MOMENTI[r.momento]} con ${r.metodo}`,
        ),
      ),
    );
  if (m.metodoCanoni?.trim()) pezzi.push(punto(`Canoni con ${m.metodoCanoni.trim()}`));
  if (m.nota?.trim()) pezzi.push(punto(m.nota.trim()));
  return pezzi.join(" ");
}

/** Le modalità da proporre a un cliente: le sue su misura, poi le altre. */
export function modalitaPer(tutte: ModalitaPagamento[], clienteId?: string): ModalitaPagamento[] {
  const attive = tutte.filter((m) => m.attiva !== false);
  return [
    ...attive.filter((m) => clienteId && m.clienteId === clienteId),
    ...attive.filter((m) => !m.clienteId && m.standard),
    ...attive.filter((m) => !m.clienteId && !m.standard).sort((a, b) => a.nome.localeCompare(b.nome, "it")),
  ];
}

/** Le rate di un preventivo: quelle della sua modalità, o il 50 e 50 di sempre. */
export function rateDi(modalitaId: string | undefined, tutte: ModalitaPagamento[]): Rata[] {
  const m = modalitaId ? tutte.find((x) => x.id === modalitaId) : undefined;
  return m && !problemaRate(m.rate) ? m.rate : RATE_DI_SEMPRE;
}

/**
 * L'id della rata dentro gli incassi. Per non staccare gli incassi già
 * segnati, la prima rata all'ordine resta «acconto» e la prima a fine
 * lavori resta «saldo» (come quando era sempre 50 e 50); le altre sono
 * «rata-2», «rata-3»…
 */
export function idRate(rate: Rata[]): string[] {
  let ordine = false;
  let fine = false;
  return rate.map((r, i) => {
    if (r.momento === "ordine" && !ordine) {
      ordine = true;
      return "acconto";
    }
    if (r.momento === "fine_lavori" && !fine) {
      fine = true;
      return "saldo";
    }
    return `rata-${i + 1}`;
  });
}
