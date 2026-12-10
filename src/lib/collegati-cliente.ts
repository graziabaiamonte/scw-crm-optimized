"use client";

// 🧲 TUTTO QUELLO CHE È COLLEGATO A UN'AZIENDA (09/12/2026, task B1 del
// piano «stile Jira», scheda cliente «tutto in uno»).
//
// La scheda cliente, il pannello Relazioni e l'elenco Aziende devono dare
// gli STESSI numeri: per questo la regola «questa cosa è di quell'azienda»
// sta qui, una volta sola, per ogni archivio.
//
// LA REGOLA, uguale per tutti gli archivi:
//  · PRIMA IL CODICE: se il record ha il codice di un'azienda (aziendaId,
//    clienteId, contattoId, «collegato a» un'azienda…) vale solo quello, e
//    il record è dell'azienda solo se il codice è il suo;
//  · IL NOME SOLO COME RIPIEGO: se il record non ha nessun codice (record
//    vecchi, note, compiti scritti a mano) si confronta il nome, in
//    minuscolo e senza spazi in più. Questi record portano `perNome: true`:
//    sono i collegamenti fragili, che si perdono se l'azienda cambia nome,
//    e il task L1 li proporrà da agganciare al codice.
//
// Gli archivi sono quelli dei PASSI di unisci-aziende.ts (tutto ciò che
// segue un'azienda quando la si unisce) più i report mensili e le note, che
// lì oggi mancano (lacuna segnata nel task L3).
//
// «Includi le società del gruppo»: con l'interruttore acceso valgono anche
// la capogruppo e tutte le sue sedi (vedi `idsAzienda`).
import { useMemo } from "react";
import {
  useContatti,
  discendentiDi,
  type Contatto,
} from "@/lib/contatti-store";
import { useLavori, progettoChiuso, type Lavoro } from "@/lib/lavori-store";
import {
  compitoInBacheca,
  orizzonteCompiti,
  progettoInBacheca,
} from "@/lib/bacheca";
import { useCompiti, type Compito } from "@/lib/compiti-store";
import { useTickets, type Ticket } from "@/lib/tickets-store";
import {
  useArchivioPreventivi,
  type PreventivoInviato,
} from "@/lib/archivio-preventivi-store";
import { useContratti, type Contratto } from "@/lib/contratti-store";
import { usePiani, type Piano } from "@/lib/piani-store";
import {
  useReportMensili,
  type ReportMensile,
} from "@/lib/report-mensili-store";
import { useDocumenti, type Documento } from "@/lib/documenti-store";
import { useEventi, type Evento } from "@/lib/eventi-store";
import { useNote, type Nota } from "@/lib/note-store";
import { useCosti, type Costo } from "@/lib/costi-store";
import {
  useAttivitaScadenze,
  type AttivitaScadenza,
} from "@/lib/scadenziario";
import { usePersone, type PersonaContatto } from "@/lib/persone-store";
import { useOpportunita, type Opportunita } from "@/lib/opportunita-store";
import type { Argomento } from "@/lib/argomenti";

/** Un record collegato; `perNome` = trovato solo per nome (niente codice). */
export type Collegato<T> = T & { perNome?: true };

export type Archivi = {
  lavori: Lavoro[];
  compiti: Compito[];
  tickets: Ticket[];
  preventivi: PreventivoInviato[];
  contratti: Contratto[];
  piani: Piano[];
  reportMensili: ReportMensile[];
  documenti: Documento[];
  eventi: Evento[];
  note: Nota[];
  costi: Costo[];
  scadenze: AttivitaScadenza[];
  persone: PersonaContatto[];
  opportunita: Opportunita[];
};

export type Collegati = {
  /** le aziende considerate (una sola, o tutto il gruppo) */
  ids: Set<string>;
  progetti: Collegato<Lavoro>[];
  compiti: Collegato<Compito>[];
  comunicazioni: Collegato<Ticket>[];
  preventivi: Collegato<PreventivoInviato>[];
  contratti: Collegato<Contratto>[];
  piani: Collegato<Piano>[];
  reportMensili: Collegato<ReportMensile>[];
  documenti: Collegato<Documento>[];
  eventi: Collegato<Evento>[];
  note: Collegato<Nota>[];
  costi: Collegato<Costo>[];
  scadenze: Collegato<AttivitaScadenza>[];
  persone: Collegato<PersonaContatto>[];
  opportunita: Collegato<Opportunita>[];
};

// ── I NOMI ──────────────────────────────────────────────────────────────

/** Un nome confrontabile: minuscolo, senza spazi in più. */
export function normalizzaNome(s?: string): string {
  return (s ?? "").trim().toLowerCase().replace(/\s+/g, " ");
}

const nomeAzienda = (c: Contatto) => c.azienda || c.nome || "";

/** I codici delle aziende da considerare. Con `conGruppo` tutto il gruppo:
 *  si sale fino alla capogruppo e si prendono lei e tutte le sue sedi
 *  (figlie, nipoti…), così il numero è lo stesso da qualunque sede si
 *  guardi. */
export function idsAzienda(
  aziendaId: string,
  contatti: Contatto[],
  conGruppo: boolean,
): Set<string> {
  if (!aziendaId) return new Set();
  if (!conGruppo) return new Set([aziendaId]);
  const perId = new Map(contatti.map((c) => [c.id, c]));
  let radice = aziendaId;
  const visti = new Set([radice]);
  for (;;) {
    const madre = perId.get(radice)?.membroDiId;
    if (!madre || visti.has(madre) || !perId.has(madre)) break;
    visti.add(madre);
    radice = madre;
  }
  return new Set([radice, ...discendentiDi(contatti, radice), aziendaId]);
}

/** I nomi (normalizzati) delle aziende `ids`, per il ripiego sul nome. */
export function nomiAzienda(ids: Set<string>, contatti: Contatto[]): Set<string> {
  const out = new Set<string>();
  contatti.forEach((c) => {
    if (!ids.has(c.id)) return;
    const n = normalizzaNome(nomeAzienda(c));
    if (n) out.add(n);
  });
  return out;
}

/** Nome normalizzato → codice dell'azienda, per contare tutte le aziende
 *  in un passaggio solo. `null` = più aziende con lo stesso nome: lì il
 *  nome non basta a decidere e il record non si conta. */
export function indiceNomi(contatti: Contatto[]): Map<string, string | null> {
  const m = new Map<string, string | null>();
  contatti.forEach((c) => {
    const n = normalizzaNome(nomeAzienda(c));
    if (!n) return;
    m.set(n, m.has(n) && m.get(n) !== c.id ? null : c.id);
  });
  return m;
}

// ── GLI AGGANCI: dove ogni archivio tiene l'azienda ─────────────────────
// Gli stessi campi che sposta l'unione (spostaAziendaIn* nei vari store e
// CODICI_AZIENDA di nome-azienda-copie.ts), più i nomi «liberi».

type Aggancio<T> = {
  /** i codici di azienda del record (i vuoti si ignorano) */
  ids: (r: T) => (string | undefined)[];
  /** i nomi da confrontare quando di codici non ce n'è nessuno */
  nomi: (r: T) => (string | undefined)[];
};

const suAzienda = (a: Argomento) =>
  a.collegatoTipo === "azienda" ? a.collegatoId : undefined;
const nomeSuAzienda = (a: Argomento) =>
  a.collegatoTipo === "azienda" ? a.collegatoNome : undefined;

export const AGGANCI: { [K in keyof Archivi]: Aggancio<Archivi[K][number]> } = {
  lavori: { ids: (r) => [r.clienteId], nomi: (r) => [r.cliente] },
  compiti: {
    ids: (r) => [r.aziendaId, suAzienda(r)],
    nomi: (r) => [r.aziendaNome, nomeSuAzienda(r), r.cliente],
  },
  tickets: {
    ids: (r) => [r.aziendaId, r.collegatoTipo === "azienda" ? r.collegatoId : undefined],
    nomi: (r) => [r.aziendaNome, r.collegatoTipo === "azienda" ? r.collegatoNome : undefined],
  },
  preventivi: { ids: (r) => [r.contattoId], nomi: (r) => [r.cliente] },
  contratti: { ids: (r) => [r.contattoId], nomi: (r) => [r.clienteNome] },
  piani: { ids: (r) => [r.clienteId], nomi: (r) => [r.clienteNome] },
  reportMensili: { ids: (r) => [r.aziendaId], nomi: (r) => [r.aziendaNome] },
  // i documenti sono della SCHEDA a cui sono attaccati: niente nome
  documenti: {
    ids: (r) => [r.tipo === "azienda" ? r.contestoId : undefined],
    nomi: () => [],
  },
  // negli appuntamenti `contatto*` è l'aggancio all'azienda
  eventi: {
    ids: (r) => [r.aziendaId, suAzienda(r), r.contattoId],
    nomi: (r) => [r.aziendaNome, nomeSuAzienda(r), r.contattoNome],
  },
  note: { ids: () => [], nomi: (r) => [r.cliente] },
  costi: { ids: (r) => [r.aziendaId], nomi: (r) => [r.aziendaNome] },
  scadenze: {
    ids: (r) => [r.aziendaId, suAzienda(r)],
    nomi: (r) => [r.aziendaNome, nomeSuAzienda(r), r.controparte],
  },
  persone: { ids: (r) => [r.aziendaId], nomi: (r) => [r.aziendaNome] },
  opportunita: { ids: (r) => [r.aziendaId], nomi: (r) => [r.aziendaNome] },
};

function raccogli<T extends object>(
  elenco: T[],
  aggancio: Aggancio<T>,
  ids: Set<string>,
  nomi: Set<string>,
): Collegato<T>[] {
  const out: Collegato<T>[] = [];
  for (const r of elenco) {
    let conCodice = false;
    let mio = false;
    for (const id of aggancio.ids(r)) {
      if (!id) continue;
      conCodice = true;
      if (ids.has(id)) {
        mio = true;
        break;
      }
    }
    if (conCodice) {
      if (mio) out.push(r);
      continue;
    }
    if (
      nomi.size > 0 &&
      aggancio.nomi(r).some((n) => !!n && nomi.has(normalizzaNome(n)))
    )
      out.push({ ...r, perNome: true });
  }
  return out;
}

/** Di quale azienda è un record (per contare tutte le aziende insieme):
 *  il primo codice, altrimenti il nome se è di un'azienda sola. */
export function aziendaDelRecord<T>(
  r: T,
  aggancio: Aggancio<T>,
  nomi: Map<string, string | null>,
): string | undefined {
  for (const id of aggancio.ids(r)) if (id) return id;
  for (const n of aggancio.nomi(r)) {
    const id = n ? nomi.get(normalizzaNome(n)) : undefined;
    if (id) return id;
  }
  return undefined;
}

export const COLLEGATI_VUOTI: Collegati = {
  ids: new Set(),
  progetti: [],
  compiti: [],
  comunicazioni: [],
  preventivi: [],
  contratti: [],
  piani: [],
  reportMensili: [],
  documenti: [],
  eventi: [],
  note: [],
  costi: [],
  scadenze: [],
  persone: [],
  opportunita: [],
};

/** Tutto quello che è collegato all'azienda (o al suo gruppo). */
export function collegatiA(
  aziendaId: string,
  archivi: Archivi & { contatti: Contatto[] },
  opz: { conGruppo: boolean },
): Collegati {
  if (!aziendaId) return COLLEGATI_VUOTI;
  const ids = idsAzienda(aziendaId, archivi.contatti, opz.conGruppo);
  const nomi = nomiAzienda(ids, archivi.contatti);
  const r = <K extends keyof Archivi>(k: K) =>
    raccogli(
      archivi[k] as Archivi[K][number][],
      AGGANCI[k] as Aggancio<Archivi[K][number]>,
      ids,
      nomi,
    );
  return {
    ids,
    progetti: r("lavori"),
    compiti: r("compiti"),
    comunicazioni: r("tickets"),
    preventivi: r("preventivi"),
    contratti: r("contratti"),
    piani: r("piani"),
    reportMensili: r("reportMensili"),
    documenti: r("documenti"),
    eventi: r("eventi"),
    note: r("note"),
    costi: r("costi"),
    scadenze: r("scadenze"),
    persone: r("persone"),
    opportunita: r("opportunita"),
  };
}

/** Tutti gli archivi, letti dagli store (ognuno si aggiorna da sé). */
export function useArchivi(): Archivi & { contatti: Contatto[] } {
  const contatti = useContatti();
  // TUTTI i progetti, anche i sospesi: qui si raccoglie, chi mostra decide
  // (la Panoramica li conta a parte, la scheda Attività usa la Bacheca che
  // già li toglie)
  const lavori = useLavori();
  const compiti = useCompiti();
  const tickets = useTickets();
  const preventivi = useArchivioPreventivi();
  const contratti = useContratti();
  const piani = usePiani();
  const reportMensili = useReportMensili();
  const documenti = useDocumenti();
  const eventi = useEventi();
  const note = useNote();
  const costi = useCosti();
  const scadenze = useAttivitaScadenze();
  const persone = usePersone();
  const opportunita = useOpportunita();
  return useMemo(
    () => ({
      contatti,
      lavori,
      compiti,
      tickets,
      preventivi,
      contratti,
      piani,
      reportMensili,
      documenti,
      eventi,
      note,
      costi,
      scadenze,
      persone,
      opportunita,
    }),
    [
      contatti,
      lavori,
      compiti,
      tickets,
      preventivi,
      contratti,
      piani,
      reportMensili,
      documenti,
      eventi,
      note,
      costi,
      scadenze,
      persone,
      opportunita,
    ],
  );
}

/** `collegatiA` dentro un componente: si ricalcola solo quando cambia un
 *  archivio, l'azienda o l'interruttore del gruppo. */
export function useCollegatiCliente(
  aziendaId: string,
  conGruppo: boolean,
): Collegati {
  const archivi = useArchivi();
  return useMemo(
    () => collegatiA(aziendaId, archivi, { conGruppo }),
    [aziendaId, archivi, conGruppo],
  );
}

/** I PROGETTI APERTI di un cliente: quelli che la Bacheca mostra fuori da
 *  «Fatto» (giro già aperto, con degli step, non chiuso), senza i sospesi.
 *  È il numero della scheda «Progetti», della Panoramica e della voce
 *  Progetti del pannello Relazioni: deve essere lo stesso dappertutto. */
export function progettiAperti<T extends Lavoro>(
  progetti: T[],
  sospeso: (l: Lavoro) => boolean,
  adesso: Date = new Date(),
): T[] {
  return progetti.filter((l) => progettoAperto(l, sospeso, adesso));
}

// ── LE ATTIVITÀ APERTE (09/12/2026, task B2 e B7) ───────────────────────
// Progetti, compiti e comunicazioni che in Bacheca NON sono in «Fatto»,
// con le stesse regole della Bacheca (`progettoInBacheca`,
// `compitoInBacheca`). È il numero sulla linguetta «Attività» della scheda
// cliente e quello della colonna «Attività aperte» dell'elenco Aziende.
// Non guarda chi sei: è il lavoro aperto del cliente, non il tuo (la
// Bacheca di un operativo può mostrarne di meno).

export function progettoAperto(
  l: Lavoro,
  sospeso: (l: Lavoro) => boolean,
  adesso: Date,
): boolean {
  return !progettoChiuso(l) && progettoInBacheca(l, adesso) && !sospeso(l);
}

export function compitoAperto(c: Compito, orizzonte: number): boolean {
  return !c.fatto && compitoInBacheca(c, orizzonte);
}

export function comunicazioneAperta(t: Ticket): boolean {
  return t.stato !== "chiuso";
}

/** Quante attività aperte ha il cliente (o il gruppo) di `collegati`. */
export function contaAttivitaAperte(
  collegati: Pick<Collegati, "progetti" | "compiti" | "comunicazioni">,
  sospeso: (l: Lavoro) => boolean,
  adesso: Date = new Date(),
): number {
  const orizzonte = orizzonteCompiti(adesso);
  return (
    collegati.progetti.filter((l) => progettoAperto(l, sospeso, adesso)).length +
    collegati.compiti.filter((c) => compitoAperto(c, orizzonte)).length +
    collegati.comunicazioni.filter(comunicazioneAperta).length
  );
}

/**
 * Le attività aperte di TUTTE le aziende, in un passaggio solo per archivio
 * (per l'elenco Aziende: chiamare `collegatiA` per ogni riga vorrebbe dire
 * scorrere tutti gli archivi centinaia di volte). Ogni record va all'azienda
 * del suo primo codice, o a quella del suo nome se è una sola.
 */
export function attivitaApertePerAzienda(
  archivi: Pick<Archivi, "lavori" | "compiti" | "tickets">,
  contatti: Contatto[],
  sospeso: (l: Lavoro) => boolean,
  adesso: Date = new Date(),
): Map<string, number> {
  const nomi = indiceNomi(contatti);
  const orizzonte = orizzonteCompiti(adesso);
  const conta = new Map<string, number>();
  const piu = (id?: string) => {
    if (id) conta.set(id, (conta.get(id) ?? 0) + 1);
  };
  archivi.lavori.forEach((l) => {
    if (progettoAperto(l, sospeso, adesso))
      piu(aziendaDelRecord(l, AGGANCI.lavori, nomi));
  });
  archivi.compiti.forEach((c) => {
    if (compitoAperto(c, orizzonte))
      piu(aziendaDelRecord(c, AGGANCI.compiti, nomi));
  });
  archivi.tickets.forEach((t) => {
    if (comunicazioneAperta(t)) piu(aziendaDelRecord(t, AGGANCI.tickets, nomi));
  });
  return conta;
}
