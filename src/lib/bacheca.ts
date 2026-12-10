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
  setStatoLavoro,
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
import { setInCorsoCompito, type Compito } from "@/lib/compiti-store";
import {
  destinatariTicket,
  puoVedereComunicazione,
  updateTicket,
  type Ticket,
} from "@/lib/tickets-store";
import { membriTotali, type Gruppo } from "@/lib/gruppi-store";
import { semaforo, type Semaforo } from "@/lib/scadenza-progetto";
import { chiVedeStep, nomiStep } from "@/lib/lo-vedono";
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
  /** solo progetti: chi ha un timer acceso su uno step adesso. Qui nasce
   *  vuoto; lo riempie la Bacheca con `progettiInCorso` di
   *  lib/step-in-corso.ts (10/12/2026, task F2), in un passaggio a parte
   *  così i timer non rifanno tutte le card. */
  stepInCorso?: { personaId: string; iniziale: string; nome?: string }[];
};

export type FiltriBacheca = {
  /** «Solo i miei»: vale come `persona` = chi è entrato (vince su
   *  `persona`; lo risolve chi chiama `filtraCard`, che non sa chi sei) */
  soloMiei: boolean;
  /** "" = tutti; altrimenti l'id della persona (anche se stessi) */
  persona: string;
  /** id dell'azienda, oppure "" per tutte. Un ELENCO di id quando la
   *  bacheca sta nella scheda cliente con «Includi le società del gruppo»
   *  acceso (09/12/2026, task B4): l'indirizzo della pagina /bacheca ne
   *  scrive e ne legge sempre uno solo. */
  cliente: string | string[];
  tipi: TipoCard[];
  priorita: Priorita | "";
  testo: string;
  /** anche le card finite da più di GIORNI_FATTO giorni */
  tuttiIFatti: boolean;
  /** «Raggruppa per cliente»: una riga per cliente invece delle colonne
   *  (è un modo di guardare, non un filtro: `filtraCard` lo ignora) */
  corsie: boolean;
  /** «Per mese» (10/12/2026, task D3): la roadmap dei progetti del Report,
   *  con gli stessi progetti filtrati. Anche questo è un modo di guardare:
   *  con `mesi` acceso `corsie` non conta. */
  mesi: boolean;
  /** «Calendario» (10/12/2026, richiesta dell'utente): ogni step dei
   *  progetti nel giorno in cui è programmato, più le consegne, i compiti
   *  («entro») e le comunicazioni, a mese o a settimana (`vociCalendario`). Anche questo è un modo di
   *  guardare, non un filtro: con `mesi` acceso non conta, e vince su
   *  `corsie`. */
  calendario: boolean;
};

export const FILTRI_VUOTI: FiltriBacheca = {
  soloMiei: false,
  persona: "",
  cliente: "",
  tipi: ["progetto", "compito", "comunicazione"],
  priorita: "",
  testo: "",
  tuttiIFatti: false,
  corsie: false,
  mesi: false,
  calendario: false,
};

// ── I FILTRI NELL'INDIRIZZO ─────────────────────────────────────────────
//
// (09/12/2026, task A7) Così una vista si manda a un collega col link e
// la Dashboard apre «le mie» con /bacheca?mie=1. Si scrivono solo i filtri
// diversi da quelli di partenza: /bacheca senza niente = FILTRI_VUOTI.
//   mie=1 · persona=<id> · cliente=<id> · tipi=progetto,compito ·
//   priorita=alta · q=testo · corsie=1 · fatti=tutti · vista=mesi ·
//   vista=calendario

const TUTTI_I_TIPI: TipoCard[] = ["progetto", "compito", "comunicazione"];
const PRIORITA_VALIDE: Priorita[] = ["alta", "media", "bassa"];

/** I filtri letti dall'indirizzo (quello che non si capisce si ignora). */
export function filtriDaUrl(sp: { get(nome: string): string | null }): FiltriBacheca {
  const tipi = (sp.get("tipi") ?? "")
    .split(",")
    .filter((t): t is TipoCard => (TUTTI_I_TIPI as string[]).includes(t));
  const priorita = sp.get("priorita") ?? "";
  return {
    soloMiei: sp.get("mie") === "1",
    persona: sp.get("persona") ?? "",
    cliente: sp.get("cliente") ?? "",
    tipi: tipi.length ? TUTTI_I_TIPI.filter((t) => tipi.includes(t)) : FILTRI_VUOTI.tipi,
    priorita: (PRIORITA_VALIDE as string[]).includes(priorita)
      ? (priorita as Priorita)
      : "",
    testo: sp.get("q") ?? "",
    tuttiIFatti: sp.get("fatti") === "tutti",
    corsie: sp.get("corsie") === "1",
    mesi: sp.get("vista") === "mesi",
    calendario: sp.get("vista") === "calendario",
  };
}

/** La parte dopo il «?» per questi filtri ("" se sono quelli di partenza). */
export function urlDaFiltri(f: FiltriBacheca): string {
  const sp = new URLSearchParams();
  if (f.soloMiei) sp.set("mie", "1");
  if (f.persona && !f.soloMiei) sp.set("persona", f.persona);
  const cliente = Array.isArray(f.cliente) ? f.cliente[0] : f.cliente;
  if (cliente) sp.set("cliente", cliente);
  if (f.tipi.length && f.tipi.length < TUTTI_I_TIPI.length)
    sp.set("tipi", TUTTI_I_TIPI.filter((t) => f.tipi.includes(t)).join(","));
  if (f.priorita) sp.set("priorita", f.priorita);
  if (f.testo.trim()) sp.set("q", f.testo.trim());
  if (f.mesi) sp.set("vista", "mesi");
  else if (f.calendario) sp.set("vista", "calendario");
  else if (f.corsie) sp.set("corsie", "1");
  if (f.tuttiIFatti) sp.set("fatti", "tutti");
  return sp.toString();
}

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

export function cardProgetto(l: Lavoro): CardBacheca {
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

export function cardCompito(c: Compito): CardBacheca {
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
  /** (10/12/2026) anche i compiti oltre i GIORNI_ORIZZONTE_COMPITI: li
   *  chiede la vista Calendario, dove si sfogliano i mesi avanti e una
   *  serie lontana sta nel suo giorno senza ingombrare niente. */
  senzaOrizzonte?: boolean;
}): CardBacheca[] {
  const { lavori, compiti, tickets, gruppi, io, vedeTutto } = params;
  const adesso = params.adesso ?? new Date();
  const orizzonte = orizzonteCompiti(adesso);
  const card: CardBacheca[] = [];
  // I MEMBRI DEI GRUPPI UNA VOLTA SOLA (09/12/2026): con ~550 progetti
  // aperti `membriTotali` (che scende nei sottogruppi) veniva rifatto per
  // ogni progetto, quasi sempre sugli stessi quattro o cinque gruppi.
  const membriDi = params.membriDi ?? memoMembri(gruppi);

  lavori.forEach((l) => {
    if (!progettoInBacheca(l, adesso)) return;
    if (!vedeTutto && !puoVedereProgetto(l, io, membriDi)) return;
    card.push(cardProgetto(l));
  });

  compiti.forEach((c) => {
    const mio =
      !!io &&
      (c.assegnatoA === io.id ||
        (c.ancheA ?? []).includes(io.id) ||
        (!c.assegnatoA && c.creatoDaId === io.id));
    if (!mio && !vedeTutto) return;
    if (!params.senzaOrizzonte && !compitoInBacheca(c, orizzonte)) return;
    card.push(cardCompito(c));
  });

  tickets.forEach((t) => {
    if (!puoVedereComunicazione(t, io, gruppi)) return;
    card.push(cardTicket(t, gruppi));
  });

  return card;
}

// ── CHI ENTRA IN BACHECA (09/12/2026, task B1/B7) ─────────────────────────
// Le due regole «quali progetti e quali compiti contano adesso», tolte da
// `cardVisibili` e rese pubbliche: le usano anche la scheda cliente
// (Panoramica) e la colonna «Attività aperte» dell'elenco Aziende, così un
// numero è lo stesso dappertutto. Non guardano chi sei: quello resta in
// `cardVisibili`.

/** Il progetto sta in bacheca: ha degli step, e il suo giro è già aperto
 *  (i giri dei mesi lontani restano fuori finché non si apre la loro
 *  finestra, come nella sveglia; quelli già chiusi si vedono comunque). */
export function progettoInBacheca(l: Lavoro, adesso: Date = new Date()): boolean {
  if ((l.sezioni?.length ?? 0) === 0) return false;
  return progettoChiuso(l) || finestraAperta(l, adesso);
}

/** Fin dove arrivano i compiti ancora da fare (millisecondi). */
export function orizzonteCompiti(adesso: Date = new Date()): number {
  return adesso.getTime() + GIORNI_ORIZZONTE_COMPITI * GIORNO;
}

/** Il compito sta in bacheca: le copie lontane delle serie no, a meno che
 *  qualcuno le abbia già prese in mano o concluse. */
export function compitoInBacheca(c: Compito, orizzonte: number): boolean {
  return c.fatto || !!c.inCorsoDal || new Date(c.entroData).getTime() <= orizzonte;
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
  const clienti = Array.isArray(f.cliente)
    ? f.cliente.length
      ? new Set(f.cliente)
      : null
    : f.cliente
      ? new Set([f.cliente])
      : null;
  return card
    .filter((c) => f.tipi.includes(c.tipo))
    .filter((c) => !f.persona || c.personeIds.includes(f.persona))
    .filter((c) => !clienti || (!!c.clienteId && clienti.has(c.clienteId)))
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

// ── IL CALENDARIO (10/12/2026, richiesta dell'utente) ───────────────────

/** Il giorno di una data come «AAAA-MM-GG», sull'ora DI CASA. Una data
 *  senza ora (la consegna dei progetti) si prende così com'è; una con l'ora
 *  passa da `Date`, perché `toISOString` darebbe l'ora di Greenwich e a
 *  mezzanotte in Italia tornerebbe il giorno prima (lo stesso difetto
 *  corretto l'08/09 nel calendario). "" se la data non si capisce. */
export function giornoDi(iso: string): string {
  if (/^\d{4}-\d{2}-\d{2}$/.test(iso)) return iso;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return chiaveGiornoLocale(d);
}

/** «AAAA-MM-GG» di un giorno, sull'ora di casa. */
export function chiaveGiornoLocale(d: Date): string {
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const g = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${m}-${g}`;
}

/** Che cosa sta su un giorno del calendario. */
export type TipoVoceCalendario = "step" | "consegna" | "compito" | "comunicazione";

/** Una riga del calendario. `card` è quello che si apre col clic: per gli
 *  step e le consegne è la card del loro progetto (si apre il popup). */
export type VoceCalendario = {
  chiave: string;
  tipo: TipoVoceCalendario;
  /** «AAAA-MM-GG» sull'ora di casa */
  giorno: string;
  /** «09:30»: solo gli step, che in agenda hanno un orario */
  ora?: string;
  titolo: string;
  /** cliente e progetto (step e consegne) o cliente (il resto) */
  sottotitolo?: string;
  personeNomi: string[];
  fatta: boolean;
  inRitardo: boolean;
  card: CardBacheca;
};

/** L'ordine dentro un giorno: prima le consegne, poi gli step per orario,
 *  poi compiti e comunicazioni. */
const PESO_VOCE: Record<TipoVoceCalendario, number> = {
  consegna: 0,
  step: 1,
  compito: 2,
  comunicazione: 3,
};

/**
 * IL CALENDARIO A STEP (10/12/2026, richiesta dell'utente: «tutti i task
 * nelle relative giornate»). Dalle card già filtrate della Bacheca:
 *  · ogni PROGETTO dà uno step per ogni suo step programmato (`quando`), nel
 *    giorno e all'ora in cui è in agenda — come «Step progetti» della pagina
 *    Calendario — più la consegna, se ha una data;
 *  · compiti e comunicazioni restano una riga sola, al loro giorno.
 * Con una persona scelta (o «Solo i miei») degli step si tengono solo quelli
 * che quella persona ha in calendario (`chiVedeStep`), non tutti quelli del
 * progetto. Quello che non ha nessun giorno finisce in `senzaData`: compiti
 * e comunicazioni senza data, progetti senza consegna e senza step in agenda.
 */
export function vociCalendario(params: {
  card: CardBacheca[];
  lavori: Lavoro[];
  /** "" = tutti; altrimenti solo gli step di questa persona */
  persona: string;
  oggi?: Date;
}): { perGiorno: Map<string, VoceCalendario[]>; senzaData: CardBacheca[] } {
  const { card, persona } = params;
  const oggi = params.oggi ?? new Date();
  const chiaveOggi = chiaveGiornoLocale(oggi);
  const lavoroDi = new Map(params.lavori.map((l) => [l.id, l]));
  const perGiorno = new Map<string, VoceCalendario[]>();
  const senzaData: CardBacheca[] = [];
  const metti = (v: VoceCalendario) => {
    const l = perGiorno.get(v.giorno);
    if (l) l.push(v);
    else perGiorno.set(v.giorno, [v]);
  };

  card.forEach((c) => {
    if (c.tipo !== "progetto") {
      const giorno = c.scadenza ? giornoDi(c.scadenza) : "";
      if (!giorno) {
        senzaData.push(c);
        return;
      }
      metti({
        chiave: c.chiave,
        tipo: c.tipo,
        giorno,
        titolo: c.titolo,
        sottotitolo: c.clienteNome,
        personeNomi: c.personeNomi,
        fatta: c.colonna === "fatto",
        inRitardo: scaduta(c, oggi),
        card: c,
      });
      return;
    }

    const l = lavoroDi.get(c.id);
    let messe = 0;
    const progetto = [c.clienteNome, c.titolo].filter(Boolean).join(" · ");
    if (c.scadenza) {
      const giorno = giornoDi(c.scadenza);
      if (giorno) {
        messe++;
        metti({
          chiave: `consegna:${c.id}`,
          tipo: "consegna",
          giorno,
          titolo: `🏁 Consegna: ${c.titolo}`,
          sottotitolo: c.clienteNome,
          personeNomi: c.personeNomi,
          fatta: c.colonna === "fatto",
          inRitardo: scaduta(c, oggi),
          card: c,
        });
      }
    }
    (l?.sezioni ?? []).forEach((sez) =>
      sez.step.forEach((s) => {
        if (!s.quando || s.nonPrevisto) return;
        if (persona && !chiVedeStep(l!, s).includes(persona)) return;
        const quando = new Date(s.quando);
        if (Number.isNaN(quando.getTime())) return;
        const giorno = chiaveGiornoLocale(quando);
        messe++;
        metti({
          chiave: `step:${c.id}:${s.id}`,
          tipo: "step",
          giorno,
          ora: quando.toLocaleTimeString("it-IT", { hour: "2-digit", minute: "2-digit" }),
          titolo: s.testo,
          sottotitolo: progetto,
          personeNomi: nomiStep(l!, s),
          fatta: s.fatto,
          inRitardo: !s.fatto && giorno < chiaveOggi,
          card: c,
        });
      }),
    );
    if (messe === 0) senzaData.push(c);
  });

  perGiorno.forEach((voci) =>
    voci.sort(
      (a, b) =>
        PESO_VOCE[a.tipo] - PESO_VOCE[b.tipo] ||
        (a.ora ?? "").localeCompare(b.ora ?? ""),
    ),
  );
  return { perGiorno, senzaData };
}

/** Scaduta: la data è prima di oggi e la card non è ancora in Fatto.
 *  (La usano la card e il riquadro «Le mie attività» della Dashboard.) */
export function scaduta(c: CardBacheca, oggi: Date = new Date()): boolean {
  if (!c.scadenza || c.colonna === "fatto") return false;
  const inizio = new Date(oggi);
  inizio.setHours(0, 0, 0, 0);
  return new Date(c.scadenza).getTime() < inizio.getTime();
}

/** La chiave della corsia quando si raggruppa per cliente. */
export function corsiaDi(c: CardBacheca): { chiave: string; nome: string } {
  if (c.clienteId) return { chiave: c.clienteId, nome: c.clienteNome ?? "—" };
  if (c.clienteNome)
    return { chiave: `nome:${c.clienteNome.toLowerCase()}`, nome: c.clienteNome };
  return { chiave: "", nome: "Senza cliente" };
}

// ── SPOSTARE UNA CARD ───────────────────────────────────────────────────
//
// LE REGOLE DI SPOSTAMENTO (09/12/2026, task A6 del piano). Funzioni
// pure, senza React: le usa la Bacheca (trascinamento e menu «Sposta in…»)
// e le userà la riga della Sveglia (pillola dello stato, task F3), così le
// conferme e i rifiuti sono gli stessi dappertutto. Non scrivono niente da
// sole: restituiscono un ESITO, e solo `azione()` cambia l'archivio, con
// le stesse funzioni di sempre (`setStatoLavoro` del calendario,
// `setInCorsoCompito`, `updateTicket` della pagina Comunicazioni).

export type EsitoSpostamento =
  /** si sposta subito (anche «niente da fare», se la colonna è la stessa) */
  | { tipo: "ok"; azione: () => void }
  /** si sposta solo dopo un «Sì» */
  | { tipo: "conferma"; messaggio: string; azione: () => void }
  /** non si sposta: il messaggio dice dove si fa */
  | { tipo: "rifiuto"; messaggio: string }
  /** non si sposta da qui: si apre la pagina giusta, la scheda del cliente
   *  («sveglia») o il popup del compito («compito») */
  | {
      tipo: "apri";
      href?: string;
      evento?: "sveglia" | "compito";
      id: string;
      messaggio?: string;
    };

const NIENTE: EsitoSpostamento = { tipo: "ok", azione: () => {} };

/** Cosa succede spostando `card` nella colonna `verso`. */
export function spostamento(
  card: CardBacheca,
  verso: ColonnaBacheca,
): EsitoSpostamento {
  const da = card.colonna;
  if (da === verso) return NIENTE;

  if (card.tipo === "progetto") {
    const fatti = card.avanzamento?.fatti ?? 0;
    const totali = card.avanzamento?.totali ?? 0;
    // tutto spuntato = è «Fatto» per conto suo: si riapre dalla Sveglia
    if (da === "fatto" && card.tuttoSpuntato)
      return {
        tipo: "rifiuto",
        messaggio:
          "Il progetto ha tutti gli step spuntati: per riaprirlo togli la spunta a uno step dalla scheda del cliente, linguetta Progetti.",
      };
    if (verso === "da_fare") {
      if (card.iniziato)
        return {
          tipo: "rifiuto",
          messaggio:
            "Il progetto ha già degli step spuntati: per rimetterlo «Da fare» togli le spunte dalla scheda del cliente, linguetta Progetti.",
        };
      return { tipo: "ok", azione: () => setStatoLavoro(card.id, "da_fare") };
    }
    if (verso === "in_corso")
      return { tipo: "ok", azione: () => setStatoLavoro(card.id, "in_corso") };
    // verso Fatto
    const aperti = totali - fatti;
    if (aperti > 0)
      return {
        tipo: "conferma",
        messaggio: `Il progetto ha ancora ${aperti} ${aperti === 1 ? "step aperto" : "step aperti"} su ${totali}. Segnarlo comunque «Completato»?`,
        azione: () => setStatoLavoro(card.id, "completato"),
      };
    return { tipo: "ok", azione: () => setStatoLavoro(card.id, "completato") };
  }

  if (card.tipo === "compito") {
    // la conclusione chiede check-list e ore effettive: si fa dal popup del
    // compito, sulla Bacheca stessa (10/12/2026: prima si andava al
    // calendario, un cambio di pagina inatteso)
    if (verso === "fatto")
      return {
        tipo: "apri",
        evento: "compito",
        id: card.id,
        messaggio:
          "Un compito si conclude con la check-list e le ore effettive: apri il compito per completarlo.",
      };
    // Da fare ↔ In corso, e fuori da Fatto (riapre il compito)
    return {
      tipo: "ok",
      azione: () => setInCorsoCompito(card.id, verso === "in_corso"),
    };
  }

  // comunicazione: lo stesso stato della pagina Comunicazioni
  return {
    tipo: "ok",
    azione: () => updateTicket(card.id, { stato: TICKET_DA_COLONNA[verso] }),
  };
}

/**
 * Il segnale del progetto dal menu «⋯» della card: «⛔ Bloccato» o «⏳ In
 * attesa del cliente» (restano nella colonna In corso); `null` lo toglie e
 * il progetto torna semplicemente «In corso». Accetta l'id del progetto o
 * la chiave della card («progetto:<id>»).
 */
export function cambiaSegnale(
  cardId: string,
  segnale: "bloccato" | "attesa_cliente" | null,
): void {
  const id = cardId.startsWith("progetto:")
    ? cardId.slice("progetto:".length)
    : cardId;
  setStatoLavoro(id, segnale ?? "in_corso");
}

// ── LA PILLOLA DELLO STATO NELLA SVEGLIA (10/12/2026, task F3) ──────────
// Dalla riga di un progetto nella Sveglia si sceglie lo stato con una
// pillola-menu: Da fare · In corso · ⛔ Bloccato · ⏳ In attesa · Completato.
// Non è una regola nuova: passa da `spostamento()` e `cambiaSegnale()` qui
// sopra, quindi conferme e rifiuti sono gli stessi della Bacheca.

export type SceltaStatoProgetto =
  | ColonnaBacheca
  | "bloccato"
  | "attesa_cliente";

export const SCELTE_STATO_PROGETTO: SceltaStatoProgetto[] = [
  "da_fare",
  "in_corso",
  "bloccato",
  "attesa_cliente",
  "fatto",
];

/** Come si legge lo stato del progetto (la pillola). */
export function sceltaAttuale(card: CardBacheca): SceltaStatoProgetto {
  return card.colonna === "in_corso" && card.segnale ? card.segnale : card.colonna;
}

/** Cosa succede scegliendo `scelta` dalla pillola di un progetto. */
export function sceltaStatoProgetto(
  card: CardBacheca,
  scelta: SceltaStatoProgetto,
): EsitoSpostamento {
  if (scelta === sceltaAttuale(card)) return NIENTE;
  if (scelta === "bloccato" || scelta === "attesa_cliente") {
    // un segnale vale solo «In corso»: da Fatto prima ci si deve poter tornare
    if (card.colonna === "fatto") {
      const esce = spostamento(card, "in_corso");
      if (esce.tipo !== "ok") return esce;
    }
    return { tipo: "ok", azione: () => cambiaSegnale(card.id, scelta) };
  }
  // «In corso» su un progetto già in colonna ma col segnale: lo toglie
  if (scelta === card.colonna) {
    return card.segnale
      ? { tipo: "ok", azione: () => cambiaSegnale(card.id, null) }
      : NIENTE;
  }
  return spostamento(card, scelta);
}
