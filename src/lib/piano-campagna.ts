// IL PIANO DELLA CAMPAGNA GOOGLE (01/10/2026) — le regole, senza
// "use client": le usano le pagine, il PDF, il modulo del cliente e
// l'Excel, che si costruisce sul server.
//
// Non è un calendario di contenuti giorno per giorno: è la SCHEDA della
// campagna. In testa le IMPOSTAZIONI (budget, date, strategia di offerta,
// landing, località — colonna jsonb `campagna` sui piani, blocco 64), sotto
// una riga del piano per ogni SEZIONE fissa dell'annuncio (parole chiave,
// titoli, descrizioni, callout, snippet): gli elementi stanno nel
// «contenuto», uno per riga di testo, e la sezione sta in «argomento».
// Il cliente approva sezione per sezione, come le righe degli altri piani.
// Per ora solo Google (decisione dell'utente): Meta e LinkedIn arriveranno.

export type ImpostazioniCampagna = {
  /** Budget totale in euro. */
  budget?: number;
  /** Primo e ultimo giorno della campagna (AAAA-MM-GG). */
  dal?: string;
  al?: string;
  strategia?: string;
  /** La pagina dove arriva chi clicca l'annuncio. */
  landing?: string;
  /** Città, province, regioni, paesi: un elenco libero. */
  localita?: string[];
  /** Note sulla strategia (es. «Massimizza clic all'inizio, poi…»). */
  note?: string;
};

export type SezioneCampagna = {
  nome: string;
  /** Cosa scrivere, in breve. */
  aiuto: string;
  /** Caratteri massimi per elemento (limite di Google). */
  max?: number;
  /** Quanti elementi al massimo accetta Google. */
  quanti?: number;
  /** Snippet: «Intestazione: valore, valore…», il limite vale per valore. */
  snippet?: boolean;
};

/** Le sezioni fisse, nell'ordine in cui compaiono. */
export const SEZIONI_CAMPAGNA_GOOGLE: SezioneCampagna[] = [
  { nome: "Parole chiave", aiuto: "una per riga" },
  { nome: "Titoli", aiuto: "uno per riga, fino a 15", max: 30, quanti: 15 },
  { nome: "Descrizioni", aiuto: "una per riga, fino a 4", max: 90, quanti: 4 },
  { nome: "Callout", aiuto: "uno per riga", max: 25 },
  {
    nome: "Snippet strutturati",
    aiuto: "una riga per intestazione — es. «Prodotti: A, B, C»",
    max: 25,
    snippet: true,
  },
];

export const STRATEGIE_OFFERTA = [
  "Massimizza clic",
  "Massimizza conversioni",
  "Massimizza il valore di conversione",
  "CPA target",
  "ROAS target",
  "Quota impressioni target",
  "CPC manuale",
];

/** Le strategie di offerta hanno nomi diversi su ogni piattaforma. */
export function strategieDi(servizioNome?: string): string[] {
  if (/meta|facebook|instagram/i.test(servizioNome ?? ""))
    return [
      "Volume più alto",
      "Costo per risultato target",
      "ROAS target",
      "Limite di offerta",
    ];
  if (/linkedin/i.test(servizioNome ?? ""))
    return ["Distribuzione massima", "Costo target", "Offerta manuale"];
  return STRATEGIE_OFFERTA;
}

/** Obiettivi tipici di un annuncio Meta/LinkedIn (suggerimenti, non gabbia). */
export const OBIETTIVI_ANNUNCIO = [
  "Notorietà",
  "Follower",
  "Traffico",
  "Interazioni",
  "Lead / contatti",
  "Vendite",
  "Fiera / evento",
];

/** Il servizio è una campagna pubblicitaria GOOGLE? Si legge dal nome. */
export function eCampagnaGoogle(nome?: string): boolean {
  return !!nome && /campagna\s+pubblicitaria\s+google/i.test(nome);
}

/** Il piano è quello di una campagna Google? */
export function pianoCampagnaGoogle(p: { servizioNome?: string }): boolean {
  return eCampagnaGoogle(p.servizioNome);
}

/** Il piano è quello di una campagna META o LINKEDIN? (dal nome: vale anche
 *  sul server, dove il catalogo non c'è) */
export function pianoCampagnaSocial(p: { servizioNome?: string }): boolean {
  return /campagna\s+pubblicitaria\s+(meta|linkedin|facebook|instagram)/i.test(
    p.servizioNome ?? "",
  );
}

/** Il piano è quello dell'EMAIL MARKETING? (01/10/2026: colonne Mese,
 *  Argomento, Testo, Note — una riga per mese, niente giorno, materiale,
 *  tipologia o canali). Dal nome, così vale anche sul server. */
export function pianoEmail(p: { servizioNome?: string }): boolean {
  return /e-?mail\s+marketing|newsletter/i.test(p.servizioNome ?? "");
}

/** Il mese di una riga: «ottobre 2026». */
export function meseDiRiga(iso?: string): string {
  if (!iso) return "—";
  const t = new Date(iso).toLocaleDateString("it-IT", {
    month: "long",
    year: "numeric",
  });
  return t.charAt(0).toUpperCase() + t.slice(1);
}

/** Il periodo di una riga: «15/01 – 29/01» (o il solo inizio). */
export function periodoDi(dal?: string, al?: string): string {
  const g = (iso: string) =>
    new Date(iso).toLocaleDateString("it-IT", { day: "2-digit", month: "2-digit" });
  if (!dal) return "—";
  return al ? `${g(dal)} – ${g(al)}` : g(dal);
}

/** Lo step «Messa online»: spuntandolo, tutte le sezioni del piano
 *  risultano pubblicate (vedi aggiornaStep in lavori-store). */
export const STEP_MESSA_ONLINE = "campagna:messa-online";
/** Lo step «Fine campagna e report». */
export const STEP_FINE_CAMPAGNA = "campagna:fine";
// (01/10/2026: questi due step non nascono più all'OK; restano le costanti
// per riconoscerli se ce ne fosse ancora qualcuno)

/** L'IMPEGNO «PIANO APPROVATO» (01/10/2026, decisione dell'utente): all'OK
 *  del cliente, per QUALSIASI piano, nasce un solo step, già fatto, col
 *  tempo che ci è voluto. `rigaPianoId` = `piano-ok:<idDelPiano>`. Non è
 *  una riga del piano: spuntarlo o toglierlo non timbra niente. */
export const STEP_PIANO_OK = "piano-ok";
export const SEZIONE_PIANO_OK = "Piano approvato";
export function eStepPianoOk(s: { rigaPianoId?: string }): boolean {
  return !!s.rigaPianoId?.startsWith(`${STEP_PIANO_OK}:`);
}

/** Quanti giorni dura, estremi compresi (0 se le date mancano). */
export function giorniCampagna(c?: ImpostazioniCampagna): number {
  if (!c?.dal || !c?.al) return 0;
  const a = new Date(`${c.dal}T12:00:00`);
  const b = new Date(`${c.al}T12:00:00`);
  const g = Math.round((b.getTime() - a.getTime()) / 86_400_000) + 1;
  return g > 0 ? g : 0;
}

/** Budget al giorno (null se mancano budget o date). */
export function budgetAlGiorno(c?: ImpostazioniCampagna): number | null {
  const g = giorniCampagna(c);
  return c?.budget && g > 0 ? Math.round((c.budget / g) * 100) / 100 : null;
}

export const euro = (n: number) =>
  n.toLocaleString("it-IT", { style: "currency", currency: "EUR" });

/** Gli elementi di una sezione: una riga di testo ciascuno, vuote escluse. */
export function elementiDi(contenuto?: string): string[] {
  return (contenuto ?? "")
    .split("\n")
    .map((x) => x.trim())
    .filter(Boolean);
}

export type Controllo = {
  elementi: number;
  /** Gli elementi (o i valori degli snippet) oltre il limite di Google. */
  troppoLunghi: { testo: string; lunghezza: number }[];
  /** Più elementi di quanti Google ne accetti. */
  troppi: boolean;
};

/** Il controllo dei limiti di Google su una sezione. */
export function controllaSezione(
  sezione: SezioneCampagna | undefined,
  contenuto?: string,
): Controllo {
  const el = elementiDi(contenuto);
  const troppoLunghi: Controllo["troppoLunghi"] = [];
  if (sezione?.max) {
    for (const e of el) {
      const valori = sezione.snippet
        ? (e.includes(":") ? e.slice(e.indexOf(":") + 1) : e)
            .split(",")
            .map((v) => v.trim())
            .filter(Boolean)
        : [e];
      for (const v of valori)
        if (v.length > sezione.max)
          troppoLunghi.push({ testo: v, lunghezza: v.length });
    }
  }
  return {
    elementi: el.length,
    troppoLunghi,
    troppi: !!sezione?.quanti && el.length > sezione.quanti,
  };
}

export function sezioneCampagna(nome?: string): SezioneCampagna | undefined {
  return SEZIONI_CAMPAGNA_GOOGLE.find((s) => s.nome === nome);
}

/** Le impostazioni in righe leggibili, per PDF, Excel e modulo online. */
export function riassuntoCampagna(
  c: ImpostazioniCampagna | undefined,
  fmtData: (iso: string) => string,
): { etichetta: string; valore: string }[] {
  if (!c) return [];
  const g = giorniCampagna(c);
  const alGiorno = budgetAlGiorno(c);
  return [
    c.budget != null && {
      etichetta: "Budget",
      valore:
        euro(c.budget) + (alGiorno != null ? ` (circa ${euro(alGiorno)} al giorno)` : ""),
    },
    (c.dal || c.al) && {
      etichetta: "Periodo",
      valore:
        `${c.dal ? fmtData(c.dal) : "…"} – ${c.al ? fmtData(c.al) : "…"}` +
        (g ? ` (${g} giorni)` : ""),
    },
    c.strategia && { etichetta: "Strategia di offerta", valore: c.strategia },
    c.landing && { etichetta: "Landing page", valore: c.landing },
    (c.localita ?? []).length > 0 && {
      etichetta: "Località",
      valore: (c.localita ?? []).join(", "),
    },
    c.note && { etichetta: "Note", valore: c.note },
  ].filter(Boolean) as { etichetta: string; valore: string }[];
}
