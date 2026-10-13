"use client";
import { spostaInElenco, CODICI_AZIENDA } from "@/lib/nome-azienda-copie";
import { rinominaInElenco, CAMPI_AZIENDA } from "@/lib/nome-azienda-copie";

// Store LOCALE degli appuntamenti fissati dal calendario (eventi propri del
// calendario, distinti dagli appuntamenti dei contatti). Diventerà `events`.
import { useSyncExternalStore } from "react";
import type { Argomento } from "@/lib/argomenti";
import {
  dateRicorrenti,
  idCopiaSerie,
  quanteSenzaFine,
  MESI_AVANTI_SENZA_FINE,
  type Cadenza,
} from "@/lib/ricorrenze";
import { salvaLocale, leggiLocale, rimuoviLocale, onScrittaAltrove } from "@/lib/storage-sicuro";
import { timbra } from "@/lib/timbro";
import { addNotifica } from "@/lib/notifiche-store";
import { registraSpunta } from "@/lib/modifiche-store";

export type Evento = Argomento & {
  id: string;
  titolo: string;
  quando: string; // ISO data/ora
  // `collegato*` (da Argomento) dice a COSA è legato: azienda, contatto,
  // servizio, preventivo o voce di preventivo. `contatto*` resta l'aggancio
  // all'azienda, ricavato dall'argomento.
  contattoId?: string;
  contattoNome?: string;
  // ── LA SERIE (08/09/2026) ──────────────────────────────────────────
  // Le ripetizioni sono COPIE vere, non una regola srotolata a video: una
  // si spunta, porta le ore, ha le sue note. Questo è il filo che le tiene
  // insieme, e serve a due cose: cancellare tutta la serie in un colpo, e
  // allungare da sola quella «senza fine».
  serieId?: string;
  /** ogni quanto si ripete: serve a prolungare le serie senza fine */
  serieCadenza?: string;
  /** vero = non ha una fine decisa: il CRM la tiene avanti nel tempo */
  serieSenzaFine?: boolean;
  /**
   * QUANTO DURA, in minuti (24/09/2026, segnalazione dell'utente).
   * Prima un appuntamento era solo un istante: il calendario non sapendo
   * quanto durasse lo disegnava sempre alto uguale, e una riunione di tre
   * ore occupava lo spazio di mezz'ora. Ora la durata si sceglie nella
   * scheda e si corregge trascinando il bordo di sotto del blocco, come
   * si fa da sempre con gli step dei progetti.
   * Senza indicazione vale un'ora: è quello che valevano tutti prima.
   */
  minuti?: number;
  personaIds?: string[]; // partecipanti (team)
  personaNomi?: string[];
  /** LE ORE DI CIASCUNO (12/10/2026, richiesta dell'utente: «ognuno
   *  dovrebbe mettere le sue ore»): minuti per partecipante. Chi non ne ha
   *  vale la durata dell'appuntamento. Contano nei report dei clienti. */
  minutiPersone?: Record<string, number>;
  note?: string;
  creatoDaId?: string;
  creatoDaNome?: string;
  fatto: boolean;
  createdAt: string;
  /** Quando è stata cambiata l ultima volta: la mette write() da sé
   *  (vedi timbro.ts). Serve a capire quale copia è la più fresca. */
  aggiornatoAt?: string;
};

const KEY = "crm-eventi";
const EMPTY: Evento[] = [];
let cache: Evento[] | null = null;
const listeners = new Set<() => void>();
// un'altra scheda ha scritto: si butta la copia in memoria e si rilegge
onScrittaAltrove(KEY, () => {
  cache = null;
  listeners.forEach((l) => l());
});

function read(): Evento[] {
  if (cache) return cache;
  if (typeof window === "undefined") return EMPTY;
  try {
    cache = JSON.parse(leggiLocale(KEY) || "[]") as Evento[];
  } catch {
    cache = [];
  }
  return cache;
}

function write(next: Evento[]) {
  // si timbra quello che è cambiato davvero, prima di sostituire la copia
  // in memoria: `read()` qui dà ancora lo stato di un attimo fa
  const timbrati = timbra(read(), next);
  cache = timbrati;
  if (typeof window !== "undefined") {
    salvaLocale(KEY, JSON.stringify(timbrati));
  }
  listeners.forEach((l) => l());
}

/** Quanto dura un appuntamento di fabbrica: un'ora, come gli step. */
export const DURATA_EVENTO_DEFAULT = 60;

/** La durata dell'appuntamento in minuti. Zero è un valore vero (un
 *  promemoria senza spessore), quindi si guarda il tipo e non la verità. */
export function durataEvento(e: { minuti?: number }): number {
  return typeof e.minuti === "number" && e.minuti >= 0
    ? e.minuti
    : DURATA_EVENTO_DEFAULT;
}

export function addEvento(e: Omit<Evento, "id" | "createdAt" | "fatto">) {
  const item: Evento = {
    ...e,
    id: crypto.randomUUID(),
    fatto: false,
    createdAt: new Date().toISOString(),
  };
  write([item, ...read()]);
  // Notifica alle persone coinvolte (tranne chi lo ha creato).
  const dest = (item.personaIds ?? []).filter((id) => id !== item.creatoDaId);
  if (dest.length > 0) {
    addNotifica({
      tipo: "evento",
      testo: `${item.creatoDaNome ?? "Qualcuno"} ti ha coinvolto in: ${item.titolo}`,
      daNome: item.creatoDaNome,
      perIds: dest,
      href: "/calendario",
    });
  }
  // torna l'impegno appena creato: serve a chi deve ricordarsene l'id
  // (le comunicazioni che vanno in agenda, 21/09/2026)
  return item;
}

/**
 * DUPLICA UN APPUNTAMENTO su un altro giorno e orario (24/09/2026,
 * richiesta dell'utente: «tutto ciò che va a calendario si deve poter
 * duplicare», come già si fa col tasto destro sugli step dei progetti).
 *
 * La copia è un impegno nuovo di zecca: nasce da fare, fuori dalla serie
 * di quello originale — se no cancellando la serie sparirebbe anche lei —
 * e tiene titolo, partecipanti, argomento, note e durata. Torna la copia,
 * così chi chiama può aprirla.
 */
export function duplicaEvento(
  id: string,
  dati: {
    quando: string;
    minuti?: number;
    /** CHI LO FA (12/10/2026): se mancano, gli stessi dell'originale */
    personaIds?: string[];
    personaNomi?: string[];
  },
): Evento | null {
  const orig = read().find((e) => e.id === id);
  if (!orig) return null;
  const {
    id: _id,
    createdAt: _createdAt,
    fatto: _fatto,
    serieId: _serieId,
    serieCadenza: _serieCadenza,
    serieSenzaFine: _serieSenzaFine,
    // le ore di ciascuno sono di QUELL'appuntamento, non della copia
    minutiPersone: _minutiPersone,
    ...resto
  } = orig;
  return addEvento({
    ...resto,
    quando: dati.quando,
    minuti: dati.minuti ?? orig.minuti,
    ...(dati.personaIds
      ? { personaIds: dati.personaIds, personaNomi: dati.personaNomi }
      : {}),
  });
}

/**
 * ESCE DALL'APPUNTAMENTO, SENZA TOGLIERLO AGLI ALTRI (24/09/2026,
 * richiesta dell'utente).
 *
 * «Se una cosa la vedono in più persone e uno la elimina dal proprio
 * calendario, che si elimini solo dal suo: saranno gli altri a toglierla
 * dai loro». Quindi qui non si cancella niente — si toglie una persona
 * dai partecipanti, e l'impegno resta a chi è rimasto.
 *
 * Se però non resta più nessuno, l'impegno non ha più un calendario in
 * cui stare: allora si cancella davvero, e la cancellazione passa dalla
 * strada normale (quindi lascia la sua lapide).
 *
 * Torna quanti partecipanti restano, o -1 se l'impegno non esiste.
 */
export function esciDaEvento(id: string, personaId: string): number {
  const e = read().find((x) => x.id === id);
  if (!e) return -1;
  const ids = e.personaIds ?? [];
  const posto = ids.indexOf(personaId);
  if (posto < 0) return ids.length;
  const restano = ids.filter((x) => x !== personaId);
  if (restano.length === 0) {
    removeEvento(id);
    return 0;
  }
  const nomi = e.personaNomi ?? [];
  updateEvento(id, {
    personaIds: restano,
    // i nomi sono la fotografia degli id, nello stesso ordine: si toglie
    // quello nella stessa posizione, non quello che «somiglia»
    personaNomi: nomi.length === ids.length
      ? nomi.filter((_, i) => i !== posto)
      : nomi,
  });
  return restano.length;
}

/** Modifica un impegno (usata dal calendario per spostarlo trascinandolo). */
export function updateEvento(id: string, patch: Partial<Evento>) {
  const prima = read().find((e) => e.id === id);
  write(read().map((e) => (e.id === id ? { ...e, ...patch } : e)));
  if (prima && patch.fatto !== undefined && !!patch.fatto !== !!prima.fatto)
    spuntaEvento(prima, !!patch.fatto);
}

export function toggleEventoFatto(id: string) {
  const prima = read().find((e) => e.id === id);
  write(read().map((e) => (e.id === id ? { ...e, fatto: !e.fatto } : e)));
  if (prima) spuntaEvento(prima, !prima.fatto);
}

/**
 * CHI PARTECIPA, ANCHE DOPO (12/10/2026, richiesta dell'utente: «Kristal ha
 * creato un appuntamento con Diletta, dopo un giorno vuole far partecipare
 * anche me ma non si può più»). Si cambiano i partecipanti di un impegno
 * già in calendario; chi entra adesso riceve la notifica, come alla
 * creazione. Le ore di chi esce non contano più.
 */
export function cambiaPartecipanti(
  id: string,
  ids: string[],
  nomi: string[],
  chi?: { id?: string; nome?: string } | null,
) {
  const prima = read().find((e) => e.id === id);
  if (!prima) return;
  const nuovi = ids.filter(
    (x) => !(prima.personaIds ?? []).includes(x) && x !== chi?.id,
  );
  const ore = Object.fromEntries(
    Object.entries(prima.minutiPersone ?? {}).filter(([k]) => ids.includes(k)),
  );
  write(
    read().map((e) =>
      e.id === id
        ? {
            ...e,
            personaIds: ids.length ? ids : undefined,
            personaNomi: ids.length ? nomi : undefined,
            minutiPersone: Object.keys(ore).length ? ore : undefined,
          }
        : e,
    ),
  );
  if (nuovi.length > 0)
    addNotifica({
      tipo: "evento",
      testo: `${chi?.nome ?? "Qualcuno"} ti ha aggiunto a: ${prima.titolo}`,
      daNome: chi?.nome,
      perIds: nuovi,
      href: "/calendario",
    });
}

/** Le ore di un partecipante (vuoto = la durata dell'appuntamento). */
export function orePartecipante(id: string, personaId: string, minuti: number | null) {
  write(
    read().map((e) => {
      if (e.id !== id) return e;
      const tutte = { ...(e.minutiPersone ?? {}) };
      if (minuti == null) delete tutte[personaId];
      else tutte[personaId] = minuti;
      return {
        ...e,
        minutiPersone: Object.keys(tutte).length ? tutte : undefined,
      };
    }),
  );
}

/** Le ore che contano per un partecipante. */
export function minutiDi(e: Evento, personaId: string): number {
  const m = e.minutiPersone?.[personaId];
  return typeof m === "number" && m >= 0 ? m : durataEvento(e);
}

/** La spunta nel diario (12/10/2026): chi l'ha messa o tolta, e quando. */
function spuntaEvento(e: Evento, fatto: boolean) {
  registraSpunta({
    tipo: "evento",
    riferimentoId: e.id,
    titolo: e.titolo,
    cliente: e.aziendaNome ?? e.contattoNome,
    fatto,
  });
}

/**
 * LA SERIE INTERA (08/09/2026, «come fa Outlook»).
 *
 * Si toglie quello che deve ancora succedere. Quelli GIÀ CONCLUSI restano:
 * portano le ore fatte e i report le contano — cancellarli vorrebbe dire
 * riscrivere il lavoro di qualcuno. Torna quanti ne ha tolti.
 */
/**
 * ALLUNGA DA SÉ LE SERIE SENZA FINE (08/09/2026).
 * Stesso ragionamento dei compiti — vedi il commento lungo in
 * compiti-store.ts: si toccano solo i propri, e l'id della copia è
 * ricavato da serie + giorno perché due browser della stessa persona
 * scrivano la stessa riga e non due doppioni.
 */
export function prolungaSerieEventi(chiSeiId?: string): number {
  if (!chiSeiId) return 0;
  const tutti = read();
  const oggi = new Date();
  const soglia = new Date(oggi);
  soglia.setMonth(soglia.getMonth() + MESI_AVANTI_SENZA_FINE / 2);
  const traguardo = new Date(oggi);
  traguardo.setMonth(traguardo.getMonth() + MESI_AVANTI_SENZA_FINE);

  const gia = new Set(tutti.map((e) => e.id));
  const nuovi: Evento[] = [];

  const serie = new Map<string, Evento[]>();
  tutti.forEach((e) => {
    if (!e.serieSenzaFine || !e.serieId || !e.serieCadenza) return;
    // è mio? vale chi partecipa; senza partecipanti, vale chi l'ha creato
    const mio = e.personaIds?.length
      ? e.personaIds.includes(chiSeiId)
      : e.creatoDaId === chiSeiId;
    if (!mio) return;
    const lista = serie.get(e.serieId);
    if (lista) lista.push(e);
    else serie.set(e.serieId, [e]);
  });

  serie.forEach((copie, serieId) => {
    const ordinate = [...copie].sort(
      (a, b) => +new Date(a.quando) - +new Date(b.quando),
    );
    const ultima = ordinate[ordinate.length - 1];
    const fine = new Date(ultima.quando);
    if (Number.isNaN(fine.getTime()) || fine >= soglia) return;

    const cadenza = ultima.serieCadenza as Cadenza;
    // quante bastano a coprire due anni con questa cadenza, più un margine
    const passi = dateRicorrenti(
      fine,
      cadenza,
      quanteSenzaFine(cadenza) + 4,
    ).filter((d) => d > fine && d <= traguardo);
    passi.forEach((giorno) => {
      const id = idCopiaSerie(serieId, giorno);
      if (gia.has(id)) return;
      gia.add(id);
      nuovi.push({
        ...ultima,
        id,
        quando: giorno.toISOString(),
        fatto: false,
        createdAt: new Date().toISOString(),
      });
    });
  });

  if (nuovi.length === 0) return 0;
  write([...nuovi, ...tutti]);
  return nuovi.length;
}

export function removeSerieEventi(serieId: string): number {
  const prima = read();
  const dopo = prima.filter((e) => !(e.serieId === serieId && !e.fatto));
  write(dopo);
  return prima.length - dopo.length;
}

/** Quanti ne restano da fare in questa serie (per la domanda a schermo). */
export function contaSerieEventi(serieId: string): number {
  return read().filter((e) => e.serieId === serieId && !e.fatto).length;
}

export function removeEvento(id: string) {
  write(read().filter((e) => e.id !== id));
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

export function useEventi(): Evento[] {
  return useSyncExternalStore(
    subscribe,
    () => read(),
    () => EMPTY,
  );
}

/** L'AZIENDA RINOMINATA (13/10/2026): il nome nuovo anche in gli appuntamenti.
 *  Con `prova` conta soltanto (il riquadro di conferma lo mostra prima). */
export function rinominaAziendaInEventi(
  aziendaId: string,
  nuovo: string,
  vecchio: string,
  prova = false,
): number {
  const { next, n } = rinominaInElenco(read(), aziendaId, nuovo, vecchio, [...CAMPI_AZIENDA, { id: "contattoId", nome: "contattoNome" }]);
  if (n > 0 && !prova) write(next);
  return n;
}

/** L'UNIONE DI DUE AZIENDE (13/10/2026): gli appuntamenti del doppione passano
 *  all'azienda che resta. Con `prova` conta soltanto. */
export function spostaAziendaInEventi(
  daId: string,
  inId: string,
  nome: string,
  prova = false,
): number {
  const { next, n } = spostaInElenco(read(), daId, inId, nome, [...CODICI_AZIENDA, { id: "contattoId", nome: "contattoNome" }]);
  if (n > 0 && !prova) write(next);
  return n;
}
