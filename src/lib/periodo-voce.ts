"use client";

// 📅 IL PERIODO DI OGNI VOCE (24/10/2026, fase 1 del checkup, passo 3 —
// deciso dall'utente il 21/10). Ogni voce del preventivo accettato ha il
// suo periodo, CALCOLATO:
//   · una tantum  → una volta, entro la consegna del preventivo
//   · mensile     → ogni mese, dall'inizio del contratto alla sua fine
//   · trimestrale / semestrale / annuale → ogni 3 / 6 / 12 mesi
//     dall'inizio (gli anniversari, anche dentro contratti di 24-36 mesi)
// Si corregge a mano solo nei casi strani (es. PrivacyLab segnato «una
// tantum» ma annuale): la correzione sta nella voce (`periodo`, blocco 109)
// e NON cambia prezzi, raggruppamenti del PDF, giri o step — le date degli
// step le decidono sempre le operative. Il periodo è la cornice, e sarà la
// fonte dello scadenziario unico (fase 5).
import {
  completaProgettiDiPreventivo,
  statoPreventivo,
  fineContratto,
  getInviato,
  updateInviato,
  type PreventivoInviato,
} from "@/lib/archivio-preventivi-store";
import type { OgniVoce, PeriodoVoce, RigaPreventivo } from "@/lib/preventivo-store";
import type { Servizio } from "@/lib/servizi-store";

export const OGNI_LABELS: Record<OgniVoce, string> = {
  una_volta: "Una volta",
  mese: "Ogni mese",
  trimestre: "Ogni 3 mesi",
  semestre: "Ogni 6 mesi",
  anno: "Ogni anno",
};
const MESI: Record<OgniVoce, number> = {
  una_volta: 0,
  mese: 1,
  trimestre: 3,
  semestre: 6,
  anno: 12,
};

/** Dal pagamento della voce a ogni quanto si ripete. */
export function ogniDaRicorrenza(ricorrenza: string | undefined): OgniVoce {
  switch (ricorrenza) {
    case "mensile":
      return "mese";
    case "trimestrale":
      return "trimestre";
    case "semestrale":
      return "semestre";
    case "annuale":
      return "anno";
    default:
      return "una_volta";
  }
}

const giorno = (iso?: string | null): Date | null => {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  d.setHours(0, 0, 0, 0);
  return d;
};
const piu = (d: Date, mesi: number) => {
  const x = new Date(d);
  x.setMonth(x.getMonth() + mesi);
  return x;
};
export const data = (d: Date | null) => (d ? d.toLocaleDateString("it-IT") : "—");

export type PeriodoCalcolato = {
  ogni: OgniVoce;
  inizio: Date | null;
  fine: Date | null;
  /** il prossimo rinnovo (ogni 3/6/12 mesi), se cade prima della fine */
  prossima: Date | null;
  /** qualcuno l'ha corretto a mano */
  corretto: boolean;
  testo: string;
};

/** Il periodo della voce `r` del preventivo accettato `p`. */
export function periodoDi(
  p: PreventivoInviato,
  r: RigaPreventivo,
  oggi: Date = new Date(),
): PeriodoCalcolato {
  const c = r.periodo;
  const corretto = !!(c?.ogni || c?.inizio || c?.fine);
  const ogni = c?.ogni ?? ogniDaRicorrenza(r.ricorrenza);
  const inizio = giorno(c?.inizio) ?? giorno(p.contrattoInizio ?? p.accettatoAt ?? p.data);
  const fine =
    giorno(c?.fine) ??
    (ogni === "una_volta" ? giorno(p.scadenza) : fineContratto(p));
  let prossima: Date | null = null;
  const passo = MESI[ogni];
  if (passo >= 3 && inizio) {
    let x = piu(inizio, passo);
    while (x <= oggi) x = piu(x, passo);
    // il rinnovo che cade col rinnovo del contratto (la fine è il giorno
    // prima dell anniversario) si mostra lo stesso: solo oltre un mese
    // dalla fine il contratto è davvero finito prima
    prossima = fine && x.getTime() > fine.getTime() + 31 * 86_400_000 ? null : x;
    // disdetta (risposta della coda decisioni): niente rinnovi da lì in poi
    const disdetta = giorno(c?.disdettaDal);
    if (prossima && disdetta && prossima >= disdetta) prossima = null;
  }
  const pezzi: string[] = [OGNI_LABELS[ogni]];
  if (ogni === "una_volta") pezzi.push(fine ? `consegna ${data(fine)}` : "consegna non scritta");
  else {
    pezzi.push(`dal ${data(inizio)}`);
    if (c?.disdettaDal) pezzi.push(`disdetta dal ${data(giorno(c.disdettaDal))}`);
    else pezzi.push(fine ? `fino al ${data(fine)}` : "senza una fine scritta");
    if (prossima) pezzi.push(`prossimo rinnovo ${data(prossima)}`);
  }
  return { ogni, inizio, fine, prossima, corretto, testo: pezzi.join(" · ") };
}

/** Perché una voce va guardata una volta (vuoto = torna da sola). */
export function dubbiDellaVoce(
  p: PreventivoInviato,
  r: RigaPreventivo,
  servizio: Servizio | undefined,
): string[] {
  const out: string[] = [];
  const ric = (x?: string) => (x ?? "").replace("_", " ");
  if (!servizio) out.push("il prodotto non è più nel catalogo");
  else if ((servizio.ricorrenza ?? "") && servizio.ricorrenza !== r.ricorrenza)
    out.push(`nel preventivo è «${ric(r.ricorrenza)}», nel catalogo «${ric(servizio.ricorrenza)}»`);
  if (r.ricorrenza !== "una_tantum" && !p.durataMesi && !r.periodo?.fine)
    out.push("canone senza durata del contratto");
  if (r.ricorrenza === "una_tantum" && !p.scadenza && !r.periodo?.fine)
    out.push("una tantum senza consegna");
  return out;
}

export type VoceDaControllare = {
  p: PreventivoInviato;
  r: RigaPreventivo;
  dubbi: string[];
  periodo: PeriodoCalcolato;
};

/** Le voci dei preventivi accettati da guardare una volta (non ancora
 *  confermate né corrette). */
export function vociDaControllare(
  accettati: PreventivoInviato[],
  servizioDi: (codice: string) => Servizio | undefined,
): VoceDaControllare[] {
  const out: VoceDaControllare[] = [];
  for (const p of accettati)
    for (const r of p.righe) {
      if (r.periodo?.confermatoAt) continue;
      const dubbi = dubbiDellaVoce(p, r, servizioDi(r.codice));
      if (dubbi.length) out.push({ p, r, dubbi, periodo: periodoDi(p, r) });
    }
  return out;
}

/** Scrive il periodo di una voce direttamente sul preventivo archiviato
 *  (conferma «va bene così» o correzione dal pannello). */
export function scriviPeriodo(
  preventivoId: string,
  rigaId: string,
  periodo: PeriodoVoce | undefined,
) {
  const p = getInviato(preventivoId);
  if (!p) return;
  const prima = p.righe.find((r) => r.id === rigaId);
  updateInviato(preventivoId, {
    righe: p.righe.map((r) => (r.id === rigaId ? { ...r, periodo } : r)),
  });
  // UN CANONE CHE PARTE DOPO (04/12/2026): il «Dal» di una voce mensile
  // decide da che mese partono i suoi giri, quindi la sveglia si riallinea
  // (i giri in più si tolgono solo se nessuno li ha toccati)
  if (
    prima?.ricorrenza === "mensile" &&
    (prima.periodo?.inizio ?? "") !== (periodo?.inizio ?? "") &&
    statoPreventivo(p) === "accettato"
  )
    return completaProgettiDiPreventivo(preventivoId);
}

/** «Va bene così»: la voce non si ripresenta più nell'elenco. */
export function confermaPeriodo(
  preventivoId: string,
  rigaId: string,
  chi: { nome?: string } | null | undefined,
) {
  const r = getInviato(preventivoId)?.righe.find((x) => x.id === rigaId);
  if (!r) return;
  scriviPeriodo(preventivoId, rigaId, {
    ...r.periodo,
    confermatoDa: chi?.nome,
    confermatoAt: new Date().toISOString(),
  });
}
