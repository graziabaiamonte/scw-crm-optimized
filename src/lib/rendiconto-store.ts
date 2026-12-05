"use client";

// 📒 IL RENDICONTO «COME L'EXCEL» (05/12/2026, richiesta della Proprietà):
// «lo vorrei un po' più manuale e meno automatico e soprattutto più
// intuibile e suddiviso come questo file Excel». Per ogni cliente e mese
// una riga con quello che si scrive A MANO; il resto lo calcola il CRM
// (vedi `rendiconto.ts`):
//  · ore   : le ore giuste del mese, se quelle del CRM non tornano
//            (vuoto = valgono quelle del CRM);
//  · pagato: quanto ha pagato il cliente, imponibile senza IVA, nel mese
//            dell'incasso;
//  · costi : i fornitori esterni scritti a mano, con la descrizione;
//  · varie : le spese varie scritte a mano, con la descrizione;
//  · ordini: la scelta sui costi degli ordini fornitori (sì = entra nei
//            costi, no = resta fuori), per id del costo;
//  · origine 'excel': i numeri importati dal vecchio Excel (blocco 163),
//            che in quel mese prendono il posto dei numeri del CRM.
// id = `<aziendaId>:<YYYY-MM>`. Nel database: `rendiconto_mesi`, solo la
// Proprietà.
import { useSyncExternalStore } from "react";
import { salvaLocale, leggiLocale, onScrittaAltrove } from "@/lib/storage-sicuro";
import { timbra } from "@/lib/timbro";
import { firma } from "@/lib/team-store";
import { spostaInElenco } from "@/lib/nome-azienda-copie";

export type VoceManuale = {
  id: string;
  importo: number;
  descrizione?: string;
};

export type RigaRendiconto = {
  id: string;
  aziendaId: string;
  aziendaNome?: string;
  /** "YYYY-MM" */
  mese: string;
  ore?: number | null;
  pagato?: number | null;
  costi?: VoceManuale[];
  varie?: VoceManuale[];
  ordini?: Record<string, boolean>;
  origine?: "excel" | null;
  nota?: string;
  creatoDaId?: string;
  creatoDaNome?: string;
  createdAt: string;
  aggiornatoAt?: string;
};

const KEY = "crm-rendiconto";
const EMPTY: RigaRendiconto[] = [];
let cache: RigaRendiconto[] | null = null;
const orecchie = new Set<() => void>();
onScrittaAltrove(KEY, () => {
  cache = null;
  orecchie.forEach((l) => l());
});

function read(): RigaRendiconto[] {
  if (cache) return cache;
  if (typeof window === "undefined") return EMPTY;
  try {
    cache = JSON.parse(leggiLocale(KEY) || "[]") as RigaRendiconto[];
  } catch {
    cache = [];
  }
  return cache;
}

function write(next: RigaRendiconto[]) {
  cache = timbra(read(), next) as RigaRendiconto[];
  if (typeof window !== "undefined") salvaLocale(KEY, JSON.stringify(cache));
  orecchie.forEach((l) => l());
}

function subscribe(l: () => void) {
  orecchie.add(l);
  return () => orecchie.delete(l);
}

export function useRendiconto(): RigaRendiconto[] {
  return useSyncExternalStore(subscribe, read, () => EMPTY);
}

export const idRiga = (aziendaId: string, mese: string) => `${aziendaId}:${mese}`;
const tondo = (n: number) => Math.round(n * 100) / 100;

/** Scrive i campi a mano di un cliente in un mese (la riga nasce se non c'è). */
export function salvaMese(
  aziendaId: string,
  aziendaNome: string,
  mese: string,
  patch: Partial<Pick<RigaRendiconto, "ore" | "pagato" | "costi" | "varie" | "ordini" | "nota">>,
) {
  const pulito = {
    ...patch,
    ...(patch.ore != null ? { ore: tondo(patch.ore) } : {}),
    ...(patch.pagato != null ? { pagato: tondo(patch.pagato) } : {}),
    ...(patch.costi ? { costi: patch.costi.map((v) => ({ ...v, importo: tondo(v.importo) })) } : {}),
    ...(patch.varie ? { varie: patch.varie.map((v) => ({ ...v, importo: tondo(v.importo) })) } : {}),
  };
  const tutte = read();
  // per cliente e mese, non per id: dopo l unione di due aziende la riga
  // del doppione tiene il suo id ma passa all azienda che resta
  const c = tutte.find((r) => r.aziendaId === aziendaId && r.mese === mese);
  if (c) {
    write(tutte.map((r) => (r === c ? { ...r, ...pulito, aziendaNome } : r)));
  } else {
    write([
      {
        ...firma(),
        id: idRiga(aziendaId, mese),
        aziendaId,
        aziendaNome,
        mese,
        createdAt: new Date().toISOString(),
        ...pulito,
      },
      ...tutte,
    ]);
  }
}

/** La scelta su un costo nato da un ordine fornitore: sì = entra nei costi. */
export function scegliOrdine(aziendaId: string, aziendaNome: string, mese: string, costoId: string, si: boolean) {
  const r = read().find((x) => x.aziendaId === aziendaId && x.mese === mese);
  salvaMese(aziendaId, aziendaNome, mese, { ordini: { ...(r?.ordini ?? {}), [costoId]: si } });
}

/** L'UNIONE DI DUE AZIENDE: le righe del doppione passano a quella che resta. */
export function spostaAziendaInRendiconto(daId: string, inId: string, nome: string, prova = false): number {
  const { next, n } = spostaInElenco(read(), daId, inId, nome, [{ id: "aziendaId", nome: "aziendaNome" }]);
  if (n > 0 && !prova) write(next);
  return n;
}
