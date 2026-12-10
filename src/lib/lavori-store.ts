"use client";
import { spostaInElenco } from "@/lib/nome-azienda-copie";
import { rinominaInElenco } from "@/lib/nome-azienda-copie";

// Store LOCALE dei lavori assegnati (direttore → operativi). Nessun database:
// serve a mostrare il flusso incrociato tra profili in anteprima.
// Qui vive anche il MOTORE preventivo→task: ogni riga (servizio) del
// preventivo accettato diventa UNA TASK contenitore — è poi l'operativo che,
// prendendola in carico, la spezza in compiti sul proprio calendario.
import { useSyncExternalStore } from "react";
import { salvaLocale, leggiLocale, rimuoviLocale, onScrittaAltrove } from "@/lib/storage-sicuro";
import type { Capability } from "@/lib/roles";
import { addNotifica } from "@/lib/notifiche-store";
import { registraSpunta } from "@/lib/modifiche-store";
import {
  getServizioByCodice,
  oreStimate,
  sezioniDi,
  ricorrenteMensileDi,
  eCampagna,
  CODICE_SEO_BASE,
  comprendeSeoBase,
} from "@/lib/servizi-store";
import { areaDiServizio } from "@/lib/roles";
// (senso unico: tempi-step-store non importa questo file)
import { elencoTempiStep, elencoTimerStep } from "@/lib/tempi-step-store";
import type { DatiCampagna } from "@/lib/campagne";
// per timbrare "pubblicato" sulla riga del piano quando lo step si spunta
// (senso unico: piani-store non importa questo file, nessun giro)
import {
  pianoDiLavoro,
  updateRigaPiano,
  rimuoviPianiDeiProgetti,
  rinominaClienteNeiPiani,
  rinominaServizioNelPiano,
  spostaClienteNeiPiani,
} from "@/lib/piani-store";
import {
  STEP_FINE_CAMPAGNA,
  STEP_MESSA_ONLINE,
  STEP_PIANO_OK,
} from "@/lib/piano-campagna";

// Destinatario di un lavoro: un operativo (per specializzazione/area) oppure il
// direttore (il capo può assegnare anche al direttore). "esterni" resta solo
// come voce legacy per i task salvati prima della suddivisione in aree.
export type Destinatario = Capability | "direttore" | "venditore";

export const DEST_LABELS: Record<Destinatario | "esterni", string> = {
  grafica: "Grafica",
  marketing: "Marketing",
  sviluppo: "Sviluppo",
  esterni: "Progetti esterni",
  interni: "Progetti interni",
  preventivista: "Preventivista",
  direttore: "Referente operativo",
  venditore: "Venditore",
};

// «In attesa del cliente» (24/10/2026, fase 2, deciso dall'utente): diverso
// da «Bloccato», che è un problema nostro. Si ricorda da quando si aspetta
// (`attesaDal`) e dopo 7 giorni chi segue il progetto riceve un avviso.
export type StatoLavoro = "da_fare" | "in_corso" | "bloccato" | "attesa_cliente" | "completato";

export const STATO_LAVORO_LABELS: Record<StatoLavoro, string> = {
  da_fare: "Da fare",
  in_corso: "In corso",
  bloccato: "⛔ Bloccato",
  attesa_cliente: "⏳ In attesa del cliente",
  completato: "Completato",
};

/** Dopo quanti giorni di attesa del cliente parte l'avviso. */
export const GIORNI_ATTESA_CLIENTE = 7;

export type Priorita = "alta" | "media" | "bassa";
export const PRIORITA: Priorita[] = ["alta", "media", "bassa"];
export const PRIORITA_LABELS: Record<Priorita, string> = {
  alta: "🔴 Alta",
  media: "🟡 Media",
  bassa: "🟢 Bassa",
};
/** Solo la parola, per quando il colore ce l'ha già la pastiglia. */
export const PRIORITA_TESTO: Record<Priorita, string> = {
  alta: "Alta",
  media: "Media",
  bassa: "Bassa",
};
export const PRIORITA_BADGE: Record<Priorita, string> = {
  alta: "bg-red-100 text-red-700",
  media: "bg-amber-100 text-amber-800",
  bassa: "bg-emerald-100 text-emerald-700",
};

// ── PROGETTO: gli step di lavoro, copiati dall'anagrafica del servizio ──
// Si copiano (non si leggono a vivo) perché il progetto è un impegno preso
// col cliente: se domani il capo cambia il servizio, i lavori già venduti
// non devono cambiare sotto i piedi di chi li sta facendo.
export type StepProgetto = {
  id: string;
  testo: string;
  fatto: boolean;
  fattoAt?: string;
  /** Se lo step nasce da una RIGA DEL PIANO approvata dal cliente, qui c'è
   *  la riga: spuntandolo, la riga si timbra da sola "pubblicato". */
  rigaPianoId?: string;
  minuti?: number; // tempo davvero impiegato (ore e minuti insieme)
  quando?: string; // ISO data+ora: quando è programmato in calendario
  assegnatoA?: string; // chi se l'è preso (chi l'ha messo in agenda)
  assegnatoNome?: string;
  /** Chi l'ha davvero concluso: può non essere chi se l'era preso, e i
   *  report ("chi ha fatto cosa e in quanto tempo") leggono questo. */
  fattoDaId?: string;
  fattoDaNome?: string;
  /** Se lo step è NATO DUPLICANDONE un altro (doppio lavoro sulla stessa
   *  attività), qui resta scritto il perché — si legge nella scheda e nel
   *  report «Step fatti». Colonna `motivo` (blocco 21). */
  motivo?: string;
  /** LA COPIA RESTA LEGATA (01/10/2026, blocco 63). Lo step ORIGINALE da
   *  cui è nata (sempre il primo della catena: la copia di una copia
   *  punta all'originale vero), la riga del piano da cui veniva
   *  l'originale — così il piano sa quante modifiche ha avuto un
   *  contenuto dopo l'approvazione — e la voce scelta dall'elenco dei
   *  motivi (Super Admin › Motivi duplica). */
  duplicatoDa?: string;
  rigaPianoOrigine?: string;
  motivoTipo?: string;
  /**
   * SALTATO PERCHÉ FATTO IL PRIMO MESE (09/09/2026): la check-list di
   * avvio di un giro mensile si fa una volta sola; negli altri mesi le sue
   * voci risultano fatte così, con zero minuti, e non contano nei report
   * degli step fatti. Colonna `saltato` (blocco 30).
   */
  saltato?: boolean;
  /**
   * NON PREVISTO PER QUESTO CLIENTE (10/11/2026, richiesta dell'utente):
   * lo step è nel prodotto ma per questo preventivo è stato tolto. Resta
   * qui (grigio, in fondo alla sezione) e si riattiva con un clic; intanto
   * non si lavora e non si conta: è anche «fatto» e «saltato», così ogni
   * conto che salta i saltati lo salta, e `stepDi` non lo restituisce.
   * Colonna `non_previsto` (blocco 127).
   */
  nonPrevisto?: boolean;
  /** LE NOTE DEGLI OPERATORI (09/10/2026, richiesta dell'utente): un
   *  piccolo diario sullo step, dalla sveglia e dal calendario. Ognuna con
   *  chi l'ha scritta e quando. Colonna `note` (blocco 79). */
  note?: NotaStep[];
  /** «LO VEDONO» (19/10/2026, richiesta dell'utente): le persone aggiunte
   *  dalla scheda del calendario, che se lo trovano nel loro calendario.
   *  Colonne `anche_a` / `anche_nomi` (blocco 99). Vedi lo-vedono.ts. */
  ancheA?: string[];
  ancheNomi?: string[];
};

export type NotaStep = {
  id: string;
  testo: string;
  at: string;
  daId?: string;
  daNome?: string;
};

export type SezioneProgetto = {
  id: string;
  nome: string;
  bloccante?: boolean; // la prima: finché non è finita, le altre sono chiuse
  step: StepProgetto[];
};

export type Lavoro = {
  id: string;
  titolo: string;
  cliente?: string; // nome leggibile (snapshot)
  clienteId?: string; // aggancio all'anagrafica (Contatto.id)
  capability: Destinatario; // destinatario per ruolo/specializzazione
  /** Chi ce l'ha IN CARICO (avvisi e «a me» del calendario). NON decide chi
   *  lo vede: per quello vale «Chi lo lavora» del prodotto (18/09/2026). */
  assegnatiA?: string[]; // persone specifiche (id da team-store) — anche più di una
  assegnatiNomi?: string[]; // snapshot leggibile dei nomi
  priorita?: Priorita;
  scadenza?: string; // ISO date/ora facoltativa
  link?: string; // brief, cartella Drive, file esterno…
  note?: string; // istruzioni su come svolgere il lavoro
  stato?: StatoLavoro;
  /** da quando si aspetta il cliente (solo con stato «attesa_cliente») */
  attesaDal?: string;
  gruppoId?: string; // assegnata a un GRUPPO di lavoro (la vedono solo i membri)
  gruppoNome?: string;
  creatoDaId?: string; // chi ha creato la task (per il permesso di eliminazione)
  creatoDaNome?: string;
  // ── Task generate dal MOTORE preventivo→task ──
  preventivoId?: string; // preventivo di origine
  servizioCodice?: string; // servizio venduto (per proporre i compiti)
  quantita?: number;
  /** Se il servizio era venduto in più pezzi: "Logo 2 di 3" */
  numeroPezzo?: number;
  pezziTotali?: number;
  /** LA VOCE DEL PREVENTIVO da cui nasce (17/10/2026, punto 5 della fase 0):
   *  il codice fisso della riga, che non cambia se le righe si spostano.
   *  La SEO base porta la riga del sito a canone che la comprende; i
   *  Report del mese non ne hanno (sono del contratto intero). */
  rigaId?: string;
  /** Gli step del progetto, divisi in sezioni (la prima è bloccante) */
  sezioni?: SezioneProgetto[];
  /** Specializzazione richiesta: con `gruppoId` decide chi vede il progetto
   *  (copiata dal prodotto/servizio al momento dell'accettazione). */
  specializzazioni?: Capability[];
  oreBudget?: number; // budget ore della task (formula, ritoccabile dall'Admin)
  completatoAt?: string; // quando è stata conclusa (per lo storico cliente)
  // ── GIRO MENSILE (servizi ricorrenti: social, ADS, mail, GBP…) ──
  /** Il mese che questo giro copre, in formato "2026-09". */
  mese?: string;
  numeroGiro?: number; // 3 di 24
  /** IL LAVORO DI RINNOVO di una voce annuale (24/10/2026, blocco 113):
   *  l'anniversario a cui si riferisce (aaaa-mm-gg). Non è un «giro»: le
   *  serie mensili e i loro allineamenti non lo toccano. */
  rinnovoDel?: string;
  /** LA DATA DELLA VOCE GIÀ PRESA (06/11/2026, blocco 124): la scadenza
   *  della voce del preventivo che questo progetto ha già ricevuto. Se la
   *  voce cambia data il progetto si sposta; se invece la cambia
   *  l'operativo in sveglia, resta la sua. */
  dataDaVoce?: string;
  giriTotali?: number;
  /** STORICO: il vecchio «mese di avvio» (tolto il 28/08/2026, quando il
   *  piano ha smesso di essere un cancello). Nessuno lo legge più. */
  giroDiAvvio?: boolean;
  /** STORICO: la vecchia catena delle campagne (tolta il 28/08/2026).
   *  Nessuno lo legge più; resta perché i dati vecchi ce l'hanno scritto. */
  sbloccaDopoId?: string;
  /** DA QUANDO COMPARE NELLA SVEGLIA (28/08/2026): l'ultimo giorno del mese
   *  precedente al suo. Prima di allora il giro esiste ma non disturba
   *  nessuno. Il primo giro di un contratto non ce l'ha: si vede subito. */
  apreIl?: string;
  /**
   * LA DOMANDA SULL'AVVIO È GIÀ STATA FATTA (09/09/2026): finita la
   * check-list di avvio del primo mese, il CRM chiede una volta sola se
   * vada rifatta negli altri mesi. Sì o no, la risposta si segna qui su
   * tutti i giri, e la domanda non torna. Colonna `avvio_deciso`.
   */
  avvioDeciso?: boolean;
  /** STORICO: le vecchie tappe del «15 + 5», tolte il 28/08/2026. Nessuno
   *  le legge più; restano perché i dati vecchi le hanno scritte. */
  scadenzaInvio?: string;
  scadenzaOk?: string;
  scadenzaPiano?: string;
  /**
   * DATI CAMPAGNA — solo per i progetti/giri di un servizio marcato «È una
   * campagna» a catalogo: obiettivo, periodo, budget e risultati del mese
   * (spesa, impression, click, conversioni). I KPI non si salvano: li
   * calcola sempre il CRM da questi numeri (src/lib/campagne.ts).
   */
  campagna?: DatiCampagna;
  fatto: boolean;
  createdAt: string;
};

/** Aggiorna i dati campagna di un progetto/giro (fusione campo per campo). */
export function aggiornaCampagna(lavoroId: string, patch: Partial<DatiCampagna>) {
  write(
    read().map((l) =>
      l.id === lavoroId ? { ...l, campagna: { ...l.campagna, ...patch } } : l,
    ),
  );
}

// Stato effettivo (retro-compatibile con i lavori vecchi che hanno solo `fatto`).
export function statoDi(l: Lavoro): StatoLavoro {
  return l.stato ?? (l.fatto ? "completato" : "da_fare");
}

// ── PROGETTI: lettura degli step ────────────────────────────────────────

/** Tutti gli step del progetto, nell'ordine delle sezioni (senza i «non
 *  previsti» per questo cliente: non si lavorano e non si contano). */
export function stepDi(l: Lavoro): StepProgetto[] {
  return (l.sezioni ?? []).flatMap((s) => s.step).filter((x) => !x.nonPrevisto);
}

/**
 * GLI STEP CON DEL LAVORO SOPRA (10/11/2026): un tempo salvato o un timer
 * acceso contano come lavoro anche se lo step non è ancora spuntato e non ha
 * minuti scritti. Prima uno step «in corso» col solo timer sembrava intatto
 * e un aggiornamento poteva toglierlo, lasciando i suoi tempi senza step.
 */
function stepConTempi(): Set<string> {
  const ids = new Set<string>();
  for (const t of elencoTempiStep()) ids.add(t.stepId);
  for (const t of elencoTimerStep()) ids.add(t.stepId);
  return ids;
}

// ── GLI STEP NON PREVISTI PER QUEL CLIENTE (10/11/2026) ─────────────────
/** Come si riconosce uno step del prodotto: sezione + testo, senza badare a
 *  maiuscole e spazi (lo stesso abbinamento di «Aggiorna gli step»). */
const normaStep = (t: string) => t.trim().replace(/\s+/g, " ").toLowerCase();
export const chiaveStep = (sezione: string, testo: string) =>
  `${normaStep(sezione)}::${normaStep(testo)}`;

// chi conosce i preventivi (archivio) dice quali step sono tolti: così
// questo file non deve importarlo
let leggiEsclusi: (preventivoId: string) => Record<string, string[]> | undefined = () =>
  undefined;
export function registraStepEsclusi(
  fn: (preventivoId: string) => Record<string, string[]> | undefined,
) {
  leggiEsclusi = fn;
}
/** Le chiavi degli step tolti per quel preventivo e quel prodotto: quelle
 *  della voce, se ne ha di sue (04/12/2026), altrimenti quelle del prodotto. */
export function stepEsclusiDi(
  preventivoId?: string,
  codice?: string,
  rigaId?: string,
): Set<string> {
  if (!preventivoId || !codice) return new Set();
  const tutti = leggiEsclusi(preventivoId);
  const suoi = rigaId ? tutti?.[`${codice}#${rigaId}`] : undefined;
  return new Set(suoi ?? tutti?.[codice] ?? []);
}
/** Uno step nuovo copiato dal prodotto: da fare, o «non previsto». */
function stepDalModello(sezione: string, testo: string, esclusi: Set<string>): StepProgetto {
  return esclusi.has(chiaveStep(sezione, testo))
    ? { id: crypto.randomUUID(), testo, fatto: true, saltato: true, nonPrevisto: true, minuti: 0 }
    : { id: crypto.randomUUID(), testo, fatto: false };
}
/** Le sezioni del prodotto copiate NUOVE per un progetto (id nuovi ogni
 *  volta: due giri non devono condividere uno step), con gli step tolti
 *  per quel preventivo già «non previsti». */
function sezioniDalModello(
  servizio: Parameters<typeof sezioniDi>[0],
  preventivoId?: string,
  rigaId?: string,
): SezioneProgetto[] {
  const esclusi = stepEsclusiDi(preventivoId, servizio.codice, rigaId);
  return sezioniDi(servizio).map((sez) => ({
    id: crypto.randomUUID(),
    nome: sez.nome,
    bloccante: sez.bloccante,
    step: sez.step.map((t) => stepDalModello(sez.nome, t, esclusi)),
  }));
}

/**
 * LA SCELTA DEL PREVENTIVO NEI SUOI PROGETTI APERTI (10/11/2026): dopo aver
 * tolto o rimesso uno step nel preventivo accettato, i suoi progetti ancora
 * aperti si adeguano. Uno step tolto diventa «non previsto» SOLO se nessuno
 * l'ha toccato (non fatto, senza tempo, senza data, senza note): uno già
 * lavorato resta com'è e si conta fra i «tenuti». Uno rimesso torna da
 * fare. I progetti chiusi, i report e gli step nati da un piano o da un
 * «Duplica» non si toccano. Con `prova` non scrive: dice solo cosa farebbe.
 */
export function applicaStepEsclusi(
  preventivoId: string,
  prova = false,
): { tolti: number; riattivati: number; tenuti: number } {
  const esito = { tolti: 0, riattivati: 0, tenuti: 0 };
  const nuovi = new Map<string, Lavoro>();
  const conTempi = stepConTempi();
  for (const l of read()) {
    if (l.preventivoId !== preventivoId || !l.servizioCodice) continue;
    if (eProgettoReport(l) || progettoChiuso(l)) continue;
    const esclusi = stepEsclusiDi(preventivoId, l.servizioCodice, l.rigaId);
    let cambiato = false;
    const sezioni = (l.sezioni ?? []).map((sez) => ({
      ...sez,
      step: sez.step.map((st) => {
        if (st.rigaPianoId || st.duplicatoDa) return st;
        const tolto = esclusi.has(chiaveStep(sez.nome, st.testo));
        if (tolto && !st.nonPrevisto) {
          const toccato =
            st.fatto ||
            (st.minuti ?? 0) > 0 ||
            !!st.quando ||
            (st.note?.length ?? 0) > 0 ||
            conTempi.has(st.id);
          if (toccato) {
            esito.tenuti += 1;
            return st;
          }
          esito.tolti += 1;
          cambiato = true;
          return { ...st, fatto: true, saltato: true, nonPrevisto: true, minuti: 0 };
        }
        if (!tolto && st.nonPrevisto) {
          esito.riattivati += 1;
          cambiato = true;
          return {
            ...st,
            fatto: false,
            saltato: false,
            nonPrevisto: false,
            minuti: undefined,
            fattoAt: undefined,
          };
        }
        return st;
      }),
    }));
    if (cambiato) nuovi.set(l.id, ricalcolaStato({ ...l, sezioni }));
  }
  if (!prova && nuovi.size) write(read().map((l) => nuovi.get(l.id) ?? l));
  return esito;
}

/**
 * Le sezioni bloccanti sono finite? Finché non lo sono, il resto è chiuso.
 * Nei giri mensili ce ne sono DUE (il piano da far approvare al cliente e la
 * check-list di avvio del servizio): vanno finite tutte, non solo la prima.
 */
export function avvioFatto(l: Lavoro): boolean {
  return (l.sezioni ?? [])
    .filter((s) => s.bloccante)
    .every((s) => s.step.every((x) => x.fatto));
}

// LE TAPPE DEL PIANO NON ESISTONO PIÙ (28/08/2026): niente «piano da
// mandare entro», niente «ok atteso entro», niente cancello che chiude il
// mese in attesa del cliente. Nella sveglia si mostra sempre e solo la
// consegna dei lavori del giro.

/** Il progetto è concluso quando TUTTI gli step di TUTTE le sezioni sono fatti. */
export function progettoConcluso(l: Lavoro): boolean {
  const step = stepDi(l);
  return step.length > 0 && step.every((s) => s.fatto);
}

/**
 * CHIUSO: tutto spuntato, OPPURE segnato «Completato» (08/10/2026). Fuori
 * dalla sveglia e dai progetti aperti. Prima contava solo la spunta degli
 * step, e un progetto chiuso a mano ma rimasto senza step (27 casi: i
 * giri di luglio-settembre di Spatium, i 6 di Decam…) restava in sveglia
 * in rosso con «0/0», come se fosse in ritardo.
 */
export function progettoChiuso(l: Lavoro): boolean {
  return progettoConcluso(l) || l.stato === "completato";
}

/**
 * LA CATENA DELLE CAMPAGNE: questo progetto è sbloccato? Lo è sempre, salvo
 * quando punta a una campagna precedente non ancora completata (spuntata
 * tutta, o marcata «completato»). Se la precedente non si trova più, via
 * libera: una catena rotta non deve murare il lavoro.
 */
// LA CATENA DELLE CAMPAGNE È STATA TOLTA (28/08/2026, richiesta utente):
// le campagne vendute devono uscire TUTTE, subito, senza aspettare che la
// precedente sia finita — si lavorano in parallelo e ognuna ha il suo
// piano. Il campo `sbloccaDopoId` resta solo per i dati vecchi: nessuno
// lo legge più, quindi i progetti che ce l'hanno sono di nuovo visibili.

/**
 * Chi può vedere e lavorare questo progetto: Sveglia, Dashboard, calendario.
 *
 * ⚠️ UNA REGOLA SOLA: «CHI LO LAVORA» (18/09/2026, decisione dell'utente).
 *
 * Il progetto lo vede chi rientra in «Chi lo lavora» sulla scheda del
 * prodotto — il GRUPPO e, se indicata, la SPECIALIZZAZIONE — più la
 * Proprietà e chi ha il passepartout. Basta.
 *
 * Non contano più:
 *  · chi ha accettato il preventivo (un venditore o un preventivista non
 *    deve ritrovarsi nella Sveglia i progetti da calendarizzare);
 *  · l'«Assegnato a» del progetto — quello che il CRM compila da solo
 *    all'accettazione — che serve agli avvisi e al «chi ce l'ha in carico»
 *    del calendario, non a chi può vederlo (successo con Kristal e il
 *    progetto di Mg Car Truck: finita lì per un'area dedotta dal nome,
 *    vedeva un lavoro di Proprietà + Privacy);
 *  · l'area dedotta dal nome del prodotto: se «Chi lo lavora» è vuoto,
 *    il progetto lo vede solo la Proprietà. E dal 18/09 un preventivo con
 *    un prodotto così non si accetta nemmeno (`ostacoloAdAccettare`).
 *
 * L'Amministrazione (responsabile) vede tutto il lavoro operativo: lo
 * decidono i chiamanti col loro `vedeTutto`, non questa funzione.
 */
export function puoVedereProgetto(
  l: Lavoro,
  persona: {
    id: string;
    ruolo?: string;
    accessoTotale?: boolean;
    capabilities?: Capability[];
  } | null,
  membriDelGruppo: (gruppoId: string) => string[],
): boolean {
  if (!persona) return false;
  if (persona.ruolo === "admin" || persona.accessoTotale) return true;
  const mie = persona.capabilities ?? [];
  const spec = l.specializzazioni ?? [];
  if (l.gruppoId) {
    if (!membriDelGruppo(l.gruppoId).includes(persona.id)) return false;
    if (spec.length === 0) return true;
    return spec.some((s) => mie.includes(s));
  }
  if (spec.length > 0) return spec.some((s) => mie.includes(s));
  // «Chi lo lavora» vuoto: solo la Proprietà, che deve sistemare il prodotto
  return false;
}

/** Come si vede uno step: rosso da fare, arancione programmato, verde fatto. */
export type StatoStep = "da_fare" | "programmato" | "fatto";
export function statoStep(s: StepProgetto): StatoStep {
  if (s.fatto) return "fatto";
  return s.quando ? "programmato" : "da_fare";
}

export const COLORE_STEP: Record<StatoStep, string> = {
  da_fare: "bg-red-100 text-red-700 border-red-200",
  programmato: "bg-amber-100 text-amber-800 border-amber-200",
  fatto: "bg-emerald-100 text-emerald-700 border-emerald-200",
};
export const PALLINO_STEP: Record<StatoStep, string> = {
  da_fare: "bg-red-500",
  programmato: "bg-amber-500",
  fatto: "bg-emerald-500",
};
export const STATO_STEP_LABELS: Record<StatoStep, string> = {
  da_fare: "Da programmare",
  programmato: "Programmato",
  fatto: "Fatto",
};

/** Minuti dichiarati sul progetto (somma degli step conclusi). */
export function minutiProgetto(l: Lavoro): number {
  return stepDi(l).reduce((n, s) => n + (s.minuti ?? 0), 0);
}

// ── TEMPO DI REALIZZO DELLO STEP ────────────────────────────────────────
// È un dato solo: quanto ci vuole (o ci è voluto) a farlo. È anche la
// fascia che lo step occupa in calendario. Si conta a mezz'ore.
export const DURATA_STEP_DEFAULT = 60; // un'ora
export const PASSO_MINUTI = 30;

/** La durata dello step in minuti: senza indicazione vale un'ora. */
/**
 * Il tempo di uno step. ZERO È UN VALORE VERO (08/09/2026, richiesta
 * dell'utente): non tutto quello che si spunta è lavoro — un promemoria
 * («ricordarsi di sentire il cliente») si fa in dieci secondi, e contarlo
 * un'ora gonfia i report delle ore di chi lavora. Prima lo zero veniva
 * trattato come «non l'ha detto nessuno» e diventava un'ora.
 *
 * L'ora di fabbrica resta solo per gli step VECCHI, dove il tempo non fu
 * mai scritto: lì un valore va pur messo, e quello era.
 */
export function durataStep(s: StepProgetto): number {
  return typeof s.minuti === "number" && s.minuti >= 0
    ? s.minuti
    : DURATA_STEP_DEFAULT;
}

/** Arrotonda alla mezz'ora (in giù): niente 11 o 28 minuti. */
export function aMezzOre(minuti: number): number {
  return Math.max(PASSO_MINUTI, Math.round(minuti / PASSO_MINUTI) * PASSO_MINUTI);
}

/**
 * Uno step non si può programmare dopo la consegna del progetto.
 * Restituisce il messaggio da mostrare, oppure null se la data va bene.
 */
export function fuoriScadenza(l: Lavoro, quando: string | Date): string | null {
  if (!l.scadenza) return null;
  const limite = new Date(l.scadenza);
  limite.setHours(23, 59, 59, 999);
  const d = new Date(quando);
  if (d <= limite) return null;
  return `Non puoi programmarlo dopo la consegna del ${limite.toLocaleDateString("it-IT")}.`;
}

/**
 * Toglie uno step dal calendario: torna nella lista come DA FARE.
 * Si azzera tutto — giorno, tempo di realizzo, "fatto" e chi l'ha fatto —
 * perché rimetterlo da fare tenendo le ore dichiarate falserebbe i report.
 */
export function togliDalCalendario(lavoroId: string, stepId: string) {
  aggiornaStep(lavoroId, stepId, {
    quando: undefined,
    minuti: undefined,
    fatto: false,
    fattoAt: undefined,
    fattoDaId: undefined,
    fattoDaNome: undefined,
  });
}

/** Gli step già messi in calendario, con il progetto a cui appartengono. */
export function stepProgrammati(
  lavori: Lavoro[],
): { lavoro: Lavoro; sezione: SezioneProgetto; step: StepProgetto }[] {
  const out: { lavoro: Lavoro; sezione: SezioneProgetto; step: StepProgetto }[] =
    [];
  lavori.forEach((l) =>
    (l.sezioni ?? []).forEach((sez) =>
      sez.step.forEach((s) => {
        if (s.quando) out.push({ lavoro: l, sezione: sez, step: s });
      }),
    ),
  );
  return out;
}

/** "2 h 30 min" da un totale di minuti. */
export function oreMinuti(min: number): string {
  const h = Math.floor(min / 60);
  const m = Math.round(min % 60);
  return h > 0 ? `${h} h${m ? ` ${m} min` : ""}` : `${m} min`;
}

// ── MESI E FINESTRA DEL PIANO ───────────────────────────────────────────
// Il mese si scrive "2026-09": ordinabile come testo e leggibile a occhio.

/** Il mese di una data, in formato "2026-09". */
export function chiaveMese(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

/** Sposta un mese avanti di n mesi ("2026-11" + 3 = "2027-02"). */
export function piuMesi(mese: string, n: number): string {
  const [a, m] = mese.split("-").map(Number);
  return chiaveMese(new Date(a, m - 1 + n, 1));
}

/** "2026-09" → "settembre 2026". */
export function etichettaMese(mese: string): string {
  const [a, m] = mese.split("-").map(Number);
  return new Date(a, m - 1, 1).toLocaleDateString("it-IT", {
    month: "long",
    year: "numeric",
  });
}

/** Il primo giorno del mese, a mezzanotte. */
export function primoDelMese(mese: string): Date {
  const [a, m] = mese.split("-").map(Number);
  return new Date(a, m - 1, 1, 0, 0, 0, 0);
}

/** L'ultimo istante del mese: è la consegna dei lavori di quel mese. */
export function fineDelMese(mese: string): Date {
  const [a, m] = mese.split("-").map(Number);
  return new Date(a, m, 0, 23, 59, 0, 0);
}

/** La sveglia lo mostra? I giri dei mesi lontani restano fuori dai piedi
 *  finché non si apre la loro finestra di preparazione. */
export function finestraAperta(l: Lavoro, adesso: Date = new Date()): boolean {
  // I REPORT DEL MESE SI VEDONO DAL 1° DEL LORO MESE (09/10/2026, decisione
  // dell'utente): quello di ottobre da subito a ottobre, da fare entro il 5
  // novembre. Lo dice il mese della voce, uguale per tutti — prima alcuni
  // uscivano subito e altri l'ultimo giorno del mese.
  if (l.servizioCodice === CODICE_REPORT && l.mese)
    return primoDelMese(l.mese) <= adesso;
  return !l.apreIl || new Date(l.apreIl) <= adesso;
}

/** Titolo del progetto come lo vede l'operativo: Cliente + servizio + n. */
export function titoloProgetto(l: Lavoro): string {
  // il numero del pezzo si scrive per esteso: molti servizi finiscono già
  // con un numero ("Stage 3") e "S1 3" si leggeva male
  const pezzo =
    l.pezziTotali && l.pezziTotali > 1
      ? ` (${l.numeroPezzo} di ${l.pezziTotali})`
      : "";
  // per i giri mensili il mese conta più del numero: "· settembre 2026"
  const mese = l.mese
    ? ` · ${etichettaMese(l.mese)}`
    : "";
  return `${l.cliente ? `${l.cliente} · ` : ""}${l.titolo}${pezzo}${mese}`;
}

/** Cambia SOLO le note di uno step: niente stato del progetto ricalcolato,
 *  niente timbri sul piano — una nota non sposta il lavoro. */
function scriviNote(
  lavoroId: string,
  stepId: string,
  cambia: (note: NotaStep[]) => NotaStep[],
) {
  write(
    read().map((l) =>
      l.id !== lavoroId || !l.sezioni
        ? l
        : {
            ...l,
            sezioni: l.sezioni.map((sez) => ({
              ...sez,
              step: sez.step.map((st) =>
                st.id === stepId ? { ...st, note: cambia(st.note ?? []) } : st,
              ),
            })),
          },
    ),
  );
}

/** Aggiunge una nota allo step (in fondo: si legge in ordine di tempo). */
export function aggiungiNotaStep(
  lavoroId: string,
  stepId: string,
  testo: string,
  chi: { id?: string; nome?: string } | null,
) {
  const t = testo.trim();
  if (!t) return;
  scriviNote(lavoroId, stepId, (note) => [
    ...note,
    {
      id: crypto.randomUUID(),
      testo: t,
      at: new Date().toISOString(),
      daId: chi?.id,
      daNome: chi?.nome,
    },
  ]);
}

/** Toglie una nota (chi l'ha scritta o la Proprietà). */
export function togliNotaStep(lavoroId: string, stepId: string, notaId: string) {
  scriviNote(lavoroId, stepId, (note) => note.filter((n) => n.id !== notaId));
}

/** Modifica uno step del progetto (programmazione, conclusione, tempo). */
export function aggiornaStep(
  lavoroId: string,
  stepId: string,
  patch: Partial<StepProgetto>,
) {
  // se lo step viene da una riga del piano, l'esito va timbrato anche lì
  let rigaDaTimbrare: {
    rigaId: string;
    fatto: boolean;
    daId?: string;
    daNome?: string;
  } | null = null;
  // il lavoro che con questa spunta si è appena chiuso (per i report)
  let appenaChiuso: Lavoro | null = null;
  // la spunta messa o tolta, per il diario (12/10/2026)
  let spunta: Parameters<typeof registraSpunta>[0] | null = null;
  write(
    read().map((l) => {
      if (l.id !== lavoroId || !l.sezioni) return l;
      const sezioni = l.sezioni.map((sez) => ({
        ...sez,
        step: sez.step.map((s) => {
          if (s.id !== stepId) return s;
          const nuovo = { ...s, ...patch };
          if (patch.fatto !== undefined && !!patch.fatto !== !!s.fatto)
            spunta = {
              tipo: "step",
              riferimentoId: s.id,
              lavoroId: l.id,
              titolo: s.testo,
              cliente: l.cliente,
              fatto: !!patch.fatto,
            };
          if (nuovo.rigaPianoId && patch.fatto !== undefined) {
            rigaDaTimbrare = {
              rigaId: nuovo.rigaPianoId,
              fatto: nuovo.fatto,
              daId: nuovo.fattoDaId,
              daNome: nuovo.fattoDaNome,
            };
          }
          return nuovo;
        }),
      }));
      const next: Lavoro = { ...l, sezioni };
      // Tutti gli step fatti → il progetto è concluso (e sparisce dai da fare)
      const tutti = sezioni.flatMap((x) => x.step);
      const finito = tutti.length > 0 && tutti.every((s) => s.fatto);
      // BLOCCATO o IN ATTESA DEL CLIENTE restano tali se si sposta uno step
      // o si scrive una nota: cambia solo con una spunta (24/10/2026)
      const fermo =
        (l.stato === "bloccato" || l.stato === "attesa_cliente") && !("fatto" in patch);
      next.stato = finito ? "completato" : fermo ? l.stato : "in_corso";
      if (!fermo) next.attesaDal = undefined;
      next.fatto = finito;
      next.completatoAt = finito
        ? (l.completatoAt ?? new Date().toISOString())
        : undefined;
      if (finito && !l.completatoAt) appenaChiuso = next;
      return next;
    }),
  );
  if (spunta) registraSpunta(spunta);
  // I REPORT DEL MESE (03/10/2026): un lavoro una tantum appena chiuso
  // mette il suo punto nella voce report di questo mese
  if (appenaChiuso) segnaNelReport(appenaChiuso);
  // Fuori dal giro di scrittura: la riga del piano diventa "pubblicato"
  // quando lo step si spunta (e torna "programmato" se si toglie la spunta).
  if (rigaDaTimbrare) {
    const { rigaId, fatto, daId, daNome } = rigaDaTimbrare as {
      rigaId: string;
      fatto: boolean;
      daId?: string;
      daNome?: string;
    };
    const piano = pianoDiLavoro(lavoroId);
    const timbro = {
      stato: (fatto ? "pubblicato" : "programmato") as "pubblicato" | "programmato",
      pubblicatoAt: fatto ? new Date().toISOString() : undefined,
      fattoDaId: fatto ? daId : undefined,
      fattoDaNome: fatto ? daNome : undefined,
    };
    // LA CAMPAGNA GOOGLE (01/10/2026): la messa online timbra TUTTE le
    // sezioni; la fine campagna non timbra niente (non è una riga)
    if (piano && rigaId.startsWith(`${STEP_MESSA_ONLINE}:`)) {
      for (const r of piano.righe)
        if (r.stato === "programmato" || r.stato === "pubblicato")
          updateRigaPiano(piano.id, r.id, timbro);
    } else if (
      piano &&
      !rigaId.startsWith(`${STEP_FINE_CAMPAGNA}:`) &&
      !rigaId.startsWith(`${STEP_PIANO_OK}:`) &&
      !rigaId.startsWith(PREFISSO_REPORT)
    )
      updateRigaPiano(piano.id, rigaId, timbro);
  }
}

// ── LA CHECK-LIST DI AVVIO UNA VOLTA SOLA (09/09/2026) ─────────────────
// Nei giri mensili la check-list di avvio è la stessa ogni mese, ma
// l'avvio di un cliente si fa una volta. Finita quella del primo mese
// lavorato, si chiede all'operativo se vada rifatta negli altri: se dice
// di no, negli altri mesi le voci risultano «saltate» (fatte, zero
// minuti, non contate fra gli step fatti) e gli step si sbloccano subito.

/** I giri dello stesso servizio dello stesso contratto (tutti i mesi). */
export function giroDi(l: Lavoro): Lavoro[] {
  if (l.numeroGiro == null || !l.preventivoId) return [l];
  return read()
    .filter(
      (x) =>
        x.numeroGiro != null &&
        x.preventivoId === l.preventivoId &&
        x.servizioCodice === l.servizioCodice &&
        (x.numeroPezzo ?? 1) === (l.numeroPezzo ?? 1),
    )
    .sort((a, b) => (a.numeroGiro ?? 0) - (b.numeroGiro ?? 0));
}

/** Uno step di avvio è ancora da fare (né fatto né saltato)? */
const avvioAperto = (x: Lavoro) =>
  (x.sezioni ?? [])
    .filter((s) => s.bloccante)
    .some((s) => s.step.some((st) => !st.fatto));

/**
 * Va fatta la domanda? Sì se questo giro mensile ha appena finito la sua
 * check-list di avvio, nessuno ha ancora risposto per questo contratto,
 * e ci sono altri mesi con l'avvio ancora da fare.
 */
export function avvioDaChiedere(l: Lavoro | undefined): boolean {
  if (!l || l.numeroGiro == null || l.avvioDeciso) return false;
  if (!(l.sezioni ?? []).some((s) => s.bloccante)) return false;
  if (!avvioFatto(l)) return false;
  const altri = giroDi(l).filter((x) => x.id !== l.id);
  if (altri.some((x) => x.avvioDeciso)) return false;
  return altri.some(avvioAperto);
}

/** Lo stato del progetto dopo aver toccato gli step (come in aggiornaStep). */
function ricalcolaStato(l: Lavoro): Lavoro {
  const tutti = (l.sezioni ?? []).flatMap((x) => x.step);
  const finito = tutti.length > 0 && tutti.every((s) => s.fatto);
  return {
    ...l,
    stato: finito ? "completato" : "in_corso",
    attesaDal: undefined,
    fatto: finito,
    completatoAt: finito ? (l.completatoAt ?? new Date().toISOString()) : undefined,
  };
}

/**
 * «Sì, basta questa volta»: negli altri mesi del giro le voci di avvio
 * ancora aperte risultano saltate, e la domanda è chiusa per tutti.
 */
export function saltaAvvioAltriMesi(lavoroId: string): number {
  const l = read().find((x) => x.id === lavoroId);
  if (!l) return 0;
  const ids = new Set(giroDi(l).map((x) => x.id));
  const adesso = new Date().toISOString();
  let toccati = 0;
  write(
    read().map((x) => {
      if (!ids.has(x.id)) return x;
      if (x.id === lavoroId || !avvioAperto(x)) return { ...x, avvioDeciso: true };
      toccati += 1;
      const sezioni = (x.sezioni ?? []).map((s) =>
        s.bloccante
          ? {
              ...s,
              step: s.step.map((st) =>
                st.fatto
                  ? st
                  : { ...st, fatto: true, saltato: true, fattoAt: adesso, minuti: 0 },
              ),
            }
          : s,
      );
      return ricalcolaStato({ ...x, sezioni, avvioDeciso: true });
    }),
  );
  return toccati;
}

/** «No, ogni mese»: resta tutto com'è, ma la domanda non torna più. */
export function tieniAvvioOgniMese(lavoroId: string) {
  const l = read().find((x) => x.id === lavoroId);
  if (!l) return;
  const ids = new Set(giroDi(l).map((x) => x.id));
  write(read().map((x) => (ids.has(x.id) ? { ...x, avvioDeciso: true } : x)));
}

/** Ci ha ripensato per UN mese: le voci saltate tornano da fare. */
export function riapriAvvioDelMese(lavoroId: string) {
  write(
    read().map((x) => {
      if (x.id !== lavoroId) return x;
      const sezioni = (x.sezioni ?? []).map((s) => ({
        ...s,
        step: s.step.map((st) =>
          st.saltato && !st.nonPrevisto
            ? { ...st, fatto: false, saltato: false, fattoAt: undefined, minuti: undefined }
            : st,
        ),
      }));
      return ricalcolaStato({ ...x, sezioni });
    }),
  );
}

/** Ha voci di avvio saltate (fatte il primo mese)? */
export function haAvvioSaltato(l: Lavoro): boolean {
  return (l.sezioni ?? []).some((s) => s.step.some((st) => st.saltato && !st.nonPrevisto));
}

/** Un progetto per id, letto fresco (per i moduli, non per i componenti). */
export function getLavoro(id: string): Lavoro | undefined {
  return read().find((l) => l.id === id);
}

const KEY = "crm-lavori";
const EMPTY: Lavoro[] = [];
let cache: Lavoro[] | null = null;
const listeners = new Set<() => void>();
// un'altra scheda ha scritto: si butta la copia in memoria e si rilegge
onScrittaAltrove(KEY, () => {
  cache = null;
  listeners.forEach((l) => l());
});

/**
 * AUTO-RIPARAZIONE: un progetto nato da un servizio non può stare senza
 * step (0/0). Se li ha persi — successo con una sincronizzazione fallita a
 * metà — si ricostruiscono dal modello del suo servizio, come alla nascita
 * (piano del mese compreso, per i giri). Torna true se ha riparato.
 */
function riparaSezioni(elenco: Lavoro[]): boolean {
  let riparato = false;
  for (const l of elenco) {
    if (l.fatto) continue;
    // monco = nemmeno UNO step in tutto il progetto (le sezioni possono
    // esserci, vuote: è la cicatrice della spinta fallita a metà)
    const stepTotali = (l.sezioni ?? []).reduce(
      (n, s) => n + (s.step?.length ?? 0),
      0,
    );
    if (stepTotali > 0) continue;
    if (!l.servizioCodice) continue; // task a mano: niente da ricostruire
    const servizio = getServizioByCodice(l.servizioCodice);
    if (!servizio) continue;
    l.sezioni = sezioniDalModello(servizio, l.preventivoId, l.rigaId);
    riparato = true;
  }
  return riparato;
}

function read(): Lavoro[] {
  if (cache) return cache;
  if (typeof window === "undefined") return EMPTY;
  try {
    cache = JSON.parse(leggiLocale(KEY) || "[]") as Lavoro[];
    // senza avvisare nessuno: siamo dentro una lettura (il salvataggio
    // parte comunque verso il database, tramite l'orecchio della sync)
    if (riparaSezioni(cache)) salvaLocale(KEY, JSON.stringify(cache));
  } catch {
    cache = [];
  }
  return cache;
}

function write(next: Lavoro[]) {
  cache = next;
  if (typeof window !== "undefined") {
    salvaLocale(KEY, JSON.stringify(next));
  }
  listeners.forEach((l) => l());
}

export type NuovoLavoro = Omit<Lavoro, "id" | "createdAt" | "fatto">;

export function addLavoro(l: NuovoLavoro): Lavoro {
  const item: Lavoro = {
    ...l,
    id: crypto.randomUUID(),
    fatto: false,
    createdAt: new Date().toISOString(),
  };
  write([item, ...read()]);
  return item;
}

// ── I REPORT DEL MESE (03/10/2026, richiesta dell'utente) ──────────────
// Per ogni preventivo accettato: una voce «Report mensile» per ogni mese
// del contratto (se ci sono canoni), da fare ENTRO IL 5 DEL MESE DOPO coi
// dati del mese. Dentro, un punto per ogni canone. I lavori UNA TANTUM
// hanno il loro report una volta sola: quando l'operatore li chiude, il
// punto si aggiunge alla voce report di quel mese (se non c'è, ne nasce
// una apposta). I punti si riconoscono da `rigaPianoId` = «report-di:…»
// (non è una riga di piano: aggiornaStep non la timbra).
export const CODICE_REPORT = "REPORT";
export const SEZIONE_REPORT = "Report del mese";
export const PREFISSO_REPORT = "report-di:";
export function eProgettoReport(l: Pick<Lavoro, "servizioCodice">): boolean {
  return l.servizioCodice === CODICE_REPORT;
}

/**
 * IL REPORT È UN PROMEMORIA SOLO (09/10/2026, decisione dell'utente): «1
 * solo per tutti i servizi, è solo un remind». Niente più un punto per
 * canone o per lavoro: una voce al mese con un solo step.
 *  · contratti con servizi mensili: una voce ogni mese per la durata;
 *  · lavori una tantum: la voce del mese in cui il lavoro si chiude, solo
 *    se quel cliente quel mese non ne ha già una (dieci lavori chiusi
 *    nello stesso mese = un report).
 */
export const STEP_REPORT = "Fare i report del mese (tutti i servizi)";
const RIGA_REPORT_UNICO = `${PREFISSO_REPORT}mese`;
export function sezioniReport(): SezioneProgetto[] {
  return [
    {
      id: crypto.randomUUID(),
      nome: SEZIONE_REPORT,
      step: [
        {
          id: crypto.randomUUID(),
          testo: STEP_REPORT,
          fatto: false,
          rigaPianoId: RIGA_REPORT_UNICO,
        },
      ],
    },
  ];
}
/** "2026-10" della data data, nell'ora di qui. */
function meseDi(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}
function aggiungiMesi(mese: string, n: number): string {
  const [a, m] = mese.split("-").map(Number);
  return meseDi(new Date(a, m - 1 + n, 1));
}
/** Entro il 5 del mese dopo, a fine giornata. */
function scadenzaReport(mese: string): string {
  const [a, m] = mese.split("-").map(Number);
  return new Date(a, m, 5, 18, 0, 0).toISOString();
}
/** Compare nella sveglia l'ultimo giorno del mese che racconta. */
function apreIlReport(mese: string): string {
  // dal 09/10/2026 il 1° del suo mese (vedi finestraAperta)
  const [a, m] = mese.split("-").map(Number);
  return new Date(a, m - 1, 1, 0, 0, 0).toISOString();
}
/** Chi lavora quel cliente: le persone e le figure dei suoi progetti. */
function chiLavoraIl(lavori: Lavoro[]): {
  ids: string[];
  nomi: string[];
  figure: Capability[];
} {
  const persone = new Map<string, string>();
  const figure = new Set<Capability>();
  for (const l of lavori) {
    (l.assegnatiA ?? []).forEach((id, i) =>
      persone.set(id, l.assegnatiNomi?.[i] ?? id),
    );
    (l.specializzazioni ?? []).forEach((f) => figure.add(f));
  }
  return { ids: [...persone.keys()], nomi: [...persone.values()], figure: [...figure] };
}
function baseReport(
  cliente: string | undefined,
  clienteId: string | undefined,
  preventivoId: string | undefined,
  mese: string,
  chi: ReturnType<typeof chiLavoraIl>,
): Omit<NuovoLavoro, "sezioni"> {
  return {
    titolo: "Report mensile",
    cliente,
    clienteId,
    capability: "marketing",
    assegnatiA: chi.ids.length ? chi.ids : undefined,
    assegnatiNomi: chi.nomi.length ? chi.nomi : undefined,
    specializzazioni: chi.figure.length ? chi.figure : undefined,
    scadenza: scadenzaReport(mese),
    stato: "da_fare",
    preventivoId,
    servizioCodice: CODICE_REPORT,
    mese,
  };
}

/**
 * Un lavoro UNA TANTUM appena chiuso: il suo report entra nella voce report
 * del mese di adesso (una volta sola). Se quel preventivo questo mese non
 * ha una voce report, ne nasce una apposta.
 */
function segnaNelReport(l: Lavoro) {
  if (!l.preventivoId || l.numeroGiro != null || eProgettoReport(l)) return;
  // i pacchetti privacy (codici SWPCY…) non vanno nel report del mese
  // (02/11/2026, richiesta dell'utente: «dove il cliente ha solo pacchetti
  // privacy niente report a fine mese», es. Mil. Soc.)
  if (l.servizioCodice?.startsWith("SWPCY")) return;
  const mese = meseDi(new Date());
  // c'è già il report di questo mese per questo cliente (da un contratto
  // mensile o da un altro lavoro chiuso): basta quello
  const gia = read().some(
    (x) =>
      eProgettoReport(x) &&
      x.mese === mese &&
      (l.clienteId
        ? x.clienteId === l.clienteId
        : x.preventivoId === l.preventivoId),
  );
  if (gia) return;
  addLavoro({
    ...baseReport(l.cliente, l.clienteId, l.preventivoId, mese, chiLavoraIl([l])),
    apreIl: apreIlReport(mese),
    sezioni: sezioniReport(),
  });
}

// ── MOTORE preventivo→TASK ──────────────────────────────────────────────
// Ogni riga (servizio venduto) diventa UNA TASK contenitore con budget ore
// (formula, ritoccabile dall'Admin al passaggio) e scadenza concordata col
// cliente. Auto-assegnata all'operativo dell'area, con NOTIFICA anche al
// referente operativo. I compiti li creerà l'operativo prendendola in carico.
export function generaTaskDaPreventivo(params: {
  preventivoId: string;
  clienteNome: string;
  clienteId?: string;
  scadenza: string; // ISO — scadenza del preventivo (vale se la riga non ne ha)
  /** Durata del contratto in mesi: quanti giri mensili generare per i
   *  servizi ricorrenti. Senza questo numero se ne genera uno solo. */
  durataMesi?: number;
  /** Tappe dei piani su misura per QUESTO cliente: se ci sono vincono su
   *  quelle del prodotto/servizio. */
  righe: {
    codice: string;
    nome: string;
    quantita: number;
    ore?: number;
    /** il codice fisso della voce del preventivo (17/10/2026) */
    rigaId?: string;
    /** la scadenza della voce (06/11/2026): i lavori una tantum nascono con
     *  questa data in sveglia */
    scadenza?: string;
    /** i giri di QUESTA voce, se diversi dalla durata (04/12/2026: un
     *  canone che parte dopo l'inizio del contratto) */
    mesi?: number;
  }[];
  team: { id: string; nome: string; ruolo: string; capabilities?: string[] }[];
  /** i membri di un gruppo (anche dei sotto-gruppi): serve a scegliere
   *  chi prende in carico un prodotto legato a un gruppo */
  membriDelGruppo?: (gruppoId: string) => string[];
  creatoDaId?: string;
  creatoDaNome?: string;
  /**
   * LE VOCI AGGIUNTE DOPO L'ACCETTAZIONE (05/10/2026, richiesta utente):
   * il preventivo era già accettato e i suoi progetti esistono; si creano
   * SOLO i pezzi che non hanno ancora nessun progetto. Quelli che esistono
   * non si toccano (niente giri aggiunti, niente cancellato o rifatto).
   */
  soloMancanti?: boolean;
}): Lavoro[] {
  const referenti = params.team.filter((p) => p.ruolo === "responsabile");
  const creati: Lavoro[] = [];
  // i pezzi che hanno già un progetto (qualunque giro): codice → numeri
  const giaNati = new Map<string, Set<number>>();
  if (params.soloMancanti)
    for (const l of read())
      if (l.preventivoId === params.preventivoId && l.servizioCodice)
        giaNati.set(
          l.servizioCodice,
          (giaNati.get(l.servizioCodice) ?? new Set()).add(l.numeroPezzo ?? 1),
        );
  // LA SEO BASE COMPRESA (03/10/2026): ogni sito a canone si porta dietro
  // la sua «Ottimizzazione SEO base», un giro al mese per tutta la durata
  // del contratto. È una riga in più solo qui, per generare i progetti:
  // il preventivo e il suo PDF non cambiano.
  const seoBase = getServizioByCodice(CODICE_SEO_BASE);
  params = {
    ...params,
    righe: params.righe.flatMap((riga) => {
      const s = getServizioByCodice(riga.codice);
      return s && seoBase && comprendeSeoBase(s)
        ? [
            riga,
            {
              codice: CODICE_SEO_BASE,
              nome: `${seoBase.nome} — ${riga.nome}`,
              quantita: riga.quantita,
              rigaId: riga.rigaId,
            },
          ]
        : [riga];
    }),
  };
  // LO STESSO SERVIZIO SU PIÙ RIGHE (10/09/2026): i pezzi si numerano di
  // seguito attraverso tutte le righe con quel codice (riga A da 2 → pezzi
  // 1 e 2, riga B da 1 → pezzo 3, «di 3»), perché il giro mensile di un
  // progetto si riconosce da preventivo + codice + numero del pezzo, e due
  // righe non devono generare due «1 di 1» uguali.
  const pezziPerCodice = new Map<string, number>();
  params.righe.forEach((riga) =>
    pezziPerCodice.set(
      riga.codice,
      (pezziPerCodice.get(riga.codice) ?? 0) +
        Math.max(1, Math.round(riga.quantita || 1)),
    ),
  );
  const numeratiPerCodice = new Map<string, number>();
  params.righe.forEach((riga) => {
    const servizio = getServizioByCodice(riga.codice);
    const area = areaDiServizio(riga.nome);
    // LE FIGURE CHE SERVONO: quelle scritte sulla scheda del servizio
    // («Chi lo lavora» — possono essere più d'una: il social vuole grafica
    // E marketing).
    // ⚠️ NIENTE PIÙ RIPIEGO SULL'AREA DEDOTTA DAL NOME (18/09/2026): era
    // così che Kristal si era ritrovata in carico un lavoro di Proprietà +
    // Privacy. Se la scheda non dice le figure, nessuno viene messo in
    // carico da solo: il progetto lo vedono i membri del gruppo (o la
    // Proprietà) e se lo prendono dalla Sveglia.
    const figure = servizio?.specializzazioni ?? [];
    // Auto-assegnazione: TUTTI gli operativi che hanno almeno una delle
    // figure richieste e che il progetto lo potranno VEDERE — se il
    // prodotto è di un gruppo, solo i suoi membri. Dal 01/10/2026 non più
    // «uno per figura»: le Operative si smistano il lavoro da sole, quindi
    // il progetto (e la sua notifica) arriva a tutte quelle che lo possono
    // fare. La Privacy non la ha nessun operativo: resta alla Proprietà.
    const ammessi = servizio?.gruppoId && params.membriDelGruppo
      ? params.membriDelGruppo(servizio.gruppoId)
      : null;
    const operatori: { id: string; nome: string }[] = params.team.filter(
      (x) =>
        x.ruolo === "operativo" &&
        figure.some((f) => x.capabilities?.includes(f)) &&
        (!ammessi || ammessi.includes(x.id)),
    );
    const oreUnitarie =
      riga.ore ?? (servizio ? (oreStimate(servizio) ?? undefined) : undefined);
    const pezzi = Math.max(1, Math.round(riga.quantita || 1));

    // LE CAMPAGNE PUBBLICITARIE: niente giri mensili — un progetto (col
    // suo piano) PER OGNI campagna venduta, tante quante ne dice la
    // quantità della riga. Dal 28/08/2026 escono TUTTE insieme: la catena
    // «una alla volta» è stata tolta su richiesta dell'utente.
    const campagna = servizio ? eCampagna(servizio) : false;
    // SERVIZIO RICORRENTE (social, mail marketing, GBP…): non nasce un
    // progetto solo, ma un GIRO per ogni mese di durata del contratto, e
    // ogni giro rifà tutte le sezioni da capo.
    const ricorrente =
      !campagna && (servizio ? ricorrenteMensileDi(servizio) : false);
    const mesi = ricorrente
      ? Math.max(1, Math.round(riga.mesi ?? params.durataMesi ?? 1))
      : 1;
    // IL MESE DEL PRIMO GIRO (31/08/2026, corretto su prova dell'utente):
    // è il MESE IN CUI SI ACCETTA. Per una settimana la partenza l'aveva
    // decisa la data «Scadenza esecuzione lavori», ma quel campo in mano
    // ai venditori vuol dire «entro quando finisce tutto», non «da quando
    // si comincia»: un contratto di 12 mesi con consegna a luglio 2027 si
    // ritrovava i giri fino a giugno 2028. Ora la data del preventivo fa
    // solo da scadenza complessiva del contratto (a calendario), e i mesi
    // venduti partono da adesso.
    // Il primo giro si vede SUBITO nella sveglia; i successivi compaiono
    // l'ultimo giorno del mese precedente al loro.
    // ⚠️ IL MESE NON LO DECIDE PIÙ IL CRM (01/09/2026, scelta dell'utente).
    // Prima i giri di un canone nascevano già assegnati: giro 1 a settembre,
    // giro 2 a ottobre… Ora nascono NUMERATI e basta («1 di 12 … 12 di 12»),
    // e sono gli operativi a decidere quando fare ognuno, mettendogli la
    // data dalla Sveglia. Serve a lavorare per come vanno le cose, non per
    // come le aveva immaginate una formula al momento della firma.
    // L'unica data che il CRM calendarizza da solo è la CONSEGNA DEL
    // PREVENTIVO, una per preventivo, che vale per tutto quello che
    // contiene.

    // Le sezioni del servizio, copiate NUOVE ogni volta: due giri non devono
    // condividere nemmeno un id di step, altrimenti si spuntano a vicenda.
    // (10/11/2026: gli step tolti per questo cliente nascono «non previsti»)
    const sezioniServizio = (): SezioneProgetto[] | undefined =>
      servizio ? sezioniDalModello(servizio, params.preventivoId, riga.rigaId) : undefined;

    // Un progetto per OGNI pezzo venduto (3 loghi = 3 progetti numerati) e,
    // se ricorrente, per ogni mese venduto.
    // da dove riparte la numerazione per questo codice (vedi sopra)
    const primoPezzo = numeratiPerCodice.get(riga.codice) ?? 0;
    numeratiPerCodice.set(riga.codice, primoPezzo + pezzi);
    const pezziTotali = pezziPerCodice.get(riga.codice) ?? pezzi;
    for (let n = primoPezzo + 1; n <= primoPezzo + pezzi; n++) {
      // voce già nata (preventivo riaperto e risalvato): non si rifà
      if (giaNati.get(riga.codice)?.has(n)) continue;
      for (let g = 1; g <= mesi; g++) {
        const sezioniGiro = sezioniServizio();
        const item = addLavoro({
          titolo: riga.nome,
          cliente: params.clienteNome,
          clienteId: params.clienteId,
          capability: area,
          assegnatiA: operatori.length ? operatori.map((o) => o.id) : undefined,
          assegnatiNomi: operatori.length
            ? operatori.map((o) => o.nome)
            : undefined,
          // NESSUNA DATA ALLA NASCITA: la mette l'operativo quando decide
          // di lavorarlo, e in quel momento il progetto va a calendario.
          // La consegna che vale per tutti è quella del preventivo.
          // Dal 06/11/2026: se la voce ha la sua scadenza, i lavori una
          // tantum nascono già con quella (l'operativo la può cambiare).
          scadenza: !ricorrente && riga.scadenza ? riga.scadenza : undefined,
          dataDaVoce: !ricorrente && riga.scadenza ? riga.scadenza : undefined,
          stato: "da_fare",
          preventivoId: params.preventivoId,
          servizioCodice: riga.codice,
          quantita: pezziTotali,
          numeroPezzo: n,
          pezziTotali,
          rigaId: riga.rigaId,
          // il mese si scrive quando l'operativo sceglie la data (serve ai
          // report, che raggruppano per mese di lavoro)
          mese: !ricorrente && riga.scadenza ? chiaveMese(new Date(riga.scadenza)) : undefined,
          numeroGiro: ricorrente ? g : undefined,
          giriTotali: ricorrente ? mesi : undefined,
          // chi potrà vederlo e lavorarlo (dall'anagrafica del servizio)
          gruppoId: servizio?.gruppoId,
          specializzazioni: servizio?.specializzazioni,
          // gli step del servizio, congelati su questo progetto: dal
          // 28/08/2026 il piano non è più una sezione bloccante davanti
          sezioni: sezioniGiro,
          // il budget ore è per pezzo (ogni pezzo è un progetto a sé)
          oreBudget:
            riga.ore != null
              ? Math.round((riga.ore / pezzi) * 10) / 10
              : (oreUnitarie ?? undefined),
          creatoDaId: params.creatoDaId,
          creatoDaNome: params.creatoDaNome,
        });
        creati.push(item);
      }
    }
  });

  // I REPORT DEL MESE (03/10/2026): se nel preventivo ci sono canoni, per
  // ogni mese del contratto una voce «Report mensile» con un punto per
  // canone, da fare entro il 5 del mese dopo. I lavori una tantum si
  // aggiungono da soli quando vengono chiusi (vedi segnaNelReport).
  const canoni = new Map<string, string>();
  for (const riga of params.righe) {
    const s = getServizioByCodice(riga.codice);
    if (s && ricorrenteMensileDi(s) && !eCampagna(s) && !canoni.has(s.codice))
      canoni.set(s.codice, s.nome);
  }
  // Preventivo già con le sue voci report: i canoni aggiunti dopo entrano
  // come punto nelle voci report ANCORA DA FARE, da questo mese in poi —
  // quelle passate o già chiuse non si toccano.
  const reportEsistenti = params.soloMancanti
    ? read().filter(
        (l) => l.preventivoId === params.preventivoId && eProgettoReport(l),
      )
    : [];
  // dal 09/10/2026 un canone aggiunto dopo non aggiunge punti: il
  // promemoria è uno solo per tutti i servizi
  if (canoni.size > 0 && reportEsistenti.length === 0) {
    const mesi = Math.max(1, Math.round(params.durataMesi ?? 1));
    const primo = meseDi(new Date());
    const chi = chiLavoraIl(creati);
    for (let g = 1; g <= mesi; g++) {
      const mese = aggiungiMesi(primo, g - 1);
      creati.push(
        addLavoro({
          ...baseReport(params.clienteNome, params.clienteId, params.preventivoId, mese, chi),
          numeroGiro: g,
          giriTotali: mesi,
          // il primo si vede subito, gli altri l'ultimo giorno del loro mese
          apreIl: g === 1 ? undefined : apreIlReport(mese),
          sezioni: sezioniReport(),
        }),
      );
    }
  }

  // Una notifica sola per persona, non una per pezzo — e ora un progetto
  // può avere PIÙ assegnatari (una persona per figura richiesta).
  const perOperatore = new Map<string, Lavoro[]>();
  creati.forEach((l) => {
    for (const id of l.assegnatiA ?? []) {
      perOperatore.set(id, [...(perOperatore.get(id) ?? []), l]);
    }
  });
  // Nel testo si distinguono i progetti "una volta sola" dai giri mensili:
  // 24 giri annunciati come "24 progetti" facevano paura per niente.
  const conta = (lavori: Lavoro[]) => {
    const giri = lavori.filter((l) => l.mese).length;
    const singoli = lavori.length - giri;
    const pezzi = [
      singoli > 0 ? `${singoli} progett${singoli === 1 ? "o" : "i"}` : "",
      giri > 0
        ? `${giri} pian${giri === 1 ? "o" : "i"} mensil${giri === 1 ? "e" : "i"}`
        : "",
    ].filter(Boolean);
    return {
      testo: pezzi.join(" e "),
      coda:
        giri > 0
          ? " — i piani mensili compaiono uno per mese, quando si apre la finestra di preparazione"
          : "",
    };
  };
  perOperatore.forEach((lavori, id) => {
    if (id === params.creatoDaId) return;
    const c = conta(lavori);
    addNotifica({
      tipo: "task",
      testo: `${params.creatoDaNome ?? "Il CRM"} ti ha assegnato ${c.testo} di ${params.clienteNome}: li trovi in Bacheca e nella scheda del cliente, dove si programmano gli step${c.coda}`,
      daNome: params.creatoDaNome,
      perIds: [id],
      // (10/12/2026) la sveglia non c'è più: si apre la Bacheca sulle sue card
      href: "/bacheca?mie=1",
    });
  });
  const referentiDaAvvisare = referenti.filter(
    (r) => r.id !== params.creatoDaId,
  );
  if (referentiDaAvvisare.length > 0 && creati.length > 0) {
    addNotifica({
      tipo: "task",
      testo: `Dal preventivo di ${params.clienteNome}: ${conta(creati).testo} generati`,
      daNome: params.creatoDaNome,
      perIds: referentiDaAvvisare.map((r) => r.id),
      href: "/calendario",
    });
  }
  return creati;
}

export function toggleLavoro(id: string) {
  write(
    read().map((l) =>
      l.id === id
        ? {
            ...l,
            fatto: !l.fatto,
            stato: !l.fatto ? "completato" : "da_fare",
            completatoAt: !l.fatto ? new Date().toISOString() : undefined,
          }
        : l,
    ),
  );
}

export function updateLavoro(id: string, patch: Partial<Lavoro>) {
  write(read().map((l) => (l.id === id ? { ...l, ...patch } : l)));
}

/**
 * L'OPERATIVO DECIDE QUANDO (01/09/2026). Alla firma il progetto nasce
 * senza data: qui gliela si mette, e da quel momento compare in calendario
 * come fine di quel lavoro (poi si sposta col trascinamento, secondo
 * l'interruttore in Super Admin).
 *
 * Il MESE si scrive da sé, ricavato dalla data scelta: non serve a
 * decidere niente — quello lo fa la persona — ma i report raggruppano il
 * lavoro per mese e senza resterebbero vuoti.
 *
 * Passando `undefined` la data si toglie e il progetto torna «da decidere».
 */
export function decidiScadenza(id: string, quando?: Date) {
  updateLavoro(id, {
    scadenza: quando?.toISOString(),
    mese: quando ? chiaveMese(quando) : undefined,
  });
}

export function setStatoLavoro(id: string, stato: StatoLavoro) {
  write(
    read().map((l) =>
      l.id === id
        ? {
            ...l,
            stato,
            // l'attesa del cliente parte adesso (o resta quella di prima)
            attesaDal:
              stato === "attesa_cliente"
                ? l.stato === "attesa_cliente" && l.attesaDal
                  ? l.attesaDal
                  : new Date().toISOString()
                : undefined,
            fatto: stato === "completato",
            completatoAt:
              stato === "completato"
                ? (l.completatoAt ?? new Date().toISOString())
                : undefined,
          }
        : l,
    ),
  );
}

export function removeLavoro(id: string) {
  write(read().filter((l) => l.id !== id));
}

/**
 * DUPLICA UNO STEP CALENDARIZZATO (27/08/2026, stile Outlook): quando la
 * stessa attività ha richiesto un secondo lavoro, la copia nasce NELLO
 * STESSO progetto e nella stessa sezione, subito dopo l'originale — così
 * si porta dietro cliente, servizio e tutto, e appena spuntata «fatto»
 * entra nei report ore come qualsiasi step. La copia parte DA FARE (la
 * spunta chi la lavora) e il perché resta scritto nel campo `motivo`.
 * Il `rigaPianoId` NON si copia: la riga del piano l'ha già timbrata
 * l'originale, un secondo timbro non avrebbe senso. Dal 01/10/2026 la
 * copia resta però LEGATA: `duplicatoDa` (l'originale vero, anche per la
 * copia di una copia) e `rigaPianoOrigine` (la riga del piano, che così
 * conta le modifiche fatte dopo l'approvazione), più `motivoTipo`.
 */
export function duplicaStep(
  lavoroId: string,
  stepId: string,
  dati: {
    quando: string;
    minuti?: number;
    motivo?: string;
    motivoTipo?: string;
    /** A CHI VA LA COPIA (12/10/2026): se manca, alla stessa persona
     *  dell'originale; chi duplica per lavorarci lo dà a sé, e le ore della
     *  copia finiscono a lui. */
    assegnatoA?: string;
    assegnatoNome?: string;
    /** la copia nasce già fatta, da questa persona (12/10/2026: «lui il
     *  suo tempo, io il resto», vedi components/domanda-ore.tsx) */
    fatta?: { daId?: string; daNome?: string };
  },
): boolean {
  const lavoro = read().find((l) => l.id === lavoroId);
  const sezione = lavoro?.sezioni?.find((s) =>
    s.step.some((x) => x.id === stepId),
  );
  if (!lavoro || !sezione) return false;
  const orig = sezione.step.find((x) => x.id === stepId)!;
  const copia: StepProgetto = {
    id: crypto.randomUUID(),
    testo: orig.testo,
    fatto: !!dati.fatta,
    ...(dati.fatta
      ? {
          fattoAt: new Date().toISOString(),
          fattoDaId: dati.fatta.daId,
          fattoDaNome: dati.fatta.daNome,
        }
      : {}),
    minuti: dati.minuti ?? orig.minuti,
    quando: dati.quando,
    assegnatoA: "assegnatoA" in dati ? dati.assegnatoA : orig.assegnatoA,
    assegnatoNome: "assegnatoA" in dati ? dati.assegnatoNome : orig.assegnatoNome,
    ...(dati.motivo?.trim() ? { motivo: dati.motivo.trim() } : {}),
    ...(dati.motivoTipo?.trim() ? { motivoTipo: dati.motivoTipo.trim() } : {}),
    duplicatoDa: orig.duplicatoDa ?? orig.id,
    ...((orig.rigaPianoOrigine ?? orig.rigaPianoId)
      ? { rigaPianoOrigine: orig.rigaPianoOrigine ?? orig.rigaPianoId }
      : {}),
  };
  write(
    read().map((l) =>
      l.id !== lavoroId
        ? l
        : {
            ...l,
            sezioni: (l.sezioni ?? []).map((sez) => {
              const i = sez.step.findIndex((x) => x.id === stepId);
              if (i < 0) return sez;
              const step = [...sez.step];
              step.splice(i + 1, 0, copia);
              return { ...sez, step };
            }),
          },
    ),
  );
  return true;
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

/** Ci sono già i progetti di questo preventivo? (evita di generarli due
 *  volte se lo stato torna su "Accettato SÌ" una seconda volta). */
export function esistonoProgettiDiPreventivo(preventivoId: string): boolean {
  return read().some((l) => l.preventivoId === preventivoId);
}

/**
 * ELIMINA tutti i progetti nati da un preventivo (27/08/2026): le task
 * calendarizzate vivono DENTRO al progetto (sezioni e step con le loro
 * fasce orarie), quindi cadono con lui. Torna gli id dei progetti tolti,
 * così chi chiama può far cadere anche i piani mensili dei loro giri.
 */
/** Un progetto che nessuno ha ancora toccato: non completato, nessuno
 *  step spuntato, nessuna data o tempo, nessuna copia, nessun piano con
 *  contenuti. Solo un progetto così si può togliere da solo. */
export function progettoIntatto(l: Lavoro): boolean {
  if (l.stato === "completato" || l.fatto) return false;
  // una voce di avvio SALTATA (fatta il primo mese, segnata così in
  // automatico) non è lavoro: contarla teneva in vita giri mai toccati
  // (08/10/2026, i giri 6-12 del Social di Hats)
  if (
    stepDi(l).some(
      (s) =>
        (s.fatto && !s.saltato) ||
        s.quando ||
        (s.minuti ?? 0) > 0 ||
        s.duplicatoDa ||
        (s.note?.length ?? 0) > 0,
    )
  )
    return false;
  // tempi salvati o un timer acceso: c'è del lavoro (10/11/2026)
  const conTempi = stepConTempi();
  if ((l.sezioni ?? []).some((z) => z.step.some((s) => conTempi.has(s.id)))) return false;
  const piano = pianoDiLavoro(l.id);
  return !piano || piano.righe.length === 0;
}

/**
 * LE VOCI TOLTE DA UN PREVENTIVO ACCETTATO (07/10/2026, decisione
 * dell'utente dopo il caso Gallia: Email Marketing Stage 3 sostituito con
 * lo Stage 2, e i giri dello Stage 3 restavano). I progetti di una voce che
 * non c'è più — o dei pezzi in più se la quantità è scesa — si tolgono
 * SOLO se intatti; uno lavorato resta. Dalle voci report ancora da fare si
 * toglie il punto (non spuntato) dei canoni che non ci sono più.
 */
export function togliVociTolte(
  preventivoId: string,
  righe: { codice: string; quantita: number }[],
): { tolti: number; tenuti: number } {
  const esito = { tolti: 0, tenuti: 0 };
  const venduti = new Map<string, number>();
  for (const r of righe) {
    const pezzi = Math.max(1, Math.round(r.quantita || 1));
    venduti.set(r.codice, (venduti.get(r.codice) ?? 0) + pezzi);
    const s = getServizioByCodice(r.codice);
    if (s && comprendeSeoBase(s))
      venduti.set(CODICE_SEO_BASE, (venduti.get(CODICE_SEO_BASE) ?? 0) + pezzi);
  }
  const canoni = new Set(
    [...venduti.keys()].filter((c) => {
      const s = getServizioByCodice(c);
      return !!s && ricorrenteMensileDi(s) && !eCampagna(s);
    }),
  );
  const via = new Set<string>();
  const tutti = read();
  for (const l of tutti) {
    if (l.preventivoId !== preventivoId || !l.servizioCodice || eProgettoReport(l)) continue;
    if ((l.numeroPezzo ?? 1) <= (venduti.get(l.servizioCodice) ?? 0)) continue;
    if (progettoIntatto(l)) {
      via.add(l.id);
      esito.tolti += 1;
    } else esito.tenuti += 1;
  }
  let toccati = via.size > 0;
  const nuovi = tutti
    .filter((l) => !via.has(l.id))
    .map((l) => {
      if (l.preventivoId !== preventivoId || !eProgettoReport(l) || l.stato === "completato")
        return l;
      const vecchio = (s: StepProgetto) =>
        !s.fatto &&
        !!s.rigaPianoId?.startsWith(`${PREFISSO_REPORT}canone:`) &&
        !canoni.has(s.rigaPianoId.slice(`${PREFISSO_REPORT}canone:`.length));
      if (!stepDi(l).some(vecchio)) return l;
      toccati = true;
      return {
        ...l,
        sezioni: (l.sezioni ?? []).map((sez) => ({
          ...sez,
          step: sez.step.filter((st) => !vecchio(st)),
        })),
      };
    });
  if (toccati) write(nuovi);
  if (via.size) rimuoviPianiDeiProgetti([...via]);
  return esito;
}

/**
 * LA VOCE RINOMINATA (07/10/2026, richiesta dell'utente dopo il caso
 * Bluesynt): risalvando un preventivo accettato, ogni progetto prende il
 * nome della SUA voce (e il conto «di N» dei pezzi), come succede col nome
 * dell'azienda. Si abbinano per codice e numero del pezzo, nello stesso
 * ordine in cui erano nati. Cambia SOLO il nome: step, date, tempi, stati
 * restano. I piani prendono il nome nuovo solo se resta lo stesso TIPO di
 * piano (un nome decide se è social, blog, email, campagna Google…).
 * Torna quanti progetti hanno cambiato nome.
 */
/**
 * DA GIRI MENSILI A UN LAVORO SOLO (11/11/2026, Automazione e-mail di
 * Carma): una voce nata coi giri di un prodotto mensile, spostata su un
 * prodotto annuale. Resta UN progetto (il primo giro, o quello già
 * lavorato), senza numero di giro; gli altri giri vanno via SOLO se intatti
 * (uno lavorato resta). Il controllo di ogni anno lo fa nascere il giro
 * dell'anno nuovo (giro-rinnovo.ts) con gli «step del rinnovo».
 */
export function riduciGiriAUnoSolo(
  preventivoId: string,
  codice: string,
): { tenuto?: string; tolti: number; restano: number } {
  const giri = read()
    .filter(
      (l) =>
        l.preventivoId === preventivoId &&
        l.servizioCodice === codice &&
        l.numeroGiro != null &&
        !l.rinnovoDel,
    )
    .sort((a, b) => (a.numeroGiro ?? 0) - (b.numeroGiro ?? 0));
  if (giri.length === 0) return { tolti: 0, restano: 0 };
  // quello che resta: il primo già lavorato, se c'è, altrimenti il giro 1
  const tenuto = giri.find((l) => !progettoIntatto(l)) ?? giri[0];
  const via = new Set(giri.filter((l) => l.id !== tenuto.id && progettoIntatto(l)).map((l) => l.id));
  const restano = giri.length - 1 - via.size;
  write(
    read()
      .filter((l) => !via.has(l.id))
      .map((l) =>
        l.id === tenuto.id
          ? { ...l, numeroGiro: undefined, giriTotali: undefined, mese: undefined }
          : l,
      ),
  );
  if (via.size) rimuoviPianiDeiProgetti([...via]);
  return { tenuto: tenuto.id, tolti: via.size, restano };
}

/**
 * LA VOCE SPOSTATA SU UN ALTRO PRODOTTO (10/11/2026): i «Meta e Linkedin»
 * agganciati per errore al prodotto Meta. I progetti di quella voce passano
 * al prodotto giusto: si cambia solo l'aggancio (servizioCodice), niente
 * step, tempi o date. Va fatto PRIMA di cambiare la voce, così nessun
 * «voci tolte» li scambia per orfani. Torna gli id dei progetti spostati.
 */
export function spostaProgettiSuServizio(
  preventivoId: string,
  vecchio: string,
  nuovo: string,
  rigaId?: string,
): string[] {
  const spostati: string[] = [];
  const tutti = read();
  const nuovi = tutti.map((l) => {
    if (l.preventivoId !== preventivoId || l.servizioCodice !== vecchio) return l;
    if (rigaId && l.rigaId && l.rigaId !== rigaId) return l;
    spostati.push(l.id);
    return { ...l, servizioCodice: nuovo };
  });
  if (spostati.length) write(nuovi);
  return spostati;
}

export function allineaTitoli(
  preventivoId: string,
  righe: { codice: string; nome: string; quantita: number }[],
): number {
  // codice → per ogni pezzo il nome della sua voce, e quanti pezzi in tutto
  const nomi = new Map<string, string[]>();
  const seoBase = getServizioByCodice(CODICE_SEO_BASE);
  const aggiungi = (codice: string, nome: string, pezzi: number) => {
    const elenco = nomi.get(codice) ?? [];
    for (let i = 0; i < pezzi; i++) elenco.push(nome);
    nomi.set(codice, elenco);
  };
  for (const r of righe) {
    const pezzi = Math.max(1, Math.round(r.quantita || 1));
    aggiungi(r.codice, r.nome, pezzi);
    const s = getServizioByCodice(r.codice);
    if (s && seoBase && comprendeSeoBase(s))
      aggiungi(CODICE_SEO_BASE, `${seoBase.nome} — ${r.nome}`, pezzi);
  }
  let cambiati = 0;
  const rinominati: { id: string; nome: string }[] = [];
  const tutti = read();
  const nuovi = tutti.map((l) => {
    // i lavori di rinnovo hanno il loro titolo («Rinnovo … 2027»): non si toccano
    if (l.rinnovoDel) return l;
    if (l.preventivoId !== preventivoId || !l.servizioCodice || eProgettoReport(l)) return l;
    const elenco = nomi.get(l.servizioCodice);
    const nome = elenco?.[(l.numeroPezzo ?? 1) - 1]?.trim();
    if (!elenco || !nome) return l; // voce tolta: il nome resta
    const pezzi = elenco.length;
    if (l.titolo === nome && (l.pezziTotali ?? 1) === pezzi && (l.quantita ?? pezzi) === pezzi) return l;
    cambiati += 1;
    if (l.titolo !== nome) rinominati.push({ id: l.id, nome });
    return { ...l, titolo: nome, pezziTotali: pezzi, quantita: pezzi };
  });
  if (cambiati) write(nuovi);
  for (const r of rinominati) rinominaServizioNelPiano(r.id, r.nome);
  return cambiati;
}

/**
 * LA DURATA DEL CONTRATTO CAMBIATA DOPO L'ACCETTAZIONE (05/10/2026,
 * richiesta dell'utente): «se da 8 metto 5 oppure 12 deve aggiornarsi il
 * tutto, senza cancellare quelli già fatti».
 *  - più mesi: ogni canone (e la serie dei report) riceve i giri che
 *    mancano, coi suoi step nuovi;
 *  - meno mesi: i giri in più si tolgono SOLO se sono intatti (nessuno step
 *    spuntato, nessuna data o tempo, nessun piano con contenuti). Uno
 *    lavorato anche solo in parte RESTA, e si conta fra i «tenuti»;
 *  - il contatore «di N» si aggiorna su tutti i giri della serie.
 * I progetti nati come lavoro unico (senza numero di giro) non si toccano.
 */
export function allineaDurata(
  preventivoId: string,
  mesi: number,
  /** il mese da cui partono i giri nel CRM ("2026-09"): i giri GIÀ CHIUSI
   *  di mesi prima sono storia e non si contano (08/10/2026, Spatium) */
  inizioGiri?: string,
  /** i GIRI IN PIÙ decisi a parte (16/10/2026): codice del servizio → quanti
   *  giri oltre la fine del contratto. Contano come gli altri: nessun
   *  «Allinea» li toglie finché l'eccezione resta. */
  extra: Record<string, number> = {},
  /** DOPO LA DISDETTA (05/11/2026): l'ultimo mese di lavoro ("2026-12"),
   *  "" = nessuno. I giri dei mesi dopo non si rifanno. */
  fino?: string,
): { aggiunti: number; tolti: number; tenuti: number } {
  const esito = { aggiunti: 0, tolti: 0, tenuti: 0 };
  mesi = Math.max(1, Math.round(mesi));
  const giri = read().filter(
    (l) => l.preventivoId === preventivoId && l.numeroGiro != null,
  );
  const serie = new Map<string, Lavoro[]>();
  for (const l of giri) {
    const k = `${l.servizioCodice}|${l.numeroPezzo ?? 1}`;
    serie.set(k, [...(serie.get(k) ?? []), l]);
  }
  const intatto = progettoIntatto;
  const daTogliere: string[] = [];
  const nuovi: Lavoro[] = [];
  const contatori = new Map<string, number>();

  for (const elenco of serie.values()) {
    elenco.sort((a, b) => (a.numeroGiro ?? 0) - (b.numeroGiro ?? 0));
    const ultimo = elenco[elenco.length - 1].numeroGiro ?? elenco.length;
    const primo = elenco[0];
    const report = eProgettoReport(primo);
    const storia = inizioGiri
      ? elenco.filter(
          (l) => !!l.mese && l.mese < inizioGiri && progettoChiuso(l),
        ).length
      : 0;
    const mesiSerie = mesi + storia + (extra[primo.servizioCodice ?? ""] ?? 0);
    // ── DOPPIONI (08/10/2026): due giri con lo stesso numero (un «Allinea»
    // partito da una copia vecchia della pagina ne ha rifatto uno). Si
    // tiene quello lavorato, o il più vecchio; gli altri via se intatti ──
    const doppi = new Set<string>();
    const perNumero = new Map<number, Lavoro[]>();
    for (const l of elenco)
      perNumero.set(l.numeroGiro ?? 0, [...(perNumero.get(l.numeroGiro ?? 0) ?? []), l]);
    for (const stessi of perNumero.values()) {
      if (stessi.length < 2) continue;
      const tieni =
        stessi.find((l) => !intatto(l)) ??
        [...stessi].sort((a, b) =>
          (a.createdAt ?? "").localeCompare(b.createdAt ?? ""),
        )[0];
      for (const l of stessi)
        if (l !== tieni && intatto(l)) {
          doppi.add(l.id);
          daTogliere.push(l.id);
          esito.tolti += 1;
        }
    }
    // ── meno mesi: via solo gli intatti oltre la nuova fine ──
    let tenutoFinoA = mesiSerie;
    for (const l of elenco) {
      if (doppi.has(l.id)) continue;
      if ((l.numeroGiro ?? 0) <= mesiSerie) continue;
      if (intatto(l)) {
        daTogliere.push(l.id);
        esito.tolti += 1;
      } else {
        esito.tenuti += 1;
        tenutoFinoA = Math.max(tenutoFinoA, l.numeroGiro ?? 0);
      }
    }
    // ── più mesi: OGNI giro che manca fino alla nuova fine (anche in mezzo:
    // accorciando si può essere tenuto l'8 e tolti il 6 e il 7), copiato
    // dal primo della serie ──
    const presenti = new Set(elenco.map((l) => l.numeroGiro));
    for (let g = 1; g <= Math.max(mesiSerie, ultimo); g++) {
      if (presenti.has(g) || g > mesiSerie) continue;
      const servizio = primo.servizioCodice
        ? getServizioByCodice(primo.servizioCodice)
        : undefined;
      let sezioni: SezioneProgetto[];
      if (report) {
        // il promemoria unico del mese (09/10/2026)
        sezioni = sezioniReport();
      } else if (servizio) {
        sezioni = sezioniDalModello(servizio, preventivoId, primo.rigaId);
      } else {
        // servizio sparito dal catalogo: la stessa struttura del primo giro
        sezioni = (primo.sezioni ?? []).map((sez) => ({
          id: crypto.randomUUID(),
          nome: sez.nome,
          bloccante: sez.bloccante,
          step: sez.step.map((s) => ({
            id: crypto.randomUUID(),
            testo: s.testo,
            fatto: false,
          })),
        }));
      }
      // il mese del giro nuovo: i report lo hanno da sempre; per gli altri
      // (16/10/2026) si continua dal giro prima, se i giri hanno un mese
      const prima = elenco
        .filter((l) => !!l.mese && (l.numeroGiro ?? 0) < g)
        .sort((a, b) => (b.numeroGiro ?? 0) - (a.numeroGiro ?? 0))[0];
      const mese =
        report && primo.mese
          ? aggiungiMesi(primo.mese, g - 1)
          : prima?.mese
            ? aggiungiMesi(prima.mese, g - (prima.numeroGiro ?? g))
            : undefined;
      // disdetta: oltre l'ultimo mese di lavoro non nasce niente
      if (fino !== undefined) {
        const meseGiro = mese ?? (inizioGiri ? aggiungiMesi(inizioGiri, g - 1) : undefined);
        if (meseGiro ? meseGiro > fino : fino === "") continue;
      }
      nuovi.push({
        id: crypto.randomUUID(),
        titolo: primo.titolo,
        cliente: primo.cliente,
        clienteId: primo.clienteId,
        capability: primo.capability,
        assegnatiA: primo.assegnatiA,
        assegnatiNomi: primo.assegnatiNomi,
        stato: "da_fare",
        gruppoId: primo.gruppoId,
        gruppoNome: primo.gruppoNome,
        specializzazioni: primo.specializzazioni,
        preventivoId,
        servizioCodice: primo.servizioCodice,
        quantita: primo.quantita,
        numeroPezzo: primo.numeroPezzo,
        pezziTotali: primo.pezziTotali,
        rigaId: primo.rigaId,
        oreBudget: primo.oreBudget,
        numeroGiro: g,
        mese,
        // apertura e consegna automatiche SOLO per i report: i giri dei
        // servizi hanno il mese ma la data la decide chi lavora (16/10/2026:
        // il giro in più di Elena Kolt era finito nascosto fino a gennaio)
        scadenza: report && mese ? scadenzaReport(mese) : undefined,
        apreIl: report && mese ? apreIlReport(mese) : undefined,
        sezioni,
        fatto: false,
        createdAt: new Date().toISOString(),
      });
      esito.aggiunti += 1;
    }
    contatori.set(
      `${primo.servizioCodice}|${primo.numeroPezzo ?? 1}`,
      Math.max(mesiSerie, tenutoFinoA),
    );
  }

  if (esito.aggiunti === 0 && esito.tolti === 0 &&
      giri.every((l) => l.giriTotali === contatori.get(`${l.servizioCodice}|${l.numeroPezzo ?? 1}`)))
    return esito;
  const via = new Set(daTogliere);
  write(
    [...nuovi, ...read()]
      .filter((l) => !via.has(l.id))
      .map((l) => {
        if (l.preventivoId !== preventivoId || l.numeroGiro == null) return l;
        const n = contatori.get(`${l.servizioCodice}|${l.numeroPezzo ?? 1}`);
        return n && l.giriTotali !== n ? { ...l, giriTotali: n } : l;
      }),
  );
  // i piani dei giri tolti: erano vuoti (altrimenti il giro restava)
  if (daTogliere.length) rimuoviPianiDeiProgetti(daTogliere);
  return esito;
}

/** I canoni che NON hanno un piano da far approvare (01/10/2026, decisione
 *  dell'utente): il GOOGLE BUSINESS PROFILE usa i post già approvati dal
 *  cliente nel piano del mese, e il COMMUNITY MANAGER non ne ha bisogno —
 *  il giro si chiude spuntando gli step. Lo stesso vale per la COMMUNITY
 *  TELEGRAM (01/10/2026): a catalogo una delle due voci si chiama solo
 *  «SWTELS1», per questo si guarda anche la descrizione. */
export function progettoSenzaPiano(l: Lavoro): boolean {
  // la SEO base compresa nei siti a canone (03/10/2026): giri senza piano
  if (l.servizioCodice === CODICE_SEO_BASE) return true;
  // e le voci dei report del mese (03/10/2026)
  if (eProgettoReport(l)) return true;
  const s = l.servizioCodice ? getServizioByCodice(l.servizioCodice) : undefined;
  return (
    /googles+businesss+profile|communitys+manager|communitys+telegram/i.test(
      s?.nome ?? l.titolo,
    ) || /communitys+telegram/i.test(s?.descrizione ?? "")
  );
}

/** Il progetto ha (o deve avere) un PED: i giri dei canoni e le campagne,
 *  tranne quelli senza piano. La stessa regola di «Apri il piano». */
export function progettoConPiano(l: Lavoro): boolean {
  const s = l.servizioCodice ? getServizioByCodice(l.servizioCodice) : undefined;
  const campagna = !!s && eCampagna(s);
  return (l.giriTotali != null || l.numeroGiro != null || campagna) && !progettoSenzaPiano(l);
}

/**
 * LE DATE DELLE VOCI SUI PROGETTI (06/11/2026). Una voce del preventivo che
 * ha (o cambia) la sua scadenza sposta i suoi progetti una tantum ancora
 * aperti — solo se è una data nuova rispetto a quella già presa: una data
 * cambiata a mano in sveglia resta finché la voce non cambia di nuovo.
 */
export function allineaDateDelleVoci(
  preventivoId: string,
  righe: { id?: string; scadenza?: string }[],
): number {
  let spostati = 0;
  const nuovi = read().map((l) => {
    if (l.preventivoId !== preventivoId || !l.rigaId || l.numeroGiro != null) return l;
    if (progettoChiuso(l)) return l;
    const data = righe.find((r) => r.id === l.rigaId)?.scadenza;
    if (!data || data === l.dataDaVoce) return l;
    spostati += 1;
    return { ...l, scadenza: data, mese: chiaveMese(new Date(data)), dataDaVoce: data };
  });
  if (spostati) write(nuovi);
  return spostati;
}

/** Cosa cambia in un progetto aggiornando i suoi step dal prodotto. */
export type CambioStep = {
  lavoroId: string;
  titolo: string;
  /** «giro 3 · novembre 2026», se è un giro */
  giro?: string;
  aggiunti: string[];
  tolti: string[];
  /** step che il prodotto non ha più, ma che restano perché già lavorati */
  tenuti: string[];
  /** il prodotto e, per ogni aggiunto, la sua chiave (sezione::step): serve
   *  a scegliere nell'anteprima quali aggiungere (10/11/2026) */
  servizioCodice?: string;
  chiaviAggiunti?: string[];
  /** quanti degli aggiunti nascono «non previsti» (tolti per questo cliente) */
  nonPrevisti?: number;
  /** step di prima che prendono il nome nuovo («vecchio → nuovo»), con la
   *  loro spunta, il tempo e le note (10/11/2026) */
  rinominati?: string[];
  /** step uguali passati a un'altra sezione del prodotto, con la spunta */
  spostati?: number;
};

/**
 * GLI STEP NUOVI DEI PRODOTTI NEI PROGETTI GIÀ NATI (05/11/2026, richiesta
 * dell'utente: si correggono gli step di un prodotto e, solo per alcuni
 * clienti, la sveglia li deve vedere). Per ogni progetto aperto del
 * preventivo gli step si rifanno come quelli del prodotto adesso:
 *  · uno step che c'è già (stesso testo, nella stessa sezione) resta lui,
 *    con spunta, tempi, data e note;
 *  · gli step nuovi del prodotto si aggiungono al loro posto, da fare (nei
 *    mesi dove l'avvio è già stato saltato, saltati anche loro);
 *  · uno step che il prodotto non ha più se ne va SOLO se nessuno l'ha
 *    toccato; uno lavorato resta (e si conta fra i «tenuti»);
 *  · gli step nati da un piano o da un «Duplica» non si toccano mai.
 * I progetti chiusi, i report e i lavori di rinnovo restano come sono.
 * Con `prova` non scrive niente: dice solo cosa farebbe.
 */
export function aggiornaStepDaiProdotti(
  preventivoId: string,
  prova = false,
  /** I NOMI CAMBIATI (10/11/2026): testo nuovo → testi di prima che sono lo
   *  stesso step. Uno step di prima con quel nome prende il nome nuovo e
   *  tiene spunta, tempo e note (niente doppioni «fatto» + «da fare»). */
  rinomine: Record<string, string[]> = {},
): CambioStep[] {
  const norm = normaStep;
  const conTempi = stepConTempi();
  const toccato = (s: StepProgetto) =>
    (s.fatto && !s.saltato) ||
    !!s.quando ||
    (s.minuti ?? 0) > 0 ||
    (s.note?.length ?? 0) > 0 ||
    conTempi.has(s.id);
  // gli step che non vengono dal prodotto: nati da un piano o da un Duplica
  const estraneo = (s: StepProgetto) => !!s.rigaPianoId || !!s.duplicatoDa;
  const cambi: CambioStep[] = [];
  const nuovi = new Map<string, Lavoro>();

  for (const l of read()) {
    if (l.preventivoId !== preventivoId || !l.servizioCodice) continue;
    if (eProgettoReport(l) || l.rinnovoDel || progettoChiuso(l)) continue;
    const servizio = getServizioByCodice(l.servizioCodice);
    if (!servizio) continue;
    const modello = sezioniDi(servizio);
    if (modello.reduce((n, s) => n + s.step.length, 0) === 0) continue;
    const avvioSaltato = l.numeroGiro != null && l.numeroGiro > 1 && haAvvioSaltato(l);
    const esclusi = stepEsclusiDi(preventivoId, l.servizioCodice, l.rigaId);
    const adesso = new Date().toISOString();
    const cambio: CambioStep = {
      lavoroId: l.id,
      titolo: l.titolo,
      giro:
        l.numeroGiro != null
          ? `giro ${l.numeroGiro}${l.mese ? ` · ${etichettaMese(l.mese)}` : ""}`
          : undefined,
      aggiunti: [],
      tolti: [],
      tenuti: [],
      servizioCodice: l.servizioCodice,
      chiaviAggiunti: [],
      nonPrevisti: 0,
      rinominati: [],
      spostati: 0,
    };
    const vecchie = [...(l.sezioni ?? [])];
    // ogni sezione del prodotto con la sua sezione di prima (per nome)
    const usate = new Set<string>();
    const coppie = modello.map((m) => {
      const v = vecchie.find((x) => !usate.has(x.id) && norm(x.nome) === norm(m.nome));
      if (v) usate.add(v.id);
      return { m, v };
    });
    // L'ABBINAMENTO, IN TRE GIRI (10/11/2026), su tutto il progetto: ogni
    // step di prima va a un solo passo del prodotto.
    //  1. lo stesso step nella stessa sezione;
    //  2. lo stesso step in un'altra sezione (si sposta, con la spunta);
    //  3. lo step col nome di prima (prende il nome nuovo).
    const tuttiVecchi = vecchie.flatMap((x) => x.step).filter((x) => !estraneo(x));
    const presi = new Set<string>();
    const scelto = new Map<string, { s: StepProgetto; come: 1 | 2 | 3 }>();
    const chiave = (i: number, j: number) => `${i}|${j}`;
    const libero = (x: StepProgetto) => !presi.has(x.id);
    coppie.forEach(({ m, v }, i) =>
      m.step.forEach((testo, j) => {
        const c = (v?.step ?? []).find(
          (x) => !estraneo(x) && libero(x) && norm(x.testo) === norm(testo),
        );
        if (c) {
          presi.add(c.id);
          scelto.set(chiave(i, j), { s: c, come: 1 });
        }
      }),
    );
    coppie.forEach(({ m }, i) =>
      m.step.forEach((testo, j) => {
        if (scelto.has(chiave(i, j))) return;
        const c = tuttiVecchi.find((x) => libero(x) && norm(x.testo) === norm(testo));
        if (c) {
          presi.add(c.id);
          scelto.set(chiave(i, j), { s: c, come: 2 });
        }
      }),
    );
    coppie.forEach(({ m }, i) =>
      m.step.forEach((testo, j) => {
        if (scelto.has(chiave(i, j))) return;
        const vecchiNomi = new Set((rinomine[norm(testo)] ?? []).map(norm));
        if (!vecchiNomi.size) return;
        const c = tuttiVecchi.find((x) => libero(x) && vecchiNomi.has(norm(x.testo)));
        if (c) {
          presi.add(c.id);
          scelto.set(chiave(i, j), { s: c, come: 3 });
        }
      }),
    );

    const sezioni: SezioneProgetto[] = coppie.map(({ m, v }, i) => {
      const prima = v?.step ?? [];
      // LA CHECK-LIST DI AVVIO GIÀ FATTA (10/11/2026): in un progetto in
      // corso gli step nuovi di avvio non la riaprono (non richiudono il
      // resto): risultano fatti all'avvio, come nei mesi dopo il primo
      const avvioGiaFatto = !!m.bloccante && prima.length > 0 && prima.every((x) => x.fatto);
      // gli step del prodotto, nell'ordine del prodotto
      const daModello: StepProgetto[] = m.step.map((testo, j) => {
        const c = scelto.get(chiave(i, j));
        if (c?.come === 1) return c.s;
        if (c?.come === 2) {
          cambio.spostati! += 1;
          return c.s;
        }
        if (c?.come === 3) {
          cambio.rinominati!.push(`${c.s.testo} → ${testo}`);
          return { ...c.s, testo };
        }
        cambio.aggiunti.push(testo);
        cambio.chiaviAggiunti!.push(chiaveStep(m.nome, testo));
        // tolto per questo cliente: nasce «non previsto» (10/11/2026)
        if (esclusi.has(chiaveStep(m.nome, testo))) {
          cambio.nonPrevisti! += 1;
          return stepDalModello(m.nome, testo, esclusi);
        }
        return m.bloccante && (avvioSaltato || avvioGiaFatto)
          ? { id: crypto.randomUUID(), testo, fatto: true, saltato: true, fattoAt: adesso, minuti: 0 }
          : { id: crypto.randomUUID(), testo, fatto: false };
      });
      // quelli di prima che il prodotto non ha: restano gli estranei e i
      // lavorati, al posto dove stavano (dopo lo step che li precedeva)
      const step = [...daModello];
      let dopo = -1;
      for (const s of prima) {
        const qui = step.findIndex((x) => x.id === s.id);
        if (qui >= 0) {
          dopo = qui;
          continue;
        }
        if (presi.has(s.id)) continue; // finito in un'altra sezione
        if (!estraneo(s) && !toccato(s)) {
          cambio.tolti.push(s.testo);
          continue;
        }
        if (!estraneo(s)) cambio.tenuti.push(s.testo);
        step.splice(dopo + 1, 0, s);
        dopo += 1;
      }
      return { id: v?.id ?? crypto.randomUUID(), nome: m.nome, bloccante: m.bloccante, step };
    });
    // le sezioni che il prodotto non ha più: via se non c'è niente da tenere
    // (gli step passati a un'altra sezione o rinominati sono già al loro posto)
    for (const v of vecchie) {
      if (usate.has(v.id)) continue;
      const rimasti = v.step.filter((s) => !presi.has(s.id));
      const resta = rimasti.filter((s) => estraneo(s) || toccato(s));
      for (const s of rimasti) {
        if (resta.includes(s)) {
          if (!estraneo(s)) cambio.tenuti.push(s.testo);
        } else cambio.tolti.push(s.testo);
      }
      if (resta.length) sezioni.push({ ...v, step: resta });
    }
    if (
      !cambio.aggiunti.length &&
      !cambio.tolti.length &&
      !cambio.rinominati!.length &&
      !cambio.spostati
    )
      continue;
    cambi.push(cambio);
    nuovi.set(l.id, { ...l, sezioni });
  }
  if (!prova && nuovi.size) write(read().map((l) => nuovi.get(l.id) ?? l));
  return cambi;
}

/**
 * LA DISDETTA CON I LAVORI CHE FINISCONO PRIMA (05/11/2026, richiesta
 * dell'utente: «se danno disdetta e non vogliono più che facciamo altro
 * almeno si riescono a togliere gli step»). Dalla sveglia vanno via i giri
 * dei mesi dopo `fino` ("2026-12"; "" = tutti) e, con `unaTantum`, anche i
 * lavori unici non ancora cominciati. Si tolgono SOLO quelli intatti: uno
 * cominciato resta (si chiude a mano) e si conta fra i «tenuti».
 * Il mese di un giro è il suo, o quello che gli tocca contando da
 * `inizioGiri`. Con `prova` non scrive niente: dice solo cosa farebbe.
 */
export function tagliaLavoriDopo(params: {
  preventivoId: string;
  fino: string;
  unaTantum: boolean;
  inizioGiri?: string;
  prova?: boolean;
}): { tolti: number; tenuti: number } {
  const { preventivoId, fino, unaTantum, inizioGiri, prova } = params;
  const via: string[] = [];
  let tenuti = 0;
  for (const l of read()) {
    if (l.preventivoId !== preventivoId || progettoChiuso(l)) continue;
    let oltre: boolean;
    if (l.numeroGiro != null) {
      const mese =
        l.mese ?? (inizioGiri ? aggiungiMesi(inizioGiri, l.numeroGiro - 1) : undefined);
      oltre = mese ? mese > fino : fino === "";
    } else oltre = unaTantum;
    if (!oltre) continue;
    if (progettoIntatto(l)) via.push(l.id);
    else tenuti += 1;
  }
  if (!prova && via.length) {
    const tolti = new Set(via);
    write(read().filter((l) => !tolti.has(l.id)));
    rimuoviPianiDeiProgetti(via);
  }
  return { tolti: via.length, tenuti };
}

/**
 * I MESI PASSATI DEI CONTRATTI CARICATI DOPO (08/10/2026, richiesta
 * dell'utente). I contratti accettati prima che ci fosse il CRM sono
 * entrati a settembre: i loro giri di settembre sono stati fatti fuori dal
 * CRM, e nella sveglia devono restare solo i mesi da fare.
 *
 * Per ogni serie di giri (un canone di un contratto) ogni giro va al SUO
 * mese, uno per mese da `inizioGiri` per `mesi` mesi:
 *  · prima i giri che un mese ce l'hanno già — scelto dall'operativo, o
 *    quello del loro piano — e quelli già iniziati (vanno al mese di oggi:
 *    è il lavoro che si sta facendo adesso);
 *  · gli altri riempiono i mesi rimasti, in ordine di numero;
 *  · i numeri si rifanno sul mese (settembre = 1 di N, ottobre = 2 di N…);
 *  · quelli prima di `primoMeseAperto` si chiudono: gli step ancora aperti
 *    risultano fatti e SALTATI, a zero minuti (come le voci di avvio fatte
 *    il primo mese: non contano nei report delle ore);
 *  · quelli che avanzano si tolgono se intatti, altrimenti restano.
 * I «Report mensile» hanno già il loro mese: se partono prima del
 * contratto si spostano avanti, e quelli dei mesi passati si chiudono.
 * Una serie che non torna (un mese fuori dal contratto, due giri sullo
 * stesso mese) non si tocca: si segnala.
 *
 * Con `applica` falso non scrive niente: dice solo cosa farebbe.
 */
export type ContrattoPerMesi = {
  preventivoId: string;
  cliente: string;
  /** il mese da cui partono i giri nel CRM ("2026-09") */
  inizioGiri: string;
  /** quanti giri (mesi) vanno nel CRM */
  mesi: number;
  /** i giri in più decisi a parte, per servizio (16/10/2026); negativi
   *  per i canoni che partono dopo (04/12/2026) */
  extra?: Record<string, number>;
  /** i canoni che partono dopo: codice → mese del primo giro */
  partenze?: Record<string, string>;
};
export type EsitoMesiPassati = {
  preventivoId: string;
  cliente: string;
  servizio: string;
  chiusi: number;
  rinumerati: number;
  tolti: number;
  tenuti: number;
  spostati: number;
  /** perché la serie non è stata toccata */
  daGuardare?: string;
};
export function sistemaMesiPassati(
  contratti: ContrattoPerMesi[],
  primoMeseAperto: string,
  applica: boolean,
): EsitoMesiPassati[] {
  const esiti: EsitoMesiPassati[] = [];
  const meseOggi = chiaveMese(new Date());
  const patch = new Map<string, Partial<Lavoro>>();
  const via: string[] = [];
  const tutti = read();
  /** già chiuso: tutto spuntato, o segnato completato (anche senza step) */
  const chiuso = (l: Lavoro) => progettoConcluso(l) || l.stato === "completato";

  /** gli step ancora aperti diventano fatti e saltati, a zero minuti */
  const chiudi = (l: Lavoro, mese: string): Partial<Lavoro> => {
    const quando = fineDelMese(mese).toISOString();
    const sezioni = (l.sezioni ?? []).map((s) => ({
      ...s,
      step: s.step.map((st) =>
        st.fatto
          ? st
          : { ...st, fatto: true, saltato: true, fattoAt: quando, minuti: 0 },
      ),
    }));
    return {
      sezioni,
      stato: "completato",
      fatto: true,
      completatoAt: l.completatoAt ?? quando,
      mese: l.mese ?? mese,
    };
  };

  for (const c of contratti) {
    const giri = tutti.filter(
      (l) => l.preventivoId === c.preventivoId && l.numeroGiro != null,
    );
    const serie = new Map<string, Lavoro[]>();
    for (const l of giri) {
      const k = `${l.servizioCodice}|${l.numeroPezzo ?? 1}`;
      serie.set(k, [...(serie.get(k) ?? []), l]);
    }
    for (const elenco of serie.values()) {
      elenco.sort((a, b) => (a.numeroGiro ?? 0) - (b.numeroGiro ?? 0));
      // i mesi della serie: quelli del contratto, più i giri in più
      // un canone che parte dopo (04/12/2026) ha i suoi mesi dal suo inizio
      const partenza = c.partenze?.[elenco[0].servizioCodice ?? ""] ?? c.inizioGiri;
      const mesi = Array.from(
        { length: Math.max(0, c.mesi + (c.extra?.[elenco[0].servizioCodice ?? ""] ?? 0)) },
        (_, i) => piuMesi(partenza, i),
      );
      const e: EsitoMesiPassati = {
        preventivoId: c.preventivoId,
        cliente: c.cliente,
        servizio: elenco[0].titolo,
        chiusi: 0,
        rinumerati: 0,
        tolti: 0,
        tenuti: 0,
        spostati: 0,
      };

      // ── I REPORT: hanno già il loro mese ──
      if (eProgettoReport(elenco[0])) {
        const primo = elenco
          .map((l) => l.mese)
          .filter((m): m is string => !!m)
          .sort()[0];
        let sposta = 0;
        if (primo && primo < c.inizioGiri) {
          const [a1, m1] = primo.split("-").map(Number);
          const [a2, m2] = c.inizioGiri.split("-").map(Number);
          sposta = (a2 - a1) * 12 + (m2 - m1);
        }
        for (const l of elenco) {
          if (!l.mese) continue;
          const mese = sposta ? piuMesi(l.mese, sposta) : l.mese;
          const p: Partial<Lavoro> = {};
          if (sposta && !chiuso(l)) {
            Object.assign(p, {
              mese,
              scadenza: scadenzaReport(mese),
              apreIl: apreIlReport(mese),
            });
            e.spostati += 1;
          }
          if (mese < primoMeseAperto && !chiuso(l)) {
            Object.assign(p, chiudi({ ...l, mese }, mese));
            e.chiusi += 1;
          }
          if (Object.keys(p).length) patch.set(l.id, p);
        }
        if (e.chiusi || e.spostati) esiti.push(e);
        continue;
      }

      // ── I CANONI: ogni giro al suo mese ──
      const posto = new Map<string, Lavoro>(); // mese → giro
      const senzaMese: Lavoro[] = [];
      let problema = "";
      for (const l of elenco) {
        const piano = pianoDiLavoro(l.id);
        // lavoro VERO in corso (non basta lo stato «in corso»: resta
        // acceso anche per le sole voci di avvio saltate)
        const iniziato =
          !chiuso(l) &&
          stepDi(l).some(
            (s) => (s.fatto && !s.saltato) || s.quando || (s.minuti ?? 0) > 0,
          );
        const ancora =
          l.mese ?? piano?.mese ?? (iniziato ? meseOggi : undefined);
        if (!ancora) {
          senzaMese.push(l);
          continue;
        }
        if (!mesi.includes(ancora)) {
          // un giro GIÀ CHIUSO di un mese prima dell'ingresso nel CRM è
          // storia (Spatium: agosto 2026): la serie non si rinumera, ma
          // non è un problema da segnalare
          problema =
            chiuso(l) && ancora < c.inizioGiri
              ? "storia"
              : `il giro ${l.numeroGiro} è di ${etichettaMese(ancora)}, fuori dal contratto`;
          break;
        }
        if (posto.has(ancora)) {
          problema = `due giri su ${etichettaMese(ancora)}`;
          break;
        }
        posto.set(ancora, l);
      }
      if (problema === "storia") {
        // si chiudono solo i giri ancora aperti dei mesi passati, senza
        // spostare niente (se ce ne sono: di solito sono già chiusi)
        for (const l of elenco) {
          if (l.mese && l.mese < primoMeseAperto && !chiuso(l)) {
            patch.set(l.id, chiudi(l, l.mese));
            e.chiusi += 1;
          }
        }
        if (e.chiusi) esiti.push(e);
        continue;
      }
      if (problema) {
        esiti.push({ ...e, daGuardare: problema });
        continue;
      }
      for (const mese of mesi) {
        if (posto.has(mese)) continue;
        const l = senzaMese.shift();
        if (!l) break;
        posto.set(mese, l);
      }
      // quelli che avanzano: via se intatti, altrimenti in coda
      const avanzati: Lavoro[] = [];
      for (const l of senzaMese) {
        if (progettoIntatto(l)) {
          via.push(l.id);
          e.tolti += 1;
        } else avanzati.push(l);
      }
      const totali = mesi.length + avanzati.length;
      mesi.forEach((mese, i) => {
        const l = posto.get(mese);
        if (!l) return;
        const p: Partial<Lavoro> = {};
        if (l.numeroGiro !== i + 1) {
          p.numeroGiro = i + 1;
          e.rinumerati += 1;
        }
        if (l.giriTotali !== totali) p.giriTotali = totali;
        if (mese < primoMeseAperto && !chiuso(l)) {
          Object.assign(p, chiudi(l, mese));
          e.chiusi += 1;
        }
        if (Object.keys(p).length) patch.set(l.id, p);
      });
      avanzati.forEach((l, i) => {
        e.tenuti += 1;
        patch.set(l.id, { numeroGiro: mesi.length + i + 1, giriTotali: totali });
      });
      if (e.chiusi || e.rinumerati || e.tolti || e.tenuti) esiti.push(e);
    }
  }

  if (applica && (patch.size > 0 || via.length > 0)) {
    const togli = new Set(via);
    write(
      read()
        .filter((l) => !togli.has(l.id))
        .map((l) => (patch.has(l.id) ? { ...l, ...patch.get(l.id) } : l)),
    );
    if (via.length) rimuoviPianiDeiProgetti(via);
  }
  return esiti;
}

/**
 * I SERVIZI DIVENTATI MENSILI DOPO L'ACCETTAZIONE (09/10/2026, SEO e
 * Gestione Web di Bluesynt, SEO di Mista e Foundry). Il 03/10 SEO e
 * Gestione Web sono diventati canoni, ma i contratti accettati prima
 * avevano già il loro progetto UNICO, e «Allinea» lavora solo sui giri.
 * Questi sono i progetti singoli, MAI TOCCATI, di un servizio che oggi si
 * ripete ogni mese, senza una serie dello stesso servizio accanto.
 */
export function singoliDaRendereMensili(preventivoId: string): Lavoro[] {
  const tutti = read().filter((l) => l.preventivoId === preventivoId);
  return tutti.filter((l) => {
    if (l.numeroGiro != null || eProgettoReport(l) || !l.servizioCodice) return false;
    const s = getServizioByCodice(l.servizioCodice);
    if (!s || !ricorrenteMensileDi(s) || eCampagna(s)) return false;
    if (!progettoIntatto(l)) return false;
    return !tutti.some(
      (x) =>
        x.servizioCodice === l.servizioCodice &&
        (x.numeroPezzo ?? 1) === (l.numeroPezzo ?? 1) &&
        x.numeroGiro != null,
    );
  });
}

/** Il progetto singolo diventa il giro 1 della sua serie: gli altri mesi
 *  li fa nascere subito dopo «allineaDurata». Torna quanti ne ha cambiati. */
export function rendiMensiliISingoli(preventivoId: string): number {
  const singoli = singoliDaRendereMensili(preventivoId);
  if (singoli.length === 0) return 0;
  const ids = new Set(singoli.map((l) => l.id));
  write(
    read().map((l) =>
      ids.has(l.id) ? { ...l, numeroGiro: 1, giriTotali: 1 } : l,
    ),
  );
  return ids.size;
}

/**
 * LE VOCI REPORT DI OGGI DIVENTANO IL PROMEMORIA UNICO (09/10/2026). Si
 * toccano solo quelle ancora aperte e mai iniziate (nessun punto spuntato
 * a mano): una voce già lavorata resta com'è. Con `applica` falso conta e
 * basta.
 */
export function unificaVociReport(applica: boolean): number {
  const tutti = read();
  const da = tutti.filter((l) => {
    if (!eProgettoReport(l) || l.stato === "completato" || l.fatto) return false;
    const step = stepDi(l);
    if (step.some((s) => s.fatto && !s.saltato)) return false;
    return !(step.length === 1 && step[0].testo === STEP_REPORT);
  });
  if (applica && da.length) {
    const ids = new Set(da.map((l) => l.id));
    write(
      tutti.map((l) =>
        ids.has(l.id) ? { ...l, sezioni: sezioniReport(), stato: "da_fare" } : l,
      ),
    );
  }
  return da.length;
}

/** Un giro chiuso rimasto VUOTO: completato, senza step e senza un piano
 *  con contenuti. È solo un guscio: toglierlo non perde niente. */
export function giroVuotoChiuso(l: Lavoro): boolean {
  if (l.stato !== "completato" && !l.fatto) return false;
  if (stepDi(l).length > 0) return false;
  const piano = pianoDiLavoro(l.id);
  return !piano || piano.righe.length === 0;
}

/**
 * RICOMPONE UNA SERIE DI GIRI (08/10/2026, Spatium e Decam Social, decise
 * dall'utente): toglie i giri indicati — SOLO se gusci vuoti, gli altri
 * restano — scrive il mese a quelli indicati, rinumera gli altri in fila
 * (1, 2, 3…) nell'ordine di prima e poi allinea ai mesi del contratto, così
 * nascono i giri che mancano in fondo.
 */
export function ricomponiSerie(params: {
  preventivoId: string;
  codice: string;
  togli: string[];
  mese?: Record<string, string>;
  mesi: number;
}): { tolti: number; aggiunti: number } {
  const serie = read()
    .filter(
      (l) =>
        l.preventivoId === params.preventivoId &&
        l.servizioCodice === params.codice &&
        l.numeroGiro != null,
    )
    .sort((a, b) => (a.numeroGiro ?? 0) - (b.numeroGiro ?? 0));
  const via = new Set(
    serie
      .filter((l) => params.togli.includes(l.id) && giroVuotoChiuso(l))
      .map((l) => l.id),
  );
  const restano = serie.filter((l) => !via.has(l.id));
  const numero = new Map(restano.map((l, i) => [l.id, i + 1]));
  write(
    read()
      .filter((l) => !via.has(l.id))
      .map((l) =>
        numero.has(l.id)
          ? {
              ...l,
              numeroGiro: numero.get(l.id),
              ...(params.mese?.[l.id] ? { mese: params.mese[l.id] } : {}),
            }
          : l,
      ),
  );
  if (via.size) rimuoviPianiDeiProgetti([...via]);
  const e = allineaDurata(params.preventivoId, params.mesi);
  return { tolti: via.size, aggiunti: e.aggiunti };
}

/**
 * IL PREVENTIVO PASSATO A UN'ALTRA AZIENDA DOPO L'ACCETTAZIONE (09/10/2026,
 * caso Unione Sportiva Novese: accettato quando il cliente era ancora
 * Creattiva, i suoi 24 progetti restavano sotto Creattiva). I progetti e i
 * loro piani seguono l'azienda del preventivo. Cambia SOLO a chi sono
 * intestati, nient'altro. Torna quanti progetti ha spostato.
 */
export function allineaClienteDelPreventivo(
  preventivoId: string,
  clienteId: string | undefined,
  nome: string,
): number {
  if (!clienteId && !nome.trim()) return 0;
  const tutti = read();
  const spostare = tutti.filter(
    (l) =>
      l.preventivoId === preventivoId &&
      ((!!clienteId && l.clienteId !== clienteId) ||
        (!!nome.trim() && l.cliente !== nome)),
  );
  if (spostare.length === 0) return 0;
  const ids = new Set(spostare.map((l) => l.id));
  write(
    tutti.map((l) =>
      ids.has(l.id)
        ? {
            ...l,
            ...(clienteId ? { clienteId } : {}),
            ...(nome.trim() ? { cliente: nome } : {}),
          }
        : l,
    ),
  );
  spostaClienteNeiPiani([...ids], clienteId, nome.trim() || spostare[0].cliente || "");
  return ids.size;
}

/** L'AZIENDA RINOMINATA (07/10/2026): i suoi progetti prendono il nome
 *  nuovo. Prima restava quello del giorno dell'accettazione, e la sveglia
 *  (che raggruppa per nome) mostrava la stessa azienda due volte. Cambia
 *  SOLO il nome, nient'altro. */
export function rinominaClienteNeiProgetti(clienteId: string, nome: string) {
  if (!nome.trim()) return;
  const tutti = read();
  const suoi = tutti.filter((l) => l.clienteId === clienteId);
  if (suoi.some((l) => l.cliente !== nome))
    write(
      tutti.map((l) =>
        l.clienteId === clienteId && l.cliente !== nome ? { ...l, cliente: nome } : l,
      ),
    );
  // i piani si legano al progetto, non all'azienda: passano da qui
  rinominaClienteNeiPiani(suoi.map((l) => l.id), nome);
}

/** IL LAVORO GIÀ PARTITO sui progetti di un preventivo (20/10/2026): step
 *  fatti, step messi in calendario, tempi registrati (anche senza spunta).
 *  Serve a non far tornare indietro un preventivo accettato su cui si sta
 *  già lavorando (caso Elena Kolt, rimesso «Pronto» con 7 step fatti). */
export function lavoroGiaPartito(
  preventivoId: string,
  conTempo: (stepId: string) => boolean,
): { progetti: number; fatti: number; inCalendario: number; conTempo: number } {
  const suoi = read().filter((l) => l.preventivoId === preventivoId);
  let fatti = 0;
  let inCalendario = 0;
  let tempi = 0;
  for (const l of suoi)
    for (const sez of l.sezioni ?? [])
      for (const s of sez.step) {
        if (s.fatto && !s.saltato) fatti++;
        else if (s.quando) inCalendario++;
        if (!s.fatto && conTempo(s.id)) tempi++;
      }
  return { progetti: suoi.length, fatti, inCalendario, conTempo: tempi };
}

/** IL LAVORO GIÀ FATTO SU UNA VOCE del preventivo (24/10/2026, storico
 *  delle revisioni): step spuntati e i loro minuti, su tutti i progetti
 *  nati da quella voce (la SEO base compresa, che porta la stessa voce). */
export function lavoroSullaVoce(
  preventivoId: string,
  voce: { id: string; codice: string },
): { step: number; minuti: number } {
  let step = 0;
  let minuti = 0;
  for (const l of read()) {
    if (l.preventivoId !== preventivoId) continue;
    const suo = l.rigaId ? l.rigaId === voce.id : l.servizioCodice === voce.codice;
    if (!suo) continue;
    for (const s of stepDi(l))
      if (s.fatto && !s.saltato) {
        step++;
        minuti += s.minuti ?? 0;
      }
  }
  return { step, minuti };
}

export function rimuoviProgettiDiPreventivo(preventivoId: string): string[] {
  const suoi = read().filter((l) => l.preventivoId === preventivoId);
  if (suoi.length > 0)
    write(read().filter((l) => l.preventivoId !== preventivoId));
  return suoi.map((l) => l.id);
}

export function useLavori(): Lavoro[] {
  return useSyncExternalStore(
    subscribe,
    () => read(),
    () => EMPTY,
  );
}

/** L'AZIENDA RINOMINATA (13/10/2026): il nome nuovo anche in i progetti.
 *  Con `prova` conta soltanto (il riquadro di conferma lo mostra prima). */
export function rinominaAziendaInProgetti(
  aziendaId: string,
  nuovo: string,
  vecchio: string,
  prova = false,
): number {
  const { next, n } = rinominaInElenco(read(), aziendaId, nuovo, vecchio, [{ id: "clienteId", nome: "cliente" }]);
  if (n > 0 && !prova) write(next);
  return n;
}

/** L'UNIONE DI DUE AZIENDE (13/10/2026): i progetti del doppione passano
 *  all'azienda che resta. Con `prova` conta soltanto. */
export function spostaAziendaInProgetti(
  daId: string,
  inId: string,
  nome: string,
  prova = false,
): number {
  const { next, n } = spostaInElenco(read(), daId, inId, nome, [{ id: "clienteId", nome: "cliente" }]);
  if (n > 0 && !prova) write(next);
  return n;
}
