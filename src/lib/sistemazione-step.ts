"use client";

// 🧰 LA SISTEMAZIONE DEGLI STEP DEI PREVENTIVI ACCETTATI (10/11/2026,
// richiesta dell'utente: «non potresti riaggiornare te i preventivi già
// accettati senza che ci entriamo uno per uno?»).
//
// Due pezzi:
//  1. le SISTEMAZIONI del 10/11 (una volta sola, dopo il blocco 128):
//     · le voci «Meta e Linkedin» agganciate per errore al prodotto Meta
//       passano al prodotto «Gestione Social Meta e Linkedin» dello stesso
//       Stage; AlGranaio passa a «Meta e Tiktok Stage 2»;
//     · AlGranaio: gli step di prima di Sito, E-commerce e Brand identity
//       (rimasti nel prodotto per gli altri clienti) sono «non previsti»
//       per lui; e nel suo preventivo entra la voce «Materiali e gadget».
//  2. l'AGGIORNAMENTO DI TUTTI i preventivi in produzione: per ognuno lo
//     stesso «Aggiorna gli step dai prodotti» del preventivo, più gli step
//     tolti per quel cliente. Resta utile anche dopo (l'Excel degli step).
//
// Spostare una voce cambia solo l'aggancio: prezzo, incassi (legati alla
// voce, non al prodotto), step fatti, tempi e note restano dove sono.
import { getServizioByCodice } from "@/lib/servizi-store";
import {
  completaProgettiDiPreventivo,
  getInviato,
  inAttesaProduzione,
  statoPreventivo,
  updateInviato,
  type PreventivoInviato,
} from "@/lib/archivio-preventivi-store";
import {
  aggiornaStepDaiProdotti,
  allineaTitoli,
  applicaStepEsclusi,
  chiaveStep,
  spostaProgettiSuServizio,
  riduciGiriAUnoSolo,
  type CambioStep,
} from "@/lib/lavori-store";
import { spostaServizioNeiPiani } from "@/lib/piani-store";

export const ID_ALGRANAIO = "3bdfaba7-6363-4e85-b3f2-696de6134b87";
const CODICE_GADGET = "SWMATGAD1";

// ── 1a. le voci da spostare su un altro prodotto ─────────────────────────
export type Spostamento = {
  preventivoId: string;
  cliente: string;
  stato: string;
  rigaIndex: number;
  nomeVoce: string;
  vecchio: string;
  nuovo: string;
  nomeNuovo: string;
  /** cosa succede in più (es. i giri mensili che diventano un lavoro solo) */
  nota?: string;
};

/** I prodotti ANNUALI su cui arrivano voci nate coi giri di un mensile:
 *  dopo lo spostamento resta un lavoro solo (11/11/2026). */
const ANNUALI_DA_GIRI = new Set(["SWAUTMC1"]);

/** Dove va una voce, se va spostata (altrimenti undefined). */
function destinazione(p: PreventivoInviato, codice: string, nome: string): string | undefined {
  if (p.id === ID_ALGRANAIO && codice === "SWGSMS2") return "SWGSMTS2";
  // 11/11/2026: un'«Automazione e-mail» agganciata all'Email Marketing (Carma)
  if (/^SWMMKS\d$/.test(codice) && /automazion/i.test(nome)) return "SWAUTMC1";
  const m = /^SWGS([ML])S([123])$/.exec(codice);
  if (!m) return undefined;
  const stage = m[2];
  // un Meta con scritto Linkedin, o un Linkedin con scritto Meta
  if (m[1] === "M" && /linkedin/i.test(nome)) return `SWGSMLS${stage}`;
  if (m[1] === "L" && /\bmeta\b/i.test(nome)) return `SWGSMLS${stage}`;
  return undefined;
}

export function spostamentiDaFare(preventivi: PreventivoInviato[]): Spostamento[] {
  const out: Spostamento[] = [];
  for (const p of preventivi) {
    const stato = statoPreventivo(p);
    // i persi restano come sono: sono storia
    if (stato === "non_accettato") continue;
    p.righe.forEach((r, i) => {
      const nuovo = destinazione(p, r.codice, r.nome);
      const s = nuovo ? getServizioByCodice(nuovo) : undefined;
      if (!nuovo || !s) return; // senza il blocco 128 il prodotto non c'è ancora
      out.push({
        preventivoId: p.id,
        cliente: p.cliente,
        stato,
        rigaIndex: i,
        nomeVoce: r.nome,
        vecchio: r.codice,
        nuovo,
        nomeNuovo: s.nome,
        nota: ANNUALI_DA_GIRI.has(nuovo)
          ? "i giri mensili diventano un lavoro solo (via quelli mai toccati); il controllo torna ogni anno"
          : undefined,
      });
    });
  }
  return out;
}

/** Sposta UNA voce (e i suoi progetti e piani) sul prodotto giusto. */
export function applicaSpostamento(s: Spostamento): boolean {
  const p = getInviato(s.preventivoId);
  const r = p?.righe[s.rigaIndex];
  if (!p || !r || r.codice !== s.vecchio) return false;
  // prima i progetti: così nessun «voci tolte» li prende per orfani
  const spostati = spostaProgettiSuServizio(p.id, s.vecchio, s.nuovo, r.id);
  spostaServizioNeiPiani(spostati, s.nuovo);
  const righe = p.righe.map((x, i) =>
    i === s.rigaIndex ? { ...x, codice: s.nuovo, nome: s.nomeNuovo } : x,
  );
  // gli step tolti per questo cliente seguono il prodotto
  const esclusi = { ...(p.stepEsclusi ?? {}) };
  if (esclusi[s.vecchio] && !righe.some((x) => x.codice === s.vecchio)) {
    esclusi[s.nuovo] = [...(esclusi[s.nuovo] ?? []), ...esclusi[s.vecchio]];
    delete esclusi[s.vecchio];
  }
  updateInviato(p.id, { righe, stepEsclusi: esclusi });
  // prodotto annuale nato coi giri di un mensile: un lavoro solo (11/11/2026)
  if (ANNUALI_DA_GIRI.has(s.nuovo)) riduciGiriAUnoSolo(p.id, s.nuovo);
  // i progetti prendono il nome della voce
  allineaTitoli(
    p.id,
    righe.map((x) => ({ codice: x.codice, nome: x.nome, quantita: x.quantita })),
  );
  return true;
}

// ── 1b. AlGranaio ────────────────────────────────────────────────────────
// Gli step di prima che restano nel prodotto per gli altri clienti, ma che
// AlGranaio non fa: per lui «non previsti».
// 10/11/2026 sera: l'utente ha deciso che quegli step vecchi non servono a
// NESSUNO: tolti dai prodotti col blocco 130, quindi qui non c'è più niente
// da segnare «non previsto» per AlGranaio (si tolgono da soli con
// «Aggiorna», tranne quelli già lavorati).
const TOLTI_ALGRANAIO: Record<string, [string, string][]> = {};

export type DaFareAlgranaio = { tolti: number; gadget: boolean };

/** Cosa resta da fare su AlGranaio (niente = già fatto, o preventivo assente). */
export function algranaioDaFare(p: PreventivoInviato | undefined): DaFareAlgranaio {
  if (!p) return { tolti: 0, gadget: false };
  let tolti = 0;
  for (const [codice, elenco] of Object.entries(TOLTI_ALGRANAIO)) {
    const gia = new Set(p.stepEsclusi?.[codice] ?? []);
    tolti += elenco.filter(([sez, t]) => !gia.has(chiaveStep(sez, t))).length;
  }
  const gadget = !!getServizioByCodice(CODICE_GADGET) && !p.righe.some((r) => r.codice === CODICE_GADGET);
  return { tolti, gadget };
}

export function applicaAlgranaio(): { tolti: number; gadget: boolean; ostacolo?: string } {
  const p = getInviato(ID_ALGRANAIO);
  if (!p) return { tolti: 0, gadget: false };
  const esclusi = { ...(p.stepEsclusi ?? {}) };
  let tolti = 0;
  for (const [codice, elenco] of Object.entries(TOLTI_ALGRANAIO)) {
    const qui = new Set(esclusi[codice] ?? []);
    for (const [sez, t] of elenco) {
      const k = chiaveStep(sez, t);
      if (!qui.has(k)) {
        qui.add(k);
        tolti += 1;
      }
    }
    esclusi[codice] = [...qui];
  }
  const s = getServizioByCodice(CODICE_GADGET);
  const gadget = !!s && !p.righe.some((r) => r.codice === CODICE_GADGET);
  const righe = gadget
    ? [
        ...p.righe,
        {
          id: crypto.randomUUID(),
          codice: s!.codice,
          nome: s!.nome,
          ricorrenza: "una_tantum" as const,
          prezzoNetto: null,
          quantita: 1,
          descrizione: s!.descrizione,
        },
      ]
    : p.righe;
  updateInviato(p.id, { stepEsclusi: esclusi, righe });
  // la voce nuova: nasce il suo progetto (come una voce aggiunta dopo
  // l'accettazione), poi gli step tolti si applicano ai progetti aperti
  const e = gadget ? completaProgettiDiPreventivo(p.id) : undefined;
  applicaStepEsclusi(p.id);
  return { tolti, gadget, ostacolo: e?.ostacolo };
}

// ── I NOMI CAMBIATI (10/11/2026, confermati dall'utente: «tieni la
// versione nuova») ─ testo nuovo → testi di prima che sono lo stesso step.
// Nei progetti uno step di prima con quel nome prende il nome nuovo e tiene
// la spunta, il tempo e le note.
const norma = (t: string) => t.trim().replace(/\s+/g, " ").toLowerCase();
const NOMI_CAMBIATI: [string, string[]][] = [
  // 11/11/2026 — i prodotti di Carma Italia (campagne Meta, SEO, Strategia, Automazione)
  ["Budget, obiettivo e pubblico definiti col cliente", ["Budget confermato col cliente", "Obiettivo e pubblico definiti"]],
  ["Creazione contenuti grafici", ["Creazione annunci: contenuti grafici"]],
  ["Creazione contenuti testuali", ["Creazione annunci: contenuti testuali"]],
  ["Impostazione tracciamenti", ["Impostazione budget e tracciamenti"]],
  ["Monitoraggio e ottimizzazione", ["Monitoraggio e ottimizzazione prima settimana"]],
  ["Definizione strategia (settaggio, budget e durata)", ["Definizione obiettivo e pubblico"]],
  ["Accesso al sito", ["Accessi a sito e Search Console ricevuti"]],
  ["Obiettivo concordato col cliente", ["Keyword obiettivo condivise col cliente"]],
  ["Analisi situazione comunicativa", ["Analisi situazione e obiettivi"]],
  ["Template grafico", ["Template grafico email"]],
  ["Invio di prova e verifica (mail, indirizzi e link)", ["Invio di prova e verifica"]],
  ["Configurazione liste contatti", ["Configurazione piattaforma e liste"]],
  ["Contenuti grafici", ["Creazione contenuti grafici"]],
  ["Contenuti testuali", ["Creazione contenuti testuali"]],
  ["Accessi hosting/dominio", ["Accessi hosting/dominio ricevuti"]],
  ["Messa online", ["Messa online e test finale"]],
  ["Backup fatto", ["Backup fatto e sito online", "Backup fatto e negozio online"]],
  ["Ricezione e inserimento testi", ["Inserimento testi"]],
  ["Ricezione e inserimento immagini e loghi", ["Inserimento immagini e loghi"]],
  ["Creazione struttura", ["Struttura pagine e menu"]],
  ["Moduli di contatto provati (e-mail in arrivo)", ["Moduli di contatto provati (email in arrivo)"]],
  ["Ordine di prova completato (pagamento ed e-mail)", ["Ordine di prova completato (pagamento ed email ok)"]],
  ["Configurazione metodi di pagamento e spedizione", ["Configurazione pagamenti e spedizioni"]],
  ["Manuale del brand definitivo", ["Manuale del brand"]],
  ["Identity approvata dal cliente", ["Logo approvato dal cliente"]],
  ["Proposte logo", ["Proposte logo (2-3 varianti)"]],
  // 23/11/2026 — gli step rivisti con le operative (blocco 144)
  ["Obiettivo concordato col cliente", ["Contenuti e offerta di partenza concordati col cliente"]],
  ["Accesso alla scheda ricevuto (o creazione)", ["Accesso o delega alla scheda ricevuti"]],
  ["Verifica effettuata", ["Verifica/rivendicazione della scheda"]],
  ["Dati attività confermati", ["Dati attività confermati (orari, contatti, servizi)"]],
  ["Pubblicazione post", ["Pubblicazione post e offerte"]],
  ["Definizione strategia (settaggio, keywords, budget e durata)", ["Definizione obiettivo e pubblico"]],
  ["Accesso all'account ricevuto", ["Accesso all'account pubblicitario ricevuto"]],
  ["Campagna inviata/programmata", ["Invio/programmazione campagna"]],
  ["Backup fatto", ["Backup del sito"]],
  ["Ricezione e inserimento immagini e loghi", ["Inserimento immagini"]],
  ["Installazione piattaforma sito", ["Installazione e configurazione template", "Installazione template"]],
  ["Lezioni", ["Lezioni (10h)"]],
  ["Programmazione con ottimizzazione seo (titoli, description, indicizzazione)", ["Ottimizzazione on-page (titoli, meta, contenuti)"]],
  ["Articolo indicizzato senza errori in Search Console", ["Sito indicizzato senza errori in Search Console"]],
  ["Ottimizzazione on-page pagine nuove (titoli, meta description)", ["Titoli e meta description delle pagine nuove o modificate"]],
  ["Ottimizzazione tecnica (velocità, link, indicizzazione)", ["Controllo velocità e link non funzionanti"]],
  ["Sito indicizzato senza errori in Search Console", ["Controllo Search Console: errori e pagine indicizzate"]],
  ["Verificare link prodotti e qualità immagini", ["Verificare link mandato per i prodotti", "Verificare qualità immagini"]],
  ["Verificare dimensioni e design foto (sfondo, forma)", ["Verificare standard dimensioni e design foto ( sfondo - Dimensioni - forme)"]],
  ["Verificare descrizioni e prezzi", ["Verificare descrizioni e prezzi se sono in linea con le esigenze dei clienti"]],
];
// lo stesso nome nuovo su più righe: i nomi di prima si SOMMANO (23/11/2026,
// con Object.fromEntries l'ultima riga cancellava le precedenti)
export const RINOMINE_STEP: Record<string, string[]> = NOMI_CAMBIATI.reduce(
  (acc, [nuovo, vecchi]) => {
    const k = norma(nuovo);
    acc[k] = [...new Set([...(acc[k] ?? []), ...vecchi.map(norma)])];
    return acc;
  },
  {} as Record<string, string[]>,
);

// ── 2. tutti i preventivi in produzione ──────────────────────────────────
export type DaAggiornare = {
  p: PreventivoInviato;
  cambi: CambioStep[];
  aggiunti: number;
  tolti: number;
  tenuti: number;
  rinominati: number;
  spostati: number;
  /** step che diventano «non previsti» perché tolti per questo cliente */
  nonPrevisti: number;
  riattivati: number;
};

export function preventiviDaAggiornare(preventivi: PreventivoInviato[]): DaAggiornare[] {
  const out: DaAggiornare[] = [];
  for (const p of preventivi) {
    if (statoPreventivo(p) !== "accettato" || inAttesaProduzione(p)) continue;
    const cambi = aggiornaStepDaiProdotti(p.id, true, RINOMINE_STEP);
    const esc = applicaStepEsclusi(p.id, true);
    const somma = (k: "aggiunti" | "tolti" | "tenuti") =>
      cambi.reduce((n, c) => n + c[k].length, 0);
    const nonPrevisti =
      cambi.reduce((n, c) => n + (c.nonPrevisti ?? 0), 0) + esc.tolti;
    if (!cambi.length && !esc.tolti && !esc.riattivati) continue;
    out.push({
      p,
      cambi,
      aggiunti: somma("aggiunti"),
      tolti: somma("tolti"),
      tenuti: somma("tenuti") + esc.tenuti,
      rinominati: cambi.reduce((n, c) => n + (c.rinominati?.length ?? 0), 0),
      spostati: cambi.reduce((n, c) => n + (c.spostati ?? 0), 0),
      nonPrevisti,
      riattivati: esc.riattivati,
    });
  }
  return out.sort((a, b) => a.p.cliente.localeCompare(b.p.cliente, "it"));
}

export function aggiornaPreventivo(id: string): number {
  const fatti = aggiornaStepDaiProdotti(id, false, RINOMINE_STEP);
  applicaStepEsclusi(id);
  return fatti.length;
}
