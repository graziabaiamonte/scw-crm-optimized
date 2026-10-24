"use client";

// 📸 LA COMMESSA E LE SUE REVISIONI (24/10/2026, fase 1 del checkup,
// decisione D1 = A dell'utente). Il preventivo accettato È la commessa:
// all'«Accettato» il CRM ne fa una FOTOGRAFIA (voci, quantità, prezzi,
// sconti, durata) e ogni modifica salvata dopo diventa una REVISIONE con
// chi, quando, perché (motivo da tendina) e cosa è cambiato voce per voce.
// I 41 accettati di prima hanno la fotografia «situazione al 24/10/2026»
// (blocco 107): le modifiche fatte prima non si possono ricostruire.
//
// UNA RIGA PER REVISIONE (tabella `preventivo_revisioni`), mai riscritta da
// due browser: due persone che salvano insieme lasciano due revisioni.
// Contano solo voci, quantità, prezzi, sconti, ricorrenza, nome della voce
// e durata: descrizioni e testi no (decisione dell'utente).
// Il passo 2 (conferma della Proprietà) userà `stato` e `deciso*`.
import { useSyncExternalStore } from "react";
import { salvaLocale, leggiLocale, onScrittaAltrove } from "@/lib/storage-sicuro";
import type { PreventivoInviato } from "@/lib/archivio-preventivi-store";
import type { RigaPreventivo } from "@/lib/preventivo-store";
import { lavoroSullaVoce } from "@/lib/lavori-store";

export const MOTIVI_REVISIONE = {
  errore: "Errore di inserimento",
  variante: "Richiesta del cliente (variante)",
  rinnovo: "Rinnovo",
  altro: "Altro",
} as const;
export type MotivoRevisione = keyof typeof MOTIVI_REVISIONE;

/** Una voce com'era nella fotografia: solo ciò che conta per la commessa. */
export type VoceFoto = {
  id: string;
  codice: string;
  nome: string;
  ricorrenza: string;
  prezzoNetto: number | null;
  quantita: number;
  scontoPct?: number;
};

export type Differenza = {
  cosa:
    | "aggiunta"
    | "tolta"
    | "quantita"
    | "prezzo"
    | "sconto"
    | "nome"
    | "ricorrenza"
    | "durata"
    | "sconto_totale";
  voceId?: string;
  nome: string;
  da?: string | number | null;
  a?: string | number | null;
  /** voce tolta su cui si era già lavorato: da decidere se fatturarla */
  lavoro?: { step: number; minuti: number };
};

export type Revisione = {
  id: string;
  preventivoId: string;
  /** 0 = la fotografia di partenza; poi 1, 2, 3… */
  numero: number;
  tipo: "partenza" | "accettazione" | "revisione";
  motivoTipo?: MotivoRevisione;
  motivo?: string;
  /** il passo 2 (conferma della Proprietà) userà in_attesa e rifiutata */
  stato: "valida" | "in_attesa" | "rifiutata";
  voci: VoceFoto[];
  durataMesi?: number | null;
  scontoPct?: number | null;
  differenze?: Differenza[];
  creatoDaId?: string;
  creatoDaNome?: string;
  createdAt: string;
  decisoDaId?: string;
  decisoDaNome?: string;
  decisoAt?: string;
  /** LA MODIFICA PROPOSTA (passo 2, blocco 108): tutto quello che il
   *  salvataggio avrebbe scritto sul preventivo. Resta qui finché la
   *  Proprietà non conferma; intanto valgono preventivo e progetti di prima. */
  proposta?: Record<string, unknown>;
};

const KEY = "crm-revisioni";
const EMPTY: Revisione[] = [];
let cache: Revisione[] | null = null;
const listeners = new Set<() => void>();
onScrittaAltrove(KEY, () => {
  cache = null;
  listeners.forEach((l) => l());
});

function read(): Revisione[] {
  if (cache) return cache;
  if (typeof window === "undefined") return EMPTY;
  try {
    cache = JSON.parse(leggiLocale(KEY) || "[]") as Revisione[];
  } catch {
    cache = [];
  }
  return cache;
}

function write(next: Revisione[]) {
  cache = next;
  if (typeof window !== "undefined") salvaLocale(KEY, JSON.stringify(next));
  listeners.forEach((l) => l());
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

export function useRevisioni(): Revisione[] {
  return useSyncExternalStore(subscribe, read, () => EMPTY);
}

/** Le revisioni di un preventivo, dalla più vecchia. */
export function revisioniDi(tutte: Revisione[], preventivoId: string): Revisione[] {
  return tutte
    .filter((r) => r.preventivoId === preventivoId)
    .sort((a, b) => a.numero - b.numero || a.createdAt.localeCompare(b.createdAt));
}

/** La modifica in attesa di conferma su un preventivo, se c'è. */
export function inAttesaDi(tutte: Revisione[], preventivoId: string): Revisione | undefined {
  return revisioniDi(tutte, preventivoId)
    .filter((r) => r.stato === "in_attesa")
    .at(-1);
}

/** L'ultima fotografia che vale: con lei si confronta la modifica nuova. */
export function ultimaValida(preventivoId: string): Revisione | undefined {
  return revisioniDi(read(), preventivoId)
    .filter((r) => r.stato === "valida")
    .at(-1);
}

const chiaveVoce = (r: RigaPreventivo, i: number) => r.id ?? `${r.codice}#${i}`;

/** La fotografia di come sono adesso le voci (con le stesse chiavi). */
export function fotografaVoci(righe: RigaPreventivo[]): VoceFoto[] {
  return righe.map((r, i) => ({
    id: chiaveVoce(r, i),
    codice: r.codice,
    nome: r.nome,
    ricorrenza: r.ricorrenza,
    prezzoNetto: r.prezzoNetto ?? null,
    quantita: r.quantita,
    ...(r.scontoPct ? { scontoPct: r.scontoPct } : {}),
  }));
}

type Stato = {
  voci: VoceFoto[];
  durataMesi?: number | null;
  scontoPct?: number | null;
};

/** Cosa è cambiato tra due fotografie, voce per voce. */
export function differenzeTra(prima: Stato, dopo: Stato): Differenza[] {
  const out: Differenza[] = [];
  const primaPer = new Map(prima.voci.map((v) => [v.id, v]));
  const dopoPer = new Map(dopo.voci.map((v) => [v.id, v]));
  for (const v of dopo.voci) {
    const p = primaPer.get(v.id);
    if (!p) {
      out.push({ cosa: "aggiunta", voceId: v.id, nome: v.nome, a: v.quantita });
      continue;
    }
    if (p.nome !== v.nome) out.push({ cosa: "nome", voceId: v.id, nome: v.nome, da: p.nome, a: v.nome });
    if (p.quantita !== v.quantita)
      out.push({ cosa: "quantita", voceId: v.id, nome: v.nome, da: p.quantita, a: v.quantita });
    if ((p.prezzoNetto ?? null) !== (v.prezzoNetto ?? null))
      out.push({ cosa: "prezzo", voceId: v.id, nome: v.nome, da: p.prezzoNetto, a: v.prezzoNetto });
    if ((p.scontoPct ?? 0) !== (v.scontoPct ?? 0))
      out.push({ cosa: "sconto", voceId: v.id, nome: v.nome, da: p.scontoPct ?? 0, a: v.scontoPct ?? 0 });
    if (p.ricorrenza !== v.ricorrenza)
      out.push({ cosa: "ricorrenza", voceId: v.id, nome: v.nome, da: p.ricorrenza, a: v.ricorrenza });
  }
  for (const p of prima.voci)
    if (!dopoPer.has(p.id)) out.push({ cosa: "tolta", voceId: p.id, nome: p.nome, da: p.quantita });
  if ((prima.durataMesi ?? null) !== (dopo.durataMesi ?? null))
    out.push({ cosa: "durata", nome: "Durata del contratto", da: prima.durataMesi ?? null, a: dopo.durataMesi ?? null });
  if ((prima.scontoPct ?? 0) !== (dopo.scontoPct ?? 0))
    out.push({ cosa: "sconto_totale", nome: "Sconto sul totale", da: prima.scontoPct ?? 0, a: dopo.scontoPct ?? 0 });
  return out;
}

/** Lo stato del preventivo com'è (o come sta per essere salvato). */
export function statoDi(p: Pick<PreventivoInviato, "righe" | "durataMesi" | "scontoPct">): Stato {
  return {
    voci: fotografaVoci(p.righe),
    durataMesi: p.durataMesi ?? null,
    scontoPct: p.scontoPct || 0,
  };
}

/** Le differenze che salvare `dopo` porterebbe rispetto alla commessa. */
export function cambiamentiDaSalvare(
  preventivoId: string,
  attuale: PreventivoInviato,
  dopo: Pick<PreventivoInviato, "righe" | "durataMesi" | "scontoPct">,
): Differenza[] {
  const base = ultimaValida(preventivoId) ?? statoDi(attuale);
  return differenzeTra(base, statoDi(dopo));
}

type Chi = { id?: string; nome?: string } | null | undefined;

const numeroDopo = (preventivoId: string) =>
  revisioniDi(read(), preventivoId).reduce((n, r) => Math.max(n, r.numero), -1) + 1;

function nuova(
  p: Pick<PreventivoInviato, "id" | "righe" | "durataMesi" | "scontoPct">,
  campi: Partial<Revisione> & Pick<Revisione, "tipo">,
  chi: Chi,
): Revisione {
  const s = statoDi(p);
  return {
    id: crypto.randomUUID(),
    preventivoId: p.id,
    numero: numeroDopo(p.id),
    stato: "valida",
    voci: s.voci,
    durataMesi: s.durataMesi,
    scontoPct: s.scontoPct,
    creatoDaId: chi?.id,
    creatoDaNome: chi?.nome,
    createdAt: new Date().toISOString(),
    ...campi,
  };
}

/**
 * L'ACCETTAZIONE: la fotografia della commessa. Al primo «Accettato» nasce
 * la numero 0; se il preventivo era tornato indietro (si può solo senza
 * lavoro) e lo si riaccetta cambiato, si fotografa di nuovo.
 */
export function fotografaAccettazione(p: PreventivoInviato, chi: Chi) {
  const ultima = ultimaValida(p.id);
  if (ultima && differenzeTra(ultima, statoDi(p)).length === 0) return;
  write([...read(), nuova(p, { tipo: "accettazione" }, chi)]);
}

/**
 * UNA REVISIONE: il preventivo accettato `dopo` è appena stato salvato con
 * qualcosa di cambiato. Se mancava la fotografia (non dovrebbe: il blocco
 * 107 l'ha data a tutti), si fa prima con com'era `prima`.
 */
export function registraRevisione(params: {
  prima: PreventivoInviato;
  dopo: PreventivoInviato;
  motivoTipo: MotivoRevisione;
  motivo?: string;
  chi: Chi;
}): Revisione | null {
  const { prima, dopo, chi } = params;
  const aggiunte: Revisione[] = [];
  let base = ultimaValida(prima.id);
  if (!base) {
    base = nuova(prima, { tipo: "partenza", motivo: "Com'era prima della prima revisione" }, chi);
    aggiunte.push(base);
  }
  const differenze = conLavoro(prima.id, base, differenzeTra(base, statoDi(dopo)));
  if (differenze.length === 0) {
    if (aggiunte.length) write([...read(), ...aggiunte]);
    return null;
  }
  const rev: Revisione = {
    ...nuova(dopo, { tipo: "revisione" }, chi),
    // la fotografia appena fatta qui non è ancora scritta: si conta a mano
    numero: aggiunte.length ? base.numero + 1 : numeroDopo(prima.id),
    motivoTipo: params.motivoTipo,
    motivo: params.motivo?.trim() || undefined,
    differenze,
  };
  write([...read(), ...aggiunte, rev]);
  return rev;
}

/** Le differenze di una voce tolta, col lavoro già fatto su di lei. */
function conLavoro(preventivoId: string, base: Stato, d: Differenza[]): Differenza[] {
  return d.map((x) => {
    if (x.cosa !== "tolta") return x;
    const voce = base.voci.find((v) => v.id === x.voceId);
    const lavoro = voce ? lavoroSullaVoce(preventivoId, voce) : { step: 0, minuti: 0 };
    return lavoro.step > 0 ? { ...x, lavoro } : x;
  });
}

/**
 * 🙋 LA MODIFICA DA CONFERMARE (24/10/2026, passo 2, regola decisa
 * dall'utente): il lavoro sul preventivo è già iniziato e la modifica la
 * fa chi non è della Proprietà. Il preventivo NON cambia: la modifica resta
 * qui «in attesa», e la Proprietà la conferma o la rifiuta.
 */
export function proponiRevisione(params: {
  prima: PreventivoInviato;
  proposta: Record<string, unknown> & Pick<PreventivoInviato, "righe" | "durataMesi" | "scontoPct">;
  motivoTipo: MotivoRevisione;
  motivo?: string;
  chi: Chi;
}): Revisione | null {
  const { prima, proposta, chi } = params;
  const aggiunte: Revisione[] = [];
  let base = ultimaValida(prima.id);
  if (!base) {
    base = nuova(prima, { tipo: "partenza", motivo: "Com'era prima della prima revisione" }, chi);
    aggiunte.push(base);
  }
  const differenze = conLavoro(prima.id, base, differenzeTra(base, statoDi(proposta)));
  if (differenze.length === 0) return null;
  const rev: Revisione = {
    ...nuova({ ...proposta, id: prima.id }, { tipo: "revisione" }, chi),
    numero: aggiunte.length ? base.numero + 1 : numeroDopo(prima.id),
    stato: "in_attesa",
    motivoTipo: params.motivoTipo,
    motivo: params.motivo?.trim() || undefined,
    differenze,
    proposta,
  };
  write([...read(), ...aggiunte, rev]);
  return rev;
}

/** Le differenze di una proposta rispetto a com'è il preventivo ADESSO
 *  (nel frattempo la Proprietà può averlo cambiato). */
export function differenzeDellaProposta(rev: Revisione, attuale: PreventivoInviato): Differenza[] {
  const p = (rev.proposta ?? {}) as Pick<PreventivoInviato, "righe" | "durataMesi" | "scontoPct">;
  if (!p.righe) return rev.differenze ?? [];
  const base = ultimaValida(attuale.id) ?? statoDi(attuale);
  return conLavoro(attuale.id, base, differenzeTra(base, statoDi(p)));
}

/** La Proprietà decide: confermata (diventa la revisione che vale, col
 *  numero dopo l'ultima e le differenze di quel momento) o rifiutata. */
export function decidiRevisione(
  id: string,
  esito: "valida" | "rifiutata",
  chi: Chi,
  differenze?: Differenza[],
) {
  const r = read().find((x) => x.id === id);
  if (!r || r.stato !== "in_attesa") return;
  const numero =
    esito === "valida"
      ? revisioniDi(read(), r.preventivoId)
          .filter((x) => x.id !== id && x.stato === "valida")
          .reduce((n, x) => Math.max(n, x.numero), -1) + 1
      : r.numero;
  write(
    read().map((x) =>
      x.id !== id
        ? x
        : {
            ...x,
            stato: esito,
            numero,
            ...(differenze ? { differenze } : {}),
            decisoDaId: chi?.id,
            decisoDaNome: chi?.nome,
            decisoAt: new Date().toISOString(),
          },
    ),
  );
}

// ── a parole, per lo storico ────────────────────────────────────────────
const euro = (n: unknown) =>
  typeof n === "number"
    ? n.toLocaleString("it-IT", { style: "currency", currency: "EUR" })
    : "—";
const RIC: Record<string, string> = {
  una_tantum: "una tantum",
  mensile: "mensile",
  trimestrale: "trimestrale",
  annuale: "annuale",
};
const ore = (m: number) => {
  const h = Math.floor(m / 60);
  const r = m % 60;
  return h ? `${h}h${r ? String(r).padStart(2, "0") : ""}` : `${r} min`;
};

/** Una differenza in italiano. Senza `prezzi` i soldi non si vedono. */
export function aParole(d: Differenza, prezzi: boolean): string | null {
  switch (d.cosa) {
    case "aggiunta":
      return `➕ Aggiunta «${d.nome}»${Number(d.a) > 1 ? ` (×${d.a})` : ""}`;
    case "tolta":
      return `➖ Tolta «${d.nome}»${
        d.lavoro
          ? ` — ⚠️ c'erano già ${d.lavoro.step} step fatti (${ore(d.lavoro.minuti)}): decidere se fatturarli`
          : ""
      }`;
    case "quantita":
      return `«${d.nome}»: quantità ${d.da} → ${d.a}`;
    case "prezzo":
      return prezzi ? `«${d.nome}»: prezzo ${euro(d.da)} → ${euro(d.a)}` : `«${d.nome}»: cambiato il prezzo`;
    case "sconto":
      return prezzi ? `«${d.nome}»: sconto ${d.da}% → ${d.a}%` : `«${d.nome}»: cambiato lo sconto`;
    case "nome":
      return `Rinominata «${d.da}» → «${d.a}»`;
    case "ricorrenza":
      return `«${d.nome}»: ${RIC[String(d.da)] ?? d.da} → ${RIC[String(d.a)] ?? d.a}`;
    case "durata":
      return `Durata del contratto: ${d.da ? `${d.da} mesi` : "nessuna"} → ${d.a ? `${d.a} mesi` : "nessuna"}`;
    case "sconto_totale":
      return prezzi ? `Sconto sul totale: ${d.da}% → ${d.a}%` : "Cambiato lo sconto sul totale";
  }
}
