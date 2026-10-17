"use client";

// 💶 L'ECONOMIA DEI LAVORI (17/10/2026, richiesta dell'utente): «quanto ci
// costa un progetto in base ai tempi dei ragazzi e a quanto lo vendiamo,
// con la spunta se è già stato pagato».
// Deciso con l'utente:
//  · il COSTO ORARIO è per persona, modificabile; per ora 35 €/h a tutti
//    (quello delle impostazioni, 30 + 5 di spese generali);
//  · gli INCASSI si segnano voce per voce: i canoni mese per mese, gli una
//    tantum in ACCONTO e SALDO; si può spuntare tutto un contratto in un
//    colpo, oppure scrivere l'importo pagato a mano («pagato in parte»);
//  · lo vede e lo scrive SOLO la Proprietà.
// Nel database: `costi_orari` e `incassi` (blocco 96), leggibili solo
// dalla Proprietà.
import { useSyncExternalStore } from "react";
import { salvaLocale, leggiLocale, onScrittaAltrove } from "@/lib/storage-sicuro";
import { timbra } from "@/lib/timbro";
import { firma } from "@/lib/team-store";

/** Il costo di un'ora di una persona (id = id della persona). */
export type CostoOrario = {
  id: string;
  personaNome?: string;
  costoOrario: number;
  creatoDaId?: string;
  creatoDaNome?: string;
  createdAt: string;
  aggiornatoAt?: string;
};

/**
 * Un incasso: lo stato di pagamento di UNA voce da incassare.
 * id = `<rigaId>:<periodo>` · periodo = "2026-10" (canoni) oppure
 * "acconto" / "saldo" (una tantum). Esiste solo quando qualcuno ha segnato
 * qualcosa: una voce senza incasso è «da pagare».
 */
export type Incasso = {
  id: string;
  preventivoId: string;
  rigaId: string;
  periodo: string;
  /** l'importo dovuto, se diverso da quello calcolato dal preventivo */
  importoDovuto?: number;
  /** quanto è stato pagato davvero (vuoto o 0 = niente) */
  importoPagato?: number;
  /** "YYYY-MM-DD" */
  pagatoIl?: string;
  nota?: string;
  creatoDaId?: string;
  creatoDaNome?: string;
  createdAt: string;
  aggiornatoAt?: string;
};

function creaStore<T extends { id: string }>(KEY: string) {
  const EMPTY: T[] = [];
  let cache: T[] | null = null;
  const orecchie = new Set<() => void>();
  onScrittaAltrove(KEY, () => {
    cache = null;
    orecchie.forEach((l) => l());
  });
  const read = (): T[] => {
    if (cache) return cache;
    if (typeof window === "undefined") return EMPTY;
    try {
      cache = JSON.parse(leggiLocale(KEY) || "[]") as T[];
    } catch {
      cache = [];
    }
    return cache;
  };
  const write = (next: T[]) => {
    cache = timbra(read(), next) as T[];
    if (typeof window !== "undefined") salvaLocale(KEY, JSON.stringify(cache));
    orecchie.forEach((l) => l());
  };
  const subscribe = (l: () => void) => {
    orecchie.add(l);
    return () => orecchie.delete(l);
  };
  const use = () => useSyncExternalStore(subscribe, read, () => EMPTY);
  return { read, write, use };
}

const costi = creaStore<CostoOrario>("crm-costi-orari");
const incassi = creaStore<Incasso>("crm-incassi");

export const useCostiOrari = costi.use;
export const useIncassi = incassi.use;

/** Scrive (o cambia) il costo orario di una persona. */
export function impostaCostoOrario(
  persona: { id: string; nome: string },
  costoOrario: number,
) {
  const valore = Math.max(0, Math.round(costoOrario * 100) / 100);
  const tutti = costi.read();
  const c = tutti.find((x) => x.id === persona.id);
  costi.write(
    c
      ? tutti.map((x) =>
          x.id === persona.id
            ? { ...x, costoOrario: valore, personaNome: persona.nome }
            : x,
        )
      : [
          ...tutti,
          {
            ...firma(),
            id: persona.id,
            personaNome: persona.nome,
            costoOrario: valore,
            createdAt: new Date().toISOString(),
          },
        ],
  );
}

export type VoceIncassabile = {
  id: string;
  preventivoId: string;
  rigaId: string;
  periodo: string;
};

/** Cambia l'incasso di una voce (lo crea se non c'è). */
export function aggiornaIncasso(
  voce: VoceIncassabile,
  patch: Partial<Pick<Incasso, "importoDovuto" | "importoPagato" | "pagatoIl" | "nota">>,
) {
  const tutti = incassi.read();
  const c = tutti.find((x) => x.id === voce.id);
  incassi.write(
    c
      ? tutti.map((x) => (x.id === voce.id ? { ...x, ...patch } : x))
      : [
          ...tutti,
          {
            ...firma(),
            id: voce.id,
            preventivoId: voce.preventivoId,
            rigaId: voce.rigaId,
            periodo: voce.periodo,
            ...patch,
            createdAt: new Date().toISOString(),
          },
        ],
  );
}

/** Segna pagate (per intero) più voci insieme: «tutto il contratto». */
export function segnaPagate(
  voci: (VoceIncassabile & { dovuto: number })[],
  giorno: string,
) {
  const tutti = incassi.read();
  const perId = new Map(tutti.map((x) => [x.id, x]));
  const adesso = new Date().toISOString();
  for (const v of voci) {
    const c = perId.get(v.id);
    const dovuto = c?.importoDovuto ?? v.dovuto;
    perId.set(
      v.id,
      c
        ? { ...c, importoPagato: dovuto, pagatoIl: c.pagatoIl ?? giorno }
        : {
            ...firma(),
            id: v.id,
            preventivoId: v.preventivoId,
            rigaId: v.rigaId,
            periodo: v.periodo,
            importoPagato: dovuto,
            pagatoIl: giorno,
            createdAt: adesso,
          },
    );
  }
  incassi.write([...perId.values()]);
}
