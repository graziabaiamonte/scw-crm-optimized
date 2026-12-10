"use client";

// Store LOCALE del FEED NOTIFICHE (stile vtenext): "X ha assegnato a te Y".
// Ogni voce ha i destinatari e lo stato letto PER PERSONA; entrare nella
// voce la segna come letta anche senza gestirla.
import { useSyncExternalStore } from "react";
import { salvaLocale, leggiLocale, rimuoviLocale, onScrittaAltrove } from "@/lib/storage-sicuro";

export type TipoNotifica =
  | "task"
  | "compito"
  | "nota"
  | "evento"
  | "ticket"
  | "azienda"
  | "contatto"
  | "servizio"
  | "preventivo"
  | "password";

export const TIPO_NOTIFICA_LABELS: Record<TipoNotifica, string> = {
  task: "Task",
  compito: "Compito",
  nota: "Nota",
  evento: "Evento",
  ticket: "Notifica",
  azienda: "Azienda",
  contatto: "Contatto",
  servizio: "Prodotto/Servizio",
  preventivo: "Preventivo",
  password: "Password",
};

export type Notifica = {
  id: string;
  tipo: TipoNotifica;
  testo: string; // es. "Gianluca ti ha assegnato: Restyling sito ACME"
  daNome?: string;
  perIds: string[]; // destinatari (persone del team)
  gruppoNome?: string; // se assegnata via gruppo
  href?: string; // dove porta "Dettagli"
  /** Impronta anti-doppione per le notifiche AUTOMATICHE (es. la ricorrenza
   *  di un contatto: una all'anno e basta). Le notifiche a mano non la hanno. */
  chiave?: string;
  lettoDa: string[]; // chi l'ha letta
  createdAt: string;
};

const KEY = "crm-notifiche";
const EMPTY: Notifica[] = [];
let cache: Notifica[] | null = null;
const listeners = new Set<() => void>();
// un'altra scheda ha scritto: si butta la copia in memoria e si rilegge
onScrittaAltrove(KEY, () => {
  cache = null;
  listeners.forEach((l) => l());
});

function read(): Notifica[] {
  if (cache) return cache;
  if (typeof window === "undefined") return EMPTY;
  try {
    cache = JSON.parse(leggiLocale(KEY) || "[]") as Notifica[];
  } catch {
    cache = [];
  }
  return cache;
}

function write(next: Notifica[]) {
  cache = next;
  if (typeof window !== "undefined") {
    salvaLocale(KEY, JSON.stringify(next));
  }
  listeners.forEach((l) => l());
}

export function addNotifica(
  n: Omit<Notifica, "id" | "createdAt" | "lettoDa">,
  /** id fisso: due browser che creano la stessa notifica automatica nello
   *  stesso momento scrivono la STESSA riga, non due doppioni */
  idFisso?: string,
) {
  if (n.perIds.length === 0) return;
  const item: Notifica = {
    ...n,
    id: idFisso ?? crypto.randomUUID(),
    lettoDa: [],
    createdAt: new Date().toISOString(),
  };
  // Le più recenti in cima; teniamo al massimo 200 voci.
  // 16/10/2026: si ORDINA per data prima di tagliare. L'elenco scaricato dal
  // database arriva in ordine di id (casuale): il taglio buttava via le
  // notifiche con l'id «più alto» — anche appena nate, e sempre gli avvisi
  // dei contratti («scadenza-contratto:…») — e la sincronizzazione le
  // cancellava poi dal database per tutti.
  write(
    [item, ...read()]
      .sort((a, b) => (b.createdAt ?? "").localeCompare(a.createdAt ?? ""))
      .slice(0, 200),
  );
}

/**
 * Aggiunge la notifica SOLO se non esiste già una voce con la stessa chiave:
 * è il lucchetto delle notifiche automatiche (ricorrenze), che altrimenti
 * rispunterebbero a ogni apertura del CRM.
 */
export function addNotificaSeNuova(
  chiave: string,
  n: Omit<Notifica, "id" | "createdAt" | "lettoDa" | "chiave">,
  idFisso?: string,
) {
  if (read().some((x) => x.chiave === chiave || (idFisso && x.id === idFisso)))
    return;
  addNotifica(
    { ...n, chiave } as Omit<Notifica, "id" | "createdAt" | "lettoDa">,
    idFisso,
  );
}

/** Rimette una notifica da leggere PER TUTTI i destinatari. */
export function segnaNonLettaPerTutti(id: string) {
  if (!read().some((n) => n.id === id && n.lettoDa.length > 0)) return;
  write(read().map((n) => (n.id === id ? { ...n, lettoDa: [] } : n)));
}

/** Segna come lette PER TUTTI i destinatari le notifiche automatiche la cui
 *  chiave comincia così (es. gli avvisi di un contratto appena rinnovato:
 *  non c'è più niente da fare per nessuno). */
export function segnaLettePerTutti(prefissoChiave: string) {
  let cambiate = false;
  const next = read().map((n) => {
    if (!n.chiave?.startsWith(prefissoChiave)) return n;
    const mancano = n.perIds.filter((p) => !n.lettoDa.includes(p));
    if (mancano.length === 0) return n;
    cambiate = true;
    return { ...n, lettoDa: [...n.lettoDa, ...mancano] };
  });
  if (cambiate) write(next);
}

export function segnaNotificaLetta(id: string, personaId: string) {
  write(
    read().map((n) =>
      n.id === id && !n.lettoDa.includes(personaId)
        ? { ...n, lettoDa: [...n.lettoDa, personaId] }
        : n,
    ),
  );
}

/** Rimette una notifica tra quelle DA LEGGERE. */
export function segnaNotificaNonLetta(id: string, personaId: string) {
  write(
    read().map((n) =>
      n.id === id
        ? { ...n, lettoDa: n.lettoDa.filter((x) => x !== personaId) }
        : n,
    ),
  );
}

/** Letta/non letta con un colpo solo (il pallino fa da interruttore). */
export function cambiaStatoLettura(
  id: string,
  personaId: string,
  letta: boolean,
) {
  if (letta) segnaNotificaLetta(id, personaId);
  else segnaNotificaNonLetta(id, personaId);
}

/**
 * FUORI DALLA CAMPANA (04/12/2026, richiesta dell'utente): gli avvisi delle
 * scadenze dei contratti non si vedono più nella campana. La notifica però
 * resta: è lei che ricorda il «Visto» della fascia gialla ⏳ in cima alle
 * pagine (avvisi-scadenza-contratti), che c'è ancora. Per questo i
 * «segna tutte lette / non lette» della campana non la toccano.
 * Il prefisso è quello di `chiaveAvviso` in scadenze-contratti.
 */
export const fuoriDallaCampana = (n: Notifica) =>
  n.id.startsWith("scadenza-contratto:");

/**
 * 📣 È UNA COMUNICAZIONE? (08/12/2026, richiesta della Proprietà: «aggiungi
 * uno stiker per le comunicazioni, così le abbiamo sempre sotto controllo»).
 * Le notifiche delle Comunicazioni (nuova, assegnata, commentata) portano
 * alla loro scheda in /assistenza: quelle vanno nello stiker 📣, non nella
 * campana. Il tipo «ticket» da solo non basta: lo usano anche gli avvisi
 * della copia notturna e le risposte dei clienti ai piani, che restano 🔔.
 */
export const eComunicazione = (n: Notifica) =>
  n.tipo === "ticket" && /^\/assistenza\?apri=/.test(n.href ?? "");

/**
 * 🗂️ LE SCHEDE DELLA CAMPANA (10/12/2026, piano «stile Jira», task H1:
 * «avvisi in un posto solo»). Ogni notifica cade in una scheda sola:
 *  · Comunicazioni → quelle dello stiker 📣 (`eComunicazione`, la regola è
 *    una sola: lo stiker resta, come scorciatoia già filtrata);
 *  · Scadenze → gli avvisi automatici con una data di mezzo (scadenza di un
 *    progetto, rinnovi nati da un contratto, decisioni sui contratti in
 *    scadenza) e tutto ciò che porta a /scadenze o allo scadenziario;
 *  · Vendite → preventivi, aziende, contatti, prodotti, e ciò che porta alle
 *    loro pagine;
 *  · Produzione → tutto il resto: progetti, compiti, eventi, note, piani
 *    mensili, «ti ha aggiunto a…». È anche il ripiego per i tipi nuovi.
 * Si decide da `tipo`, `chiave` e `href`, senza campi nuovi né SQL.
 */
export type CategoriaAvviso = "produzione" | "vendite" | "comunicazioni" | "scadenze";

export const CATEGORIE_AVVISO: CategoriaAvviso[] = [
  "produzione",
  "vendite",
  "comunicazioni",
  "scadenze",
];

export const CATEGORIA_AVVISO_LABELS: Record<CategoriaAvviso, string> = {
  produzione: "Produzione",
  vendite: "Vendite",
  comunicazioni: "Comunicazioni",
  scadenze: "Scadenze",
};

const CHIAVI_SCADENZE = /^(scadenza-|rinnovo-|decisione:)/;
const PAGINE_SCADENZE = /^\/(scadenze|scadenziario)(\/|\?|$)/;
const PAGINE_VENDITE = /^\/(preventivi|vendita|vendite|contatti|aziende|prodotti|bandi)(\/|\?|$)/;

export function categoriaAvviso(n: Notifica): CategoriaAvviso {
  if (eComunicazione(n)) return "comunicazioni";
  const href = n.href ?? "";
  if (CHIAVI_SCADENZE.test(n.chiave ?? "") || CHIAVI_SCADENZE.test(n.id) || PAGINE_SCADENZE.test(href))
    return "scadenze";
  if (
    n.tipo === "preventivo" ||
    n.tipo === "azienda" ||
    n.tipo === "contatto" ||
    n.tipo === "servizio" ||
    PAGINE_VENDITE.test(href)
  )
    return "vendite";
  return "produzione";
}

/** `quali`: solo le notifiche di quello stiker (campana o comunicazioni) o
 *  di quella scheda della campana (es. `(n) => categoriaAvviso(n) === "vendite"`).
 *  Senza `quali`, tutte: chi la chiamava già così non cambia. */
export function segnaTutteLette(personaId: string, quali?: (n: Notifica) => boolean) {
  write(
    read().map((n) =>
      n.perIds.includes(personaId) &&
      !n.lettoDa.includes(personaId) &&
      !fuoriDallaCampana(n) &&
      (!quali || quali(n))
        ? { ...n, lettoDa: [...n.lettoDa, personaId] }
        : n,
    ),
  );
}

/** Rimette TUTTE le notifiche della persona tra quelle da leggere. */
export function segnaTutteNonLette(personaId: string, quali?: (n: Notifica) => boolean) {
  write(
    read().map((n) =>
      n.perIds.includes(personaId) && !fuoriDallaCampana(n) && (!quali || quali(n))
        ? { ...n, lettoDa: n.lettoDa.filter((x) => x !== personaId) }
        : n,
    ),
  );
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

// Le notifiche destinate a una persona (le più recenti prima).
export function useNotifiche(personaId: string | null): Notifica[] {
  const all = useSyncExternalStore(
    subscribe,
    () => read(),
    () => EMPTY,
  );
  if (!personaId) return EMPTY;
  return all.filter((n) => n.perIds.includes(personaId));
}
