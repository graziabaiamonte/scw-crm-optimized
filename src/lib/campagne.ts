// CAMPAGNE PUBBLICITARIE — i numeri e la loro lettura.
// La campagna VIVE sul progetto/giro del mese (un servizio marcato «È una
// campagna» a catalogo): qui ci sono solo i tipi e le formule. I KPI non si
// salvano da nessuna parte: si calcolano sempre dai numeri grezzi, e le
// soglie per i semafori stanno nelle Impostazioni (regolabili dal capo).
// Le regole di diagnosi vengono dall'Excel «Analisi & Ottimizzazione
// Campagne» dell'azienda, in ordine di priorità.

/** I dati vivi della campagna del mese, scritti a mano (poi dall'API). */
export type DatiCampagna = {
  obiettivo?: string; // lead generation, visibilità…
  dal?: string; // ISO data inizio periodo
  al?: string; // ISO data fine periodo
  budget?: number | null; // € pattuiti per il periodo
  spesa?: number | null; // € davvero spesi
  impression?: number | null;
  click?: number | null;
  conversioni?: number | null;
  valoreConv?: number | null; // € generati dalle conversioni (per il ROAS)
  cplTarget?: number | null; // costo per risultato che ci si aspetta
};

/** C'è almeno un numero? (per non mostrare KPI su un modulo vuoto) */
export function campagnaCompilata(c: DatiCampagna | undefined): boolean {
  if (!c) return false;
  return [c.spesa, c.impression, c.click, c.conversioni].some(
    (v) => v != null && v > 0,
  );
}

/** Le soglie regolabili (Impostazioni → Parametri campagne). */
export type SoglieCampagne = {
  ctrMinimo: number; // sotto = creatività debole (default 1%)
  convRateMinimo: number; // quota di click che devono convertire (5%)
  tolleranzaCpl: number; // allarme se CPL > target × tolleranza (1,3)
  cpmSoglia: number; // sopra = pubblico caro (25 €)
};

export const SOGLIE_CAMPAGNE_DEFAULT: SoglieCampagne = {
  ctrMinimo: 0.01,
  convRateMinimo: 0.05,
  tolleranzaCpl: 1.3,
  cpmSoglia: 25,
};

/** I KPI, sempre calcolati e mai scritti. null = non calcolabile. */
export function kpiCampagna(c: DatiCampagna) {
  const spesa = c.spesa ?? 0;
  const impression = c.impression ?? 0;
  const click = c.click ?? 0;
  const conversioni = c.conversioni ?? 0;
  return {
    ctr: impression > 0 ? click / impression : null,
    cpm: impression > 0 && spesa > 0 ? spesa / (impression / 1000) : null,
    cpc: click > 0 && spesa > 0 ? spesa / click : null,
    /** costo per risultato (lead/acquisto): la colonna CPL/CPA dell'Excel */
    cpl: conversioni > 0 && spesa > 0 ? spesa / conversioni : null,
    convRate: click > 0 ? conversioni / click : null,
    roas: spesa > 0 && c.valoreConv != null ? c.valoreConv / spesa : null,
  };
}

export type StatoCampagna = "rosso" | "giallo" | "verde";

export const STATO_CAMPAGNA_BADGE: Record<StatoCampagna, string> = {
  rosso: "bg-red-100 text-red-700 border-red-200",
  giallo: "bg-amber-100 text-amber-800 border-amber-200",
  verde: "bg-emerald-100 text-emerald-700 border-emerald-200",
};

/**
 * LA DIAGNOSI, in ordine di priorità (come sull'Excel aziendale):
 * 1. click ma zero conversioni → il problema è DOPO il click;
 * 2. CTR sotto soglia → creatività debole;
 * 3. costo per risultato alto E conversion rate basso → landing/offerta;
 * 4. costo per risultato alto ma conversione ok → target da restringere;
 * 5. CPM sopra soglia → pubblico caro;
 * altrimenti verde. Torna null se i numeri non bastano ancora.
 */
export function diagnosiCampagna(
  c: DatiCampagna,
  soglie: SoglieCampagne = SOGLIE_CAMPAGNE_DEFAULT,
): { stato: StatoCampagna; problema: string; azione: string } | null {
  if (!campagnaCompilata(c)) return null;
  const k = kpiCampagna(c);
  const clickMolti = (c.click ?? 0) >= 30; // sotto, "zero conversioni" è presto
  if (clickMolti && (c.conversioni ?? 0) === 0)
    return {
      stato: "rosso",
      problema: "Click ma zero conversioni",
      azione:
        "La gente clicca ma non succede niente: sistema landing, offerta o modulo.",
    };
  if (k.ctr != null && k.ctr < soglie.ctrMinimo)
    return {
      stato: "rosso",
      problema: "CTR sotto la soglia",
      azione:
        "Pochi cliccano rispetto a quanti vedono: nuove creatività, cura i primi 3 secondi.",
    };
  const cplAlto =
    k.cpl != null &&
    c.cplTarget != null &&
    c.cplTarget > 0 &&
    k.cpl > c.cplTarget * soglie.tolleranzaCpl;
  const convBassa = k.convRate != null && k.convRate < soglie.convRateMinimo;
  if (cplAlto && convBassa)
    return {
      stato: "rosso",
      problema: "Costo per risultato alto e poche conversioni",
      azione: "Chi clicca non conclude: rivedi landing, promessa e offerta.",
    };
  if (cplAlto)
    return {
      stato: "giallo",
      problema: "Costo per risultato sopra il target",
      azione:
        "I risultati arrivano ma costano: restringi il target, escludi chi non serve.",
    };
  if (k.cpm != null && k.cpm > soglie.cpmSoglia)
    return {
      stato: "giallo",
      problema: "CPM alto (pubblico caro)",
      azione: "Farsi vedere costa troppo: cambia pubblico o piazzamenti.",
    };
  return {
    stato: "verde",
    problema: "Nessun allarme",
    azione: "Numeri in linea con le soglie: continua così e monitora.",
  };
}

// ── Formattazione compatta per i KPI a video ────────────────────────────
export const pct = (v: number | null) =>
  v == null ? "—" : `${(v * 100).toLocaleString("it-IT", { maximumFractionDigits: 2 })}%`;
export const eur2 = (v: number | null) =>
  v == null
    ? "—"
    : v.toLocaleString("it-IT", { style: "currency", currency: "EUR" });
export const volte = (v: number | null) =>
  v == null ? "—" : `${v.toLocaleString("it-IT", { maximumFractionDigits: 2 })}×`;
