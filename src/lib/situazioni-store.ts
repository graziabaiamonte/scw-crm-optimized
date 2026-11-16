"use client";

// 📈 LA SITUAZIONE DEL CLIENTE (16/11/2026, richiesta di Simone): per ogni
// cliente i numeri dei canali mese per mese, l'analisi da usare quando lo si
// chiama (in breve, cosa ha funzionato e cosa proponiamo, cosa dire) e i
// CONTROLLI dei numeri, per accorgersi prima di un dato che non torna.
// Si apre da Report › Marketing › «Situazione del cliente»; la vedono
// Proprietà e Marketing.
//
// DA DOVE ARRIVANO I NUMERI: oggi li carica Claude leggendo i report PDF
// mensili (SharePoint, Condivisa/Brief e Report); ogni canale dice la sua
// fonte. Quando i portali saranno collegati (Meta, Google, Brevo…) i numeri
// arriveranno da lì nella stessa forma, e la pagina non cambia.
//
// Nel database: `situazioni_clienti` (blocco 135), una riga per cliente.
import { useSyncExternalStore } from "react";
import { salvaLocale, leggiLocale, onScrittaAltrove } from "@/lib/storage-sicuro";
import { timbra } from "@/lib/timbro";
import { chiSeiAdesso } from "@/lib/team-store";

export type FonteNumero = "pdf" | "meta" | "google" | "brevo" | "linkedin" | "manuale";
export const FONTE_LABEL: Record<FonteNumero, string> = {
  pdf: "PDF",
  meta: "Meta",
  google: "Google",
  brevo: "Brevo",
  linkedin: "LinkedIn",
  manuale: "a mano",
};

export type MetricaSituazione = {
  id: string;
  nome: string;
  /** un valore per ogni mese di `mesi` (null = non c'è) */
  valori: (number | null)[];
  nota?: string;
};
export type CanaleSituazione = {
  id: string;
  nome: string;
  fonte?: FonteNumero;
  metriche: MetricaSituazione[];
  nota?: string;
};
export type EventoSituazione = { mese: string; canali?: string[]; testo: string };
/** una percentuale scritta nel report: si controlla coi numeri */
export type PercentualeDichiarata = { mese: string; canale: string; metrica: string; pct: number };

export type DatiSituazione = {
  /** "2026-02"… in ordine */
  mesi: string[];
  canali: CanaleSituazione[];
  eventi?: EventoSituazione[];
  dichiarati?: PercentualeDichiarata[];
  nota?: string;
  ultimoReport?: string;
  /** "2026-12-05": entro quando arriva il prossimo report */
  prossimoReport?: string;
  /** i file di «Brief e Report» già letti: un file che non è qui è NUOVO */
  reportLetti?: string[];
  /** quando sono stati letti i numeri (ISO) */
  lettoIl?: string;
};

/** I report nella cartella del cliente che la situazione non ha ancora letto. */
export function reportDaLeggere(
  s: Pick<Situazione, "dati" | "aggiornatoAt" | "createdAt">,
  file: { nome: string; modificato?: string; link?: string }[],
): { nome: string; modificato?: string; link?: string }[] {
  const letti = new Set(s.dati.reportLetti ?? []);
  if (letti.size) return file.filter((f) => !letti.has(f.nome));
  // senza elenco dei letti: conta la data
  const da = s.dati.lettoIl ?? s.aggiornatoAt ?? s.createdAt;
  return file.filter((f) => f.modificato && f.modificato > da);
}

export type AnalisiSituazione = {
  titolo?: string;
  inBreve?: { tono: "bene" | "attenzione" | "male"; testo: string }[];
  /** per ogni canale: il numero da mettere in grande, gli altri, il commento */
  canali?: Record<string, { chiave: string; secondi?: string[]; commento: string }>;
  ottenutoInsieme?: { numero: string; testo: string }[];
  proposte?: { canale: string; visto: string; fare: string[] }[];
  cosaDire?: string[];
};

export type EsitoVerifica = "giusto" | "corretto";
export type Verifica = { esito: EsitoVerifica; daNome?: string; at: string };

export type Situazione = {
  id: string;
  aziendaId: string;
  aziendaNome?: string;
  dati: DatiSituazione;
  analisi: AnalisiSituazione;
  /** gli avvisi già guardati, per chiave del dubbio */
  verifiche: Record<string, Verifica>;
  creatoDaId?: string;
  creatoDaNome?: string;
  createdAt: string;
  aggiornatoAt?: string;
};

const KEY = "crm-situazioni";
const EMPTY: Situazione[] = [];
let cache: Situazione[] | null = null;
const orecchie = new Set<() => void>();
onScrittaAltrove(KEY, () => {
  cache = null;
  orecchie.forEach((l) => l());
});

function read(): Situazione[] {
  if (cache) return cache;
  if (typeof window === "undefined") return EMPTY;
  try {
    cache = JSON.parse(leggiLocale(KEY) || "[]") as Situazione[];
  } catch {
    cache = [];
  }
  return cache;
}

function write(next: Situazione[]) {
  cache = timbra(read(), next) as Situazione[];
  if (typeof window !== "undefined") salvaLocale(KEY, JSON.stringify(cache));
  orecchie.forEach((l) => l());
}

function subscribe(l: () => void) {
  orecchie.add(l);
  return () => orecchie.delete(l);
}

export function useSituazioni(): Situazione[] {
  return useSyncExternalStore(subscribe, read, () => EMPTY);
}

/** Segna un avviso come guardato («Giusto così» / «Corretto»), o lo riapre. */
export function segnaVerifica(id: string, chiave: string, esito: EsitoVerifica | null) {
  const p = chiSeiAdesso();
  write(
    read().map((s) => {
      if (s.id !== id) return s;
      const verifiche = { ...(s.verifiche ?? {}) };
      if (esito) verifiche[chiave] = { esito, daNome: p?.nome, at: new Date().toISOString() };
      else delete verifiche[chiave];
      return { ...s, verifiche };
    }),
  );
}

// ── I CONTROLLI DEI NUMERI ───────────────────────────────────────────────
export type TipoDubbio = "ripetuto" | "percentuale" | "picco" | "calo" | "mancante";
export const TIPO_DUBBIO_LABEL: Record<TipoDubbio, string> = {
  ripetuto: "Numero ripetuto",
  percentuale: "Percentuale che non torna",
  picco: "Picco da spiegare",
  calo: "Calo da spiegare",
  mancante: "Dato mancante",
};

export type Dubbio = {
  /** chiave stabile: serve a ricordare la verifica */
  chiave: string;
  tipo: TipoDubbio;
  /** indice del mese in `dati.mesi` */
  i: number;
  canale: string;
  metrica: string;
  testo: string;
  perche: string;
};

const MESI_L = ["gennaio", "febbraio", "marzo", "aprile", "maggio", "giugno", "luglio", "agosto", "settembre", "ottobre", "novembre", "dicembre"];
export const meseLungo = (m: string) => `${MESI_L[+m.slice(5, 7) - 1]} ${m.slice(0, 4)}`;
const n = (v: number) => v.toLocaleString("it-IT");
const p = (x: number) => `${x > 0 ? "+" : ""}${x.toLocaleString("it-IT", { maximumFractionDigits: 1 })}%`;

/**
 * Cosa non torna nei numeri (16/11/2026). Regole tarate sui report veri per
 * non fare rumore:
 *  · NUMERO RIPETUTO: lo stesso numero esatto in due mesi (da 1.000 in su:
 *    sotto capita) — spesso è copiato dal report vecchio;
 *  · PERCENTUALE CHE NON TORNA: la variazione scritta nel report e quella
 *    dei numeri hanno segno opposto o distano più di 10 punti;
 *  · PICCO / CALO DA SPIEGARE: oltre +150% o sotto −60% sul mese prima,
 *    senza un evento segnato per QUEL canale; non sotto i 50, non il calo
 *    che segue un picco o un mese con campagna (è il ritorno alla normalità);
 *  · DATO MANCANTE: c'era il mese prima e manca (ultimo mese, o in mezzo).
 */
export function controlliSituazione(d: DatiSituazione): Dubbio[] {
  const out: Dubbio[] = [];
  const ultimo = d.mesi.length - 1;
  const evento = (mese: string, canale: string) =>
    (d.eventi ?? []).some((e) => e.mese === mese && (!e.canali || e.canali.includes(canale)));
  const prima = (v: (number | null)[], i: number) => {
    let j = i - 1;
    while (j >= 0 && v[j] == null) j--;
    return j;
  };
  const salto = (v: (number | null)[], i: number) => {
    const j = prima(v, i);
    const a = v[i], b = j >= 0 ? v[j] : null;
    return a != null && b ? ((a - b) / b) * 100 : null;
  };
  for (const c of d.canali) {
    for (const m of c.metriche) {
      const v = m.valori;
      v.forEach((x, i) => {
        if (x == null) {
          const j = prima(v, i);
          if (i > 0 && j >= 0 && (i === ultimo || v[i + 1] != null))
            out.push({
              chiave: `mancante|${c.id}|${m.id}|${d.mesi[i]}`, tipo: "mancante", i, canale: c.id, metrica: m.id,
              testo: `${c.nome} · ${m.nome}: manca a ${meseLungo(d.mesi[i])} (c'era a ${meseLungo(d.mesi[j])}).`,
              perche: "Nel report di quel mese il dato non c'è: era zero o è stato dimenticato?",
            });
          return;
        }
        if (m.id !== "follower" && x >= 1000) {
          const j = v.findIndex((y, k) => k < i && y === x);
          if (j >= 0)
            out.push({
              chiave: `ripetuto|${c.id}|${m.id}|${d.mesi[i]}`, tipo: "ripetuto", i, canale: c.id, metrica: m.id,
              testo: `${c.nome} · ${m.nome} di ${meseLungo(d.mesi[i])}: ${n(x)}, identico a ${meseLungo(d.mesi[j])}.`,
              perche: "Due mesi con lo stesso numero esatto sono rari: spesso è un numero copiato dal report vecchio.",
            });
        }
        const j = prima(v, i);
        const r = salto(v, i);
        if (r == null || j < 0 || m.id === "follower" || evento(d.mesi[i], c.id)) return;
        if (Math.max(x, v[j] ?? 0) < 50) return;
        if (x < (v[j] ?? 0) && (evento(d.mesi[j], c.id) || (salto(v, j) ?? 0) > 150)) return;
        if (r > 150 || r < -60)
          out.push({
            chiave: `${r > 0 ? "picco" : "calo"}|${c.id}|${m.id}|${d.mesi[i]}`, tipo: r > 0 ? "picco" : "calo", i, canale: c.id, metrica: m.id,
            testo: `${c.nome} · ${m.nome}: ${n(v[j] ?? 0)} a ${meseLungo(d.mesi[j])}, ${n(x)} a ${meseLungo(d.mesi[i])} (${p(r)}).`,
            perche: "Nessuna campagna o evento segnato per quel mese: scrivere cosa è successo, così si può rifare (o evitare).",
          });
      });
    }
  }
  for (const x of d.dichiarati ?? []) {
    const c = d.canali.find((y) => y.id === x.canale);
    const m = c?.metriche.find((y) => y.id === x.metrica);
    const i = d.mesi.indexOf(x.mese);
    if (!c || !m || i < 1) continue;
    const ora = m.valori[i], pr = m.valori[i - 1];
    if (ora == null || pr == null || !pr) continue;
    const vero = ((ora - pr) / pr) * 100;
    if (Math.sign(vero) !== Math.sign(x.pct) || Math.abs(vero - x.pct) > 10)
      out.push({
        chiave: `percentuale|${c.id}|${m.id}|${x.mese}`, tipo: "percentuale", i, canale: c.id, metrica: m.id,
        testo: `${c.nome} · ${m.nome} di ${meseLungo(x.mese)}: nel report c'è ${p(x.pct)}, ma dai numeri (${n(pr)} → ${n(ora)}) viene ${p(vero)}.`,
        perche:
          Math.sign(vero) !== Math.sign(x.pct)
            ? "Il report dice che è salito, i numeri dicono che è sceso (o il contrario): al cliente arriverebbe il messaggio sbagliato."
            : "La differenza è grande: controllare quale dei due è giusto prima di citarlo.",
      });
  }
  return out.sort((a, b) => b.i - a.i);
}
