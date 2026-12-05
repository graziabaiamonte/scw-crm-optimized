"use client";

// 📊 LE FONTI DEI REPORT + IL MOTORE CHE LI ESEGUE.
//
// Una FONTE è un contenitore del CRM visto come tabella piatta: ogni riga
// un record, ogni campo un valore semplice (testo, numero, euro, data…).
// Il report sceglie una fonte, la filtra, eventualmente la raggruppa, e
// decide quali campi vedere. Il MOTORE (`eseguiReport`) fa i conti: non
// c'è NIENTE di salvato — i numeri escono sempre dai dati vivi degli store.
//
// I campi coi SOLDI dell'azienda sono marcati `gated`: chi non è
// Proprietà/Amministrazione non li vede (stessa regola dei prezzi a video).
import { CANALE_PARTENZA } from "@/lib/piano-canali";
import { useContatti, type Contatto } from "@/lib/contatti-store";
import { usePersone, type PersonaContatto, TIPO_RICORRENZA_LABELS } from "@/lib/persone-store";
import { useTutteInterazioni, TIPO_INTERAZIONE_LABELS, ultimoStepFatto, type Interazione } from "@/lib/interazioni-store";
import { useOpportunita, STATO_OPPORTUNITA_LABELS, faseLeggibile, type Opportunita } from "@/lib/opportunita-store";
import {
  useArchivioPreventivi,
  statoPreventivo,
  fineContratto,
  STATO_PREV_LABELS,
  type PreventivoInviato,
} from "@/lib/archivio-preventivi-store";
import {
  useLavori,
  stepDi,
  statoDi,
  STATO_LAVORO_LABELS,
  durataStep,
  oreMinuti,
  etichettaMese,
  progettoChiuso,
  progettoConPiano,
  type Lavoro,
} from "@/lib/lavori-store";
import { filtroSospesi } from "@/lib/sospensioni";
import { useNoteDiario, type NotaDiario } from "@/lib/note-diario-store";
import type { ModoNote } from "@/lib/report-store";
import {
  usePiani,
  mediaDiRiga,
  STATO_PIANO_LABELS,
  pianoOk,
  STATO_RIGA_LABELS,
  type Piano,
} from "@/lib/piani-store";
import {
  useContratti,
  statoEffettivo,
  STATO_CONTRATTO_LABELS,
  type Contratto,
} from "@/lib/contratti-store";
import { useCosti, TIPO_COSTO_LABELS, type Costo } from "@/lib/costi-store";
import { useTickets, STATO_TICKET_LABELS, AMBITO_LABELS, TIPOLOGIA_LABELS, ambitoDi, type Ticket } from "@/lib/tickets-store";
import { useEventi, durataEvento, minutiDi, type Evento } from "@/lib/eventi-store";
import { useCompiti, type Compito } from "@/lib/compiti-store";
import { useTempiStep, type TempoStep } from "@/lib/tempi-step-store";
import {
  useModifiche,
  COSA_MODIFICATA_LABELS,
  TIPO_MODIFICATO_LABELS,
  type Modifica,
} from "@/lib/modifiche-store";
import { useServizi, eCampagna, type Servizio } from "@/lib/servizi-store";
import {
  useImpostazioni,
  costoOrarioPieno,
  soglieCampagneDa,
  type Impostazioni,
} from "@/lib/impostazioni-store";
import {
  kpiCampagna,
  diagnosiCampagna,
  campagnaCompilata,
  type DatiCampagna,
} from "@/lib/campagne";
import type { RigaPreventivo } from "@/lib/preventivo-store";
import { contenutoInChiaro } from "@/lib/piano-canali";
import { eStepPianoOk } from "@/lib/piano-campagna";
import { numeroDi, formattaCodice } from "@/lib/progressivi-store";
import { inizioProgetto, semaforo, type ColoreSemaforo } from "@/lib/scadenza-progetto";

// ── I TIPI ──────────────────────────────────────────────────────────────
// "durata" = minuti nel dato, "X h Y min" a video (deciso il 20/08/2026:
// niente più doppione minuti/ore — un campo Tempo solo, che si somma).
export type TipoCampo =
  | "testo"
  | "numero"
  | "euro"
  | "percento"
  | "data"
  | "mese"
  | "durata"
  // 24/08/2026 (contenuti dei piani): "link" = indirizzo cliccabile,
  // "anteprima" = miniatura dell'immagine dietro al link (via SharePoint)
  | "link"
  | "anteprima";

/** I tipi che si sommano (colonne dei totali, somme nei raggruppamenti). */
export const sommabile = (t: TipoCampo) =>
  t === "numero" || t === "euro" || t === "durata";

export type CampoFonte = {
  id: string;
  nome: string;
  tipo: TipoCampo;
  /** soldi dell'azienda: visibile solo a Proprietà/Amministrazione */
  gated?: boolean;
  /** UN CAMPO DI NOTE (05/11/2026): nelle righe c'è l'elenco delle note
   *  (NotaReport[]); se e come si vedono lo decide il report (nessuna,
   *  l'ultima, tutta la storia). In tabella va a capo, non si taglia. */
  nota?: boolean;
  /** UN TESTO LUNGO DEL GRUPPO (05/11/2026): raggruppando non fa colonna,
   *  va su tutta la riga sotto il titolo del gruppo (PED, note progetto). */
  largo?: boolean;
};

/** Una nota per i report: testo, quando, chi. */
export type NotaReport = { testo: string; at?: string; chi?: string };

const giornoIt = (iso?: string) =>
  iso && !Number.isNaN(new Date(iso).getTime())
    ? new Date(iso).toLocaleDateString("it-IT")
    : "";

/** L'AVANZAMENTO di un gruppo di righe (06/11/2026): fra quelle che contano
 *  (step e PED: `_conta`) quante sono fatte, in percentuale intera. */
export function avanzamento(righe: Record<string, unknown>[]): number | null {
  const contano = righe.filter((r) => r._conta);
  if (contano.length === 0) return null;
  return Math.round((contano.filter((r) => r._fatto).length / contano.length) * 100);
}

/** I mesi dei canoni (06/11/2026): un mese è fatto quando TUTTI i suoi giri
 *  (righe con `_giroMese`) sono chiusi. Solo da due mesi in su. */
export function mesiFatti(
  righe: Record<string, unknown>[],
): { fatti: number; totali: number } | null {
  const mesi = new Map<string, boolean>();
  for (const r of righe) {
    if (typeof r._giroMese !== "string" || !r._giroMese) continue;
    mesi.set(r._giroMese, (mesi.get(r._giroMese) ?? true) && !!r._giroChiuso);
  }
  if (mesi.size < 2) return null;
  return { fatti: [...mesi.values()].filter(Boolean).length, totali: mesi.size };
}

/** Le note di una riga come testo: l'ultima, o tutte dalla più vecchia. */
export function testoNote(v: unknown, modo: ModoNote): string {
  if (!Array.isArray(v) || v.length === 0 || modo === "no") return "";
  const note = (v as NotaReport[])
    .filter((n) => n && String(n.testo ?? "").trim())
    .slice()
    .sort((a, b) => (a.at ?? "").localeCompare(b.at ?? ""));
  if (note.length === 0) return "";
  const firma = (n: NotaReport) => [giornoIt(n.at), n.chi].filter(Boolean).join(" ");
  if (modo === "ultima") {
    const n = note[note.length - 1];
    return firma(n) ? `${n.testo} (${firma(n)})` : n.testo;
  }
  return note.map((n) => (firma(n) ? `${firma(n)}: ${n.testo}` : n.testo)).join("\n");
}

export type FonteReport = {
  id: string;
  nome: string;
  /** COSA sono le righe ("step", "aziende", "preventivi"…): la parola che
   *  finisce nei conteggi e nelle intestazioni, al posto del generico
   *  «righe» (20/08/2026, richiesta dell'utente) */
  unita: string;
  descrizione: string;
  /** la fonte intera è riservata (costi, rendiconto) */
  gated?: boolean;
  campi: CampoFonte[];
  righe: (d: DatiFonti) => Record<string, unknown>[];
  /** ha anche appuntamenti e compiti (righe con `_agenda`), che si vedono
   *  solo se il report li chiede (05/11/2026) */
  conAgenda?: boolean;
  /** come parte un report nuovo su questa fonte (06/11/2026) */
  predefinito?: {
    raggruppa?: string;
    raggruppa2?: string;
    colonne?: string[];
    note?: ModoNote;
  };
};

/** "step" → "Step": l'unità come intestazione di colonna. */
export const maiuscola = (s: string) =>
  s.length > 0 ? s[0].toUpperCase() + s.slice(1) : s;

/** Il borsone coi dati vivi di tutti gli store (un hook solo, vedi sotto). */
export type DatiFonti = {
  aziende: Contatto[];
  persone: PersonaContatto[];
  interazioni: Interazione[];
  opportunita: Opportunita[];
  preventivi: PreventivoInviato[];
  lavori: Lavoro[];
  piani: Piano[];
  contratti: Contratto[];
  costi: Costo[];
  tickets: Ticket[];
  eventi: Evento[];
  compiti: Compito[];
  /** i tempi del timer degli step (12/10/2026) */
  tempi: TempoStep[];
  modifiche: Modifica[];
  servizi: Servizio[];
  impostazioni: Impostazioni;
  /** il diario delle note di progetti, appuntamenti… (05/11/2026) */
  noteDiario: NotaDiario[];
};

/** Per filtrare i progetti sospesi (04/12/2026): calcolato una volta sola. */
function nonSospeso(d: DatiFonti): (l: Lavoro) => boolean {
  const sospeso = filtroSospesi(d.preventivi);
  return (l) => !sospeso(l);
}

/** Tutti gli store in un colpo: si chiama UNA volta nel componente. */
export function useDatiFonti(): DatiFonti {
  return {
    aziende: useContatti(),
    persone: usePersone(),
    interazioni: useTutteInterazioni(),
    opportunita: useOpportunita(),
    preventivi: useArchivioPreventivi(),
    lavori: useLavori(),
    piani: usePiani(),
    contratti: useContratti(),
    costi: useCosti(),
    tickets: useTickets(),
    eventi: useEventi(),
    compiti: useCompiti(),
    tempi: useTempiStep(),
    modifiche: useModifiche(),
    servizi: useServizi(),
    impostazioni: useImpostazioni(),
    noteDiario: useNoteDiario(),
  };
}

/** Lo stato del PED in una parola, come gli step (05/11/2026, le parole
 *  dell'utente): da programmare (manca o è vuoto), non fatto (in
 *  preparazione o da rivedere), inviato (al cliente, o link copiato),
 *  fatto (approvato). */
function statoGeneralePed(p: Piano | undefined): string {
  if (!p || p.righe.length === 0) return "Da programmare";
  if (pianoOk(p)) return "Fatto";
  if (p.stato === "inviato" || (p.stato === "bozza" && !!p.linkCopiatoAt)) return "Inviato";
  return "Non fatto";
}

/** I dettagli del giro col cliente, per la riga del PED. */
function dettagliPed(p: Piano): string[] {
  const pezzi: string[] = [];
  if (p.inviatoAt) pezzi.push(`inviato il ${giornoIt(p.inviatoAt)} (mail da Outlook)`);
  if (p.linkCopiatoAt)
    pezzi.push(
      `link copiato il ${giornoIt(p.linkCopiatoAt)}${p.linkCopiatoDaNome ? ` da ${p.linkCopiatoDaNome}` : ""}`,
    );
  if (p.stato === "approvato" && p.approvatoAt)
    pezzi.push(`approvato dal cliente il ${giornoIt(p.approvatoAt)}`);
  else if (p.stato === "approvato_scaduto") pezzi.push("approvato per scadenza");
  else if (p.stato === "da_rivedere" && p.rispostaAt)
    pezzi.push(`modifiche chieste il ${giornoIt(p.rispostaAt)}`);
  return pezzi;
}

// ── ATTREZZI ────────────────────────────────────────────────────────────

/**
 * IL DIARIO DI UNA COSA, RIASSUNTO PER I REPORT (02/09/2026). Serve a far
 * uscire le note e gli spostamenti anche negli elenchi che si guardano di
 * solito — step fatti, progetti — senza doverli incrociare a mano.
 */
function diarioDi(modifiche: Modifica[], riferimentoId: string) {
  const righe = modifiche.filter((m) => m.riferimentoId === riferimentoId);
  return {
    quante: righe.length,
    // i motivi in fila, dal più vecchio: si legge come un racconto
    motivi: righe
      .slice()
      .reverse()
      .map((m) => m.motivo)
      .filter(Boolean)
      .join(" · "),
  };
}
const mese = (iso?: string) => (iso ? iso.slice(0, 7) : "");

/**
 * I CONTRATTI VERI (24/10/2026, fase 0 del checkup). Da settembre il
 * contratto vive DENTRO il preventivo accettato (inizio, fine, rinnovi,
 * disdetta): il vecchio archivio dei contratti è vuoto, e il Rendiconto
 * che leggeva solo quello dava ricavi sempre a zero. Qui i preventivi
 * accettati diventano contratti nella forma che i report già conoscono;
 * un contratto del vecchio archivio legato a un preventivo vince su di lui.
 */
function contrattiVeri(d: DatiFonti): Contratto[] {
  const legati = new Set(d.contratti.map((k) => k.preventivoId).filter(Boolean));
  const dai = d.preventivi
    .filter((p) => statoPreventivo(p) === "accettato" && !legati.has(p.id))
    .map((p): Contratto => {
      const fine = fineContratto(p);
      return {
        id: p.id,
        contattoId: p.contattoId ?? "",
        clienteNome: p.cliente,
        preventivoId: p.id,
        oggetto: `Preventivo del ${new Date(p.data).toLocaleDateString("it-IT")}`,
        righe: p.righe,
        scontoPct: p.scontoPct || 0,
        dataInizio: p.contrattoInizio ?? p.accettatoAt ?? p.data,
        durataMesi: p.durataMesi ?? 0,
        dataScadenza: fine ? fine.toISOString() : "",
        rinnovoAutomatico: !!p.rinnovoAutoMesi,
        stato: p.disdettaAt ? "disdetto" : "attivo",
        createdAt: p.data,
      };
    });
  return [...d.contratti, ...dai];
}
const nomeAzienda = (a?: Contatto) => (a ? a.azienda || a.nome : "");

/** IL NOME DI OGGI (13/10/2026, «rinomina sicura»): dal codice si legge
 *  l'azienda com'è adesso; la copia salvata sul record serve solo se
 *  l'azienda non c'è più. Prima valeva la copia, e un'azienda rinominata
 *  compariva nei report con due nomi. */
const nomeVivo = (d: { aziende: Contatto[] }, id?: string, copia?: string) =>
  (id ? nomeAzienda(d.aziende.find((a) => a.id === id)) : "") || copia || "";

/** Valore netto di una riga di preventivo/contratto (sconti riga inclusi). */
const nettoRiga = (r: RigaPreventivo): number => {
  const base = (r.prezzoNetto ?? 0) * (r.quantita || 1);
  return r.scontoPct ? base * (1 - r.scontoPct / 100) : base;
};

/** Quanto vale la riga di un contratto NEL MESE (canoni spalmati). */
const rigaNelMese = (r: RigaPreventivo): number => {
  switch (r.ricorrenza) {
    case "mensile":
      return nettoRiga(r);
    case "trimestrale":
      return nettoRiga(r) / 3;
    case "semestrale":
      return nettoRiga(r) / 6;
    case "annuale":
      return nettoRiga(r) / 12;
    default:
      return 0; // le una tantum contano solo nel mese di inizio
  }
};

/**
 * LE ORE DEGLI STEP (12/10/2026, il timer). Uno step con dei tempi salvati
 * conta QUELLI — subito, anche se è ancora in corso, ognuno nel suo giorno e
 * alla sua persona, coi minuti esatti (decisione dell'utente). Uno step
 * senza tempi conta come prima: quando è fatto, col suo tempo.
 */
function oreDegliStep(d: DatiFonti) {
  const perStep = new Map<string, TempoStep[]>();
  for (const t of d.tempi)
    perStep.set(t.stepId, [...(perStep.get(t.stepId) ?? []), t]);
  const out: {
    id: string;
    lavoro: Lavoro;
    step: ReturnType<typeof stepDi>[number];
    operatore: string;
    minuti: number;
    quando: string;
    daTimer: boolean;
  }[] = [];
  for (const l of d.lavori)
    for (const s of stepDi(l)) {
      const ts = perStep.get(s.id);
      if (ts?.length) {
        for (const t of ts)
          out.push({
            id: t.id,
            lavoro: l,
            step: s,
            operatore: t.personaNome ?? "—",
            minuti: t.minuti,
            quando: t.giorno,
            daTimer: true,
          });
      } else if (s.fatto && !s.saltato) {
        out.push({
          id: s.id,
          lavoro: l,
          step: s,
          operatore: s.fattoDaNome ?? s.assegnatoNome ?? "—",
          minuti: durataStep(s),
          quando: s.fattoAt ?? s.quando ?? "",
          daTimer: false,
        });
      }
    }
  return out;
}

/**
 * IL LAVORO FUORI DAI PROGETTI (12/10/2026, richiesta dell'utente): «se si
 * mettono appuntamenti a calendario legati a un'azienda, o si fa Duplica di
 * un appuntamento, mettendo le ore, queste vanno tenute in conto nei report
 * dei clienti». Prima le ore uscivano SOLO dagli step dei progetti.
 * Contano, come gli step, quando sono FATTI:
 *  · gli appuntamenti legati a un'azienda (anche le copie fatte con
 *    «Duplica», che sono appuntamenti come gli altri) — una riga per ogni
 *    persona del team presente, con le SUE ore (12/10/2026: «ognuno mette
 *    le sue»; chi non le ha messe vale la durata dell'appuntamento);
 *  · i compiti legati a un'azienda, con le ore effettive scritte alla
 *    conclusione.
 * Le copie di uno STEP fatte con «Duplica» stanno già nel progetto e
 * contano da sole quando si spuntano.
 */
type LavoroFuori = {
  id: string;
  tipo: "Appuntamento" | "Compito";
  aziendaId?: string;
  azienda: string;
  titolo: string;
  operatore: string;
  minuti: number;
  quando: string;
};

function lavoroFuoriProgetti(d: DatiFonti): LavoroFuori[] {
  const out: LavoroFuori[] = [];
  for (const e of d.eventi) {
    const aziendaId = e.aziendaId ?? e.contattoId;
    if (!e.fatto || !aziendaId) continue;
    const azienda = nomeVivo(d, aziendaId, e.aziendaNome ?? e.contattoNome);
    const ids = e.personaIds ?? [];
    const nomi = e.personaNomi ?? [];
    // senza partecipanti segnati conta una volta, per chi l'ha messo
    const chi =
      ids.length > 0
        ? ids.map((id, i) => ({ id, nome: nomi[i] ?? "—" }))
        : [{ id: e.creatoDaId ?? "", nome: e.creatoDaNome ?? "—" }];
    chi.forEach((p, i) =>
      out.push({
        id: `ev-${e.id}-${p.id || i}`,
        tipo: "Appuntamento",
        aziendaId,
        azienda,
        titolo: e.titolo,
        operatore: p.nome,
        minuti: p.id ? minutiDi(e, p.id) : durataEvento(e),
        quando: e.quando,
      }),
    );
  }
  for (const c of d.compiti) {
    if (!c.fatto || !c.aziendaId || !c.oreEffettive) continue;
    out.push({
      id: `cp-${c.id}`,
      tipo: "Compito",
      aziendaId: c.aziendaId,
      azienda: nomeVivo(d, c.aziendaId, c.aziendaNome ?? c.cliente),
      titolo: c.titolo,
      operatore: c.assegnatoNome ?? "—",
      minuti: Math.round(c.oreEffettive * 60),
      quando: c.conclusoAt ?? c.entroData,
    });
  }
  return out;
}

/**
 * L'URGENZA DEI PROGETTI (06/11/2026, richiesta dell'utente: «filtrare solo
 * quelli urgenti»). Ogni riga prende il semaforo del suo progetto (vedi
 * scadenza-progetto.ts) e «Urgente» = Sì quando è rosso o scaduto. Le righe
 * senza progetto (appuntamenti e compiti a sé) restano vuote.
 */
function conUrgenza(righe: Record<string, unknown>[]): Record<string, unknown>[] {
  const perProgetto = new Map<string, Record<string, unknown>[]>();
  for (const r of righe)
    if (typeof r._progetto === "string")
      perProgetto.set(r._progetto, [...(perProgetto.get(r._progetto) ?? []), r]);
  const esito = new Map<string, { semaforo: string; urgente: string }>();
  const NOMI: Record<ColoreSemaforo, string> = {
    fatto: "Fatto",
    verde: "Verde",
    giallo: "Giallo",
    rosso: "Rosso",
    scaduto: "Scaduto",
  };
  for (const [id, rr] of perProgetto) {
    const primo = rr[0];
    const s = semaforo({
      pct: avanzamento(rr),
      inizio: typeof primo._inizio === "string" ? primo._inizio : undefined,
      scadenza: typeof primo._scad === "string" ? primo._scad : undefined,
      chiuso: !!primo._giroChiuso,
    });
    esito.set(id, {
      semaforo: s ? NOMI[s.colore] : "Senza data",
      urgente: s && (s.colore === "rosso" || s.colore === "scaduto") ? "Sì" : "No",
    });
  }
  return righe.map((r) =>
    typeof r._progetto === "string" ? { ...r, ...esito.get(r._progetto) } : { ...r, semaforo: "", urgente: "" },
  );
}

/** Il preventivo come si legge nel report (06/11/2026): il suo codice
 *  (PREV-0045) e quando è stato accettato. */
function etichettaPreventivo(p: PreventivoInviato | undefined, id?: string): string {
  if (!id) return "Senza preventivo";
  if (!p) return "Preventivo non più in archivio";
  const n = numeroDi("preventivi", p.id);
  const acc = p.accettatoAt ? ` · accettato il ${giornoIt(p.accettatoAt)}` : "";
  return `${n ? formattaCodice("preventivi", n) : "Preventivo"}${p.numeroVecchio ? ` (${p.numeroVecchio})` : ""}${acc}`;
}

/** Quello che vale per tutto un progetto, uguale su ogni sua riga del
 *  report «Progetti e step» (così raggruppando sale sulla riga del titolo). */
function baseDiProgetto(d: DatiFonti, l: Lavoro) {
  const noteProgetto: NotaReport[] = d.noteDiario
    .filter((n) => n.tipo === "progetto" && n.riferimentoId === l.id)
    .map((n) => ({ testo: n.testo, at: n.createdAt, chi: n.creatoDaNome }));
  const conPed = progettoConPiano(l);
  const piano = conPed ? d.piani.find((p) => p.lavoroId === l.id) : undefined;
  const prev = l.preventivoId ? d.preventivi.find((p) => p.id === l.preventivoId) : undefined;
  const base = {
    cliente: l.cliente ?? "",
    preventivo: etichettaPreventivo(prev, l.preventivoId),
    // la fascia del preventivo apre il preventivo (06/11/2026)
    _linkPrimo: prev ? `/preventivi?apri=${prev.id}` : undefined,
    // più aziende nel report (06/11/2026): i preventivi in fila per azienda
    _ordine_preventivo: `${l.cliente ?? ""}|${prev?.accettatoAt ?? ""}|${l.preventivoId ?? "~"}`,
    // i giri mensili: il loro mese e se sono chiusi (06/11/2026)
    _giroMese: l.numeroGiro != null ? l.mese : undefined,
    _giroChiuso: progettoChiuso(l),
    progetto: l.titolo + (l.mese ? ` · ${etichettaMese(l.mese)}` : ""),
    // una voce sola (05/11/2026): «non fatto» e «da fare» sono la stessa cosa
    statoProgetto: progettoChiuso(l)
      ? "Fatto"
      : statoDi(l) === "da_fare"
        ? "Non fatto"
        : STATO_LAVORO_LABELS[statoDi(l)],
    consegna: l.scadenza ?? "",
    // IL SEMAFORO (06/11/2026): da quando corre il tempo e la scadenza (la
    // data della sveglia; senza, niente semaforo)
    _inizio: inizioProgetto(l, prev),
    _scad: l.scadenza,
    _progetto: l.id,
    noteClientePed: piano?.noteCliente ?? "",
    mese: l.mese ?? "",
    noteProgetto,
    // CLICCABILE (05/11/2026): il titolo del gruppo apre il progetto nella sveglia
    _linkGruppo: `sveglia:${l.id}`,
    // L'ORDINE DEI GRUPPI (05/11/2026): per mese, poi per nome — non per
    // quante righe hanno, che mischiava i mesi
    _ordine: `${l.mese ?? (l.scadenza ?? "").slice(0, 7)}|${l.titolo}`,
  };
  return { base, piano, conPed };
}

/**
 * APPUNTAMENTI E COMPITI NEL REPORT «Progetti e step» (05/11/2026,
 * richiesta dell'utente: le note gli operativi le scrivono soprattutto lì).
 * Una riga ciascuno, con le note del suo diario. Il compito legato a un
 * progetto va sotto quel progetto; gli altri in «Appuntamenti e compiti ·
 * <azienda>». Le righe hanno `_agenda`: si vedono solo se il report lo chiede.
 */
function righeAgenda(d: DatiFonti): Record<string, unknown>[] {
  const diario = (tipo: "evento" | "compito", id: string): NotaReport[] =>
    d.noteDiario
      .filter((n) => n.tipo === tipo && n.riferimentoId === id)
      .map((n) => ({ testo: n.testo, at: n.createdAt, chi: n.creatoDaNome }));
  const gruppo = (azienda: string) => ({
    cliente: azienda,
    // per azienda: con più aziende nel report non si mescolano
    preventivo: `Appuntamenti e compiti · ${azienda}`,
    progetto: `Appuntamenti e compiti · ${azienda}`,
    _ordine: "~", // in fondo
    _ordine_preventivo: `${azienda}|~`,
    statoProgetto: "",
    consegna: "",
    noteClientePed: "",
    noteProgetto: [] as NotaReport[],
  });
  const vuoto = { sezione: "", okCliente: "", notaCliente: "" };
  const out: Record<string, unknown>[] = [];
  for (const e of d.eventi) {
    const aziendaId = e.aziendaId ?? e.contattoId;
    if (!aziendaId) continue;
    const azienda = nomeVivo(d, aziendaId, e.aziendaNome ?? e.contattoNome);
    out.push({
      ...gruppo(azienda),
      ...vuoto,
      _agenda: true,
      id: `ev|${e.id}`,
      _link: `/calendario?apri=e-${e.id}`,
      // abbreviato per stare stretto (05/11/2026)
      tipo: "Appunt.",
      step: e.titolo,
      stato: e.fatto ? "Fatto" : "Non fatto",
      quando: e.fatto ? e.quando : "",
      programmato: e.quando,
      operatore: (e.personaNomi ?? []).join(", ") || (e.creatoDaNome ?? ""),
      minuti: durataEvento(e),
      mese: mese(e.quando),
      noteStep: diario("evento", e.id),
    });
  }
  for (const c of d.compiti) {
    const progetto = c.taskId ? d.lavori.find((l) => l.id === c.taskId) : undefined;
    if (!progetto && !c.aziendaId) continue;
    const testa = progetto
      ? baseDiProgetto(d, progetto).base
      : { ...gruppo(nomeVivo(d, c.aziendaId, c.aziendaNome ?? c.cliente)), mese: mese(c.entroData) };
    out.push({
      ...testa,
      ...vuoto,
      _agenda: true,
      id: `cp|${c.id}`,
      _link: `/calendario?apri=cp-${c.id}`,
      tipo: "Compito",
      step: c.titolo,
      stato: c.fatto ? "Fatto" : "Non fatto",
      quando: c.fatto ? (c.conclusoAt ?? c.entroData) : "",
      programmato: c.entroData,
      operatore: c.assegnatoNome ?? "",
      minuti: c.oreEffettive ? Math.round(c.oreEffettive * 60) : null,
      noteStep: diario("compito", c.id),
    });
  }
  return out;
}

// ── LE FONTI ────────────────────────────────────────────────────────────
export const FONTI: FonteReport[] = [
  {
    id: "aziende",
    nome: "Aziende",
    unita: "aziende",
    descrizione: "L'anagrafica: contatti, clienti, partner e fornitori.",
    campi: [
      { id: "nome", nome: "Azienda", tipo: "testo" },
      { id: "relazione", nome: "Zona", tipo: "testo" },
      { id: "settori", nome: "Settore", tipo: "testo" },
      { id: "citta", nome: "Città", tipo: "testo" },
      { id: "provincia", nome: "Provincia", tipo: "testo" },
      { id: "oreMese", nome: "Ore/mese pattuite", tipo: "numero" },
      { id: "valorePotenziale", nome: "Valore potenziale", tipo: "euro" },
      { id: "clienteDal", nome: "Cliente dal", tipo: "data" },
      { id: "creataIl", nome: "Creata il", tipo: "data" },
      { id: "creatoDa", nome: "Creata da", tipo: "testo" },
    ],
    righe: (d) =>
      d.aziende.map((a) => ({
        id: a.id,
        nome: nomeAzienda(a),
        relazione: a.relazione ?? "contatto",
        settori: (a.settori ?? (a.settore ? [a.settore] : [])).join(", "),
        citta: a.citta ?? "",
        provincia: a.provincia ?? "",
        oreMese: a.oreMese ?? null,
        valorePotenziale: a.valorePotenziale ?? null,
        clienteDal: a.clienteDal ?? "",
        creataIl: a.createdAt,
        creatoDa: a.creatoDaNome ?? "",
      })),
  },

  {
    id: "contatti",
    nome: "Contatti (persone)",
    unita: "contatti",
    descrizione: "I referenti delle aziende, con le loro ricorrenze.",
    campi: [
      { id: "nome", nome: "Nome", tipo: "testo" },
      { id: "azienda", nome: "Azienda", tipo: "testo" },
      { id: "ruolo", nome: "Ruolo", tipo: "testo" },
      { id: "email", nome: "Email", tipo: "testo" },
      { id: "telefono", nome: "Telefono", tipo: "testo" },
      { id: "ricorrenza", nome: "Ricorrenza", tipo: "testo" },
      { id: "ricorrenzaData", nome: "Data di ricordo", tipo: "data" },
    ],
    righe: (d) =>
      d.persone.map((p) => ({
        id: p.id,
        nome: p.nome,
        azienda: nomeVivo(d, p.aziendaId, p.aziendaNome),
        ruolo: p.ruolo ?? "",
        email: p.email ?? "",
        telefono: p.telefono ?? "",
        ricorrenza: p.ricorrenzaTipo
          ? TIPO_RICORRENZA_LABELS[p.ricorrenzaTipo]
          : "",
        ricorrenzaData: p.ricorrenzaData ?? "",
      })),
  },

  {
    id: "interazioni",
    nome: "Interazioni",
    unita: "interazioni",
    descrizione:
      "Il diario «cosa abbiamo fatto»: chiamate, email, WhatsApp, incontri e note su persone e aziende.",
    campi: [
      { id: "contatto", nome: "Contatto", tipo: "testo" },
      { id: "azienda", nome: "Azienda", tipo: "testo" },
      { id: "tipo", nome: "Tipo", tipo: "testo" },
      { id: "testo", nome: "Testo", tipo: "testo" },
      { id: "chi", nome: "Scritta da", tipo: "testo" },
      { id: "stato", nome: "Stato", tipo: "testo" },
      { id: "area", nome: "Area (opportunità)", tipo: "testo" },
      { id: "data", nome: "Quando", tipo: "data" },
      { id: "mese", nome: "Mese", tipo: "mese" },
      { id: "risentire", nome: "Risentire il", tipo: "data" },
    ],
    righe: (d) =>
      d.interazioni.map((i) => {
        const persona = i.personaId
          ? d.persone.find((p) => p.id === i.personaId)
          : undefined;
        const aziendaId = i.aziendaId ?? persona?.aziendaId;
        const opp = i.opportunitaId
          ? d.opportunita.find((o) => o.id === i.opportunitaId)
          : undefined;
        return {
          id: i.id,
          contatto: persona?.nome ?? "",
          azienda: nomeAzienda(d.aziende.find((a) => a.id === aziendaId)),
          tipo: TIPO_INTERAZIONE_LABELS[i.tipo],
          testo: i.testo ?? "",
          chi: i.creatoDaNome ?? "",
          stato: i.fatto ? "Fatto" : "In programma",
          area: opp?.areaNome ?? "",
          data: i.data,
          mese: mese(i.data),
          risentire: i.risentireIl ?? "",
        };
      }),
  },

  // LE OPPORTUNITÀ (09/09/2026): contatto × area operativa, con stato,
  // motivo di perdita e ultimo step. La base delle statistiche dei
  // contatti a freddo (quante aperte per area, quante vinte, perché perse).
  {
    id: "opportunita",
    nome: "Opportunità",
    unita: "opportunità",
    descrizione:
      "Il giro dei VENDITORI: i contatti a freddo in movimento su un'area operativa — aperte, vinte, perse (col motivo).",
    campi: [
      { id: "contatto", nome: "Contatto", tipo: "testo" },
      { id: "azienda", nome: "Azienda", tipo: "testo" },
      { id: "area", nome: "Area operativa", tipo: "testo" },
      { id: "stato", nome: "Stato", tipo: "testo" },
      { id: "fase", nome: "Fase", tipo: "testo" },
      { id: "motivo", nome: "Motivo perdita", tipo: "testo" },
      { id: "chi", nome: "Aperta da", tipo: "testo" },
      { id: "step", nome: "Step fatti", tipo: "numero" },
      { id: "ultimo", nome: "Ultimo step", tipo: "testo" },
      { id: "apertaIl", nome: "Aperta il", tipo: "data" },
      { id: "mese", nome: "Mese apertura", tipo: "mese" },
      { id: "chiusaIl", nome: "Chiusa il", tipo: "data" },
    ],
    righe: (d) =>
      d.opportunita.map((o) => {
        const ultimo = ultimoStepFatto(d.interazioni, { opportunitaId: o.id });
        return {
          id: o.id,
          contatto: o.personaNome ?? "",
          azienda: nomeVivo(d, o.aziendaId, o.aziendaNome),
          area: o.areaNome,
          stato: STATO_OPPORTUNITA_LABELS[o.stato],
          fase: faseLeggibile(o),
          motivo: o.motivoPerdita ?? "",
          chi: o.creatoDaNome ?? "",
          step: d.interazioni.filter((i) => i.opportunitaId === o.id && i.fatto).length,
          ultimo: ultimo
            ? `${TIPO_INTERAZIONE_LABELS[ultimo.tipo]}${ultimo.testo ? `: ${ultimo.testo}` : ""}`
            : "",
          apertaIl: o.apertaIl,
          mese: mese(o.apertaIl),
          chiusaIl: o.chiusaIl ?? "",
        };
      }),
  },

  {
    id: "preventivi",
    nome: "Preventivi",
    unita: "preventivi",
    descrizione: "L'archivio dei preventivi, con stato e valore.",
    campi: [
      { id: "cliente", nome: "Azienda", tipo: "testo" },
      { id: "stato", nome: "Stato", tipo: "testo" },
      { id: "motivo", nome: "Perché no", tipo: "testo" },
      { id: "data", nome: "Creato il", tipo: "data" },
      { id: "mese", nome: "Mese", tipo: "mese" },
      { id: "voci", nome: "Voci", tipo: "numero" },
      { id: "durataMesi", nome: "Durata (mesi)", tipo: "numero" },
      { id: "totale", nome: "Totale netto", tipo: "euro", gated: true },
      { id: "creatoDa", nome: "Fatto da", tipo: "testo" },
    ],
    righe: (d) =>
      d.preventivi.map((p) => ({
        id: p.id,
        cliente: p.cliente,
        stato: STATO_PREV_LABELS[statoPreventivo(p)],
        motivo: p.motivoPerdita ?? "",
        data: p.data,
        mese: mese(p.data),
        voci: p.righe.length,
        durataMesi: p.durataMesi ?? null,
        totale:
          p.righe.reduce((s, r) => s + nettoRiga(r), 0) *
          (1 - (p.scontoPct || 0) / 100),
        creatoDa: p.creatoDaNome ?? "",
      })),
  },

  {
    id: "venduto",
    nome: "Venduto (righe accettate)",
    unita: "voci vendute",
    descrizione:
      "Una riga per ogni voce dei preventivi ACCETTATI: il registro del venduto.",
    campi: [
      { id: "mese", nome: "Mese", tipo: "mese" },
      { id: "cliente", nome: "Azienda", tipo: "testo" },
      { id: "codice", nome: "Codice", tipo: "testo" },
      { id: "servizio", nome: "Servizio", tipo: "testo" },
      { id: "ricorrenza", nome: "Pagamento", tipo: "testo" },
      { id: "quantita", nome: "Quantità", tipo: "numero" },
      { id: "valore", nome: "Valore netto", tipo: "euro", gated: true },
      { id: "venditore", nome: "Venduto da", tipo: "testo" },
    ],
    righe: (d) =>
      d.preventivi
        .filter((p) => statoPreventivo(p) === "accettato")
        .flatMap((p) =>
          p.righe.map((r, i) => ({
            id: `${p.id}-${i}`,
            // il mese dell'ACCETTAZIONE (24/10/2026): prima era quello
            // dell'ultima modifica, e un rinnovo o un giro in più spostava
            // tutto il venduto nel mese del ritocco
            mese: mese(p.accettatoAt ?? p.contrattoInizio ?? p.inviatoAt ?? p.data),
            cliente: p.cliente,
            codice: r.codice,
            servizio: r.nome,
            ricorrenza: r.ricorrenza,
            quantita: r.quantita,
            valore: nettoRiga(r) * (1 - (p.scontoPct || 0) / 100),
            venditore: p.creatoDaNome ?? "",
          })),
        ),
  },

  {
    id: "progetti",
    nome: "Progetti e giri",
    unita: "progetti",
    descrizione:
      "I lavori nati dai preventivi accettati, con avanzamento e ore. In più, per ogni azienda e mese, una riga «Appuntamenti e compiti» con le ore fatte fuori dai progetti.",
    campi: [
      { id: "cliente", nome: "Azienda", tipo: "testo" },
      { id: "titolo", nome: "Progetto", tipo: "testo" },
      { id: "servizio", nome: "Codice servizio", tipo: "testo" },
      { id: "mese", nome: "Mese del giro", tipo: "mese" },
      { id: "stato", nome: "Stato", tipo: "testo" },
      { id: "avanzamento", nome: "Avanzamento", tipo: "percento" },
      { id: "stepFatti", nome: "Step fatti", tipo: "numero" },
      { id: "stepTotali", nome: "Step totali", tipo: "numero" },
      { id: "tempoFatto", nome: "Tempo fatto", tipo: "durata" },
      { id: "oreBudget", nome: "Ore previste", tipo: "numero" },
      { id: "assegnati", nome: "Assegnato a", tipo: "testo" },
      { id: "scadenza", nome: "Consegna", tipo: "data" },
      // 02/09/2026: quante volte la consegna è stata spostata, e perché
      { id: "modifiche", nome: "Volte modificato", tipo: "numero" },
      { id: "motiviModifiche", nome: "Motivi delle modifiche", tipo: "testo" },
    ],
    righe: (d) => [
      ...d.lavori
        .filter((l) => (l.sezioni?.length ?? 0) > 0)
        .map((l) => {
          const step = stepDi(l);
          const fatti = step.filter((s) => s.fatto && !s.saltato);
          return {
            id: l.id,
            cliente: l.cliente ?? "",
            titolo: l.titolo,
            servizio: l.servizioCodice ?? "",
            mese: l.mese ?? "",
            stato: STATO_LAVORO_LABELS[statoDi(l)],
            avanzamento: step.length > 0 ? fatti.length / step.length : 0,
            stepFatti: fatti.length,
            stepTotali: step.length,
            // il timer (12/10/2026): i tempi salvati contano da subito
            tempoFatto: oreDegliStep({ ...d, lavori: [l] }).reduce(
              (s, x) => s + x.minuti,
              0,
            ),
            oreBudget: l.oreBudget ?? null,
            assegnati: (l.assegnatiNomi ?? []).join(", "),
            scadenza: l.scadenza ?? "",
            modifiche: diarioDi(d.modifiche, l.id).quante,
            motiviModifiche: diarioDi(d.modifiche, l.id).motivi,
          };
        }),
      // il lavoro FUORI dai progetti (12/10/2026): una riga per azienda e
      // mese, così il tempo del cliente torna anche in questo elenco
      ...(() => {
        const banco = new Map<
          string,
          { azienda: string; mese: string; quante: number; minuti: number; chi: Set<string> }
        >();
        for (const x of lavoroFuoriProgetti(d)) {
          const m = mese(x.quando);
          const k = `${x.aziendaId ?? x.azienda}|${m}`;
          const v = banco.get(k) ?? {
            azienda: x.azienda,
            mese: m,
            quante: 0,
            minuti: 0,
            chi: new Set<string>(),
          };
          v.quante += 1;
          v.minuti += x.minuti;
          v.chi.add(x.operatore);
          banco.set(k, v);
        }
        return [...banco.entries()].map(([k, v]) => ({
          id: `fuori-${k}`,
          cliente: v.azienda,
          titolo: "Appuntamenti e compiti",
          servizio: "",
          mese: v.mese,
          stato: "Fatto",
          avanzamento: 1,
          stepFatti: v.quante,
          stepTotali: v.quante,
          tempoFatto: v.minuti,
          oreBudget: null,
          assegnati: [...v.chi].join(", "),
          scadenza: "",
          modifiche: 0,
          motiviModifiche: "",
        }));
      })(),
    ],
  },

  {
    // 🔭 TUTTO IN UN COLPO D'OCCHIO (05/11/2026, richiesta dell'utente):
    // ogni step di ogni progetto, FATTO O NO, con le note di progetto e
    // step, e per i progetti col PED le sue righe (la tendina) e il giro
    // col cliente. Un PED che manca o è vuoto c'è lo stesso: «Da programmare».
    id: "progetti_step",
    nome: "Progetti e step (tutto, anche da fare)",
    unita: "righe",
    conAgenda: true,
    // di fabbrica tutto pronto (06/11/2026): preventivo → progetto → step
    predefinito: {
      raggruppa: "preventivo",
      raggruppa2: "progetto",
      colonne: ["tipo", "step", "stato", "quando", "operatore"],
      note: "ultima",
    },
    descrizione:
      "Una riga per ogni step di ogni progetto, fatto o non fatto, e per ogni riga dei PED (con la tendina e la risposta del cliente). Un PED che manca o è vuoto compare come «Da programmare». Raggruppando per Progetto, sulla riga del progetto vanno azienda, stato e note del progetto.",
    campi: [
      { id: "cliente", nome: "Azienda", tipo: "testo" },
      // 06/11/2026: a che preventivo appartiene (per raggruppare e avere
      // l'avanzamento del preventivo intero)
      { id: "preventivo", nome: "Preventivo", tipo: "testo" },
      { id: "progetto", nome: "Progetto", tipo: "testo" },
      { id: "statoProgetto", nome: "Stato del progetto", tipo: "testo" },
      { id: "consegna", nome: "Scadenza del progetto", tipo: "data" },
      { id: "noteClientePed", nome: "Nota del cliente sul PED", tipo: "testo", largo: true },
      { id: "tipo", nome: "Tipo", tipo: "testo" },
      { id: "sezione", nome: "Sezione", tipo: "testo" },
      { id: "step", nome: "Step e/o PED", tipo: "testo" },
      { id: "stato", nome: "Stato", tipo: "testo" },
      // 06/11/2026: il semaforo della scadenza del progetto, per filtrare
      // gli urgenti (Urgente = rosso o scaduto)
      { id: "urgente", nome: "Urgente", tipo: "testo" },
      { id: "semaforo", nome: "Semaforo", tipo: "testo" },
      { id: "okCliente", nome: "Ok del cliente", tipo: "testo" },
      { id: "notaCliente", nome: "Nota del cliente sulla riga", tipo: "testo" },
      { id: "quando", nome: "Fatto il", tipo: "data" },
      { id: "programmato", nome: "Programmato per", tipo: "data" },
      { id: "operatore", nome: "Chi", tipo: "testo" },
      { id: "minuti", nome: "Tempo", tipo: "durata" },
      { id: "mese", nome: "Mese del giro", tipo: "mese" },
      { id: "noteProgetto", nome: "Note del progetto", tipo: "testo", nota: true, largo: true },
      { id: "noteStep", nome: "Note dello step", tipo: "testo", nota: true },
    ],
    righe: (d) => conUrgenza([
      // i progetti dei preventivi o delle voci SOSPESI non si vedono
      // (04/12/2026): restano salvati e tornano con «Riprendi»
      ...d.lavori.filter(nonSospeso(d)).flatMap((l) => {
        const { base, piano, conPed } = baseDiProgetto(d, l);
        // (10/11/2026: i «non previsti» per questo cliente non sono righe)
        const step: Record<string, unknown>[] = (l.sezioni ?? []).flatMap((sez) =>
          sez.step.filter((s) => !s.nonPrevisto).map((s) => ({
            ...base,
            id: `${l.id}|${s.id}`,
            _conta: true,
            _fatto: !!s.fatto,
            // in calendario se ha una data, se no il progetto nella sveglia
            _link: s.quando ? `/calendario?apri=s-${l.id}-${s.id}` : `sveglia:${l.id}`,
            tipo: "Step",
            sezione: sez.nome,
            step: s.testo,
            // una parola sola: o è fatto o non è fatto (05/11/2026)
            stato: s.fatto ? "Fatto" : "Non fatto",
            okCliente: "",
            notaCliente: "",
            quando: s.fatto ? (s.fattoAt ?? "") : "",
            programmato: s.quando ?? "",
            operatore: s.fattoDaNome ?? s.assegnatoNome ?? "",
            minuti: s.minuti ?? null,
            noteStep: (s.note ?? []).map((n) => ({ testo: n.testo, at: n.at, chi: n.daNome })),
          })),
        );
        if (!conPed) return step;
        const vuoto = {
          okCliente: "",
          notaCliente: "",
          quando: "",
          programmato: "",
          operatore: "",
          minuti: null,
          noteStep: [] as NotaReport[],
        };
        // IL PED IN UNA RIGA SOLA (05/11/2026, l'utente: le righe dentro al
        // PED non interessano, basta lo stato generale): da programmare
        // (manca o è vuoto), da fare (in preparazione o da rivedere),
        // inviato (al cliente, o link copiato), fatto (approvato)
        const vuotoPed = !piano || piano.righe.length === 0;
        // FATTO ANCHE DAGLI STEP (05/11/2026, l'utente: il PED si può chiudere
        // spuntando tutti gli step del progetto, o lo step «Piano approvato»,
        // senza passare da «Manda al cliente» o «Copia link»)
        const okDaStep = (l.sezioni ?? []).some((sez) =>
          sez.step.some((s) => s.fatto && eStepPianoOk(s)),
        );
        const fattoDagliStep = progettoChiuso(l) || okDaStep;
        const statoGenerale = fattoDagliStep ? "Fatto" : statoGeneralePed(piano);
        return [
          ...step,
          {
            ...base,
            ...vuoto,
            id: `${l.id}|ped`,
            _conta: true,
            _fatto: statoGenerale === "Fatto",
            // il PED (se manca, la pagina lo crea)
            _link: piano ? `/piani?apri=${piano.id}` : `/piani?lavoro=${l.id}`,
            tipo: "PED",
            sezione: "PED",
            // una riga sola col PED: quante righe e il giro col cliente
            step: !piano || vuotoPed
              ? `${piano ? "PED vuoto: nessuna riga" : "PED non ancora creato"}${fattoDagliStep ? " · chiuso con gli step del progetto" : ""}`
                : [
                    `PED (${piano.righe.length} ${piano.righe.length === 1 ? "riga" : "righe"})`,
                    ...dettagliPed(piano),
                    ...(fattoDagliStep && !pianoOk(piano)
                      ? [okDaStep ? "piano approvato (step spuntato)" : "chiuso con gli step del progetto"]
                      : []),
                  ].join(" · "),
            stato: statoGenerale,
            okCliente: piano?.stato === "approvato" ? "SI" : piano?.stato === "da_rivedere" ? "NO" : "",
            quando: statoGenerale === "Fatto" ? (piano?.approvatoAt ?? "") : "",
          },
        ];
      }),
      // appuntamenti e compiti (05/11/2026): ci sono, ma si vedono solo se
      // il report li chiede («Includi appuntamenti e compiti»)
      ...righeAgenda(d),
    ]),
  },

  {
    id: "step_fatti",
    nome: "Step fatti (chi e quanto)",
    unita: "step",
    descrizione:
      "Una riga per ogni step concluso: chi l'ha fatto e il tempo a calendario — la base di «quanto tempo ci mette un operatore». Ci sono anche gli appuntamenti fatti legati a un'azienda (una riga per persona presente) e i compiti conclusi con le ore effettive.",
    campi: [
      { id: "operatore", nome: "Operatore", tipo: "testo" },
      // 12/10/2026: Step, Appuntamento o Compito
      { id: "tipo", nome: "Tipo di lavoro", tipo: "testo" },
      { id: "cliente", nome: "Azienda", tipo: "testo" },
      { id: "progetto", nome: "Progetto", tipo: "testo" },
      { id: "step", nome: "Step", tipo: "testo" },
      // UN campo solo per il tempo (20/08/2026): dentro sono minuti, a
      // video "X h Y min", e la somma esce già in ore e minuti
      { id: "minuti", nome: "Tempo", tipo: "durata" },
      { id: "mese", nome: "Mese", tipo: "mese" },
      { id: "quando", nome: "Fatto il", tipo: "data" },
      // 27/08/2026: il perché degli step nati duplicando (doppio lavoro)
      { id: "motivo", nome: "Motivo", tipo: "testo" },
      // 01/10/2026: la voce scelta dall'elenco (Super Admin › Motivi
      // duplica) e se lo step è una rilavorazione — per contarle e
      // raggrupparle; «Da un piano» = copia di un contenuto approvato
      { id: "motivoTipo", nome: "Tipo di motivo", tipo: "testo" },
      { id: "rilavorazione", nome: "Rilavorazione", tipo: "testo" },
      { id: "daPiano", nome: "Da un piano", tipo: "testo" },
      // 02/09/2026: quante volte è stato toccato e perché
      { id: "modifiche", nome: "Volte modificato", tipo: "numero" },
      { id: "motiviModifiche", nome: "Motivi delle modifiche", tipo: "testo" },
    ],
    righe: (d) => [
      // gli step: coi tempi del timer una riga per ogni volta (12/10/2026)
      ...oreDegliStep(d).map(({ id, lavoro: l, step: s, operatore, minuti, quando, daTimer }) => ({
        id,
        operatore,
        tipo: daTimer ? (s.fatto ? "Step (timer)" : "Step in corso (timer)") : "Step",
        cliente: l.cliente ?? "",
        progetto: l.titolo + (l.mese ? ` · ${etichettaMese(l.mese)}` : ""),
        step: s.testo,
        minuti,
        mese: mese(quando),
        quando,
        motivo: s.motivo ?? "",
        motivoTipo: s.motivoTipo ?? "",
        // le copie «a più mani» (tempo di un collega sullo stesso step) non
        // sono rilavorazioni (12/10/2026)
        rilavorazione:
          s.duplicatoDa && s.motivoTipo !== "Lavoro a più mani" ? "sì" : "no",
        daPiano: s.rigaPianoOrigine ? "sì" : "no",
        modifiche: diarioDi(d.modifiche, s.id).quante,
        motiviModifiche: diarioDi(d.modifiche, s.id).motivi,
      })),
      ...lavoroFuoriProgetti(d).map((x) => ({
        id: x.id,
        operatore: x.operatore,
        tipo: x.tipo,
        cliente: x.azienda,
        progetto: x.tipo === "Appuntamento" ? "Appuntamenti" : "Compiti",
        step: x.titolo,
        minuti: x.minuti,
        mese: mese(x.quando),
        quando: x.quando,
        motivo: "",
        motivoTipo: "",
        rilavorazione: "no",
        daPiano: "no",
        modifiche: 0,
        motiviModifiche: "",
      })),
    ],
  },

  {
    // IL DIARIO DELLE MODIFICHE (02/09/2026, richiesta dell'utente): «così
    // abbiamo sempre la situazione sotto controllo, soprattutto del motivo
    // per cui alcune situazioni sono state modificate o spostate nel tempo
    // diverse volte».
    id: "modifiche",
    nome: "Modifiche e spostamenti (con i motivi)",
    unita: "modifiche",
    descrizione:
      "Una riga per ogni volta che qualcosa di calendarizzato è stato cambiato: cosa, da cosa a cosa, chi e perché. Serve a vedere quali lavori ballano e per quale ragione.",
    campi: [
      { id: "cosa", nome: "Cosa è cambiato", tipo: "testo" },
      { id: "tipo", nome: "Su cosa", tipo: "testo" },
      { id: "titolo", nome: "Elemento", tipo: "testo" },
      { id: "cliente", nome: "Azienda", tipo: "testo" },
      { id: "da", nome: "Prima", tipo: "testo" },
      { id: "a", nome: "Dopo", tipo: "testo" },
      { id: "motivo", nome: "Motivo", tipo: "testo" },
      { id: "chi", nome: "Di chi", tipo: "testo" },
      { id: "quando", nome: "Quando", tipo: "data" },
      { id: "mese", nome: "Mese", tipo: "mese" },
    ],
    righe: (d) =>
      d.modifiche.map((m) => ({
        id: m.id,
        cosa: COSA_MODIFICATA_LABELS[m.cosa] ?? m.cosa,
        tipo: TIPO_MODIFICATO_LABELS[m.tipo] ?? m.tipo,
        titolo: m.titolo ?? "",
        cliente: m.cliente ?? "",
        da: m.da ?? "",
        a: m.a ?? "",
        motivo: m.motivo ?? "",
        chi: m.chiNome ?? "",
        quando: m.createdAt,
        mese: mese(m.createdAt),
      })),
  },

  {
    id: "campagne",
    nome: "Campagne (KPI)",
    unita: "campagne",
    descrizione:
      "I giri dei servizi marcati campagna, coi numeri, i KPI calcolati e il semaforo.",
    campi: [
      { id: "cliente", nome: "Azienda", tipo: "testo" },
      { id: "piattaforma", nome: "Piattaforma", tipo: "testo" },
      { id: "mese", nome: "Mese", tipo: "mese" },
      { id: "obiettivo", nome: "Obiettivo", tipo: "testo" },
      { id: "budget", nome: "Budget", tipo: "euro" },
      { id: "spesa", nome: "Spesa", tipo: "euro" },
      { id: "impression", nome: "Impression", tipo: "numero" },
      { id: "click", nome: "Click", tipo: "numero" },
      { id: "conversioni", nome: "Conversioni", tipo: "numero" },
      { id: "ctr", nome: "CTR", tipo: "percento" },
      { id: "cpm", nome: "CPM", tipo: "euro" },
      { id: "cpc", nome: "CPC", tipo: "euro" },
      { id: "cpl", nome: "CPL/CPA", tipo: "euro" },
      { id: "convRate", nome: "Conv. rate", tipo: "percento" },
      { id: "roas", nome: "ROAS", tipo: "numero" },
      { id: "semaforo", nome: "Semaforo", tipo: "testo" },
      { id: "diagnosi", nome: "Diagnosi", tipo: "testo" },
    ],
    righe: (d) => {
      const codiciCampagna = new Set(
        d.servizi.filter((s) => eCampagna(s)).map((s) => s.codice),
      );
      const soglie = soglieCampagneDa(d.impostazioni);
      return d.lavori
        .filter(
          (l) =>
            l.servizioCodice && codiciCampagna.has(l.servizioCodice),
        )
        .map((l) => {
          const c: DatiCampagna = l.campagna ?? {};
          const k = kpiCampagna(c);
          const diag = campagnaCompilata(c)
            ? diagnosiCampagna(c, soglie)
            : null;
          const servizio = d.servizi.find(
            (s) => s.codice === l.servizioCodice,
          );
          return {
            id: l.id,
            cliente: l.cliente ?? "",
            piattaforma: servizio?.piattaforma ?? "",
            mese: l.mese ?? "",
            obiettivo: c.obiettivo ?? "",
            budget: c.budget ?? null,
            spesa: c.spesa ?? null,
            impression: c.impression ?? null,
            click: c.click ?? null,
            conversioni: c.conversioni ?? null,
            ctr: k.ctr,
            cpm: k.cpm,
            cpc: k.cpc,
            cpl: k.cpl,
            convRate: k.convRate,
            roas: k.roas,
            semaforo: diag ? diag.stato.toUpperCase() : "",
            diagnosi: diag ? diag.problema : "",
          };
        });
    },
  },

  {
    id: "piani",
    nome: "Piani mensili (PED)",
    unita: "piani",
    descrizione:
      "I piani editoriali coi loro stati: il gemello del vecchio PED Recap.",
    campi: [
      { id: "cliente", nome: "Azienda", tipo: "testo" },
      { id: "servizio", nome: "Servizio", tipo: "testo" },
      { id: "mese", nome: "Mese", tipo: "mese" },
      { id: "stato", nome: "Stato", tipo: "testo" },
      { id: "obiettivo", nome: "Obiettivo", tipo: "testo" },
      { id: "righe", nome: "Righe", tipo: "numero" },
      { id: "giriModifiche", nome: "Giri di modifiche", tipo: "numero" },
      { id: "inviatoIl", nome: "Mandato il", tipo: "data" },
      { id: "approvatoIl", nome: "Approvato il", tipo: "data" },
      // 25/08/2026 (archivio dei piani approvati): la firma dal modulo
      // online e il varco per RIENTRARE nel piano completo — la scheda,
      // anteprime dei contenuti comprese
      { id: "firma", nome: "Firma del cliente", tipo: "testo" },
      { id: "apri", nome: "Apri il piano", tipo: "link" },
    ],
    righe: (d) =>
      d.piani.map((p) => ({
        id: p.id,
        cliente: p.clienteNome,
        servizio: p.servizioNome,
        mese: p.mese,
        stato: STATO_PIANO_LABELS[p.stato],
        obiettivo: p.obiettivo ?? "",
        righe: p.righe.length,
        giriModifiche: p.giriDiModifiche,
        inviatoIl: p.inviatoAt ?? "",
        approvatoIl: p.approvatoAt ?? "",
        firma: p.firmaCliente ?? "",
        apri: `/piani?apri=${p.id}`,
      })),
  },

  // IL DETTAGLIO DEI PIANI (24/08/2026, richiesta dell'utente): una riga
  // per CONTENUTO — così il report di un cliente (o più) fa VEDERE i suoi
  // piani editoriali, non solo contarli.
  {
    id: "piano_righe",
    nome: "Contenuti dei piani (dettaglio)",
    unita: "contenuti",
    descrizione:
      "Ogni riga dei piani editoriali: giorno, argomento, contenuto, canali, stato e ok del cliente. Filtra per Azienda per vedere i piani di un cliente (o più, separati da virgola).",
    campi: [
      { id: "cliente", nome: "Azienda", tipo: "testo" },
      { id: "servizio", nome: "Servizio", tipo: "testo" },
      { id: "mese", nome: "Mese", tipo: "mese" },
      { id: "giorno", nome: "Giorno", tipo: "data" },
      { id: "argomento", nome: "Argomento", tipo: "testo" },
      { id: "contenuto", nome: "Contenuto", tipo: "testo" },
      { id: "anteprima", nome: "Anteprima", tipo: "anteprima" },
      { id: "linkMedia", nome: "Link del contenuto", tipo: "link" },
      { id: "immagini", nome: "Immagini", tipo: "numero" },
      { id: "tipologia", nome: "Tipologia", tipo: "testo" },
      { id: "canali", nome: "Canali", tipo: "testo" },
      { id: "stato", nome: "Stato", tipo: "testo" },
      { id: "okCliente", nome: "Ok del cliente", tipo: "testo" },
      { id: "notaCliente", nome: "Nota del cliente", tipo: "testo" },
    ],
    righe: (d) =>
      d.piani.flatMap((p) =>
        p.righe.map((r) => ({
          id: r.id,
          cliente: p.clienteNome,
          servizio: p.servizioNome,
          mese: p.mese,
          giorno: r.data ?? "",
          argomento: r.argomento ?? "",
          contenuto: contenutoInChiaro(r),
          anteprima: r.linkMedia ?? "",
          linkMedia: r.linkMedia ?? "",
          immagini: mediaDiRiga(r).length,
          tipologia: r.tipologia ?? "",
          canali: (r.canali ?? []).filter((c) => c !== CANALE_PARTENZA).join(" + "),
          stato: STATO_RIGA_LABELS[r.stato],
          okCliente:
            r.approvataDalCliente === true
              ? "SI"
              : r.approvataDalCliente === false
                ? "NO"
                : "",
          notaCliente: r.noteCliente ?? "",
        })),
      ),
  },

  {
    id: "contratti",
    nome: "Contratti",
    unita: "contratti",
    descrizione: "I contratti coi loro stati, scadenze e valori.",
    campi: [
      { id: "cliente", nome: "Azienda", tipo: "testo" },
      { id: "oggetto", nome: "Oggetto", tipo: "testo" },
      { id: "stato", nome: "Stato", tipo: "testo" },
      { id: "inizio", nome: "Inizio", tipo: "data" },
      { id: "scadenza", nome: "Scadenza", tipo: "data" },
      { id: "durataMesi", nome: "Durata (mesi)", tipo: "numero" },
      { id: "canoneMese", nome: "Canone/mese", tipo: "euro", gated: true },
      { id: "unaTantum", nome: "Una tantum", tipo: "euro", gated: true },
    ],
    righe: (d) =>
      contrattiVeri(d).map((k) => ({
        id: k.id,
        cliente: k.clienteNome,
        oggetto: k.oggetto,
        stato: STATO_CONTRATTO_LABELS[statoEffettivo(k)],
        inizio: k.dataInizio,
        scadenza: k.dataScadenza,
        durataMesi: k.durataMesi,
        canoneMese:
          k.righe.reduce((s, r) => s + rigaNelMese(r), 0) *
          (1 - (k.scontoPct || 0) / 100),
        unaTantum:
          k.righe
            .filter((r) => r.ricorrenza === "una_tantum" || !r.ricorrenza)
            .reduce((s, r) => s + nettoRiga(r), 0) *
          (1 - (k.scontoPct || 0) / 100),
      })),
  },

  {
    id: "costi",
    nome: "Costi esterni",
    unita: "costi",
    descrizione:
      "Fatture fornitori, varie e budget campagne attribuiti alle aziende.",
    gated: true,
    campi: [
      { id: "azienda", nome: "Azienda", tipo: "testo" },
      { id: "mese", nome: "Mese", tipo: "mese" },
      { id: "data", nome: "Data", tipo: "data" },
      { id: "tipo", nome: "Tipo", tipo: "testo" },
      { id: "importo", nome: "Importo", tipo: "euro", gated: true },
      { id: "descrizione", nome: "Descrizione", tipo: "testo" },
    ],
    righe: (d) =>
      d.costi.map((c) => ({
        id: c.id,
        azienda: nomeVivo(d, c.aziendaId, c.aziendaNome),
        mese: mese(c.data),
        data: c.data,
        tipo: TIPO_COSTO_LABELS[c.tipo],
        importo: c.importo,
        descrizione: c.descrizione ?? "",
      })),
  },

  {
    id: "rendiconto",
    nome: "Rendiconto per azienda",
    unita: "mesi",
    descrizione:
      "Ore × costo orario + costi esterni contro i ricavi dei contratti: il profitto, mese per mese (il gemello del Rendiconto Excel).",
    gated: true,
    campi: [
      { id: "azienda", nome: "Azienda", tipo: "testo" },
      { id: "mese", nome: "Mese", tipo: "mese" },
      { id: "ore", nome: "Ore lavorate", tipo: "numero" },
      { id: "costoOre", nome: "Costo ore", tipo: "euro", gated: true },
      { id: "costiEsterni", nome: "Costi esterni", tipo: "euro", gated: true },
      { id: "costiTotali", nome: "Costi totali", tipo: "euro", gated: true },
      { id: "ricavi", nome: "Ricavi", tipo: "euro", gated: true },
      { id: "profitto", nome: "Profitto lordo", tipo: "euro", gated: true },
    ],
    righe: (d) => {
      const orario = costoOrarioPieno(d.impostazioni);
      // chiave azienda|mese → accumulo
      const banco = new Map<
        string,
        { azienda: string; mese: string; minuti: number; esterni: number; ricavi: number }
      >();
      const cella = (aziendaId: string | undefined, nome: string, m: string) => {
        const k = `${aziendaId ?? nome}|${m}`;
        let v = banco.get(k);
        if (!v) {
          v = { azienda: nome, mese: m, minuti: 0, esterni: 0, ricavi: 0 };
          banco.set(k, v);
        }
        return v;
      };
      // 1) le ORE: gli step fatti, al mese della spunta
      // (col timer, 12/10/2026: i tempi salvati, nel loro mese)
      oreDegliStep(d).forEach(({ lavoro: l, minuti, quando }) => {
        const m = mese(quando);
        if (!m) return;
        cella(l.clienteId, l.cliente ?? "—", m).minuti += minuti;
      });
      // …e il lavoro FUORI dai progetti: appuntamenti fatti e compiti
      // conclusi legati all'azienda (12/10/2026)
      lavoroFuoriProgetti(d).forEach((x) => {
        const m = mese(x.quando);
        if (!m) return;
        cella(x.aziendaId, x.azienda || "—", m).minuti += x.minuti;
      });
      // 2) i COSTI esterni, al mese della loro data
      d.costi.forEach((c) => {
        const nome = nomeVivo(d, c.aziendaId, c.aziendaNome);
        cella(c.aziendaId, nome || "—", mese(c.data)).esterni += c.importo;
      });
      // 3) i RICAVI dai contratti: canoni spalmati su ogni mese coperto,
      //    una tantum nel mese d'inizio
      contrattiVeri(d).forEach((k) => {
        // un contratto disdetto del vecchio archivio non aveva fine: fuori;
        // quelli dei preventivi hanno la loro fine e contano fino a lì
        if (!k.preventivoId && statoEffettivo(k) === "disdetto") return;
        const sconto = 1 - (k.scontoPct || 0) / 100;
        const inizio = k.dataInizio?.slice(0, 7);
        const fine = k.dataScadenza?.slice(0, 7);
        if (!inizio) return;
        const canone = k.righe.reduce((s, r) => s + rigaNelMese(r), 0) * sconto;
        const unaTantum =
          k.righe
            .filter((r) => r.ricorrenza === "una_tantum" || !r.ricorrenza)
            .reduce((s, r) => s + nettoRiga(r), 0) * sconto;
        // i mesi coperti, senza andare oltre OGGI (i futuri non sono ricavi)
        const oggi = new Date().toISOString().slice(0, 7);
        let m = inizio;
        let giri = 0;
        while (m <= (fine && fine < oggi ? fine : oggi) && giri < 240) {
          const v = cella(k.contattoId, k.clienteNome, m);
          v.ricavi += canone;
          if (m === inizio) v.ricavi += unaTantum;
          const [anno, mm] = m.split("-").map(Number);
          m = `${mm === 12 ? anno + 1 : anno}-${String(mm === 12 ? 1 : mm + 1).padStart(2, "0")}`;
          giri += 1;
        }
      });
      return [...banco.values()]
        .sort((a, b) => a.azienda.localeCompare(b.azienda) || a.mese.localeCompare(b.mese))
        .map((v, i) => {
          const ore = Math.round((v.minuti / 60) * 10) / 10;
          const costoOre = Math.round(ore * orario * 100) / 100;
          const costiTotali = costoOre + v.esterni;
          return {
            id: `${v.azienda}-${v.mese}-${i}`,
            azienda: v.azienda,
            mese: v.mese,
            ore,
            costoOre,
            costiEsterni: v.esterni,
            costiTotali,
            ricavi: v.ricavi,
            profitto: Math.round((v.ricavi - costiTotali) * 100) / 100,
          };
        });
    },
  },

  {
    id: "ticket",
    nome: "Comunicazioni",
    unita: "comunicazioni",
    descrizione: "I ticket/notifiche interne, con stato e priorità.",
    campi: [
      { id: "titolo", nome: "Titolo", tipo: "testo" },
      // 05/12/2026: ambito, tipo, il lavoro e la descrizione (blocco 161)
      { id: "ambito", nome: "Ambito", tipo: "testo" },
      { id: "tipologia", nome: "Tipo", tipo: "testo" },
      { id: "azienda", nome: "Azienda", tipo: "testo" },
      { id: "riferimento", nome: "Riferito a", tipo: "testo" },
      { id: "step", nome: "Step", tipo: "testo" },
      { id: "descrizione", nome: "Descrizione", tipo: "testo" },
      { id: "stato", nome: "Stato", tipo: "testo" },
      { id: "priorita", nome: "Priorità", tipo: "testo" },
      { id: "creatoIl", nome: "Creato il", tipo: "data" },
      { id: "mese", nome: "Mese", tipo: "mese" },
    ],
    righe: (d) =>
      d.tickets.map((t) => ({
        id: t.id,
        titolo: t.titolo,
        ambito: AMBITO_LABELS[ambitoDi(t)],
        tipologia: t.tipologia ? TIPOLOGIA_LABELS[t.tipologia] : "",
        azienda: nomeVivo(d, t.aziendaId, t.aziendaNome),
        riferimento: t.collegatoNome ?? "",
        step: t.stepTesto ?? "",
        descrizione: t.descrizione ?? "",
        stato: STATO_TICKET_LABELS[t.stato],
        priorita: t.priorita,
        creatoIl: t.createdAt,
        mese: mese(t.createdAt),
      })),
  },

  {
    id: "eventi",
    nome: "Eventi del calendario",
    unita: "eventi",
    descrizione: "Appuntamenti ed eventi fissati, coi partecipanti.",
    campi: [
      { id: "titolo", nome: "Titolo", tipo: "testo" },
      { id: "quando", nome: "Quando", tipo: "data" },
      { id: "mese", nome: "Mese", tipo: "mese" },
      { id: "azienda", nome: "Azienda", tipo: "testo" },
      { id: "partecipanti", nome: "Partecipanti", tipo: "testo" },
      { id: "fatto", nome: "Fatto", tipo: "testo" },
      // 12/10/2026: quanto dura (una volta, non per persona)
      { id: "minuti", nome: "Durata", tipo: "durata" },
    ],
    righe: (d) =>
      d.eventi.map((e) => ({
        id: e.id,
        titolo: e.titolo,
        quando: e.quando,
        mese: mese(e.quando),
        minuti: durataEvento(e),
        azienda: nomeVivo(d, e.aziendaId ?? e.contattoId, e.aziendaNome ?? e.contattoNome),
        partecipanti: (e.personaNomi ?? []).join(", "),
        fatto: e.fatto ? "Sì" : "No",
      })),
  },

  {
    id: "compiti",
    nome: "Compiti",
    unita: "compiti",
    descrizione: "I compiti del calendario, con aree e ore.",
    campi: [
      { id: "titolo", nome: "Titolo", tipo: "testo" },
      { id: "assegnato", nome: "Assegnato a", tipo: "testo" },
      { id: "cliente", nome: "Azienda", tipo: "testo" },
      { id: "area", nome: "Area", tipo: "testo" },
      { id: "entro", nome: "Entro il", tipo: "data" },
      { id: "fatto", nome: "Fatto", tipo: "testo" },
      { id: "oreStimate", nome: "Ore stimate", tipo: "numero" },
      { id: "oreEffettive", nome: "Ore effettive", tipo: "numero" },
    ],
    righe: (d) =>
      d.compiti.map((c) => ({
        id: c.id,
        titolo: c.titolo,
        assegnato: c.assegnatoNome ?? "",
        // il cliente: dall'azienda se il compito ce l'ha (il campo «cliente»
        // da solo non arriva al database, sugli altri computer è vuoto)
        cliente: c.aziendaId
          ? nomeVivo(d, c.aziendaId, c.cliente ?? c.aziendaNome)
          : (c.cliente ?? c.collegatoNome ?? ""),
        area: c.area ?? "",
        entro: c.entroData,
        fatto: c.fatto ? "Sì" : "No",
        oreStimate: c.oreStimate ?? null,
        oreEffettive: c.oreEffettive ?? null,
      })),
  },
];

export function fonteDi(id: string): FonteReport | undefined {
  return FONTI.find((f) => f.id === id);
}

// ── IL MOTORE ───────────────────────────────────────────────────────────
export type OperatoreFiltro =
  | "uguale"
  | "diverso"
  | "contiene"
  | "maggiore"
  | "minore"
  | "vuoto"
  | "non_vuoto";

export const OPERATORI: OperatoreFiltro[] = [
  "uguale",
  "diverso",
  "contiene",
  "maggiore",
  "minore",
  "vuoto",
  "non_vuoto",
];

export const OPERATORE_LABELS: Record<OperatoreFiltro, string> = {
  uguale: "è uguale a",
  diverso: "è diverso da",
  contiene: "contiene",
  maggiore: "è maggiore di",
  minore: "è minore di",
  vuoto: "è vuoto",
  non_vuoto: "non è vuoto",
};

export type FiltroReport = {
  campo: string;
  operatore: OperatoreFiltro;
  valore?: string;
};

/** La definizione che il motore sa eseguire (il Report salvato la contiene). */
export type DefinizioneReport = {
  fonte: string;
  filtri: FiltroReport[];
  raggruppa?: string;
  metrica?: "conteggio" | "somma";
  campoSomma?: string;
  colonne: string[];
  /** le note di progetti e step: nessuna (di fabbrica), l'ultima, tutte */
  note?: ModoNote;
  /** anche appuntamenti e compiti (di fabbrica no) */
  agenda?: boolean;
  /** il SECONDO raggruppamento, dentro il primo (06/11/2026): es.
   *  Preventivo → Progetto */
  raggruppa2?: string;
};

/** Una fetta del raggruppamento, coi campi scelti aggregati dentro. */
export type GruppoReport = {
  nome: string;
  /** il numero di «cosa contare»: guida grafico, lista e totale */
  valore: number;
  /** quante righe stanno nel gruppo */
  conteggio: number;
  /** i campi scelti, aggregati: somma (numeri/euro/tempo), media (%),
   *  elenco dei valori distinti (testi) */
  dettagli: Record<string, unknown>;
  /** LE RIGHE DEL GRUPPO (05/11/2026, richiesta dell'utente: raggruppando
   *  per progetto gli step finivano tutti in una casella). In tabella si
   *  vedono una per una sotto il nome del gruppo. */
  righe?: Record<string, unknown>[];
  /** L'AVANZAMENTO (06/11/2026): delle righe che contano (`_conta`), quante
   *  sono fatte (`_fatto`), in percentuale. null se nessuna conta. */
  pct?: number | null;
  /** I MESI DEI CANONI (06/11/2026): quanti mesi di giri sono chiusi del
   *  tutto, su quanti. Solo se ce ne sono almeno due. */
  mesi?: { fatti: number; totali: number } | null;
  /** i gruppi del secondo livello, se il report ne ha uno */
  sotto?: GruppoReport[];
};

export type RisultatoReport = {
  fonte: FonteReport;
  /** le colonne mostrate (senza i campi gated, se non li vedi): per le
   *  righe piatte, oppure — raggruppando — le colonne aggregate dei gruppi */
  campi: CampoFonte[];
  /** le righe filtrate, nella forma { campoId: valore } */
  righe: Record<string, unknown>[];
  /** i totali delle colonne sommabili (riga in fondo alla tabella) */
  totali: Record<string, number>;
  /** se il report raggruppa: le fette, già ordinate per valore */
  gruppi?: GruppoReport[];
  /** il tipo del valore della metrica (durata ⇒ "7 h 30 min") */
  metricaTipo: TipoCampo;
  /** il campo della metrica «somma di …» (per non doppiarlo in tabella) */
  metricaCampoId?: string;
  /** l'etichetta della metrica ("Somma di Tempo", "Righe") */
  metricaNome: string;
  /** quante righe hanno passato i filtri (anche se raggruppate) */
  conteggio: number;
};

const numero = (v: unknown): number | null => {
  if (v == null || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};

/** Minuscolo e SENZA ACCENTI (06/11/2026): «SI» trova «Sì», «citta» trova
 *  «città» — nei filtri gli accenti non contano. */
const semplice = (s: string) =>
  s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");

// ── LE DATE NEI FILTRI (24/11/2026, richiesta dell'utente: «mettendo la
// data con / non esce nulla») ─────────────────────────────────────────────
// Nei campi data il valore salvato è data e ora (2026-11-20T09:30:00Z): il
// filtro ora lavora sul GIORNO ITALIANO e capisce la data come la scrivete:
// 20/11/2026, 20/11/26, 20-11-2026, 2026-11-20; anche un mese (11/2026) o un
// anno (2026). «è uguale a» = quel giorno (o quel mese/anno), «maggiore» =
// dopo, «minore» = prima, «contiene» = come «uguale».
const due = (n: number) => String(n).padStart(2, "0");
/** Il giorno di un valore salvato, in ora italiana: «2026-11-20». */
export function giornoDelValore(v: unknown): string {
  if (v == null || v === "") return "";
  const s = String(v).trim();
  // già un giorno senza ora: si tiene com'è (niente spostamenti di fuso)
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  // un giorno scritto all'italiana (20/11/2026)
  if (/^\d{1,2}[/.\-]\d{1,2}[/.\-]\d{2,4}$/.test(s)) return giornoScritto(s) ?? "";
  const d = new Date(s);
  if (Number.isNaN(d.getTime())) return "";
  const p = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Rome",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(d);
  const x = (t: string) => p.find((q) => q.type === t)?.value ?? "";
  return `${x("year")}-${x("month")}-${x("day")}`;
}
/** Quello che è stato scritto nel filtro, nella stessa forma: «2026-11-20»,
 *  «2026-11» (un mese), «2026» (un anno); null se non è una data. */
export function giornoScritto(valore: string | undefined): string | null {
  const s = (valore ?? "").trim();
  if (!s) return null;
  const anno = (a: string) => (a.length === 2 ? 2000 + Number(a) : Number(a));
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (m) return `${m[1]}-${due(+m[2])}-${due(+m[3])}`;
  m = s.match(/^(\d{1,2})[/.\-](\d{1,2})[/.\-](\d{2}|\d{4})$/);
  if (m) return `${anno(m[3])}-${due(+m[2])}-${due(+m[1])}`;
  m = s.match(/^(\d{4})-(\d{1,2})$/);
  if (m) return `${m[1]}-${due(+m[2])}`;
  m = s.match(/^(\d{1,2})[/.\-](\d{4})$/);
  if (m) return `${m[2]}-${due(+m[1])}`;
  if (/^\d{4}$/.test(s)) return s;
  return null;
}
function passaFiltroData(v: unknown, f: FiltroReport, atteso: string): boolean {
  const giorno = giornoDelValore(v);
  // si confronta la parte che conta: tutto il giorno, o solo mese/anno
  const pezzo = giorno.slice(0, atteso.length);
  switch (f.operatore) {
    case "uguale":
    case "contiene":
      return giorno !== "" && pezzo === atteso;
    case "diverso":
      return pezzo !== atteso;
    case "maggiore":
      return giorno !== "" && pezzo > atteso;
    case "minore":
      return giorno !== "" && pezzo < atteso;
    default:
      return true;
  }
}

function passaFiltro(v: unknown, f: FiltroReport, tipo?: TipoCampo): boolean {
  if (tipo === "data" && f.operatore !== "vuoto" && f.operatore !== "non_vuoto") {
    const atteso = giornoScritto(f.valore);
    if (atteso) return passaFiltroData(v, f, atteso);
    // non è una data riconoscibile: si confronta il testo come prima
  }
  const testo = v == null ? "" : semplice(String(v));
  const atteso = semplice(f.valore ?? "");
  switch (f.operatore) {
    case "vuoto":
      return testo === "";
    case "non_vuoto":
      return testo !== "";
    case "uguale":
      return testo === atteso;
    case "diverso":
      return testo !== atteso;
    case "contiene": {
      // PIÙ VALORI separati da virgola = basta che ci sia UNO dei due
      // (24/08/2026: «Spatium, Veco» prende i piani di entrambe — serve
      // ai report "di un cliente o più")
      const alternative = atteso
        .split(",")
        .map((x) => x.trim())
        .filter(Boolean);
      if (alternative.length === 0) return true;
      return alternative.some((a) => testo.includes(a));
    }
    case "maggiore": {
      const a = numero(v);
      const b = numero(f.valore);
      return a != null && b != null ? a > b : testo > atteso;
    }
    case "minore": {
      const a = numero(v);
      const b = numero(f.valore);
      return a != null && b != null ? a < b : testo < atteso && testo !== "";
    }
  }
}

/**
 * Esegue un report sui dati vivi. `vedeSoldi` = Proprietà/Amministrazione:
 * per gli altri i campi gated spariscono da colonne, filtri e totali.
 */
export function eseguiReport(
  def: DefinizioneReport,
  dati: DatiFonti,
  vedeSoldi: boolean,
): RisultatoReport | null {
  const fonte = fonteDi(def.fonte);
  if (!fonte) return null;
  if (fonte.gated && !vedeSoldi) return null;

  // LE NOTE (05/11/2026): senza la scelta i loro campi non esistono; con
  // la scelta diventano testo (l'ultima, o tutta la storia) e si vedono
  // da sole come colonne, in fondo
  const modoNote: ModoNote = def.note ?? "no";
  const campiVisibili = fonte.campi.filter(
    (c) => (vedeSoldi || !c.gated) && (!c.nota || modoNote !== "no"),
  );
  const visibile = (id: string) => campiVisibili.some((c) => c.id === id);
  const campiNote = campiVisibili.filter((c) => c.nota).map((c) => c.id);
  const colonneScelte = [
    ...def.colonne.filter((id) => !campiNote.includes(id)),
    ...campiNote,
  ];

  let righe = fonte.righe(dati);
  // appuntamenti e compiti solo se chiesti (05/11/2026)
  if (fonte.conAgenda && !def.agenda) righe = righe.filter((r) => !r._agenda);
  if (fonte.campi.some((c) => c.nota))
    righe = righe.map((r) => {
      const t = { ...r };
      for (const c of fonte.campi) if (c.nota) t[c.id] = testoNote(r[c.id], modoNote);
      return t;
    });
  // i filtri sui campi che non puoi vedere non esistono per te
  def.filtri
    .filter((f) => visibile(f.campo))
    .forEach((f) => {
      const tipo = fonte.campi.find((c) => c.id === f.campo)?.tipo;
      righe = righe.filter((r) => passaFiltro(r[f.campo], f, tipo));
    });

  const conteggio = righe.length;

  const sommaCampo =
    def.metrica === "somma" && def.campoSomma && visibile(def.campoSomma)
      ? def.campoSomma
      : null;
  const campoMetrica = sommaCampo
    ? campiVisibili.find((c) => c.id === sommaCampo)
    : undefined;
  const metricaTipo: TipoCampo = campoMetrica?.tipo ?? "numero";
  const metricaNome = campoMetrica
    ? `Somma di ${campoMetrica.nome}`
    : maiuscola(fonte.unita);

  // ── raggruppato: una riga per gruppo, coi campi scelti aggregati ──
  // (20/08/2026: prima usciva solo gruppo+valore e i campi scelti
  // sparivano — l'utente si aspetta di vederli TUTTI, aggregati)
  if (def.raggruppa && visibile(def.raggruppa)) {
    // i campi scelti da aggregare: senza quello del raggruppamento (è il
    // nome del gruppo) e senza doppiare la metrica
    const campiGruppo = colonneScelte
      .filter((id) => id !== def.raggruppa && id !== def.raggruppa2 && visibile(id))
      .map((id) => campiVisibili.find((c) => c.id === id))
      .filter((c): c is CampoFonte => !!c);

    type Banco = {
      valore: number;
      conteggio: number;
      somme: Record<string, number>;
      distinti: Record<string, Set<string>>;
      // per date e mesi: il periodo coperto dentro al gruppo (min–max)
      intervalli: Record<string, { min: string; max: string }>;
      righe: Record<string, unknown>[];
    };
    const raggruppaRighe = (
      elenco: Record<string, unknown>[],
      campo: string,
      aggregati: CampoFonte[],
    ): GruppoReport[] => {
    const campiGruppo = aggregati;
    const banco = new Map<string, Banco>();
    elenco.forEach((r) => {
      const chiave = String(r[campo] ?? "—") || "—";
      let b = banco.get(chiave);
      if (!b) {
        b = { valore: 0, conteggio: 0, somme: {}, distinti: {}, intervalli: {}, righe: [] };
        banco.set(chiave, b);
      }
      b.righe.push(r);
      b.conteggio += 1;
      b.valore += sommaCampo ? (numero(r[sommaCampo]) ?? 0) : 1;
      campiGruppo.forEach((c) => {
        if (sommabile(c.tipo) || c.tipo === "percento") {
          b!.somme[c.id] = (b!.somme[c.id] ?? 0) + (numero(r[c.id]) ?? 0);
        } else if (c.tipo === "data" || c.tipo === "mese") {
          // il periodo: le date ISO si confrontano come testo
          const v = String(r[c.id] ?? "").trim();
          if (v) {
            const i = b!.intervalli[c.id];
            if (!i) b!.intervalli[c.id] = { min: v, max: v };
            else {
              if (v < i.min) i.min = v;
              if (v > i.max) i.max = v;
            }
          }
        } else {
          const v = r[c.id];
          if (v != null && String(v).trim() !== "") {
            (b!.distinti[c.id] ??= new Set()).add(String(v));
          }
        }
      });
    });

    const ordineDi = (b?: Banco) => {
      const o = (b?.righe ?? [])
        .map((r) => r[`_ordine_${campo}`] ?? r._ordine)
        .filter((x): x is string => typeof x === "string");
      return o.length ? o.sort()[0] : null;
    };
    const gruppi: GruppoReport[] = [...banco.entries()]
      .map(([nome, b]) => {
        const dettagli: Record<string, unknown> = {};
        campiGruppo.forEach((c) => {
          if (sommabile(c.tipo)) {
            dettagli[c.id] = Math.round((b.somme[c.id] ?? 0) * 100) / 100;
          } else if (c.tipo === "percento") {
            // la media: la somma delle percentuali non direbbe niente
            dettagli[c.id] =
              b.conteggio > 0 ? (b.somme[c.id] ?? 0) / b.conteggio : null;
          } else if (c.tipo === "data" || c.tipo === "mese") {
            // il PERIODO coperto: "dal … al …" (o la data sola, se è una)
            const i = b.intervalli[c.id];
            dettagli[c.id] = !i
              ? ""
              : i.min === i.max
                ? formattaValore(i.min, c.tipo)
                : `dal ${formattaValore(i.min, c.tipo)} al ${formattaValore(i.max, c.tipo)}`;
          } else {
            const tutti = [...(b.distinti[c.id] ?? [])];
            dettagli[c.id] =
              tutti.length === 0
                ? ""
                : tutti.length <= 3
                  ? tutti.join(", ")
                  : `${tutti.slice(0, 3).join(", ")} +${tutti.length - 3}`;
          }
        });
        return {
          nome,
          valore: Math.round(b.valore * 100) / 100,
          conteggio: b.conteggio,
          dettagli,
          righe: b.righe,
          pct: avanzamento(b.righe),
          mesi: mesiFatti(b.righe),
        };
      })
      .sort((a, b) => {
        // le righe con un ordine loro (i progetti per mese) vanno in quell'ordine
        const oa = ordineDi(banco.get(a.nome));
        const ob = ordineDi(banco.get(b.nome));
        if (oa != null && ob != null && oa !== ob) return oa < ob ? -1 : 1;
        return b.valore - a.valore;
      });
    return gruppi;
    };

    const gruppi = raggruppaRighe(righe, def.raggruppa, campiGruppo);
    // il secondo livello: dentro ogni gruppo, i suoi sottogruppi
    if (def.raggruppa2 && def.raggruppa2 !== def.raggruppa && visibile(def.raggruppa2))
      for (const g of gruppi) g.sotto = raggruppaRighe(g.righe ?? [], def.raggruppa2, campiGruppo);

    // i totali delle colonne sommabili, per la riga in fondo
    const totali: Record<string, number> = {};
    campiGruppo.filter((c) => sommabile(c.tipo)).forEach((c) => {
      totali[c.id] =
        Math.round(
          gruppi.reduce((s, g) => s + ((g.dettagli[c.id] as number) ?? 0), 0) *
            100,
        ) / 100;
    });

    return {
      fonte,
      campi: campiGruppo,
      righe: [],
      totali,
      gruppi,
      metricaTipo,
      metricaCampoId: sommaCampo ?? undefined,
      metricaNome,
      conteggio,
    };
  }

  // ── piatto: le colonne scelte (o le prime 6 di fabbrica) ──
  const colonneIds = (
    def.colonne.length > 0
      ? colonneScelte.filter(visibile)
      : [
          ...campiVisibili.filter((c) => !c.nota).slice(0, 6).map((c) => c.id),
          ...campiNote,
        ]
  );
  const campi = colonneIds
    .map((id) => campiVisibili.find((c) => c.id === id))
    .filter((c): c is CampoFonte => !!c);

  const totali: Record<string, number> = {};
  campi
    .filter((c) => sommabile(c.tipo))
    .forEach((c) => {
      totali[c.id] =
        Math.round(
          righe.reduce((s, r) => s + (numero(r[c.id]) ?? 0), 0) * 100,
        ) / 100;
    });

  return {
    fonte,
    campi,
    righe,
    totali,
    metricaTipo,
    metricaCampoId: sommaCampo ?? undefined,
    metricaNome,
    conteggio,
  };
}

// ── FORMATTAZIONE dei valori a video ────────────────────────────────────
export function formattaValore(v: unknown, tipo: TipoCampo): string {
  if (v == null || v === "") return "—";
  switch (tipo) {
    case "euro": {
      const n = numero(v);
      return n == null
        ? String(v)
        : n.toLocaleString("it-IT", { style: "currency", currency: "EUR" });
    }
    case "percento": {
      const n = numero(v);
      return n == null
        ? String(v)
        : `${(n * 100).toLocaleString("it-IT", { maximumFractionDigits: 1 })}%`;
    }
    case "numero": {
      const n = numero(v);
      return n == null ? String(v) : n.toLocaleString("it-IT");
    }
    case "data": {
      const s = String(v);
      const d = new Date(s);
      return Number.isNaN(d.getTime())
        ? s
        : d.toLocaleDateString("it-IT");
    }
    case "mese": {
      const s = String(v);
      return /^\d{4}-\d{2}$/.test(s) ? etichettaMese(s) : s;
    }
    case "durata": {
      const n = numero(v);
      return n == null ? String(v) : oreMinuti(Math.round(n));
    }
    default:
      return String(v);
  }
}
