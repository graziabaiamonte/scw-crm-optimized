// 📈 L'AVANZAMENTO DELLA COMMESSA (24/10/2026, fase 2 del checkup).
//
// Per ogni voce del preventivo accettato: quanti progetti (o giri), quanti
// step fatti sul totale, a che punto è, e — solo per la Proprietà — le ore
// VERE contro le ore PREVISTE.
//
// LE ORE PREVISTE (regola dell'utente, 24/10): «salvo eccezioni le ore sono
// una formula: prezzo della voce nel preventivo −40%, diviso il costo ora
// dell'operativo = il tempo massimo che possiamo fare». Quindi:
//   · l'eccezione è l'«Override manuale» delle ore nella scheda del prodotto
//     (per pezzo, o per giro nei canoni): se c'è, vale quello;
//   · altrimenti (imponibile della voce, sconti compresi, −40%) ÷ costo
//     orario medio di chi lavora i suoi progetti (35 €/h se non scritto).
// Nei canoni il prezzo è per periodo: le ore valgono per ogni giro.
// Le ore vere si contano come nel report Redditività: i tempi registrati
// sullo step (timer o a mano), altrimenti il tempo alla spunta.
import type { PreventivoInviato } from "@/lib/archivio-preventivi-store";
import type { RigaPreventivo } from "@/lib/preventivo-store";
import { imponibileRiga } from "@/lib/preventivo-store";
import {
  durataStep,
  statoDi,
  stepDi,
  type Lavoro,
  type StatoLavoro,
} from "@/lib/lavori-store";
import { MARGINE, type Servizio } from "@/lib/servizi-store";
import type { TempoStep } from "@/lib/tempi-step-store";
import type { CostoOrario } from "@/lib/economia-store";
import { COSTO_ORARIO_BASE, costoOrarioDi } from "@/lib/redditivita";

export type AvanzamentoVoce = {
  voce: RigaPreventivo;
  progetti: number;
  /** nei canoni: giri chiusi sul totale dei giri */
  giri?: { chiusi: number; totali: number };
  stepFatti: number;
  stepTotali: number;
  /** 0-100, sugli step */
  pct: number;
  stato: StatoLavoro;
  minutiVeri: number;
  /** ore previste in tutto (null se non si sa: niente prezzo né override) */
  orePreviste: number | null;
  /** come sono nate le ore previste */
  come: "prodotto" | "formula" | null;
  costoOrario: number;
  /** ore vere ÷ ore previste, in % (null se non si sa) */
  uso: number | null;
};

/** Lo stato di una voce dai suoi progetti: il più «urgente» vince. */
function statoVoce(lavori: Lavoro[]): StatoLavoro {
  const stati = lavori.map(statoDi);
  if (stati.includes("bloccato")) return "bloccato";
  if (stati.includes("attesa_cliente")) return "attesa_cliente";
  if (stati.length && stati.every((s) => s === "completato")) return "completato";
  if (stati.some((s) => s === "in_corso" || s === "completato")) return "in_corso";
  return "da_fare";
}

export function avanzamentoCommessa(params: {
  p: PreventivoInviato;
  lavori: Lavoro[];
  tempi: TempoStep[];
  costi: CostoOrario[];
  servizioDi: (codice: string) => Servizio | undefined;
}): { voci: AvanzamentoVoce[]; totale: Omit<AvanzamentoVoce, "voce" | "giri" | "come" | "costoOrario"> } {
  const { p, tempi, costi, servizioDi } = params;
  const suoi = params.lavori.filter((l) => l.preventivoId === p.id);
  const tempiPerStep = new Map<string, number>();
  for (const t of tempi) tempiPerStep.set(t.stepId, (tempiPerStep.get(t.stepId) ?? 0) + t.minuti);
  const sconto = 1 - (p.scontoPct || 0) / 100;

  const voci = p.righe.map((voce, i): AvanzamentoVoce => {
    const id = voce.id ?? `${voce.codice}#${i}`;
    const mie = suoi.filter((l) => (l.rigaId ? l.rigaId === id : l.servizioCodice === voce.codice));
    let stepFatti = 0;
    let stepTotali = 0;
    let minutiVeri = 0;
    for (const l of mie)
      for (const s of stepDi(l)) {
        if (s.saltato) continue;
        stepTotali++;
        if (s.fatto) stepFatti++;
        const registrati = tempiPerStep.get(s.id);
        if (registrati != null) minutiVeri += registrati;
        else if (s.fatto) minutiVeri += durataStep(s);
      }
    // i giri del servizio venduto (la SEO base compresa ha i suoi, non contano)
    const principali = mie.filter((l) => l.servizioCodice === voce.codice);
    const conGiri = principali.filter((l) => l.numeroGiro != null);
    const giri = conGiri.length
      ? {
          chiusi: conGiri.filter((l) => statoDi(l) === "completato").length,
          totali: conGiri.length,
        }
      : undefined;
    // chi ci lavora: il costo orario medio delle persone assegnate
    const persone = [...new Set(mie.flatMap((l) => l.assegnatiA ?? []))];
    const costoOrario = persone.length
      ? persone.reduce((n, x) => n + costoOrarioDi(costi, x), 0) / persone.length
      : COSTO_ORARIO_BASE;
    const periodi = Math.max(1, conGiri.length ? new Set(conGiri.map((l) => l.numeroGiro)).size : 1);
    const servizio = servizioDi(voce.codice);
    let orePreviste: number | null = null;
    let come: AvanzamentoVoce["come"] = null;
    if (servizio?.tempoOverride != null) {
      orePreviste = servizio.tempoOverride * Math.max(1, voce.quantita || 1) * periodi;
      come = "prodotto";
    } else if (voce.prezzoNetto != null) {
      orePreviste = ((imponibileRiga(voce) * sconto * (1 - MARGINE)) / costoOrario) * periodi;
      come = "formula";
    }
    if (orePreviste != null) orePreviste = Math.round(orePreviste * 10) / 10;
    return {
      voce,
      progetti: mie.length,
      giri,
      stepFatti,
      stepTotali,
      pct: stepTotali ? Math.round((stepFatti / stepTotali) * 100) : 0,
      stato: statoVoce(mie),
      minutiVeri,
      orePreviste,
      come,
      costoOrario,
      uso: orePreviste ? Math.round((minutiVeri / 60 / orePreviste) * 100) : null,
    };
  });

  const stepFatti = voci.reduce((n, v) => n + v.stepFatti, 0);
  const stepTotali = voci.reduce((n, v) => n + v.stepTotali, 0);
  const minutiVeri = voci.reduce((n, v) => n + v.minutiVeri, 0);
  const conPrevisione = voci.filter((v) => v.orePreviste != null);
  const orePreviste = conPrevisione.length
    ? Math.round(conPrevisione.reduce((n, v) => n + (v.orePreviste ?? 0), 0) * 10) / 10
    : null;
  return {
    voci,
    totale: {
      progetti: suoi.length,
      stepFatti,
      stepTotali,
      pct: stepTotali ? Math.round((stepFatti / stepTotali) * 100) : 0,
      stato: statoVoce(suoi),
      minutiVeri,
      orePreviste,
      uso: orePreviste ? Math.round((minutiVeri / 60 / orePreviste) * 100) : null,
    },
  };
}
