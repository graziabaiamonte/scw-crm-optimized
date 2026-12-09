"use client";
import { spostaInElenco, CODICI_AZIENDA } from "@/lib/nome-azienda-copie";
import { rinominaInElenco, CAMPI_AZIENDA } from "@/lib/nome-azienda-copie";

// Store LOCALE dei COMPITI: attività da completare ENTRO una data (senza
// orario) — vivono nella banda "Giornata" del calendario. Li crea l'operativo
// prendendo in carico una TASK nata dal preventivo (o a mano dal calendario).
import { useSyncExternalStore } from "react";
import { salvaLocale, leggiLocale, rimuoviLocale, onScrittaAltrove } from "@/lib/storage-sicuro";
import { timbra } from "@/lib/timbro";
import { addNotifica } from "@/lib/notifiche-store";
import { registraSpunta } from "@/lib/modifiche-store";
import type { Argomento } from "@/lib/argomenti";
import {
  dateRicorrenti,
  idCopiaSerie,
  quanteSenzaFine,
  MESI_AVANTI_SENZA_FINE,
  type Cadenza,
} from "@/lib/ricorrenze";

export type VoceChecklist = { testo: string; fatto: boolean };

export type Compito = Argomento & {
  id: string;
  titolo: string;
  entroData: string; // ISO (solo data): il compito va fatto ENTRO questo giorno
  // (il vecchio `scadenzaMassima` è stato tolto: il compito lo si mette a
  // calendario nel giorno entro cui va fatto, non c'è nessun altro limite)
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
  assegnatoA?: string; // persona del team
  assegnatoNome?: string;
  /** «LO VEDONO» (19/10/2026, richiesta dell'utente): le persone aggiunte
   *  dalla scheda del calendario, che se lo trovano nel loro calendario.
   *  Colonne `anche_a` / `anche_nomi` (blocco 99). Vedi lo-vedono.ts. */
  ancheA?: string[];
  ancheNomi?: string[];
  cliente?: string;
  taskId?: string; // task/lavoro padre (la task contenitore da cui nasce)
  // ── Compiti nati da una TASK del preventivo ──
  preventivoId?: string; // preventivo di origine
  servizioCodice?: string;
  area?: string; // grafica | marketing | sviluppo
  oreStimate?: number; // dal tempo di realizzo (eventualmente ritoccato dall'Admin)
  oreEffettive?: number; // OBBLIGATORIE alla conclusione (per i report)
  conclusoAt?: string; // quando è stato concluso (per lo storico cliente)
  /** IN CORSO (09/12/2026, la Bacheca stile Jira): da quando qualcuno ci
   *  sta lavorando. Vuoto = da fare. Colonna `in_corso_dal` (blocco 166).
   *  Non c'entra con la conclusione, che resta quella della scheda. */
  inCorsoDal?: string;
  // ── CHECK-LIST DOPPIE (bloccanti) ──
  checklistAvvio?: VoceChecklist[]; // di AVVIO: senza compilarla non si procede
  checklistChiusura?: VoceChecklist[]; // di FINE: senza non si dà l'ok definitivo
  checklist?: VoceChecklist[]; // (legacy) unica checklist dei compiti vecchi:
  // viene trattata come checklist di chiusura
  note?: string;
  fatto: boolean;
  creatoDaId?: string;
  creatoDaNome?: string;
  createdAt: string;
  /** Quando è stata cambiata l ultima volta: la mette write() da sé
   *  (vedi timbro.ts). Serve a capire quale copia è la più fresca. */
  aggiornatoAt?: string;
};

// Check-list di AVVIO completa? Finché non lo è, il CRM non fa procedere
// col lavoro (né spuntare la chiusura, né concludere).
export function avvioCompleto(c: Compito): boolean {
  return !c.checklistAvvio || c.checklistAvvio.every((v) => v.fatto);
}

// Check-list di CHIUSURA completa? (comprende la checklist legacy)
export function chiusuraCompleta(c: Compito): boolean {
  const nuova = !c.checklistChiusura || c.checklistChiusura.every((v) => v.fatto);
  const legacy = !c.checklist || c.checklist.every((v) => v.fatto);
  return nuova && legacy;
}

const KEY = "crm-compiti";
const EMPTY: Compito[] = [];
let cache: Compito[] | null = null;
const listeners = new Set<() => void>();
// un'altra scheda ha scritto: si butta la copia in memoria e si rilegge
onScrittaAltrove(KEY, () => {
  cache = null;
  listeners.forEach((l) => l());
});

function read(): Compito[] {
  if (cache) return cache;
  if (typeof window === "undefined") return EMPTY;
  try {
    cache = JSON.parse(leggiLocale(KEY) || "[]") as Compito[];
  } catch {
    cache = [];
  }
  return cache;
}

function write(next: Compito[]) {
  // si timbra quello che è cambiato davvero, prima di sostituire la copia
  // in memoria: `read()` qui dà ancora lo stato di un attimo fa
  const timbrati = timbra(read(), next);
  cache = timbrati;
  if (typeof window !== "undefined") {
    salvaLocale(KEY, JSON.stringify(timbrati));
  }
  listeners.forEach((l) => l());
}

export function addCompito(c: Omit<Compito, "id" | "createdAt" | "fatto">) {
  const item: Compito = {
    ...c,
    id: crypto.randomUUID(),
    fatto: false,
    createdAt: new Date().toISOString(),
  };
  write([item, ...read()]);
  if (item.assegnatoA && item.assegnatoA !== item.creatoDaId) {
    addNotifica({
      tipo: "compito",
      testo: `${item.creatoDaNome ?? "Qualcuno"} ti ha assegnato il compito: ${item.titolo}`,
      daNome: item.creatoDaNome,
      perIds: [item.assegnatoA],
      href: "/calendario",
    });
  }
  return item;
}

/**
 * DUPLICA UN COMPITO su un'altra scadenza (24/09/2026, richiesta
 * dell'utente: «tutto ciò che va a calendario si deve poter duplicare»,
 * come già si fa con gli step dei progetti e con gli appuntamenti).
 *
 * La copia nasce DA FARE e pulita: niente ore effettive, niente data di
 * conclusione, e le check-list ripartono tutte da spuntare — se no si
 * porterebbe dietro il lavoro di quella di prima. Resta fuori dalla serie
 * dell'originale, altrimenti cancellando la serie sparirebbe anche lei.
 */
export function duplicaCompito(
  id: string,
  dati: { entroData: string; assegnatoA?: string; assegnatoNome?: string },
): Compito | null {
  const orig = read().find((c) => c.id === id);
  if (!orig) return null;
  const pulisci = (voci?: VoceChecklist[]) =>
    voci?.map((v) => ({ ...v, fatto: false }));
  const {
    id: _id,
    createdAt: _createdAt,
    fatto: _fatto,
    conclusoAt: _conclusoAt,
    oreEffettive: _oreEffettive,
    // 09/12/2026: la copia nasce DA FARE anche nella Bacheca
    inCorsoDal: _inCorsoDal,
    serieId: _serieId,
    serieCadenza: _serieCadenza,
    serieSenzaFine: _serieSenzaFine,
    ...resto
  } = orig;
  return addCompito({
    ...resto,
    entroData: dati.entroData,
    assegnatoA: dati.assegnatoA ?? orig.assegnatoA,
    assegnatoNome: dati.assegnatoNome ?? orig.assegnatoNome,
    checklistAvvio: pulisci(orig.checklistAvvio),
    checklistChiusura: pulisci(orig.checklistChiusura),
    checklist: pulisci(orig.checklist),
  });
}

export function updateCompito(id: string, patch: Partial<Compito>) {
  const prima = read().find((c) => c.id === id);
  write(read().map((c) => (c.id === id ? { ...c, ...patch } : c)));
  if (prima && patch.fatto !== undefined && !!patch.fatto !== !!prima.fatto)
    spuntaCompito(prima, !!patch.fatto);
}

/** La spunta nel diario (12/10/2026): chi l'ha messa o tolta, e quando. */
function spuntaCompito(c: Compito, fatto: boolean) {
  registraSpunta({
    tipo: "compito",
    riferimentoId: c.id,
    titolo: c.titolo,
    cliente: c.aziendaNome ?? c.cliente,
    fatto,
  });
}

export function toggleCompito(id: string) {
  const prima = read().find((c) => c.id === id);
  if (prima) spuntaCompito(prima, !prima.fatto);
  write(
    read().map((c) =>
      c.id === id
        ? {
            ...c,
            fatto: !c.fatto,
            conclusoAt: !c.fatto ? new Date().toISOString() : undefined,
          }
        : c,
    ),
  );
}

/**
 * IN CORSO / DA FARE dalla Bacheca (09/12/2026). Segna (o toglie) il
 * momento in cui qualcuno ha cominciato il compito. Un compito concluso
 * torna aperto: riaprirlo dalla bacheca vuol dire rimetterlo in lavoro.
 * La CONCLUSIONE non passa da qui ma dalla scheda del calendario, che
 * chiede check-list e ore effettive.
 */
export function setInCorsoCompito(id: string, inCorso: boolean) {
  const prima = read().find((c) => c.id === id);
  if (!prima) return;
  if (prima.fatto) spuntaCompito(prima, false);
  write(
    read().map((c) =>
      c.id === id
        ? {
            ...c,
            fatto: false,
            conclusoAt: undefined,
            inCorsoDal: inCorso
              ? (c.inCorsoDal ?? new Date().toISOString())
              : undefined,
          }
        : c,
    ),
  );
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
 *
 * Una serie «infinita» in realtà è un elenco di copie lungo due anni: qui
 * si controlla, a ogni accesso, se sta per finire, e nel caso si allunga
 * fino a coprire di nuovo due anni avanti. Chi lavora non se ne accorge.
 *
 * SI TOCCANO SOLO LE PROPRIE. Se ognuno allungasse le serie di tutti,
 * cinque browser scriverebbero le stesse righe: ognuno tiene avanti le
 * sue. E l'id della copia è ricavato da serie + giorno (non a caso), così
 * lo stesso utente col CRM aperto su due macchine scrive la stessa riga
 * invece di due doppioni.
 *
 * Torna quante copie ha aggiunto.
 */
export function prolungaSerieCompiti(chiSeiId?: string): number {
  if (!chiSeiId) return 0;
  const tutti = read();
  const oggi = new Date();
  // si interviene solo quando manca meno di un anno alla fine dell'elenco
  const soglia = new Date(oggi);
  soglia.setMonth(soglia.getMonth() + MESI_AVANTI_SENZA_FINE / 2);
  const traguardo = new Date(oggi);
  traguardo.setMonth(traguardo.getMonth() + MESI_AVANTI_SENZA_FINE);

  const gia = new Set(tutti.map((c) => c.id));
  const nuovi: Compito[] = [];

  const serie = new Map<string, Compito[]>();
  tutti.forEach((c) => {
    if (!c.serieSenzaFine || !c.serieId || !c.serieCadenza) return;
    // è mia? vale l'assegnazione; senza assegnato, vale chi l'ha creata
    const mia = c.assegnatoA
      ? c.assegnatoA === chiSeiId
      : c.creatoDaId === chiSeiId;
    if (!mia) return;
    const lista = serie.get(c.serieId);
    if (lista) lista.push(c);
    else serie.set(c.serieId, [c]);
  });

  serie.forEach((copie, serieId) => {
    const ordinate = [...copie].sort(
      (a, b) => +new Date(a.entroData) - +new Date(b.entroData),
    );
    const ultima = ordinate[ordinate.length - 1];
    const fine = new Date(ultima.entroData);
    if (Number.isNaN(fine.getTime()) || fine >= soglia) return;

    // si riparte dall'ultima e si va avanti fino a coprire il traguardo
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
      // la copia nuova nasce pulita: niente ore, niente spunte, niente
      // conclusione dell'occorrenza precedente
      nuovi.push({
        ...ultima,
        id,
        entroData: giorno.toISOString(),
        fatto: false,
        conclusoAt: undefined,
        oreEffettive: undefined,
        checklistAvvio: ultima.checklistAvvio?.map((v) => ({
          ...v,
          fatto: false,
        })),
        checklistChiusura: ultima.checklistChiusura?.map((v) => ({
          ...v,
          fatto: false,
        })),
        checklist: ultima.checklist?.map((v) => ({ ...v, fatto: false })),
        createdAt: new Date().toISOString(),
      });
    });
  });

  if (nuovi.length === 0) return 0;
  write([...nuovi, ...tutti]);
  return nuovi.length;
}

export function removeSerieCompiti(serieId: string): number {
  const prima = read();
  const dopo = prima.filter((c) => !(c.serieId === serieId && !c.fatto));
  write(dopo);
  return prima.length - dopo.length;
}

/** Quanti ne restano da fare in questa serie (per la domanda a schermo). */
export function contaSerieCompiti(serieId: string): number {
  return read().filter((c) => c.serieId === serieId && !c.fatto).length;
}

/**
 * I COMPITI DELLO SCADENZIARIO (10/10/2026): li scrive solo il motore dello
 * scadenziario (vedi scadenziario.ts), tutti insieme e SENZA notifiche — a
 * ogni giro nascono i compiti dei giorni che entrano nella finestra dei
 * 60, e una notifica per ognuno sarebbe solo rumore.
 *  · aggiunti: compiti nuovi, con l'id già deciso (fisso: niente doppioni)
 *  · aggiornati: ritocchi a compiti esistenti
 *  · fatti: spunta messa o tolta
 *  · togli: via per id · togliPrefisso: via quelli ANCORA DA FARE con quel
 *    prefisso (attività cancellata). I compiti già fatti restano: sono storia.
 */
export function applicaCompitiScadenziario(op: {
  aggiunti?: Compito[];
  aggiornati?: { id: string; patch: Partial<Compito> }[];
  fatti?: { id: string; fatto: boolean }[];
  togli?: string[];
  togliPrefisso?: string;
}) {
  const ora = new Date().toISOString();
  const via = new Set(op.togli ?? []);
  const patch = new Map((op.aggiornati ?? []).map((x) => [x.id, x.patch]));
  const fatti = new Map((op.fatti ?? []).map((x) => [x.id, x.fatto]));
  const nuovi = (op.aggiunti ?? []).filter((c) => !read().some((x) => x.id === c.id));
  let next = read()
    .filter(
      (c) =>
        !via.has(c.id) &&
        !(op.togliPrefisso && c.id.startsWith(op.togliPrefisso) && !c.fatto),
    )
    .map((c) => {
      let x = c;
      if (patch.has(c.id)) x = { ...x, ...patch.get(c.id) };
      if (fatti.has(c.id) && x.fatto !== fatti.get(c.id)) {
        const f = fatti.get(c.id)!;
        x = { ...x, fatto: f, conclusoAt: f ? ora : undefined };
      }
      return x;
    });
  if (nuovi.length) next = [...nuovi, ...next];
  write(next);
}

/** Tutti i compiti, letti freschi (per i moduli, non per i componenti). */
export function elencoCompiti(): Compito[] {
  return read();
}

export function removeCompito(id: string) {
  write(read().filter((c) => c.id !== id));
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

export function useCompiti(): Compito[] {
  return useSyncExternalStore(
    subscribe,
    () => read(),
    () => EMPTY,
  );
}

/** L'AZIENDA RINOMINATA (13/10/2026): il nome nuovo anche in i compiti.
 *  Con `prova` conta soltanto (il riquadro di conferma lo mostra prima). */
export function rinominaAziendaInCompiti(
  aziendaId: string,
  nuovo: string,
  vecchio: string,
  prova = false,
): number {
  const { next, n } = rinominaInElenco(read(), aziendaId, nuovo, vecchio, [...CAMPI_AZIENDA, { id: "aziendaId", nome: "cliente", soloSeVecchio: true }]);
  if (n > 0 && !prova) write(next);
  return n;
}

/** L'UNIONE DI DUE AZIENDE (13/10/2026): i compiti del doppione passano
 *  all'azienda che resta. Con `prova` conta soltanto. */
export function spostaAziendaInCompiti(
  daId: string,
  inId: string,
  nome: string,
  prova = false,
): number {
  const { next, n } = spostaInElenco(read(), daId, inId, nome, CODICI_AZIENDA);
  if (n > 0 && !prova) write(next);
  return n;
}
