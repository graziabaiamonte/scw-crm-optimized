"use client";

// 📅 LO SCADENZIARIO DI STEFANO (10/10/2026, richiesta dell'utente).
//
// «È una cosa mia: l'obiettivo è non perdersi più nessuna scadenza» — fisco,
// commercialista, banca, fornitori, clienti, team. Nasce dalla pagina che
// l'utente usava fuori dal CRM (schema scadenziario-scalaweb/v1) e ne
// conserva le regole: le ATTIVITÀ hanno una regola (ogni mese il 16, ogni
// trimestre, il primo venerdì, una volta sola…) e le OCCORRENZE si calcolano,
// non si salvano; si salva solo la SPUNTA (fatto / non dovuto), con il
// riferimento del pagamento.
//
// Solo per Stefano: voce di menù, pagina e tabelle (le regole del database
// lasciano leggere e scrivere solo il suo utente, blocco 80).
//
// IL CALENDARIO: ogni scadenza intestata a una persona del team diventa un
// COMPITO nel suo calendario, nel giorno della scadenza (i prossimi 60
// giorni, aggiunti man mano). Spuntato da una parte = spuntato dall'altra;
// cancellato o «non dovuto» qui = via anche dal calendario. Lo tiene
// allineato `allineaCompitiScadenziario`, che gira SOLO nel CRM di Stefano.
import {
  rinominaInElenco,
  CAMPI_AZIENDA,
  spostaInElenco,
  CODICI_AZIENDA,
} from "@/lib/nome-azienda-copie";
import { useSyncExternalStore } from "react";
import {
  salvaLocale,
  leggiLocale,
  onScrittaAltrove,
} from "@/lib/storage-sicuro";
import { chiSeiAdesso } from "@/lib/team-store";
import type { Argomento } from "@/lib/argomenti";
import {
  applicaCompitiScadenziario,
  elencoCompiti,
  type Compito,
} from "@/lib/compiti-store";

/** L'utente a cui appartiene lo scadenziario (Stefano Salerno). */
export const STEFANO_ID = "ad042d22-211b-441a-830a-eeb24688daf0";

export const AREE_SCADENZE = [
  "Fisco e tasse",
  "Commercialista",
  "Banca",
  "Fornitori",
  "Clienti e vendite",
  "Team",
  "Assicurazioni e contratti",
  "Altro",
] as const;

export type Frequenza =
  | "mensile"
  | "trimestrale"
  | "annuale"
  | "settimanale"
  | "mensile_nth"
  | "una_tantum"
  | "da_definire";

export const FREQUENZE: Record<Frequenza, string> = {
  mensile: "Mensile",
  trimestrale: "Trimestrale",
  annuale: "Annuale",
  settimanale: "Settimanale",
  mensile_nth: "Mensile (es. primo venerdì)",
  una_tantum: "Una tantum",
  da_definire: "Da definire",
};

/** A COSA SI RIFERISCE (10/10/2026): come nel resto del CRM, un'azienda o
 *  un contatto (campi di Argomento), oppure una descrizione libera, che sta
 *  in `controparte`. Passa anche al compito nel calendario. */
export type AttivitaScadenza = Argomento & {
  id: string;
  titolo: string;
  area: string;
  frequenza: Frequenza;
  /** giorno del mese (31 = ultimo giorno) */
  giorno?: number;
  /** 1 = lunedì … 7 = domenica */
  giornoSettimana?: number;
  /** 1…4, -1 = ultimo */
  nth?: number;
  /** mesi (1-12) per trimestrale/annuale */
  mesi?: number[];
  /** per una tantum, YYYY-MM-DD */
  data?: string;
  /** la persona del team a cui è intestata: il compito va nel SUO calendario */
  responsabileId?: string;
  responsabileNome?: string;
  /** la descrizione libera, quando non è legata a un'azienda o a un contatto */
  controparte?: string;
  importo?: number;
  /** serve un riferimento quando è fatto (CRO, quietanza, n. ricevuta) */
  provaRichiesta?: boolean;
  note?: string;
  attiva: boolean;
  /** YYYY-MM-DD: prima di questa data non genera arretrati */
  dal: string;
  creatoDaId?: string;
  creatoDaNome?: string;
  createdAt: string;
  aggiornatoAt?: string;
};

export type EsecuzioneScadenza = {
  /** `<attivitaId>__<periodo>` */
  id: string;
  attivitaId: string;
  titolo?: string;
  area?: string;
  /** '2026-10' | '2026-W42' | 'U' */
  periodo: string;
  /** YYYY-MM-DD */
  scadenza: string;
  stato: "fatto" | "non_dovuto";
  fattoIl: string;
  fattoDaId?: string;
  fattoDaNome?: string;
  riferimento?: string;
  importo?: number;
  nota?: string;
};

// ── STORE LOCALI (sincronizzati: tabelle scadenze_attivita / _esecuzioni) ──
function creaStore<T extends { id: string }>(KEY: string) {
  const EMPTY: T[] = [];
  let cache: T[] | null = null;
  const listeners = new Set<() => void>();
  onScrittaAltrove(KEY, () => {
    cache = null;
    listeners.forEach((l) => l());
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
    cache = next;
    if (typeof window !== "undefined") salvaLocale(KEY, JSON.stringify(next));
    listeners.forEach((l) => l());
  };
  const subscribe = (l: () => void) => {
    listeners.add(l);
    return () => listeners.delete(l);
  };
  const use = () => useSyncExternalStore(subscribe, read, () => EMPTY);
  return { read, write, use };
}

const attivitaStore = creaStore<AttivitaScadenza>("crm-scad-attivita");
const esecuzioniStore = creaStore<EsecuzioneScadenza>("crm-scad-esecuzioni");
export const useAttivitaScadenze = attivitaStore.use;
export const useEsecuzioniScadenze = esecuzioniStore.use;

// ── DATE ──────────────────────────────────────────────────────────────
const pad = (n: number) => String(n).padStart(2, "0");
export const ymd = (d: Date) =>
  `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const parseYmd = (s: string) => {
  const [y, m, d] = String(s).split("-").map(Number);
  return new Date(y, m - 1, d);
};
export const addDays = (d: Date, n: number) => {
  const x = new Date(d);
  x.setDate(x.getDate() + n);
  return x;
};
const lastDay = (y: number, m: number) => new Date(y, m, 0).getDate();
export const oggi0 = () => {
  const t = new Date();
  return new Date(t.getFullYear(), t.getMonth(), t.getDate());
};
export const diffDays = (a: Date, b: Date) => Math.round((a.getTime() - b.getTime()) / 86400000);
/** 1 = lunedì … 7 = domenica */
export const dowOf = (d: Date) => ((d.getDay() + 6) % 7) + 1;

function isoWeek(d: Date) {
  const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const day = t.getUTCDay() || 7;
  t.setUTCDate(t.getUTCDate() + 4 - day);
  const y = t.getUTCFullYear();
  const w = Math.ceil(((t.getTime() - Date.UTC(y, 0, 1)) / 86400000 + 1) / 7);
  return `${y}-W${pad(w)}`;
}
function nthWeekday(y: number, m: number, nth: number, dow: number) {
  const js = dow % 7;
  if (nth === -1) {
    let d = new Date(y, m - 1, lastDay(y, m));
    while (d.getDay() !== js) d = addDays(d, -1);
    return d;
  }
  let d = new Date(y, m - 1, 1);
  while (d.getDay() !== js) d = addDays(d, 1);
  return addDays(d, 7 * (Math.min(Math.max(nth, 1), 4) - 1));
}

// ── LE OCCORRENZE (si calcolano, non si salvano) ─────────────────────────
export type StatoOccorrenza =
  | "fatto"
  | "non_dovuto"
  | "late"
  | "today"
  | "soon"
  | "later";

export type Occorrenza = {
  /** `<attivitaId>__<periodo>`: è anche l'id della spunta */
  key: string;
  a: AttivitaScadenza;
  date: Date;
  due: string;
  periodo: string;
  exec?: EsecuzioneScadenza;
  status: StatoOccorrenza;
};

export function occorrenze(
  a: AttivitaScadenza,
  from: Date,
  to: Date,
  esecuzioni: Map<string, EsecuzioneScadenza>,
): Occorrenza[] {
  const out: Occorrenza[] = [];
  if (!a || a.attiva === false) return out;
  const f = a.frequenza;
  const dal = a.dal ? parseYmd(a.dal) : null;
  const t0 = oggi0();
  const push = (date: Date, periodo: string) => {
    if (date < from || date > to) return;
    if (f !== "una_tantum" && dal && date < dal) return;
    const key = `${a.id}__${periodo}`;
    const exec = esecuzioni.get(key);
    let status: StatoOccorrenza;
    if (exec?.stato === "fatto") status = "fatto";
    else if (exec?.stato === "non_dovuto") status = "non_dovuto";
    else {
      const dd = diffDays(date, t0);
      status = dd < 0 ? "late" : dd === 0 ? "today" : dd <= 7 ? "soon" : "later";
    }
    out.push({ key, a, date, due: ymd(date), periodo, exec, status });
  };
  if (f === "una_tantum") {
    if (a.data) push(parseYmd(a.data), "U");
    return out;
  }
  if (f === "settimanale") {
    const js = (Number(a.giornoSettimana) || 1) % 7;
    let d = new Date(from);
    while (d.getDay() !== js) d = addDays(d, 1);
    for (; d <= to; d = addDays(d, 7)) push(new Date(d), isoWeek(d));
    return out;
  }
  if (!["mensile", "trimestrale", "annuale", "mensile_nth"].includes(f)) return out;
  const mesi = (a.mesi ?? []).map(Number).filter(Boolean);
  if ((f === "trimestrale" || f === "annuale") && !mesi.length) return out;
  const months =
    (f === "mensile" || f === "mensile_nth") && !mesi.length
      ? [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]
      : mesi;
  let y = from.getFullYear();
  let m = from.getMonth() + 1;
  const ey = to.getFullYear();
  const em = to.getMonth() + 1;
  while (y < ey || (y === ey && m <= em)) {
    if (months.includes(m)) {
      const date =
        f === "mensile_nth"
          ? nthWeekday(y, m, Number(a.nth) || 1, Number(a.giornoSettimana) || 1)
          : new Date(y, m - 1, Math.min(Number(a.giorno) || 1, lastDay(y, m)));
      push(date, `${y}-${pad(m)}`);
    }
    m++;
    if (m > 12) {
      m = 1;
      y++;
    }
  }
  return out;
}

/** Un'attività che non ha ancora una data, quindi non genera scadenze. */
export function daCompletare(a: AttivitaScadenza): boolean {
  if (a.attiva === false) return false;
  if (a.frequenza === "da_definire") return true;
  if ((a.frequenza === "annuale" || a.frequenza === "trimestrale") && !(a.mesi ?? []).length)
    return true;
  if (a.frequenza === "una_tantum" && !a.data) return true;
  return false;
}

export const mappaEsecuzioni = (e: EsecuzioneScadenza[]) =>
  new Map(e.map((x) => [x.id, x]));

// ── SCRITTURE ─────────────────────────────────────────────────────────
export function salvaAttivita(
  dati: Omit<AttivitaScadenza, "id" | "createdAt"> & { id?: string },
): AttivitaScadenza {
  const tutte = attivitaStore.read();
  const ora = new Date().toISOString();
  const prima = dati.id ? tutte.find((a) => a.id === dati.id) : undefined;
  const chi = chiSeiAdesso();
  const a: AttivitaScadenza = prima
    ? { ...prima, ...dati, id: prima.id, aggiornatoAt: ora }
    : {
        ...dati,
        id: crypto.randomUUID(),
        createdAt: ora,
        aggiornatoAt: ora,
        creatoDaId: chi?.id,
        creatoDaNome: chi?.nome,
      };
  attivitaStore.write(prima ? tutte.map((x) => (x.id === a.id ? a : x)) : [a, ...tutte]);
  return a;
}

/** Via l'attività, le sue spunte e i suoi compiti ancora da fare. */
export function eliminaAttivita(id: string) {
  attivitaStore.write(attivitaStore.read().filter((a) => a.id !== id));
  esecuzioniStore.write(esecuzioniStore.read().filter((e) => e.attivitaId !== id));
  applicaCompitiScadenziario({ togliPrefisso: `${PREFISSO_COMPITO}${id}:` });
}

export function segnaFatto(
  o: Occorrenza,
  extra?: { riferimento?: string; importo?: number | null; nota?: string },
) {
  const chi = chiSeiAdesso();
  const e: EsecuzioneScadenza = {
    id: o.key,
    attivitaId: o.a.id,
    titolo: o.a.titolo,
    area: o.a.area,
    periodo: o.periodo,
    scadenza: o.due,
    stato: "fatto",
    fattoIl: new Date().toISOString(),
    fattoDaId: chi?.id,
    fattoDaNome: chi?.nome,
    riferimento: extra?.riferimento?.trim() || undefined,
    importo:
      extra?.importo !== undefined
        ? (extra.importo ?? undefined)
        : o.a.importo,
    nota: extra?.nota?.trim() || undefined,
  };
  scriviEsecuzione(e);
  applicaCompitiScadenziario({
    fatti: [{ id: idCompito(o.a.id, o.periodo), fatto: true }],
  });
}

export function segnaNonDovuto(o: Occorrenza) {
  const chi = chiSeiAdesso();
  scriviEsecuzione({
    id: o.key,
    attivitaId: o.a.id,
    titolo: o.a.titolo,
    area: o.a.area,
    periodo: o.periodo,
    scadenza: o.due,
    stato: "non_dovuto",
    fattoIl: new Date().toISOString(),
    fattoDaId: chi?.id,
    fattoDaNome: chi?.nome,
  });
  // non è dovuto: niente compito in calendario
  applicaCompitiScadenziario({ togli: [idCompito(o.a.id, o.periodo)] });
}

/** Toglie la spunta (o il «non dovuto»): torna da fare, anche in calendario. */
export function annullaSpunta(o: Occorrenza): EsecuzioneScadenza | undefined {
  const prima = esecuzioniStore.read().find((e) => e.id === o.key);
  esecuzioniStore.write(esecuzioniStore.read().filter((e) => e.id !== o.key));
  applicaCompitiScadenziario({
    fatti: [{ id: idCompito(o.a.id, o.periodo), fatto: false }],
  });
  return prima;
}

/** Rimette una spunta tolta per sbaglio (l'«Annulla» del messaggio). */
export function ripristinaEsecuzione(e: EsecuzioneScadenza) {
  scriviEsecuzione(e);
  applicaCompitiScadenziario({
    fatti: [{ id: idCompito(e.attivitaId, e.periodo), fatto: e.stato === "fatto" }],
  });
}

export function salvaDettagliSpunta(
  key: string,
  dati: { riferimento?: string; importo?: number | null; nota?: string },
) {
  esecuzioniStore.write(
    esecuzioniStore.read().map((e) =>
      e.id === key
        ? {
            ...e,
            riferimento: dati.riferimento?.trim() || undefined,
            importo: dati.importo ?? undefined,
            nota: dati.nota?.trim() || undefined,
          }
        : e,
    ),
  );
}

// ── I PAGAMENTI AI FORNITORI (07/11/2026) ────────────────────────────────
// Un costo «da pagare entro» diventa un'attività con l'id deciso da fuori
// (`costo:<id del costo>`), così due finestre aperte scrivono la stessa.
// Vedi pagamenti-fornitori.ts.
export const leggiAttivitaScadenze = () => attivitaStore.read();
export const leggiEsecuzioniScadenze = () => esecuzioniStore.read();

/** Crea o aggiorna un'attività con il suo id; scrive solo se cambia qualcosa. */
export function salvaAttivitaConId(
  dati: Omit<AttivitaScadenza, "createdAt" | "aggiornatoAt" | "creatoDaId" | "creatoDaNome">,
): boolean {
  const tutte = attivitaStore.read();
  const prima = tutte.find((a) => a.id === dati.id);
  const ora = new Date().toISOString();
  if (prima) {
    const cambiato = (Object.keys(dati) as (keyof typeof dati)[]).some(
      (k) => JSON.stringify(prima[k] ?? null) !== JSON.stringify(dati[k] ?? null),
    );
    if (!cambiato) return false;
    attivitaStore.write(tutte.map((a) => (a.id === dati.id ? { ...a, ...dati, aggiornatoAt: ora } : a)));
    return true;
  }
  const chi = chiSeiAdesso();
  attivitaStore.write([
    { ...dati, createdAt: ora, aggiornatoAt: ora, creatoDaId: chi?.id, creatoDaNome: chi?.nome },
    ...tutte,
  ]);
  return true;
}

/** Spunta «fatto» la scadenza una tantum di un'attività (anche in calendario). */
export function spuntaUnaTantum(a: AttivitaScadenza, fattoIl: string, riferimento?: string) {
  const chi = chiSeiAdesso();
  scriviEsecuzione({
    id: `${a.id}__U`,
    attivitaId: a.id,
    titolo: a.titolo,
    area: a.area,
    periodo: "U",
    scadenza: a.data ?? fattoIl.slice(0, 10),
    stato: "fatto",
    fattoIl,
    fattoDaId: chi?.id,
    fattoDaNome: chi?.nome,
    riferimento: riferimento?.trim() || undefined,
    importo: a.importo,
  });
  applicaCompitiScadenziario({ fatti: [{ id: idCompito(a.id, "U"), fatto: true }] });
}

/** Toglie la spunta della scadenza una tantum (torna da fare, anche in calendario). */
export function togliSpuntaUnaTantum(attivitaId: string) {
  const key = `${attivitaId}__U`;
  if (!esecuzioniStore.read().some((e) => e.id === key)) return;
  esecuzioniStore.write(esecuzioniStore.read().filter((e) => e.id !== key));
  applicaCompitiScadenziario({ fatti: [{ id: idCompito(attivitaId, "U"), fatto: false }] });
}

function scriviEsecuzione(e: EsecuzioneScadenza) {
  const tutte = esecuzioniStore.read().filter((x) => x.id !== e.id);
  esecuzioniStore.write([e, ...tutte]);
}

// ── IL CALENDARIO: un compito per ogni scadenza intestata ────────────────
/** Quanti giorni avanti si mettono i compiti nei calendari. */
export const GIORNI_AVANTI = 60;
/** Fin dove si guarda indietro per le scadenze non fatte (in ritardo). */
const GIORNI_INDIETRO = 365;
export const PREFISSO_COMPITO = "scadenza:";
/** L'id del compito è fisso: due finestre aperte scrivono la stessa riga. */
export const idCompito = (attivitaId: string, periodo: string) =>
  `${PREFISSO_COMPITO}${attivitaId}:${periodo}`;
/** Nel compito si ricorda la data di scadenza calcolata (nel campo libero
 *  della cadenza: i compiti dello scadenziario non sono una serie). Se la
 *  persona sposta il compito nel suo calendario, il CRM non glielo rimette
 *  a posto; lo riallinea solo se cambia la REGOLA della scadenza. */
const SEGNO_DATA = "scadenziario:";

/**
 * TIENE ALLINEATI I COMPITI DEI CALENDARI CON LO SCADENZIARIO. Gira solo nel
 * CRM di Stefano, ogni volta che cambia qualcosa:
 *  · per ogni scadenza da fare (dei prossimi 60 giorni, o in ritardo) con
 *    un responsabile → il suo compito, nel giorno della scadenza;
 *  · regola cambiata, responsabile cambiato → il compito si aggiorna;
 *  · attività cancellata, in pausa, «non dovuto», responsabile tolto → il
 *    compito ancora da fare se ne va;
 *  · compito spuntato in calendario → la scadenza risulta fatta qui (e
 *    tolta la spunta in calendario, torna da fare).
 */
export function allineaCompitiScadenziario(): {
  creati: number;
  aggiornati: number;
  tolti: number;
  fattiDaCalendario: number;
} {
  const esito = { creati: 0, aggiornati: 0, tolti: 0, fattiDaCalendario: 0 };
  const compiti = elencoCompiti();
  const attivita = attivitaStore.read();
  const esecuzioni = mappaEsecuzioni(esecuzioniStore.read());
  const t0 = oggi0();
  const from = addDays(t0, -GIORNI_INDIETRO);
  const to = addDays(t0, GIORNI_AVANTI);
  const nostri = new Map(
    compiti.filter((c) => c.id.startsWith(PREFISSO_COMPITO)).map((c) => [c.id, c]),
  );

  // 1) dal calendario allo scadenziario: le spunte fatte dalle persone
  const nuoveEsecuzioni: EsecuzioneScadenza[] = [];
  const daTogliereEsec = new Set<string>();
  for (const c of nostri.values()) {
    const resto = c.id.slice(PREFISSO_COMPITO.length);
    const i = resto.lastIndexOf(":");
    if (i < 0) continue;
    const attivitaId = resto.slice(0, i);
    const periodo = resto.slice(i + 1);
    const a = attivita.find((x) => x.id === attivitaId);
    if (!a) continue;
    const key = `${attivitaId}__${periodo}`;
    const exec = esecuzioni.get(key);
    if (c.fatto && !exec) {
      nuoveEsecuzioni.push({
        id: key,
        attivitaId,
        titolo: a.titolo,
        area: a.area,
        periodo,
        scadenza: (c.serieCadenza ?? "").startsWith(SEGNO_DATA)
          ? c.serieCadenza!.slice(SEGNO_DATA.length)
          : c.entroData.slice(0, 10),
        stato: "fatto",
        fattoIl: c.conclusoAt ?? new Date().toISOString(),
        fattoDaId: c.assegnatoA,
        fattoDaNome: c.assegnatoNome,
        importo: a.importo,
        nota: "Spuntato dal calendario",
      });
      esito.fattiDaCalendario += 1;
    } else if (
      !c.fatto &&
      exec?.stato === "fatto" &&
      c.aggiornatoAt &&
      c.aggiornatoAt > exec.fattoIl
    ) {
      // tolta la spunta in calendario DOPO la spunta qui: torna da fare
      daTogliereEsec.add(key);
    }
  }
  if (nuoveEsecuzioni.length || daTogliereEsec.size) {
    const ids = new Set(nuoveEsecuzioni.map((e) => e.id));
    esecuzioniStore.write([
      ...nuoveEsecuzioni,
      ...esecuzioniStore
        .read()
        .filter((e) => !ids.has(e.id) && !daTogliereEsec.has(e.id)),
    ]);
    for (const e of nuoveEsecuzioni) esecuzioni.set(e.id, e);
    for (const k of daTogliereEsec) esecuzioni.delete(k);
  }

  // 2) dallo scadenziario al calendario
  const voluti = new Map<string, Omit<Compito, "createdAt">>();
  for (const a of attivita) {
    if (!a.responsabileId) continue;
    for (const o of occorrenze(a, from, to, esecuzioni)) {
      if (o.status === "non_dovuto") continue;
      // le fatte servono solo se il compito c'è già (per spuntarlo)
      const id = idCompito(a.id, o.periodo);
      if (o.status === "fatto" && !nostri.has(id)) continue;
      voluti.set(id, {
        id,
        titolo: `📅 ${a.titolo}`,
        entroData: o.date.toISOString(),
        assegnatoA: a.responsabileId,
        assegnatoNome: a.responsabileNome,
        collegatoTipo: a.collegatoTipo,
        collegatoId: a.collegatoId,
        collegatoNome: a.collegatoNome,
        aziendaId: a.aziendaId,
        aziendaNome: a.aziendaNome,
        cliente: a.collegatoNome ?? a.aziendaNome ?? a.controparte,
        note: [
          "Dallo scadenziario",
          a.area,
          a.controparte,
          a.importo != null
            ? a.importo.toLocaleString("it-IT", { style: "currency", currency: "EUR" })
            : "",
          a.note,
        ]
          .filter(Boolean)
          .join(" · "),
        serieCadenza: `${SEGNO_DATA}${o.due}`,
        fatto: o.status === "fatto",
        conclusoAt: o.status === "fatto" ? (o.exec?.fattoIl ?? undefined) : undefined,
        creatoDaId: STEFANO_ID,
        creatoDaNome: "Scadenziario",
      });
    }
  }

  const aggiunti: Compito[] = [];
  const aggiornati: { id: string; patch: Partial<Compito> }[] = [];
  const togli: string[] = [];
  const ora = new Date().toISOString();
  for (const [id, v] of voluti) {
    const c = nostri.get(id);
    if (!c) {
      aggiunti.push({ ...v, createdAt: ora } as Compito);
      continue;
    }
    const patch: Partial<Compito> = {};
    if (c.titolo !== v.titolo) patch.titolo = v.titolo;
    if (c.assegnatoA !== v.assegnatoA) {
      patch.assegnatoA = v.assegnatoA;
      patch.assegnatoNome = v.assegnatoNome;
    }
    if (c.note !== v.note) patch.note = v.note;
    // legata a un'altra azienda, a un altro contatto o a un altro testo
    for (const k of ["collegatoTipo", "collegatoId", "collegatoNome", "aziendaId", "aziendaNome", "cliente"] as const)
      if (c[k] !== v[k]) Object.assign(patch, { [k]: v[k] });
    // la REGOLA è cambiata (data calcolata diversa da quella ricordata):
    // il compito va al giorno nuovo. Se l'ha spostato la persona, resta.
    if (c.serieCadenza !== v.serieCadenza) {
      patch.serieCadenza = v.serieCadenza;
      patch.entroData = v.entroData;
    }
    if (c.fatto !== v.fatto) {
      patch.fatto = v.fatto;
      patch.conclusoAt = v.fatto ? (v.conclusoAt ?? ora) : undefined;
    }
    if (Object.keys(patch).length) aggiornati.push({ id, patch });
  }
  for (const [id, c] of nostri) {
    if (voluti.has(id) || c.fatto) continue;
    // da fare ma non più voluto: attività cancellata o in pausa, regola
    // cambiata, «non dovuto», responsabile tolto
    togli.push(id);
  }
  esito.creati = aggiunti.length;
  esito.aggiornati = aggiornati.length;
  esito.tolti = togli.length;
  if (aggiunti.length || aggiornati.length || togli.length)
    applicaCompitiScadenziario({ aggiunti, aggiornati, togli });
  return esito;
}

// ── EXPORT (come la pagina di prima: JSON e CSV) ────────────────────────
export function esportaJson(): string {
  return JSON.stringify(
    {
      schema: "scadenziario-scalaweb/v1",
      esportato_il: new Date().toISOString(),
      scadenze_attivita: attivitaStore.read(),
      scadenze_esecuzioni: esecuzioniStore.read(),
    },
    null,
    2,
  );
}

export function esportaCsv(cosa: "attivita" | "esecuzioni"): string {
  const righe: Record<string, unknown>[] =
    cosa === "attivita" ? attivitaStore.read() : esecuzioniStore.read();
  const colonne =
    cosa === "attivita"
      ? ["id", "titolo", "area", "frequenza", "giorno", "giornoSettimana", "nth", "mesi", "data", "responsabileNome", "collegatoTipo", "collegatoNome", "aziendaNome", "controparte", "importo", "provaRichiesta", "note", "attiva", "dal", "createdAt", "aggiornatoAt"]
      : ["id", "attivitaId", "titolo", "area", "periodo", "scadenza", "stato", "fattoIl", "fattoDaNome", "riferimento", "importo", "nota"];
  const esc = (v: unknown) => {
    if (v == null) return "";
    if (Array.isArray(v)) v = v.join("|");
    if (typeof v === "number") v = String(v).replace(".", ",");
    if (typeof v === "boolean") v = v ? "si" : "no";
    const s = String(v);
    return /[;"\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return (
    "﻿" +
    [colonne.join(";"), ...righe.map((r) => colonne.map((c) => esc(r[c])).join(";"))].join("\r\n")
  );
}

/** L'AZIENDA RINOMINATA (13/10/2026): le scadenze legate all'azienda
 *  prendono il nome nuovo. Prima lo scadenziario rimetteva il nome
 *  vecchio sui suoi compiti a ogni giro (li ricopia dall'attività). */
export function rinominaAziendaInScadenziario(
  aziendaId: string,
  nuovo: string,
  vecchio: string,
  prova = false,
): number {
  const { next, n } = rinominaInElenco(
    attivitaStore.read(),
    aziendaId,
    nuovo,
    vecchio,
    CAMPI_AZIENDA,
  );
  if (n > 0 && !prova) attivitaStore.write(next);
  return n;
}

/** L'UNIONE DI DUE AZIENDE (13/10/2026): le scadenze del doppione passano
 *  all'azienda che resta. */
export function spostaAziendaInScadenziario(
  daId: string,
  inId: string,
  nome: string,
  prova = false,
): number {
  const { next, n } = spostaInElenco(attivitaStore.read(), daId, inId, nome, CODICI_AZIENDA);
  if (n > 0 && !prova) attivitaStore.write(next);
  return n;
}
