// 🗂️ LA BACHECA (09/12/2026, rimodulazione «stile Jira» decisa con
// l'utente). Tre colonne — Da fare · In corso · Fatto — con dentro le tre
// cose su cui si lavora ogni giorno: i PROGETTI (con i loro step), i
// COMPITI e le COMUNICAZIONI.
//
// Qui non c'è nessun archivio nuovo: sono solo funzioni che leggono quelli
// che ci sono già e decidono in che colonna va ogni cosa. Spostare una card
// chiama le stesse funzioni che usano la sveglia, il calendario e la pagina
// Comunicazioni (vedi components/bacheca/bacheca.tsx): la bacheca è
// un'altra porta sugli stessi dati, non un posto nuovo dove tenerli.
//
// ⚠️ I PROGETTI SI PASSANO SENZA I SOSPESI (09/12/2026): chi chiama
// `cardVisibili` gli dà i lavori di `useLavoriAttivi()` (lib/sospensioni),
// non quelli di `useLavori()`. Un progetto sospeso non è da fare né in
// corso: è fermo per contratto, e la sveglia e il calendario lo tolgono
// già. Qui non si filtra di nuovo, per non avere due regole uguali.
import {
  statoDi,
  stepDi,
  progettoChiuso,
  finestraAperta,
  puoVedereProgetto,
  titoloProgetto,
  type Lavoro,
  type Priorita,
  type StatoLavoro,
} from "@/lib/lavori-store";
import type { Compito } from "@/lib/compiti-store";
import {
  destinatariTicket,
  puoVedereComunicazione,
  type Ticket,
} from "@/lib/tickets-store";
import { membriTotali, type Gruppo } from "@/lib/gruppi-store";
import { semaforo, type Semaforo } from "@/lib/scadenza-progetto";
import type { Capability } from "@/lib/roles";

export type ColonnaBacheca = "da_fare" | "in_corso" | "fatto";
export const COLONNE: ColonnaBacheca[] = ["da_fare", "in_corso", "fatto"];
export const COLONNA_LABELS: Record<ColonnaBacheca, string> = {
  da_fare: "Da fare",
  in_corso: "In corso",
  fatto: "Fatto",
};

export type TipoCard = "progetto" | "compito" | "comunicazione";
export const TIPO_CARD_LABELS: Record<TipoCard, string> = {
  progetto: "Progetto",
  compito: "Compito",
  comunicazione: "Comunicazione",
};

export type CardBacheca = {
  /** «tipo:id», unica su tutta la bacheca (serve al trascinamento) */
  chiave: string;
  tipo: TipoCard;
  id: string;
  titolo: string;
  colonna: ColonnaBacheca;
  /** il progetto è In corso ma fermo: per colpa nostra o del cliente */
  segnale?: "bloccato" | "attesa_cliente";
  /** il progetto ha già del lavoro spuntato: non può tornare «Da fare» */
  iniziato?: boolean;
  /** tutti gli step sono spuntati: è «Fatto» per conto suo */
  tuttoSpuntato?: boolean;
  scadenza?: string;
  priorita?: Priorita;
  clienteId?: string;
  clienteNome?: string;
  personeIds: string[];
  personeNomi: string[];
  /** solo progetti: step fatti sul totale e il prossimo da fare */
  avanzamento?: { fatti: number; totali: number };
  prossimoStep?: string;
  semaforo?: Semaforo | null;
  /** quando è finita in «Fatto» (per nascondere quelle vecchie) */
  chiusoAt?: string;
  /** solo compiti: la conclusione chiede la check-list */
  conChecklist?: boolean;
  /** solo progetti: lo stato salvato (serve al menu «⋯» della card) */
  stato?: StatoLavoro;
  /** solo progetti: chi ha un timer acceso su uno step adesso. Per ora
   *  resta vuoto: lo riempie lo «step in corso» (task F2 del piano). */
  stepInCorso?: { personaId: string; iniziale: string }[];
};

export type FiltriBacheca = {
  /** "" = tutti; altrimenti l'id della persona (anche se stessi) */
  persona: string;
  /** id dell'azienda, oppure "" per tutte */
  cliente: string;
  tipi: TipoCard[];
  priorita: Priorita | "";
  testo: string;
  /** anche le card finite da più di GIORNI_FATTO giorni */
  tuttiIFatti: boolean;
};

export const FILTRI_VUOTI: FiltriBacheca = {
  persona: "",
  cliente: "",
  tipi: ["progetto", "compito", "comunicazione"],
  priorita: "",
  testo: "",
  tuttiIFatti: false,
};

/** La colonna Fatto mostra di partenza solo le ultime due settimane. */
export const GIORNI_FATTO = 14;
/** I compiti aperti oltre questo orizzonte non si mostrano: le serie
 *  «senza fine» hanno copie fino a due anni avanti, e riempirebbero la
 *  colonna Da fare di cose che non c'entrano con oggi. */
export const GIORNI_ORIZZONTE_COMPITI = 30;

type Io = {
  id: string;
  ruolo?: string;
  accessoTotale?: boolean;
  capabilities?: Capability[];
} | null;

const GIORNO = 86_400_000;

function ultimaData(date: (string | undefined)[]): string | undefined {
  return date.filter(Boolean).sort().pop();
}

// ── PROGETTI ────────────────────────────────────────────────────────────

/**
 * In che colonna va un progetto.
 *  · Fatto: chiuso (tutto spuntato, o segnato «Completato»);
 *  · In corso: stato in corso / bloccato / in attesa del cliente, OPPURE
 *    ancora «da fare» ma con almeno uno step già spuntato — la maggior
 *    parte dei progetti non ha mai avuto lo stato cambiato a mano (finora
 *    si poteva solo dal calendario), e uno avviato non è più «da fare»;
 *  · Da fare: tutto il resto.
 */
export function colonnaProgetto(l: Lavoro): {
  colonna: ColonnaBacheca;
  iniziato: boolean;
} {
  const step = stepDi(l);
  // gli step «saltati» sono la check-list di avvio già fatta il primo mese:
  // risultano spuntati ma non sono lavoro di questo giro
  const iniziato = step.some((s) => s.fatto && !s.saltato);
  if (progettoChiuso(l)) return { colonna: "fatto", iniziato };
  const stato = statoDi(l);
  if (stato === "in_corso" || stato === "bloccato" || stato === "attesa_cliente")
    return { colonna: "in_corso", iniziato };
  return { colonna: iniziato ? "in_corso" : "da_fare", iniziato };
}

function cardProgetto(l: Lavoro): CardBacheca {
  const step = stepDi(l);
  const fatti = step.filter((s) => s.fatto).length;
  const { colonna, iniziato } = colonnaProgetto(l);
  const stato = statoDi(l);
  const chiuso = colonna === "fatto";
  const pct = step.length ? (fatti / step.length) * 100 : 0;
  // chi ci lavora: chi l'ha in carico più chi ha preso gli step
  const ids = new Set(l.assegnatiA ?? []);
  const nomi = new Set(l.assegnatiNomi ?? []);
  step.forEach((s) => {
    if (s.assegnatoA) ids.add(s.assegnatoA);
    if (s.assegnatoNome) nomi.add(s.assegnatoNome);
    (s.ancheA ?? []).forEach((x) => ids.add(x));
  });
  return {
    chiave: `progetto:${l.id}`,
    tipo: "progetto",
    id: l.id,
    // il cliente ha già la sua riga sulla card: qui solo il lavoro
    titolo: l.cliente ? titoloProgetto({ ...l, cliente: undefined }) : titoloProgetto(l),
    colonna,
    segnale:
      !chiuso && (stato === "bloccato" || stato === "attesa_cliente")
        ? stato
        : undefined,
    iniziato,
    tuttoSpuntato: step.length > 0 && fatti === step.length,
    scadenza: l.scadenza,
    priorita: l.priorita,
    clienteId: l.clienteId,
    clienteNome: l.cliente,
    personeIds: [...ids],
    personeNomi: [...nomi],
    avanzamento: { fatti, totali: step.length },
    prossimoStep: step.find((s) => !s.fatto)?.testo,
    semaforo: semaforo({
      pct,
      inizio: l.createdAt,
      scadenza: l.scadenza,
      chiuso,
    }),
    chiusoAt: chiuso
      ? (l.completatoAt ?? ultimaData(step.map((s) => s.fattoAt)))
      : undefined,
    stato,
    stepInCorso: [],
  };
}

// ── COMPITI ─────────────────────────────────────────────────────────────

export function colonnaCompito(c: Compito): ColonnaBacheca {
  if (c.fatto) return "fatto";
  return c.inCorsoDal ? "in_corso" : "da_fare";
}

function cardCompito(c: Compito): CardBacheca {
  const ids = [c.assegnatoA, ...(c.ancheA ?? [])].filter(Boolean) as string[];
  const nomi = [c.assegnatoNome, ...(c.ancheNomi ?? [])].filter(
    Boolean,
  ) as string[];
  return {
    chiave: `compito:${c.id}`,
    tipo: "compito",
    id: c.id,
    titolo: c.titolo,
    colonna: colonnaCompito(c),
    scadenza: c.entroData,
    clienteId: c.aziendaId,
    clienteNome: c.aziendaNome ?? c.cliente,
    personeIds: ids,
    personeNomi: nomi,
    chiusoAt: c.fatto ? (c.conclusoAt ?? c.aggiornatoAt) : undefined,
    conChecklist:
      !!c.checklistAvvio?.length ||
      !!c.checklistChiusura?.length ||
      !!c.checklist?.length,
  };
}

// ── COMUNICAZIONI ───────────────────────────────────────────────────────

export const COLONNA_DA_TICKET: Record<Ticket["stato"], ColonnaBacheca> = {
  aperto: "da_fare",
  in_lavorazione: "in_corso",
  chiuso: "fatto",
};
export const TICKET_DA_COLONNA: Record<ColonnaBacheca, Ticket["stato"]> = {
  da_fare: "aperto",
  in_corso: "in_lavorazione",
  fatto: "chiuso",
};

function cardTicket(t: Ticket, gruppi: Gruppo[]): CardBacheca {
  const ids = destinatariTicket(t, gruppi);
  return {
    chiave: `comunicazione:${t.id}`,
    tipo: "comunicazione",
    id: t.id,
    titolo: t.titolo,
    colonna: COLONNA_DA_TICKET[t.stato] ?? "da_fare",
    scadenza: t.quando,
    priorita: t.priorita,
    clienteId: t.aziendaId,
    clienteNome: t.aziendaNome,
    personeIds: t.creatoDaId ? [...ids, t.creatoDaId] : ids,
    personeNomi: t.assegnatoNome ? [t.assegnatoNome] : [],
    chiusoAt: t.chiusoAt,
  };
}

// ── TUTTO INSIEME ───────────────────────────────────────────────────────

/**
 * Le card che questa persona può vedere, prima dei filtri.
 * Le regole di visibilità sono quelle che valgono già altrove:
 *  · progetti: come la sveglia e la Dashboard (`puoVedereProgetto`, la
 *    finestra del giro aperta, e l'Amministrazione vede tutto);
 *  · compiti: i propri, o tutti per Amministrazione e Proprietà (come la
 *    «giornata» della Dashboard);
 *  · comunicazioni: come la pagina Comunicazioni (quelle di Vendite solo
 *    a chi le può vedere).
 */
export function cardVisibili(params: {
  lavori: Lavoro[];
  compiti: Compito[];
  tickets: Ticket[];
  gruppi: Gruppo[];
  io: Io;
  vedeTutto: boolean;
  adesso?: Date;
  /** chi c'è in un gruppo (sottogruppi compresi). Facoltativo: senza, lo
   *  si calcola da `gruppi`, ma UNA volta per gruppo e non per progetto. */
  membriDi?: (gruppoId: string) => string[];
}): CardBacheca[] {
  const { lavori, compiti, tickets, gruppi, io, vedeTutto } = params;
  const adesso = params.adesso ?? new Date();
  const orizzonte = adesso.getTime() + GIORNI_ORIZZONTE_COMPITI * GIORNO;
  const card: CardBacheca[] = [];
  // I MEMBRI DEI GRUPPI UNA VOLTA SOLA (09/12/2026): con ~550 progetti
  // aperti `membriTotali` (che scende nei sottogruppi) veniva rifatto per
  // ogni progetto, quasi sempre sugli stessi quattro o cinque gruppi.
  const membriDi = params.membriDi ?? memoMembri(gruppi);

  lavori.forEach((l) => {
    if ((l.sezioni?.length ?? 0) === 0) return;
    if (!vedeTutto && !puoVedereProgetto(l, io, membriDi)) return;
    // i giri dei mesi lontani restano fuori finché non si apre la loro
    // finestra, come nella sveglia (quelli già chiusi si vedono comunque)
    if (!progettoChiuso(l) && !finestraAperta(l, adesso)) return;
    card.push(cardProgetto(l));
  });

  compiti.forEach((c) => {
    const mio =
      !!io &&
      (c.assegnatoA === io.id ||
        (c.ancheA ?? []).includes(io.id) ||
        (!c.assegnatoA && c.creatoDaId === io.id));
    if (!mio && !vedeTutto) return;
    if (!c.fatto && !c.inCorsoDal && new Date(c.entroData).getTime() > orizzonte)
      return;
    card.push(cardCompito(c));
  });

  tickets.forEach((t) => {
    if (!puoVedereComunicazione(t, io, gruppi)) return;
    card.push(cardTicket(t, gruppi));
  });

  return card;
}

/** `membriTotali` con il risultato tenuto da parte per ogni gruppo. */
export function memoMembri(gruppi: Gruppo[]): (gruppoId: string) => string[] {
  const visti = new Map<string, string[]>();
  return (gruppoId) => {
    let m = visti.get(gruppoId);
    if (!m) {
      m = membriTotali(gruppi, gruppoId);
      visti.set(gruppoId, m);
    }
    return m;
  };
}

const PESO_PRIORITA: Record<string, number> = { alta: 0, media: 1, bassa: 2 };

/** I filtri della barra in alto, e l'ordine dentro la colonna. */
export function filtraCard(
  card: CardBacheca[],
  f: FiltriBacheca,
  adesso: Date = new Date(),
): CardBacheca[] {
  const limiteFatto = adesso.getTime() - GIORNI_FATTO * GIORNO;
  const testo = f.testo.trim().toLowerCase();
  return card
    .filter((c) => f.tipi.includes(c.tipo))
    .filter((c) => !f.persona || c.personeIds.includes(f.persona))
    .filter((c) => !f.cliente || c.clienteId === f.cliente)
    .filter((c) => !f.priorita || c.priorita === f.priorita)
    .filter(
      (c) =>
        !testo ||
        c.titolo.toLowerCase().includes(testo) ||
        (c.clienteNome ?? "").toLowerCase().includes(testo) ||
        (c.prossimoStep ?? "").toLowerCase().includes(testo),
    )
    .filter(
      (c) =>
        c.colonna !== "fatto" ||
        f.tuttiIFatti ||
        // senza data di chiusura non si sa quando: si tiene
        !c.chiusoAt ||
        new Date(c.chiusoAt).getTime() >= limiteFatto,
    )
    .sort((a, b) => {
      // nel Fatto prima le ultime finite; altrove prima le urgenti
      if (a.colonna === "fatto" && b.colonna === "fatto")
        return (b.chiusoAt ?? "").localeCompare(a.chiusoAt ?? "");
      const pa = PESO_PRIORITA[a.priorita ?? ""] ?? 1;
      const pb = PESO_PRIORITA[b.priorita ?? ""] ?? 1;
      if (pa !== pb) return pa - pb;
      // senza scadenza in fondo
      return (a.scadenza ?? "9999").localeCompare(b.scadenza ?? "9999");
    });
}

/** La chiave della corsia quando si raggruppa per cliente. */
export function corsiaDi(c: CardBacheca): { chiave: string; nome: string } {
  if (c.clienteId) return { chiave: c.clienteId, nome: c.clienteNome ?? "—" };
  if (c.clienteNome)
    return { chiave: `nome:${c.clienteNome.toLowerCase()}`, nome: c.clienteNome };
  return { chiave: "", nome: "Senza cliente" };
}
