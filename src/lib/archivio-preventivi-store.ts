"use client";
import type { ObiettiviPreventivo } from "@/lib/obiettivi-store";
import { spostaInElenco } from "@/lib/nome-azienda-copie";
import { rinominaInElenco } from "@/lib/nome-azienda-copie";

// Archivio LOCALE dei preventivi inviati. Nessun database.
import { useSyncExternalStore } from "react";
import { salvaLocale, leggiLocale, rimuoviLocale, onScrittaAltrove } from "@/lib/storage-sicuro";
import { firma, chiSeiAdesso, elencoTeam } from "@/lib/team-store";
import {
  generaTaskDaPreventivo,
  esistonoProgettiDiPreventivo,
  allineaDurata,
  allineaClienteDelPreventivo,
  rendiMensiliISingoli,
  chiaveMese,
  togliVociTolte,
  allineaTitoli,
  rimuoviProgettiDiPreventivo,
  lavoroGiaPartito,
  tagliaLavoriDopo,
  allineaDateDelleVoci,
  registraStepEsclusi,
} from "@/lib/lavori-store";
import { elencoTempiStep, elencoTimerStep } from "@/lib/tempi-step-store";
import { rimuoviPianiDeiProgetti } from "@/lib/piani-store";
import {
  spostaInZona,
  updateContatto,
  getContatto,
  relazioneDi,
} from "@/lib/contatti-store";
import {
  opportunitaTutte,
  updateOpportunita,
  avanzaFase,
} from "@/lib/opportunita-store";
import { personeDa, elencoGruppi, membriTotali } from "@/lib/gruppi-store";
import { addNotifica } from "@/lib/notifiche-store";
import { fotografaAccettazione } from "@/lib/revisioni-store";
import { getServizioByCodice, sezioniDi } from "@/lib/servizi-store";
import type { Destinazione, RigaPreventivo } from "@/lib/preventivo-store";

// A che punto è il preventivo. "Da finire" lo mette il CRM al primo
// salvataggio, "Inviato" parte da solo quando lo mandi, "Accettato" quando lo
// chiudi vinto; gli altri li scegli tu nell'elenco.
export type StatoPreventivo =
  | "da_finire"
  | "pronto"
  | "inviato"
  | "accettato"
  | "non_accettato";

export const STATI_PREVENTIVO: StatoPreventivo[] = [
  "da_finire",
  "pronto",
  "inviato",
  "accettato",
  "non_accettato",
];

export const STATO_PREV_LABELS: Record<StatoPreventivo, string> = {
  da_finire: "Da finire",
  pronto: "Pronto",
  inviato: "Inviato",
  accettato: "Accettato SÌ",
  non_accettato: "Accettato NO",
};

export const STATO_PREV_BADGE: Record<StatoPreventivo, string> = {
  da_finire: "bg-slate-100 text-slate-600",
  pronto: "bg-amber-100 text-amber-700",
  inviato: "bg-blue-100 text-blue-700",
  accettato: "bg-emerald-100 text-emerald-700",
  non_accettato: "bg-red-100 text-red-700",
};

export type PreventivoInviato = {
  id: string;
  cliente: string;
  contattoId?: string; // aggancio preciso al Contatto (se noto)
  destinazione?: Destinazione; // solo quando è stato davvero inviato
  righe: RigaPreventivo[];
  scontoPct: number; // sconto FINALE su tutto (le righe hanno il loro)
  scontoId?: string; // quale sconto dell'anagrafica era stato scelto
  /**
   * PERCHÉ NON È STATO ACCETTATO (09/09/2026): una voce sola dalla tendina
   * (prezzo, tempi, concorrente…), si sceglie dall'elenco Preventivi quando
   * lo stato è «Accettato NO». È il dato delle statistiche sui persi.
   */
  motivoPerdita?: string;
  /**
   * SENZA I RAGGRUPPAMENTI PER PAGAMENTO (21/09/2026, richiesta dell'utente):
   * le voci escono tutte di seguito, senza «Una tantum»/«Canone annuale», e
   * il riepilogo fa un totale unico. Scelta di QUESTO preventivo: si salva
   * con lui e si cambia risalvandolo.
   */
  senzaRaggruppamenti?: boolean;
  /**
   * CONDIZIONI DI PAGAMENTO (21/09/2026): il testo in fondo al documento,
   * fotografato al salvataggio. Cambiare lo standard di casa o le
   * condizioni del cliente non riscrive i preventivi già fatti.
   */
  condizioniPagamento?: string;
  /** LA MODALITÀ DI PAGAMENTO scelta dalla tendina (25/10/2026, fase 3,
   *  blocco 114): da lei il testo qui sopra e le rate degli incassi */
  modalitaId?: string;
  /** GLI OBIETTIVI DEL CLIENTE (18/10/2026, blocco 97): scelti nel
   *  preventivo, all'accettazione sono quelli pattuiti. */
  obiettivi?: ObiettiviPreventivo;
  scadenza?: string; // ISO: entro quando il lavoro andrà eseguito
  /** IL NUMERO DI PRIMA (02/09/2026, richiesta dell'utente): caricando i
   *  preventivi vecchi, quelli avevano già una loro numerazione, e il
   *  cliente li conosce con QUELLA. Il numero nuovo continua a farlo il
   *  CRM da sé: questo si affianca, non lo sostituisce. È testo libero
   *  perché le vecchie numerazioni erano di ogni forma («2019/42», «A-17»). */
  numeroVecchio?: string;
  /** Durata del contratto in MESI concordata col cliente: va nella zona
   *  verde del contratto compilato. */
  durataMesi?: number;
  /** QUANDO IL CLIENTE HA ACCETTATO (08/10/2026, blocco 74): lo timbra il
   *  primo passaggio ad «Accettato». È anche il mese da cui partono i giri
   *  nel CRM (quelli di prima, per i contratti caricati dopo, si erano fatti
   *  fuori dal CRM). */
  accettatoAt?: string;
  /** QUANDO È STATA PREPARATA LA CARTELLA SU SHAREPOINT (24/10/2026,
   *  blocco 106): scheda d'ordine e contratto si depositano una volta
   *  sola, alla prima accettazione. Prima si riscrivevano a ogni ritorno
   *  ad «Accettato», anche su file già sistemati a mano. */
  archiviatoAt?: string;
  /** IL CONTRATTO SCRITTO (08/10/2026, blocco 75): inizio e fine del primo
   *  periodo come stanno sul contratto. Per i contratti nuovi la fine la
   *  propone il CRM all'accettazione (accettazione + durata); per quelli
   *  già in corso l'ha data l'utente, ed è spesso diversa (13 mesi). */
  contrattoInizio?: string;
  contrattoFine?: string;
  /** RINNOVO AUTOMATICO: di quanti mesi si rinnova da solo alla scadenza se
   *  il cliente non dà disdetta (vuoto = non si rinnova da solo). */
  rinnovoAutoMesi?: number;
  /** quando il cliente ha dato disdetta: alla scadenza il contratto finisce */
  disdettaAt?: string;
  /** FINO A QUANDO SI LAVORA DOPO LA DISDETTA (05/11/2026, blocco 120):
   *  fino alla scadenza, per qualche mese ancora, o niente più da subito.
   *  Colonna `fine_lavori`. */
  fineLavori?: FineLavori;
  /**
   * GLI STEP DA VERIFICARE PRIMA DELLA SVEGLIA (05/11/2026, richiesta
   * dell'utente). Un preventivo accettato da oggi in poi NON manda subito i
   * progetti nella sveglia: prima si controllano gli step dei suoi prodotti
   * (e si correggono nella scheda del prodotto), poi un amministratore
   * preme «Ok, passa in produzione». I preventivi accettati prima non
   * hanno il segno: sono già in produzione. Colonne `step_da_verificare`,
   * `produzione_at`, `produzione_da_nome` (blocco 121).
   */
  stepDaVerificare?: boolean;
  produzioneAt?: string;
  produzioneDaNome?: string;
  /**
   * GLI STEP NON PREVISTI PER QUESTO CLIENTE (10/11/2026, richiesta
   * dell'utente): nel prodotto ci sono tutti gli step possibili; qui, per
   * codice del prodotto, le chiavi (sezione::step, vedi `chiaveStep`) di
   * quelli tolti per questo preventivo. Nei suoi progetti nascono «non
   * previsti»: non si lavorano, non si contano, si riattivano con un clic.
   * Il prodotto e gli altri preventivi non cambiano. Colonna
   * `step_esclusi` (blocco 127).
   */
  stepEsclusi?: Record<string, string[]>;
  /**
   * LE NOTE DEGLI STEP PER QUESTO CLIENTE (20/11/2026, richiesta
   * dell'utente): mentre il preventivo accettato aspetta di passare in
   * produzione si può lasciare una nota su uno step; vale solo per questo
   * preventivo (il prodotto in anagrafica non la vede). Per codice del
   * prodotto e chiave dello step (`chiaveStep`). Gli operativi la vedono
   * con un'iconcina sugli step da lavorare. Colonna `note_step` (blocco 141).
   */
  noteStep?: Record<string, Record<string, NotaStepPreventivo>>;
  /**
   * I LAVORI SOSPESI (04/12/2026, richiesta dell'utente: clienti che ci
   * bloccano i lavori, o lavori fermati da noi). Si sospende il preventivo
   * intero (`tutto`) o alcune sue voci (`voci`, per codice fisso della
   * riga): i loro progetti spariscono da sveglia, calendario, avvisi e
   * report di avanzamento, ma restano tutti salvati (step fatti compresi)
   * e tornano con «Riprendi». Ogni sospensione è un periodo dal/al: lo
   * storico resta. Colonna `sospensioni` (blocco 156).
   */
  sospensioni?: SospensioniPreventivo;
  /**
   * I GIRI IN PIÙ (16/10/2026, caso Elena Kolt): un'ECCEZIONE decisa a
   * parte, giri oltre la fine del contratto per alcuni servizi, senza
   * spostare la scadenza. `servizi` = codice → quanti in più; `fine` = la
   * scadenza a cui si riferiscono: con un rinnovo la scadenza cambia e
   * l'eccezione si spegne da sola (quei mesi entrano nel periodo nuovo).
   * Colonna `giri_extra` (blocco 91).
   */
  giriExtra?: { fine: string; servizi: Record<string, number> };
  /** I RINNOVI fatti (a mano o in automatico): ognuno sposta la fine in
   *  avanti dei suoi mesi. La durata qui sopra resta quella del primo
   *  periodo, che è quella scritta nel contratto. */
  rinnovi?: RinnovoContratto[];
  confermaRinnovo?: ConfermaRinnovo;
  assegnatiA?: string[]; // persone/gruppi del CRM da tenere informati
  data: string; // ISO
  /** QUANDO È STATO MANDATO al cliente: lo timbra da sé il passaggio di stato
   *  a "Inviato" ed è la data che finisce nella zona rossa del contratto
   *  ("OFFERTA del …"). Diverso da `data`, che è la creazione. */
  inviatoAt?: string;
  modificatoAt?: string; // ISO: ultima modifica dopo l'invio
  bozza?: boolean; // vecchio campo: sostituito da `stato`
  stato?: StatoPreventivo;
  // CHI HA FATTO IL PREVENTIVO: firmato dallo store al primo salvataggio.
  // È il dato su cui gireranno le statistiche commerciali.
  creatoDaId?: string;
  creatoDaNome?: string;
};

/** Un periodo di sospensione: aperto finché non ha `al`. */
export type PeriodoSospensione = {
  dal: string;
  daNome?: string;
  motivo?: string;
  al?: string;
  ripresoDaNome?: string;
};
export type SospensioniPreventivo = {
  tutto?: PeriodoSospensione[];
  voci?: Record<string, PeriodoSospensione[]>;
};

/** Salva le sospensioni senza toccare «modificato il»: non è una modifica
 *  del preventivo, è lo stato dei lavori. */
export function impostaSospensioni(id: string, s: SospensioniPreventivo) {
  write(read().map((p) => (p.id === id ? { ...p, sospensioni: s } : p)));
}

/** La scelta fatta con la disdetta. */
export type FineLavori = {
  scelta: "scadenza" | "mesi" | "subito";
  /** l'ultimo mese di lavoro tenuto ("2026-12"); "" = nessuno (subito) */
  fino?: string;
  /** quanti mesi ancora (scelta «mesi»), per ricordarlo nella scheda */
  mesi?: number;
  at?: string;
  daNome?: string;
};

/** Il taglio dei lavori in vigore: solo con la disdetta segnata e una
 *  scelta che finisce prima della scadenza. */
export function taglioLavori(
  p: PreventivoInviato,
): { fino: string; unaTantum: boolean } | null {
  const f = p.fineLavori;
  if (!p.disdettaAt || !f || f.scelta === "scadenza") return null;
  return f.scelta === "subito"
    ? { fino: "", unaTantum: true }
    : f.fino
      ? { fino: f.fino, unaTantum: false }
      : null;
}

export type RinnovoContratto = {
  mesi: number;
  /** quando è stato deciso */
  at: string;
  daId?: string;
  daNome?: string;
  /** rinnovo fatto dal CRM da solo alla scadenza (niente disdetta) */
  auto?: boolean;
  /** la fine che questo rinnovo ha allungato (YYYY-MM-DD): impedisce di
   *  rinnovare due volte la stessa scadenza */
  perFine?: string;
  /** rinnovato in automatico SENZA che nessuno abbia risposto alla domanda
   *  «ha disdetto?» (24/10/2026, decisione D9) */
  senzaConferma?: boolean;
};

/** LA RISPOSTA «NESSUNA DISDETTA» (24/10/2026, D9, blocco 112): 30 giorni
 *  prima della fine la Proprietà conferma che il cliente non ha disdetto. */
export type ConfermaRinnovo = {
  perFine: string;
  daId?: string;
  daNome?: string;
  at: string;
};

/** Una data + N mesi, a mezzanotte: il 31 gennaio + 1 mese è il 28 (o 29)
 *  febbraio, non il 3 marzo. */
export function piuMesi(data: Date | string, mesi: number): Date {
  const d = new Date(data);
  const giorno = d.getDate();
  d.setHours(0, 0, 0, 0);
  d.setDate(1);
  d.setMonth(d.getMonth() + Math.round(mesi));
  const ultimo = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
  d.setDate(Math.min(giorno, ultimo));
  return d;
}

/** I mesi aggiunti dai rinnovi. */
export function mesiDeiRinnovi(p: PreventivoInviato): number {
  return (p.rinnovi ?? []).reduce((n, r) => n + Math.round(r.mesi), 0);
}

/**
 * LA SCADENZA DI UN CONTRATTO DI N MESI CHE PARTE IN UNA CERTA DATA (08/10/2026,
 * regola dell'utente): il piano si prepara il mese prima, quindi un contratto
 * «dal 1° gennaio al 1° febbraio dell'anno dopo» sono 12 piani — preparati da
 * gennaio a dicembre, coprono febbraio → gennaio — e a gennaio non c'è più
 * niente da fare. La scadenza è il 1° del mese DOPO l'ultimo mese coperto:
 * mese d'inizio + N + 1. Accettato a ottobre per 12 mesi → 01/11 dell'anno dopo.
 */
export function scadenzaDi(inizio: Date | string, mesi: number): Date {
  const d = new Date(inizio);
  return new Date(d.getFullYear(), d.getMonth() + Math.round(mesi) + 1, 1);
}

/** La fine del PRIMO periodo: quella scritta, o quella di regola. */
export function fineScritta(p: PreventivoInviato): Date | null {
  if (p.contrattoFine) {
    const d = new Date(p.contrattoFine);
    d.setHours(0, 0, 0, 0);
    return d;
  }
  if (p.durataMesi && p.accettatoAt) return scadenzaDi(p.accettatoAt, p.durataMesi);
  return null;
}

/**
 * LA SCADENZA DEL CONTRATTO (08/10/2026): la fine scritta (o accettazione +
 * durata) spostata in avanti dai rinnovi. Solo per i preventivi accettati;
 * gli una tantum senza una fine scritta non scadono.
 */
export function fineContratto(p: PreventivoInviato): Date | null {
  if (statoPreventivo(p) !== "accettato") return null;
  const base = fineScritta(p);
  if (!base) return null;
  const extra = mesiDeiRinnovi(p);
  return extra ? piuMesi(base, extra) : base;
}

/** I GIRI IN PIÙ ancora validi: solo per la scadenza a cui si riferivano
 *  (dopo un rinnovo l'eccezione si spegne da sola). codice → quanti. */
export function giriExtraDi(p: PreventivoInviato): Record<string, number> {
  const fine = fineContratto(p);
  if (!p.giriExtra || !fine) return {};
  return p.giriExtra.fine === fine.toISOString().slice(0, 10)
    ? p.giriExtra.servizi
    : {};
}

/**
 * I CANONI CHE PARTONO DOPO (04/12/2026, caso Canobbio: «Gestione Web»
 * aggiunta a dicembre a un contratto entrato nel CRM a settembre, «i mesi
 * passati non li contiamo»). Una voce mensile col periodo «Dal» scritto a
 * mano DOPO l'inizio dei giri ha meno giri: partono da quel mese. Per
 * codice del servizio: il mese di partenza e quanti mesi in meno.
 */
export function partenzeVoci(p: PreventivoInviato): Record<string, { mese: string; meno: number }> {
  const da = inizioGiri(p);
  if (!da) return {};
  const chiave = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
  const inizio = chiave(da);
  const out: Record<string, { mese: string; meno: number }> = {};
  for (const r of p.righe) {
    if (r.ricorrenza !== "mensile" || !r.periodo?.inizio) continue;
    const mese = r.periodo.inizio.slice(0, 7);
    if (mese <= inizio) continue;
    const [a1, m1] = inizio.split("-").map(Number);
    const [a2, m2] = mese.split("-").map(Number);
    out[r.codice] = { mese, meno: (a2 - a1) * 12 + (m2 - m1) };
  }
  return out;
}

/** Quanti giri in più (o in meno) per servizio: l'eccezione dei giri in
 *  più e i canoni che partono dopo, insieme. */
export function correzioniGiri(p: PreventivoInviato): Record<string, number> {
  const out = { ...giriExtraDi(p) };
  for (const [codice, x] of Object.entries(partenzeVoci(p)))
    out[codice] = (out[codice] ?? 0) - x.meno;
  return out;
}

/** Cambia i giri in più di un servizio (l'eccezione) e allinea subito la
 *  sveglia: il giro nasce (o, se intatto, se ne va). */
export function impostaGiriExtra(
  preventivoId: string,
  codice: string,
  quanti: number,
): EsitoCompleta {
  const p = read().find((x) => x.id === preventivoId);
  const fine = p ? fineContratto(p) : null;
  if (!p || !fine) return { nati: 0, aggiunti: 0, tolti: 0, tenuti: 0 };
  const servizi = { ...giriExtraDi(p) };
  if (quanti > 0) servizi[codice] = Math.round(quanti);
  else delete servizi[codice];
  updateInviato(p.id, {
    giriExtra: Object.keys(servizi).length
      ? { fine: fine.toISOString().slice(0, 10), servizi }
      : undefined,
  });
  return completaProgettiDiPreventivo(p.id);
}

/** Da quando partono i giri nel CRM: dal mese in cui il contratto è entrato
 *  nel CRM, o dal suo inizio se parte dopo. */
export function inizioGiri(p: PreventivoInviato): Date | null {
  return (
    [p.accettatoAt, p.contrattoInizio]
      .filter((x): x is string => !!x)
      .map((x) => new Date(x))
      .sort((a, b) => b.getTime() - a.getTime())[0] ?? null
  );
}

/**
 * QUANTI MESI DI LAVORO VANNO NEL CRM, cioè quanti giri per ogni canone:
 * dal mese in cui partono i giri fino a DUE mesi prima del mese della
 * scadenza (08/10/2026, regola dell'utente: il piano si prepara il mese
 * prima, e il mese prima della scadenza è l'ultimo coperto, non lavorato).
 * Scadenza 01/07/2027, giri da settembre → settembre…maggio = 9. Un
 * contratto nuovo di 12 mesi (scadenza di regola) torna esattamente 12.
 * Senza date torna la vecchia regola: durata + rinnovi.
 */
export function mesiDelContratto(p: PreventivoInviato): number {
  if (!p.durataMesi) return 0;
  const fine = fineContratto(p);
  const da = inizioGiri(p);
  if (!fine || !da) return Math.round(p.durataMesi) + mesiDeiRinnovi(p);
  const mesi =
    (fine.getFullYear() - da.getFullYear()) * 12 +
    (fine.getMonth() - da.getMonth()) -
    1;
  return Math.max(1, mesi);
}

/** Lo stato del preventivo (i record vecchi non ce l'hanno: si ricava). */
export function statoPreventivo(p: PreventivoInviato): StatoPreventivo {
  return p.stato ?? (p.bozza ? "da_finire" : "inviato");
}

const KEY = "crm-archivio-preventivi";
const EMPTY: PreventivoInviato[] = [];
let cache: PreventivoInviato[] | null = null;
const listeners = new Set<() => void>();
// un'altra scheda ha scritto: si butta la copia in memoria e si rilegge
onScrittaAltrove(KEY, () => {
  cache = null;
  listeners.forEach((l) => l());
});

function read(): PreventivoInviato[] {
  if (cache) return cache;
  if (typeof window === "undefined") return EMPTY;
  try {
    cache = JSON.parse(
      leggiLocale(KEY) || "[]",
    ) as PreventivoInviato[];
  } catch {
    cache = [];
  }
  return cache;
}

function write(next: PreventivoInviato[]) {
  cache = next;
  if (typeof window !== "undefined")
    salvaLocale(KEY, JSON.stringify(next));
  listeners.forEach((l) => l());
}

export function archiviaPreventivo(
  p: Omit<PreventivoInviato, "id" | "data">,
): PreventivoInviato {
  const item: PreventivoInviato = {
    ...firma(),
    ...p,
    id: crypto.randomUUID(),
    data: new Date().toISOString(),
  };
  write([item, ...read()]);
  // un preventivo per l'azienda porta l'opportunità (se è chiaro quale)
  // alla fase «Preventivo»: da lì il sottotitolo legge lo stato di questo
  const opp = opportunitaDelPreventivo(item);
  if (opp) avanzaFase(opp.id, "preventivo");
  return item;
}

/**
 * CAMBIO DI STATO — è l'unico interruttore del preventivo.
 * Mettendo "Accettato SÌ" (dall'elenco o da dentro il preventivo) partono i
 * PROGETTI per gli operativi, uno per pezzo venduto, e il cliente diventa
 * cliente a tutti gli effetti. Su ogni altro stato non succede altro.
 * Torna quanti progetti sono stati generati (0 se c'erano già).
 */
/**
 * SI PUÒ TOGLIERE «ACCETTATO»? (20/10/2026, richiesta dell'utente dopo il
 * caso Elena Kolt). Se sui suoi progetti c'è già lavoro — uno step fatto,
 * uno in calendario, un tempo registrato — NO, per nessuno (Proprietà
 * compresa): il cliente uscirebbe da report, incassi e avvisi di scadenza
 * mentre i ragazzi ci lavorano. Torna il motivo, o "" se si può.
 */
export function ostacoloALasciareAccettato(p: PreventivoInviato): string {
  if (statoPreventivo(p) !== "accettato") return "";
  const tempi = new Set(elencoTempiStep().map((t) => t.stepId));
  const timer = new Set(
    elencoTimerStep()
      .filter((t) => t.accumulatoSec > 0 || t.avviatoAt)
      .map((t) => t.stepId),
  );
  const l = lavoroGiaPartito(p.id, (id) => tempi.has(id) || timer.has(id));
  if (l.fatti + l.inCalendario + l.conTempo === 0) return "";
  const pezzi = [
    l.fatti > 0 ? `${l.fatti} ${l.fatti === 1 ? "step fatto" : "step fatti"}` : "",
    l.inCalendario > 0 ? `${l.inCalendario} in calendario` : "",
    l.conTempo > 0 ? `${l.conTempo} con del tempo registrato` : "",
  ].filter(Boolean);
  return `Non si può: questo preventivo ha ${l.progetti} ${l.progetti === 1 ? "progetto già partito" : "progetti già partiti"}, con ${pezzi.join(", ")}. Se il cliente ha disdetto, usa la disdetta del contratto.`;
}

/** Manca qualcosa per accettarlo? Torna il motivo, o "" se si può. */
export function ostacoloAdAccettare(p: PreventivoInviato): string {
  if (!p.scadenza)
    return "Manca la «Scadenza esecuzione lavori»: è la data che il CRM mette a calendario per tutto il preventivo, e senza i progetti nascono senza un termine.";
  /**
   * ⚠️ NIENTE PROGETTI VUOTI IN PRODUZIONE (11/09/2026, richiesta
   * dell'utente dopo il caso «Analisi 360°» di Mg Car Truck).
   *
   * Un prodotto senza step genera un progetto senza niente da fare: nella
   * Sveglia compare un lavoro che non dice cosa fare, e nessuno se ne
   * accorge finché non è tardi. La regola «almeno uno step» c'era già
   * sulla scheda del prodotto, ma non qui — e i prodotti vecchi, o quelli
   * spariti dal catalogo, passavano lo stesso. Ora si controlla prima di
   * dire «Accettato SÌ»: si sistema il prodotto, poi si accetta.
   */
  const monchi = (p.righe ?? [])
    .map((r) => {
      const s = getServizioByCodice(r.codice);
      if (!s) return `${r.nome || r.codice} (non è più in catalogo)`;
      const quanti = sezioniDi(s).reduce((n, sez) => n + sez.step.length, 0);
      return quanti === 0 ? `${r.nome || r.codice} (nessuno step)` : "";
    })
    .filter(Boolean);
  if (monchi.length > 0)
    return `Senza il lavoro da fare il progetto nasce vuoto: ${monchi.join("; ")}. Apri il prodotto in Prodotti/Servizi, scrivi le sue sezioni con almeno uno step, e poi accetta.`;
  /**
   * ⚠️ NIENTE PROGETTI CHE NON VEDE NESSUNO (18/09/2026, decisione
   * dell'utente). Il progetto lo vede SOLO chi rientra in «Chi lo lavora»
   * del prodotto: gruppo e/o specializzazione. Se sulla scheda è vuoto, il
   * progetto nascerebbe visibile alla sola Proprietà e non lo lavorerebbe
   * nessuno. Quindi: si lega il prodotto a qualcuno, poi si accetta.
   */
  const senzaNessuno = (p.righe ?? [])
    .map((r) => {
      const s = getServizioByCodice(r.codice);
      if (!s) return "";
      const legato = !!s.gruppoId || (s.specializzazioni?.length ?? 0) > 0;
      return legato ? "" : r.nome || r.codice;
    })
    .filter(Boolean);
  if (senzaNessuno.length > 0)
    return `Nessuno vedrebbe il progetto: «Chi lo lavora» è vuoto su ${senzaNessuno.join("; ")}. Apri il prodotto in Prodotti/Servizi, scegli il gruppo o la specializzazione in «Chi lo lavora», e poi accetta.`;
  return "";
}

/**
 * ⚠️ Torna il NUMERO DI PROGETTI generati, oppure -1 se l'accettazione è
 * stata rifiutata (manca la data di consegna). Il controllo sta qui, e non
 * solo nelle due tendine che lo comandano, perché la data di consegna del
 * preventivo è l'UNICA che il CRM calendarizza da sé: se non c'è, tutto il
 * lavoro venduto resta senza un termine e non se ne accorge nessuno.
 */
export function cambiaStatoPreventivo(
  id: string,
  stato: StatoPreventivo,
): number {
  const p = read().find((x) => x.id === id);
  if (!p) return 0;
  if (stato === "accettato" && ostacoloAdAccettare(p)) return -1;
  if (stato !== "accettato" && ostacoloALasciareAccettato(p)) return -2;
  const prima = statoPreventivo(p);
  // DATA DI INVIO: la timbra il passaggio a "Inviato" (i pulsanti "Invia" non
  // ci sono più). Si scrive una volta sola: se il preventivo torna indietro e
  // poi di nuovo a "Inviato", la data del primo invio resta quella buona.
  updateInviato(id, {
    stato,
    ...(stato === "inviato" && !p.inviatoAt
      ? { inviatoAt: new Date().toISOString() }
      : {}),
    // la data dell'accettazione: anche lei una volta sola, ed è da qui che
    // parte la scadenza del contratto (08/10/2026) — se c'è una durata, la
    // fine è accettazione + durata e si rinnova da sola di 12 mesi
    ...(stato === "accettato" && !p.accettatoAt
      ? accettazione(p)
      : {}),
  });

  // Chi segue il preventivo ("Assegnato a") lo trova nella campana: vale
  // per OGNI cambio di stato, anche fatto dalla tendina dell'elenco.
  const chiCambia = chiSeiAdesso();
  // LA FOTOGRAFIA DELLA COMMESSA (24/10/2026, fase 1): all'«Accettato» si
  // fissano voci, quantità, prezzi, sconti e durata
  if (stato === "accettato" && prima !== "accettato")
    fotografaAccettazione(read().find((x) => x.id === id) ?? p, chiCambia);
  if (prima !== stato) {
    const destinatari = personeDa(p.assegnatiA ?? [], elencoGruppi()).filter(
      (x) => x && x !== chiCambia?.id,
    );
    if (destinatari.length > 0) {
      addNotifica({
        tipo: "preventivo",
        testo: `Il preventivo per ${p.cliente} è passato a "${STATO_PREV_LABELS[stato]}"`,
        daNome: chiCambia?.nome,
        perIds: destinatari,
        href: `/preventivi?apri=${p.id}`,
      });
    }
  }

  if (stato !== "accettato") return 0;
  // già accettato prima: si creano solo le voci aggiunte dopo (05/10/2026)
  if (esistonoProgettiDiPreventivo(id)) {
    const e = completaProgettiDiPreventivo(id);
    return e.ostacolo ? -1 : e.nati + e.aggiunti;
  }

  // Il lead diventa cliente e la trattativa risulta vinta.
  if (p.contattoId) {
    spostaInZona(p.contattoId, "cliente");
    updateContatto(p.contattoId, { stage: "vinto" });
    // …e l'OPPORTUNITÀ dei contatti a freddo si chiude vinta, se è chiaro
    // quale: quella già legata a questo preventivo, oppure l'unica aperta
    // dell'azienda (con più aperte non si tira a indovinare)
    const opp = opportunitaDelPreventivo(p);
    if (opp)
      updateOpportunita(opp.id, {
        stato: "vinta",
        preventivoId: p.id,
        chiusaIl: new Date().toISOString(),
      });
  }

  // il preventivo com'è ADESSO (con la data di accettazione e la fine)
  const adesso = read().find((x) => x.id === id) ?? p;
  // gli step si controllano prima: i progetti nascono con «Passa in
  // produzione» (05/11/2026)
  if (inAttesaProduzione(adesso)) return 0;
  return generaPerPreventivo(adesso, false);
}

/** Accettato, ma gli step dei suoi prodotti aspettano il controllo: nella
 *  sveglia non c'è ancora niente. */
export function inAttesaProduzione(p: PreventivoInviato): boolean {
  return statoPreventivo(p) === "accettato" && !!p.stepDaVerificare && !p.produzioneAt;
}

/**
 * «OK, PASSA IN PRODUZIONE» (05/11/2026): gli step sono stati controllati,
 * i progetti nascono adesso — con gli step dei prodotti come sono ORA — e
 * vanno nella sveglia. Torna quanti, o l'ostacolo che lo impedisce.
 */
export function passaInProduzione(id: string): { creati: number; ostacolo?: string } {
  const p = read().find((x) => x.id === id);
  if (!p || !inAttesaProduzione(p)) return { creati: 0 };
  const ostacolo = ostacoloAdAccettare(p);
  if (ostacolo) return { creati: 0, ostacolo };
  const chi = chiSeiAdesso();
  updateInviato(id, {
    produzioneAt: new Date().toISOString(),
    produzioneDaNome: chi?.nome,
  });
  const ora = read().find((x) => x.id === id) ?? p;
  if (esistonoProgettiDiPreventivo(id)) {
    const e = completaProgettiDiPreventivo(id);
    return { creati: e.nati + e.aggiunti, ostacolo: e.ostacolo };
  }
  return { creati: generaPerPreventivo(ora, false) };
}

/** Rinnovo automatico proposto per ogni contratto nuovo (mesi). */
export const RINNOVO_AUTO_PREDEFINITO = 12;

/** I campi che nascono con l'accettazione. */
function accettazione(p: PreventivoInviato): Partial<PreventivoInviato> {
  const ora = new Date().toISOString();
  // gli step si controllano prima di andare nella sveglia (05/11/2026)
  if (!p.durataMesi) return { accettatoAt: ora, stepDaVerificare: true };
  return {
    accettatoAt: ora,
    stepDaVerificare: true,
    contrattoInizio: p.contrattoInizio ?? ora,
    contrattoFine: p.contrattoFine ?? scadenzaDi(ora, p.durataMesi).toISOString(),
    rinnovoAutoMesi: p.rinnovoAutoMesi ?? RINNOVO_AUTO_PREDEFINITO,
  };
}

/**
 * LE VOCI AGGIUNTE A UN PREVENTIVO GIÀ ACCETTATO (05/10/2026, richiesta
 * dell'utente). Ci si accorge di aver dimenticato una voce, la si aggiunge
 * e si salva: nascono SOLO i progetti delle voci che non ne hanno ancora
 * uno, coi loro giri e step, e vanno nella sveglia. Quelli già nati non si
 * toccano — niente rifatto, cancellato o spostato. Una voce TOLTA dal
 * preventivo non cancella il suo progetto: quello si toglie a mano.
 * Allinea anche i giri alla DURATA del contratto, se è cambiata (vedi
 * allineaDurata: si aggiungono i mesi che mancano, si tolgono solo quelli
 * intatti oltre la nuova fine).
 */
export type EsitoCompleta = {
  /** progetti nati per voci nuove */
  nati: number;
  /** progetti che hanno preso il nome nuovo della loro voce */
  rinominati?: number;
  /** giri aggiunti / tolti / tenuti per il cambio di durata */
  aggiunti: number;
  tolti: number;
  tenuti: number;
  /** il motivo per cui non si è fatto niente (manca qualcosa) */
  ostacolo?: string;
};
export function completaProgettiDiPreventivo(id: string): EsitoCompleta {
  const vuoto = { nati: 0, aggiunti: 0, tolti: 0, tenuti: 0 };
  const p = read().find((x) => x.id === id);
  if (!p || statoPreventivo(p) !== "accettato") return vuoto;
  // gli step aspettano il controllo: niente sveglia (05/11/2026)
  if (inAttesaProduzione(p)) return vuoto;
  // la disdetta con i lavori che finiscono prima (05/11/2026): «da subito»
  // non fa nascere più niente, «ancora N mesi» niente oltre l'ultimo mese
  const taglio = taglioLavori(p);
  const da = inizioGiri(p);
  const taglia = () =>
    taglio
      ? tagliaLavoriDopo({
          preventivoId: p.id,
          fino: taglio.fino,
          unaTantum: taglio.unaTantum,
          inizioGiri: da ? chiaveMese(da) : undefined,
        })
      : { tolti: 0, tenuti: 0 };
  const ostacolo = ostacoloAdAccettare(p);
  // con un ostacolo non nasce niente, ma i lavori dopo la disdetta se ne
  // vanno lo stesso
  if (ostacolo) return { ...vuoto, ...taglia(), ostacolo };
  const nati = taglio?.unaTantum ? 0 : generaPerPreventivo(p, true);
  // l'AZIENDA cambiata dopo l'accettazione: progetti e piani la seguono
  allineaClienteDelPreventivo(p.id, p.contattoId, p.cliente);
  // le DATE DELLE VOCI cambiate: i loro progetti aperti si spostano (06/11/2026)
  allineaDateDelleVoci(p.id, p.righe);
  // le voci RINOMINATE (07/10/2026): i progetti prendono il nome nuovo
  const rinominati = allineaTitoli(
    p.id,
    p.righe.map((r) => ({ codice: r.codice, nome: r.nome, quantita: r.quantita })),
  );
  // le voci TOLTE (07/10/2026): via i loro progetti, solo se intatti
  const tolte = togliVociTolte(
    p.id,
    p.righe.map((r) => ({ codice: r.codice, quantita: r.quantita })),
  );
  // i servizi diventati mensili dopo l'accettazione: il progetto singolo
  // diventa il giro 1 e allineaDurata fa nascere gli altri mesi (09/10/2026)
  if (mesiDelContratto(p) && !taglio?.unaTantum) rendiMensiliISingoli(p.id);
  const mesi = mesiDelContratto(p);
  const durata = mesi
    ? allineaDurata(
        p.id,
        mesi,
        da ? chiaveMese(da) : undefined,
        // i giri in più, e i canoni che partono dopo (04/12/2026)
        taglio ? {} : correzioniGiri(p),
        taglio?.fino,
      )
    : { aggiunti: 0, tolti: 0, tenuti: 0 };
  const tagliati = taglia();
  return {
    nati,
    rinominati,
    aggiunti: durata.aggiunti,
    tolti: durata.tolti + tolte.tolti + tagliati.tolti,
    tenuti: durata.tenuti + tolte.tenuti + tagliati.tenuti,
  };
}

function generaPerPreventivo(p: PreventivoInviato, soloMancanti: boolean): number {
  const chi = chiSeiAdesso();
  const partenze = partenzeVoci(p);
  const creati = generaTaskDaPreventivo({
    soloMancanti,
    preventivoId: p.id,
    clienteNome: p.cliente,
    clienteId: p.contattoId,
    // senza una consegna concordata vale la data di oggi
    scadenza: p.scadenza ?? new Date().toISOString(),
    // quanti mesi dura il contratto: per i servizi ricorrenti è il numero
    // di giri mensili da creare (rinnovi compresi)
    durataMesi: mesiDelContratto(p) || undefined,
    righe: p.righe.map((r) => ({
      codice: r.codice,
      nome: r.nome,
      quantita: r.quantita,
      rigaId: r.id,
      scadenza: r.scadenza,
      // un canone che parte dopo nasce già con i suoi mesi (04/12/2026)
      mesi: partenze[r.codice]
        ? Math.max(1, mesiDelContratto(p) - partenze[r.codice].meno)
        : undefined,
    })),
    team: elencoTeam().map((x) => ({
      id: x.id,
      nome: x.nome,
      ruolo: x.ruolo as string,
      capabilities: x.capabilities as string[] | undefined,
    })),
    // chi prende in carico un prodotto di un gruppo si sceglie fra i suoi
    membriDelGruppo: (id) => membriTotali(elencoGruppi(), id),
    creatoDaId: chi?.id,
    creatoDaNome: chi?.nome,
  });
  return creati.length;
}

/**
 * L'opportunità a cui questo preventivo appartiene: quella che lo nomina,
 * oppure l'unica aperta dell'azienda. Con più aperte torna nulla.
 */
function opportunitaDelPreventivo(p: PreventivoInviato) {
  if (!p.contattoId) return undefined;
  const tutte = opportunitaTutte();
  const legata = tutte.find((o) => o.preventivoId === p.id);
  if (legata) return legata;
  const aperte = tutte.filter(
    (o) => o.aziendaId === p.contattoId && o.stato === "aperta",
  );
  return aperte.length === 1 ? aperte[0] : undefined;
}

/**
 * IL MOTIVO DELLA PERDITA (09/09/2026), dalla tendina nell'elenco
 * Preventivi. Oltre al preventivo: l'azienda, se è ancora un contatto,
 * passa a «perso» con lo stesso motivo; e l'opportunità dei contatti a
 * freddo (se è chiaro quale) si chiude persa. Una parola sola, tre posti.
 */
/** L'AZIENDA RINOMINATA (07/10/2026): anche i suoi preventivi. Solo il nome. */
export function rinominaClienteNeiPreventivi(contattoId: string, nome: string) {
  if (!nome.trim()) return;
  const tutti = read();
  if (!tutti.some((p) => p.contattoId === contattoId && p.cliente !== nome)) return;
  write(
    tutti.map((p) =>
      p.contattoId === contattoId && p.cliente !== nome ? { ...p, cliente: nome } : p,
    ),
  );
}

export function segnaMotivoPerdita(id: string, motivo: string) {
  const p = read().find((x) => x.id === id);
  if (!p) return;
  updateInviato(id, { motivoPerdita: motivo || undefined });
  if (!motivo) return;
  if (p.contattoId) {
    const a = getContatto(p.contattoId);
    if (a && relazioneDi(a) === "contatto")
      updateContatto(a.id, { stage: "perso", motivoPerdita: motivo });
  }
  const opp = opportunitaDelPreventivo(p);
  if (opp && opp.stato !== "vinta")
    updateOpportunita(opp.id, {
      stato: "persa",
      motivoPerdita: motivo,
      preventivoId: p.id,
      chiusaIl: opp.chiusaIl ?? new Date().toISOString(),
    });
}

/** Modifica di un preventivo già in archivio (si riapre e si aggiorna). */
export function updateInviato(
  id: string,
  patch: Partial<Omit<PreventivoInviato, "id" | "data">>,
) {
  write(
    read().map((p) =>
      p.id === id
        ? { ...p, ...patch, modificatoAt: new Date().toISOString() }
        : p,
    ),
  );
}

/** La cartella su SharePoint è pronta: lo si ricorda senza toccare la data
 *  dell'ultima modifica (non è una modifica del preventivo). */
export function segnaArchiviato(id: string) {
  write(
    read().map((p) =>
      p.id === id && !p.archiviatoAt
        ? { ...p, archiviatoAt: new Date().toISOString() }
        : p,
    ),
  );
}

/** Il preventivo com'è adesso nel browser. */
export function getInviato(id: string): PreventivoInviato | undefined {
  return read().find((p) => p.id === id);
}

// i progetti leggono da qui gli step tolti per quel preventivo (senza che
// lavori-store debba importare questo file)
registraStepEsclusi((id) => getInviato(id)?.stepEsclusi);

/**
 * OGNI VOCE È UN PROGETTO, ANCHE COL PRODOTTO UGUALE (04/12/2026, richiesta
 * dell'utente: Mobil Plastic ha «Impaginazione Professional» e «Horeca»,
 * stesso prodotto, e gli step si devono poter cambiare per l'una o per
 * l'altra). Step tolti e note stanno sotto il codice del prodotto e valgono
 * per tutte le sue voci; quando si cambia qualcosa su UNA voce di un
 * prodotto che nel preventivo compare più volte, le scelte del prodotto si
 * copiano su ognuna delle sue voci (sotto «codice#id della voce») e da lì
 * in poi ogni voce ha le sue. Niente si perde: chi non ha ancora le sue
 * scelte legge quelle del prodotto.
 */
export const chiaveDellaVoce = (codice: string, rigaId: string) => `${codice}#${rigaId}`;

/** Le voci del preventivo con quel prodotto (con un id). */
function vociDelCodice(p: PreventivoInviato, codice: string): string[] {
  return (p.righe ?? []).filter((r) => r.codice === codice && r.id).map((r) => r.id!);
}

/** Quello che vale per una voce: il suo, altrimenti quello del prodotto. */
export function perLaVoce<T>(
  mappa: Record<string, T> | undefined,
  codice: string | undefined,
  rigaId?: string,
): T | undefined {
  if (!mappa || !codice) return undefined;
  if (rigaId) {
    const suo = mappa[chiaveDellaVoce(codice, rigaId)];
    if (suo !== undefined) return suo;
  }
  return mappa[codice];
}

/** Le chiavi da scrivere: la voce sola (dopo aver dato a ogni voce del
 *  prodotto le scelte comuni) o il prodotto. Senza voce, su un prodotto già
 *  diviso, tutte le sue voci. */
function doveScrivere<T>(
  p: PreventivoInviato,
  mappa: Record<string, T>,
  codice: string,
  rigaId: string | undefined,
  copia: (t: T) => T,
): string[] {
  const voci = vociDelCodice(p, codice);
  if (voci.length < 2) return [codice];
  const divise = voci.some((id) => mappa[chiaveDellaVoce(codice, id)] !== undefined);
  if (!rigaId && !divise) return [codice];
  const comune = mappa[codice];
  for (const id of voci) {
    const k = chiaveDellaVoce(codice, id);
    if (mappa[k] === undefined && comune !== undefined) mappa[k] = copia(comune);
  }
  delete mappa[codice];
  return rigaId && voci.includes(rigaId)
    ? [chiaveDellaVoce(codice, rigaId)]
    : voci.map((id) => chiaveDellaVoce(codice, id));
}

/** Toglie o rimette uno step per questo preventivo (prodotto × chiave),
 *  per una voce sola se si dice quale. */
export function impostaStepEscluso(
  preventivoId: string,
  codice: string,
  chiave: string,
  escluso: boolean,
  rigaId?: string,
) {
  const p = getInviato(preventivoId);
  if (!p) return;
  const tutti = { ...(p.stepEsclusi ?? {}) };
  for (const k of doveScrivere(p, tutti, codice, rigaId, (l) => [...l])) {
    const qui = new Set(tutti[k] ?? []);
    if (escluso) qui.add(chiave);
    else qui.delete(chiave);
    // la voce tiene la sua lista anche vuota: «niente tolto» è una scelta
    if (qui.size || k !== codice) tutti[k] = [...qui];
    else delete tutti[k];
  }
  updateInviato(preventivoId, { stepEsclusi: tutti });
}

/** Gli step tolti di una voce (o del prodotto, se la voce non li ha suoi). */
export function stepEsclusiDellaVoce(
  p: PreventivoInviato | undefined,
  codice: string | undefined,
  rigaId?: string,
): string[] {
  return perLaVoce(p?.stepEsclusi, codice, rigaId) ?? [];
}

export type NotaStepPreventivo = { testo: string; at: string; daNome?: string };

/** La nota di uno step per questo preventivo (testo vuoto = la toglie). */
export function impostaNotaStep(
  preventivoId: string,
  codice: string,
  chiave: string,
  testo: string,
  daNome?: string,
  rigaId?: string,
) {
  const p = getInviato(preventivoId);
  if (!p) return;
  const tutte = { ...(p.noteStep ?? {}) };
  const t = testo.trim();
  for (const k of doveScrivere(p, tutte, codice, rigaId, (n) => ({ ...n }))) {
    const qui = { ...(tutte[k] ?? {}) };
    if (t) qui[chiave] = { testo: t, at: new Date().toISOString(), ...(daNome ? { daNome } : {}) };
    else delete qui[chiave];
    // la voce tiene il suo elenco anche vuoto (una nota tolta resta tolta)
    if (Object.keys(qui).length || k !== codice) tutte[k] = qui;
    else delete tutte[k];
  }
  updateInviato(preventivoId, { noteStep: tutte });
}

/**
 * LA NOTA SUL PROGETTO (27/11/2026, richiesta dell'utente): come la nota
 * viola degli step, ma per il progetto intero. Vive accanto alle note degli
 * step del suo prodotto, sotto questa chiave (quelle degli step sono sempre
 * «sezione::testo», quindi non si confondono). Niente colonna nuova.
 */
export const CHIAVE_NOTA_PROGETTO = "@progetto";

/**
 * LA NOTA DI UN PROGETTO SOLO (27/11/2026, richiesta dell'utente): nei
 * canoni ogni mese è un progetto a sé, e la nota scritta dalla sveglia sul
 * mese 2 deve restare sul mese 2. Quella scritta nel preventivo (chiave
 * senza id) vale invece per tutti i progetti del prodotto.
 */
export const chiaveNotaDelProgetto = (lavoroId: string) =>
  `${CHIAVE_NOTA_PROGETTO}:${lavoroId}`;

/** Lo stesso per gli step (27/11/2026): la nota scritta dalla sveglia su
 *  uno step vale solo per lo step di QUEL progetto. */
export const chiaveNotaStepDelProgetto = (chiaveDelloStep: string, lavoroId: string) =>
  `${chiaveDelloStep}@@${lavoroId}`;

/** La nota sul progetto di un prodotto di questo preventivo. */
export function notaProgettoDi(
  p: PreventivoInviato | undefined,
  codice: string | undefined,
  rigaId?: string,
): NotaStepPreventivo | undefined {
  return notaStepDi(p, codice, CHIAVE_NOTA_PROGETTO, rigaId);
}

/** La nota di uno step di un progetto, se il suo preventivo ne ha una
 *  (quella della sua voce, altrimenti quella del prodotto). */
export function notaStepDi(
  p: PreventivoInviato | undefined,
  codice: string | undefined,
  chiave: string,
  rigaId?: string,
): NotaStepPreventivo | undefined {
  if (!p || !codice) return undefined;
  return perLaVoce(p.noteStep, codice, rigaId)?.[chiave];
}

/** Quante note ha una voce (o il prodotto, se la voce non ha le sue). */
export function noteDellaVoce(
  p: PreventivoInviato | undefined,
  codice: string | undefined,
  rigaId?: string,
): number {
  return Object.keys(perLaVoce(p?.noteStep, codice, rigaId) ?? {}).length;
}

export function removeInviato(id: string) {
  write(read().filter((x) => x.id !== id));
}

/**
 * ELIMINAZIONE DI UN PREVENTIVO ACCETTATO (27/08/2026) — riservata
 * all'amministrazione (la pagina mostra il gesto solo a lei, dopo un
 * avviso di conferma che spiega le conseguenze): via il preventivo E
 * tutto ciò che ne era nato — i progetti con le loro task calendarizzate
 * e i piani mensili dei loro giri. I file su SharePoint (cartella del
 * cliente, contratti) NON si toccano, e il contatto resta cliente.
 * Torna i conteggi per il messaggio di esito.
 */
export function eliminaPreventivoConProgetti(id: string): {
  progetti: number;
  piani: number;
} {
  const progettoIds = rimuoviProgettiDiPreventivo(id);
  const piani = rimuoviPianiDeiProgetti(progettoIds);
  removeInviato(id);
  return { progetti: progettoIds.length, piani };
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}
export function useArchivioPreventivi(): PreventivoInviato[] {
  return useSyncExternalStore(
    subscribe,
    () => read(),
    () => EMPTY,
  );
}

/** L'AZIENDA RINOMINATA (13/10/2026): il nome nuovo anche in i preventivi.
 *  Con `prova` conta soltanto (il riquadro di conferma lo mostra prima). */
export function rinominaAziendaInPreventivi(
  aziendaId: string,
  nuovo: string,
  vecchio: string,
  prova = false,
): number {
  const { next, n } = rinominaInElenco(read(), aziendaId, nuovo, vecchio, [{ id: "contattoId", nome: "cliente" }]);
  if (n > 0 && !prova) write(next);
  return n;
}

/** L'UNIONE DI DUE AZIENDE (13/10/2026): i preventivi del doppione passano
 *  all'azienda che resta. Con `prova` conta soltanto. */
export function spostaAziendaInPreventivi(
  daId: string,
  inId: string,
  nome: string,
  prova = false,
): number {
  const { next, n } = spostaInElenco(read(), daId, inId, nome, [{ id: "contattoId", nome: "cliente" }]);
  if (n > 0 && !prova) write(next);
  return n;
}
