"use client";

// CALENDARIO — il centro operativo di ogni utente: appuntamenti, task,
// scadenze dei progetti e note in un posto solo, con azioni dirette
// (completa task, segna nota letta, nuova nota/task/appuntamento).
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import Link from "next/link";
import {
  ChevronLeft,
  ChevronRight,
  Check,
  CalendarDays,
  Copy,
  Wrench,
  Flag,
  Phone,
  X,
  Trash2,
  ExternalLink,
  ArrowRight,
  TrendingUp,
  UserPlus,
} from "lucide-react";
import {
  useImpegniVendite,
  useSpuntaRicordata,
} from "@/lib/calendari-incrociati";
import { cn } from "@/lib/utils";
import { NoteStep, NoteDiario } from "@/components/note-step";
import { IconaNotaPreventivo } from "@/components/nota-preventivo-step";
import { IconaComunicazioni } from "@/components/comunicazioni-legate";
import type { TipoNotaDiario } from "@/lib/note-diario-store";
import {
  registraModifica,
  scriviMotivo,
  useModifiche,
  COSA_MODIFICATA_LABELS,
  type TipoModificato,
  type CosaModificata,
} from "@/lib/modifiche-store";
import {
  SceltaRicorrenza,
  dateRicorrenti,
  quanteSenzaFine,
  type Cadenza,
} from "@/components/ricorrenza-nuovo";
import { useRole } from "@/components/role-context";
import {
  useContatti,
  toggleFatto,
  type Contatto,
} from "@/lib/contatti-store";
import {
  setStatoLavoro,
  removeLavoro,
  updateLavoro,
  aggiornaStep,
  duplicaStep,
  togliDalCalendario,
  stepDi,
  stepProgrammati,
  durataStep,
  fuoriScadenza,
  statoStep,
  oreMinuti,
  titoloProgetto,
  aMezzOre,
  statoDi,
  puoVedereProgetto,
  PRIORITA,
  PRIORITA_LABELS,
  STATO_LAVORO_LABELS,
  DEST_LABELS,
  type Priorita,
  type StatoLavoro,
  type Lavoro,
  type StepProgetto,
  chiaveStep,
} from "@/lib/lavori-store";
import { useLavoriAttivi } from "@/lib/sospensioni";
import { useArchivioPreventivi } from "@/lib/archivio-preventivi-store";
import { useNumeri } from "@/lib/progressivi-store";
import {
  useImpostazioni,
  puoSpostareConsegne,
  CHI_SPOSTA_CONSEGNE_DEFAULT,
} from "@/lib/impostazioni-store";
import {
  useNote,
  addNota,
  segnaLetta,
  removeNota,
  duplicaNota,
  type Nota,
} from "@/lib/note-store";
import {
  useEventi,
  addEvento,
  updateEvento,
  toggleEventoFatto,
  removeEvento,
  removeSerieEventi,
  esciDaEvento,
  prolungaSerieEventi,
  contaSerieEventi,
  duplicaEvento,
  durataEvento,
  orePartecipante,
  cambiaPartecipanti,
  DURATA_EVENTO_DEFAULT,
  type Evento,
} from "@/lib/eventi-store";
import { useTeam, useChiSei, colorePersona, type Persona } from "@/lib/team-store";
import { BadgeStepInCorso } from "@/components/badge-step-in-corso";
import {
  chiVedeStep,
  nomiStep,
  chiVedeCompito,
  nomiCompito,
  aggiungiAStep,
  togliDaStep,
  aggiungiACompito,
  togliDaCompito,
} from "@/lib/lo-vedono";
import {
  aggiornaStepChiedendo,
  confermaSpostamento,
  quandoLeggibile,
} from "@/components/domanda-ore";
import { PannelloTimer } from "@/components/timer-step";
import { AssegnatoA, personeDa } from "@/components/assegnato-a";
import { AvvisoSovrapposizioni } from "@/components/avviso-sovrapposizioni";
import {
  useMotiviDuplica,
  MOTIVI_DUPLICA_DI_PARTENZA,
} from "@/lib/motivi-duplica-store";
import { ScegliArgomento } from "@/components/scegli-argomento";
import { ARGOMENTO_LABELS, type Argomento } from "@/lib/argomenti";
import { BottoneSalva, AvvisoCampo } from "@/components/bottone-salva";
import { useGruppi, membriTotali } from "@/lib/gruppi-store";
import {
  useCompiti,
  addCompito,
  toggleCompito,
  updateCompito,
  removeCompito,
  removeSerieCompiti,
  prolungaSerieCompiti,
  contaSerieCompiti,
  duplicaCompito,
  avvioCompleto,
  chiusuraCompleta,
  type Compito,
} from "@/lib/compiti-store";

// ── Tipi evento del calendario ──────────────────────────────────────────
// "Personale" tiene insieme quello che uno si segna per sé o per un
// collega: appuntamenti, telefonate, promemoria, note. Cosa sia di preciso
// si scrive nella descrizione.
// I contratti sono usciti dal calendario (era un rimasuglio del vecchio
// giro): torneranno semmai con la loro pagina dedicata.
// «vendita» è l'agenda dei venditori vista da qui (18/09/2026): solo per
// guardare, spenta di default, e si accende con la sua spunta a parte.
type TipoCal = "step" | "personale" | "task" | "compito" | "vendita";

/** Quante cose si vedono nella banda alta prima del «+N». */
const BANDA_MAX = 5;
const chiaveGiorno = (d: Date) => d.toISOString().slice(0, 10);

const TIPO_META: Record<
  TipoCal,
  { label: string; icon: React.ComponentType<{ className?: string }>; badge: string }
> = {
  // L'ordine di questi quattro è anche l'ordine dei filtri in alto: prima
  // il lavoro dei progetti (step e consegne), poi il resto.
  step: { label: "Step progetti", icon: Wrench, badge: "bg-amber-100 text-amber-800" },
  task: { label: "Scadenze progetti", icon: Flag, badge: "bg-blue-100 text-blue-700" },
  personale: { label: "Personale", icon: CalendarDays, badge: "bg-violet-100 text-violet-700" },
  compito: { label: "Compiti", icon: Check, badge: "bg-teal-100 text-teal-700" },
  // L'ALTRO CALENDARIO (18/09/2026): gli step dei venditori, in sola
  // lettura. Non sta fra i quattro filtri: ha una spunta sua, spenta di
  // default, che resta ricordata sul browser.
  vendita: {
    label: "Vendite",
    icon: TrendingUp,
    badge: "bg-sky-100 text-sky-800 border border-dashed border-sky-400",
  },
};
/** I quattro tipi di casa: quelli con la spunta in alto. */
const TIPI_PRODUZIONE: TipoCal[] = ["step", "task", "personale", "compito"];

// Colori degli step, uguali in tutto il CRM: quello che sta in calendario è
// per forza già programmato (arancione) o fatto (verde); il rosso "da
// programmare" si vede solo nella sveglia, perché lì non ha ancora una data.
const COLORE_STEP_CAL = { programmato: "#d97706", fatto: "#059669" };

/**
 * CHI HA IN CARICO UNA COSA — serve al filtro «Calendario» per persona.
 *
 * ⚠️ CHI ASSEGNA NON È CHI FA (01/09/2026, difetto segnalato dall'utente).
 * Prima il creatore contava come proprietario insieme agli assegnati:
 * mettendo un compito al gruppo Proprietà nascevano tre compiti — uno per
 * membro, giusto — ma chi li aveva creati se li ritrovava TUTTI E TRE nel
 * proprio calendario, anche quelli degli altri due.
 *
 * Ora vale l'assegnazione. Il creatore torna proprietario solo quando non
 * c'è nessun assegnato: è il caso del promemoria che uno si mette da sé, e
 * lì sparirebbe dal suo stesso calendario.
 */
function inCaricoA(assegnati: (string | undefined)[], creatoDaId?: string) {
  const chi = assegnati.filter((x): x is string => !!x);
  if (chi.length > 0) return chi;
  return creatoDaId ? [creatoDaId] : [];
}

type EventoCal = {
  id: string;
  tipo: TipoCal;
  data: Date;
  titolo: string;
  sottotitolo?: string;
  cliente?: string;
  priorita?: Priorita;
  personeIds?: string[];
  personeNomi?: string[];
  fatto?: boolean;
  nonLetta?: boolean;
  href?: string;
  /** come si chiama il pulsante del link (di fabbrica «Profilo») */
  hrefLabel?: string;
  completa?: () => void;
  // Dettagli e azioni per l'interazione diretta dal calendario
  dettaglio?: string; // istruzioni / note estese
  link?: string; // allegato / brief
  telefono?: string; // chiamata rapida
  statoTask?: { stato: StatoLavoro; set: (s: StatoLavoro) => void };
  /** Toglie la cosa a TUTTI. C'è solo per chi ne ha il permesso. */
  rimuovi?: () => void;
  /**
   * CONDIVISA CON ALTRI (24/09/2026): la toglie dal MIO calendario e
   * basta, lasciandola a chi resta. Quando ci sono sia questa sia
   * `rimuovi`, premendo il cestino il CRM chiede quale delle due.
   */
  soloDalMio?: () => void;
  /** Quante altre persone ce l'hanno: serve a scrivere la domanda. */
  altriQuanti?: number;
  /**
   * Fa parte di una ricorrenza. Serve alla domanda «solo questo o tutta la
   * serie?» quando si preme Elimina.
   */
  serie?: { quante: number; senzaFine?: boolean; rimuoviTutte: () => void };
  lavoro?: Lavoro; // task originale (per la modifica)
  /** Segna nel diario una modifica fatta dalla scheda (data, descrizione…). */
  segnaModifica?: (cosa: CosaModificata, da: string, a: string) => void;
  /** L'id della cosa vera: serve a rileggerne il diario nella scheda. */
  riferimentoId?: string;
  /** IL DIARIO DELLE NOTE (13/10/2026): a cosa si attaccano le note
   *  scritte dalla scheda. Gli step hanno il loro, dentro lo step. */
  diario?: { tipo: TipoNotaDiario; id: string };
  modificabile?: boolean; // in base al ruolo di chi guarda
  creatoDaNome?: string; // chi ha creato l'elemento
  colore?: string; // colore dell'utente assegnatario (blocchi stile vtenext)
  proprietari?: string[]; // persone coinvolte (per il pannello "Calendario")
  // APPUNTAMENTO PERSONALE originale: serve a correggerlo dalla scheda
  // (11/09/2026) — prima si poteva solo trascinarlo, quindi non usciva
  // dai giorni che si vedevano e spostarlo di una settimana era impossibile
  evento?: Evento;
  compito?: Compito; // compito originale (checklist, ore, blocco sequenziale)
  nota?: Nota; // nota originale: serve a duplicarla
  // ── Step di progetto messi in calendario ──
  step?: { lavoro: Lavoro; step: StepProgetto; sezione: string };
  /** «LO VEDONO» (19/10/2026, richiesta dell'utente): chi ha l'impegno in
   *  calendario e, se chi guarda ne fa parte, il modo di aggiungere una
   *  collega (e di togliere chi era stato aggiunto). Vedi lo-vedono.ts. */
  loVedono?: {
    ids: string[];
    aggiungi?: (p: Persona) => void;
    /** le persone aggiunte dopo: solo queste si tolgono da qui */
    aggiunti?: string[];
    togli?: (id: string) => void;
  };
  /** Quanto occupa in calendario (minuti). Senza indicazione, blocco corto. */
  durataMin?: number;
  /** Spostamento col trascinamento: torna il messaggio d'errore, o null. */
  sposta?: (nuova: Date) => string | null;
  /** Cambio della durata trascinando il bordo inferiore. */
  ridimensiona?: (minuti: number) => void;
};

// ── Helper date ─────────────────────────────────────────────────────────
const MS_G = 24 * 60 * 60 * 1000;
const inizioGiorno = (d: Date) => {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
};
const addGiorni = (d: Date, n: number) => new Date(d.getTime() + n * MS_G);
const stessoGiorno = (a: Date, b: Date) =>
  inizioGiorno(a).getTime() === inizioGiorno(b).getTime();
// Lunedì della settimana di d.
const inizioSettimana = (d: Date) => {
  const x = inizioGiorno(d);
  const wd = (x.getDay() + 6) % 7; // 0 = lunedì
  return addGiorni(x, -wd);
};
const fmtOra = (d: Date) =>
  d.toLocaleTimeString("it-IT", { hour: "2-digit", minute: "2-digit" });
const fmtGiorno = (d: Date) =>
  d.toLocaleDateString("it-IT", { weekday: "long", day: "numeric", month: "long" });
const fmtGiornoBreve = (d: Date) =>
  d.toLocaleDateString("it-IT", { weekday: "short", day: "numeric", month: "short" });
// Data → valore per <input type="datetime-local"> (ore 09:00 di default).
const toInputDataOra = (d: Date, ora = "09:00") => {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${ora}`;
};
// Come sopra ma con l'ora vera del momento indicato, in ora LOCALE: usare
// l'ISO tagliato darebbe l'ora di Greenwich (due ore indietro d'estate).
const perInputLocale = (d: Date) => {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};
// Tempi di realizzo selezionabili: mezz'ore fino a 12 ore.
const DURATE_STEP = Array.from({ length: 24 }, (_, i) => (i + 1) * 30);

/**
 * 👁️ L'ANTEPRIMA AL PASSAGGIO DEL MOUSE (25/09/2026, richiesta dell'utente).
 *
 * «Quando si passa col mouse sopra un appuntamento o uno step deve uscire
 * tutta la descrizione, senza doverci cliccare ogni volta.» Un'anteprima
 * sola per tutta la pagina: ogni blocco del calendario (griglia a ore,
 * banda dei compiti, vista mese) le dice «sono io» quando il mouse ci entra.
 *
 * Compare dopo un attimo — se no passando da un blocco all'altro sarebbe un
 * lampeggiare continuo — e sparisce appena si esce o si prende il blocco per
 * trascinarlo. Sui telefoni no: lì il mouse non c'è, e il tocco apre già la
 * scheda.
 */
type StatoAnteprima = { e: EventoCal; x: number; y: number } | null;
let statoAnteprima: StatoAnteprima = null;
let attesaAnteprima: ReturnType<typeof setTimeout> | null = null;
let puntoAnteprima = { x: 0, y: 0 };
const ascoltaAnteprima = new Set<() => void>();
const avvisaAnteprima = () => ascoltaAnteprima.forEach((l) => l());
const RITARDO_ANTEPRIMA = 350;

function nascondiAnteprima() {
  if (attesaAnteprima) clearTimeout(attesaAnteprima);
  attesaAnteprima = null;
  if (statoAnteprima) {
    statoAnteprima = null;
    avvisaAnteprima();
  }
}

/** I gestori da mettere su un blocco del calendario. */
function passaggio(e: EventoCal) {
  return {
    onMouseEnter: (ev: React.MouseEvent) => {
      // un tasto premuto = si sta trascinando qualcosa: niente anteprima
      if (ev.buttons !== 0) return;
      if (!window.matchMedia("(hover: hover)").matches) return;
      puntoAnteprima = { x: ev.clientX, y: ev.clientY };
      if (attesaAnteprima) clearTimeout(attesaAnteprima);
      attesaAnteprima = setTimeout(() => {
        attesaAnteprima = null;
        statoAnteprima = { e, ...puntoAnteprima };
        avvisaAnteprima();
      }, RITARDO_ANTEPRIMA);
    },
    onMouseMove: (ev: React.MouseEvent) => {
      puntoAnteprima = { x: ev.clientX, y: ev.clientY };
      if (ev.buttons !== 0) return nascondiAnteprima();
      if (statoAnteprima) {
        statoAnteprima = { ...statoAnteprima, ...puntoAnteprima };
        avvisaAnteprima();
      }
    },
    onMouseLeave: nascondiAnteprima,
    // in fase di cattura: non disturba il trascinamento del blocco
    onPointerDownCapture: nascondiAnteprima,
  };
}

function useAnteprima(): StatoAnteprima {
  return useSyncExternalStore(
    (l) => {
      ascoltaAnteprima.add(l);
      return () => {
        ascoltaAnteprima.delete(l);
      };
    },
    () => statoAnteprima,
    () => null,
  );
}

const fmtDurata = (min: number) => {
  const h = Math.floor(min / 60);
  const m = min % 60;
  return h && m ? `${h} h ${m} min` : h ? `${h} h` : `${m} min`;
};

/** La schedina che segue il mouse. Va messa una volta sola nella pagina. */
function AnteprimaCalendario() {
  const stato = useAnteprima();
  const box = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState({ left: -9999, top: -9999 });

  // accanto al mouse, ma sempre dentro lo schermo
  useEffect(() => {
    if (!stato || !box.current) return;
    const r = box.current.getBoundingClientRect();
    const margine = 12;
    let left = stato.x + 16;
    let top = stato.y + 16;
    if (left + r.width > window.innerWidth - margine)
      left = Math.max(margine, stato.x - r.width - 16);
    if (top + r.height > window.innerHeight - margine)
      top = Math.max(margine, window.innerHeight - r.height - margine);
    setPos({ left, top });
  }, [stato]);

  // la pagina che scorre sposta i blocchi da sotto il mouse
  useEffect(() => {
    if (!stato) return;
    window.addEventListener("scroll", nascondiAnteprima, true);
    return () => window.removeEventListener("scroll", nascondiAnteprima, true);
  }, [stato]);

  if (!stato) return null;
  const { e } = stato;
  const Icona = TIPO_META[e.tipo].icon;
  const conOra = e.tipo !== "compito" && e.tipo !== "task";
  const giorno = fmtGiorno(e.data);
  const quando = `${giorno.charAt(0).toUpperCase()}${giorno.slice(1)}${
    conOra ? ` · ${fmtOra(e.data)}` : ""
  }${e.durataMin ? ` · ${fmtDurata(e.durataMin)}` : ""}`;
  const persone = [...new Set(e.personeNomi ?? [])].filter(Boolean);
  const righe: [string, string | undefined][] = [
    ["Progetto", e.step?.lavoro.titolo],
    ["Cliente", e.cliente],
    ["Chi", persone.join(", ") || undefined],
    ["Creato da", e.creatoDaNome],
  ];

  return (
    <div
      ref={box}
      role="tooltip"
      className="pointer-events-none fixed z-[60] w-80 max-w-[calc(100vw-24px)] rounded-xl border border-slate-200 bg-white p-3 text-xs shadow-xl"
      style={{ left: pos.left, top: pos.top }}
    >
      <div className="flex flex-wrap items-center gap-1.5">
        <span
          className={cn(
            "inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[10px] font-medium",
            TIPO_META[e.tipo].badge,
          )}
        >
          <Icona className="h-3 w-3" />
          {TIPO_META[e.tipo].label}
        </span>
        {e.fatto && (
          <span className="rounded-full bg-emerald-50 px-1.5 py-0.5 text-[10px] font-medium text-emerald-700">
            fatto
          </span>
        )}
        {e.nonLetta && (
          <span className="rounded-full bg-red-50 px-1.5 py-0.5 text-[10px] font-medium text-red-700">
            da leggere
          </span>
        )}
      </div>
      <p className="mt-1.5 text-sm font-semibold leading-snug text-slate-900">
        {e.titolo}
      </p>
      <p className="mt-0.5 text-slate-500">{quando}</p>
      {/* il sottotitolo degli appuntamenti è «Personale»: lo dice già l'etichetta */}
      {e.sottotitolo && e.sottotitolo !== TIPO_META[e.tipo].label && (
        <p className="mt-0.5 text-slate-500">{e.sottotitolo}</p>
      )}

      <dl className="mt-2 space-y-0.5">
        {righe
          .filter(([, v]) => v)
          .map(([k, v]) => (
            <div key={k} className="flex gap-1.5">
              <dt className="shrink-0 text-slate-400">{k}</dt>
              <dd className="text-slate-700">{v}</dd>
            </div>
          ))}
      </dl>

      {e.dettaglio ? (
        <p className="mt-2 max-h-60 overflow-hidden whitespace-pre-line border-t border-slate-100 pt-2 leading-relaxed text-slate-700">
          {e.dettaglio}
        </p>
      ) : (
        <p className="mt-2 border-t border-slate-100 pt-2 italic text-slate-400">
          Nessuna descrizione.
        </p>
      )}
      <p className="mt-2 text-[10px] text-slate-400">
        {e.sposta
          ? "Clic per aprire · trascina per spostarlo"
          : "Clic per aprire la scheda"}
      </p>
    </div>
  );
}

type Vista = "giorno" | "3giorni" | "settimana" | "mese";
const VISTE: { key: Vista; label: string }[] = [
  { key: "giorno", label: "Giorno" },
  { key: "3giorni", label: "3 giorni" },
  { key: "settimana", label: "Settimana" },
  { key: "mese", label: "Mese" },
];

export default function CalendarioPage() {
  const { role } = useRole();
  // chi può spostare le CONSEGNE: interruttore in Super Admin
  // i preventivi accettati portano la consegna del contratto a calendario
  const preventivi = useArchivioPreventivi();
  const perNumeriPrev = useMemo(
    () => preventivi.map((x) => ({ id: x.id, createdAt: x.data })),
    [preventivi],
  );
  const numeriPreventivi = useNumeri("preventivi", perNumeriPrev);
  const impostazioni = useImpostazioni();
  const spostaConsegne = puoSpostareConsegne(
    role,
    impostazioni.chiSpostaConsegne ?? CHI_SPOSTA_CONSEGNE_DEFAULT,
  );
  const gruppiLavoro = useGruppi();
  const chiSei = useChiSei();
  const team = useTeam();
  const contatti = useContatti();
  // senza i progetti sospesi (04/12/2026)
  const lavori = useLavoriAttivi();
  const note = useNote();
  const eventi = useEventi();
  const compiti = useCompiti();
  // gli step dei venditori, letti di traverso (vedi calendari-incrociati)
  const vendite = useImpegniVendite();
  const [ancheVendite, setAncheVendite] = useSpuntaRicordata(
    "crm-calendario-anche-vendite",
  );

  /**
   * LE SERIE SENZA FINE SI ALLUNGANO DA SOLE.
   * Anche qui, non solo all'accesso: il CRM resta aperto per giorni di
   * fila, e un «per sempre» che si ferma perché nessuno ha rifatto il
   * login non sarebbe un per sempre. Costa niente: se non manca poco alla
   * fine dell'elenco, la funzione esce subito.
   */
  useEffect(() => {
    if (!chiSei?.id) return;
    prolungaSerieCompiti(chiSei.id);
    prolungaSerieEventi(chiSei.id);
  }, [chiSei?.id]);

  // Colore dell'utente (per i blocchi stile vtenext).
  const colorDi = (personaId?: string) => {
    const p = team.find((x) => x.id === personaId);
    return p ? colorePersona(p) : undefined;
  };

  /**
   * IL COLORE DI UN IMPEGNO CON PIÙ PERSONE (02/09/2026, difetto segnalato).
   * Un appuntamento messo al gruppo Proprietà veniva dipinto col colore del
   * PRIMO invitato: chi lo guardava vedeva il colore di un collega e pensava
   * «questo non è mio», anche essendo fra gli invitati.
   * Ora, se ci sei dentro, vince il TUO colore: il calendario di uno deve
   * dirgli prima di tutto cosa riguarda lui.
   */
  const coloreCondiviso = (persone?: string[], ripiego?: string) => {
    if (chiSei && persone?.includes(chiSei.id)) return colorDi(chiSei.id);
    return colorDi(persone?.[0] ?? ripiego);
  };

  const [vista, setVista] = useState<Vista>("settimana");
  const [ancora, setAncora] = useState<Date>(inizioGiorno(new Date()));
  const [tipiAttivi, setTipiAttivi] = useState<TipoCal[]>([
    "step",
    "personale",
    "task",
    "compito",
  ]);
  const [filtroCliente, setFiltroCliente] = useState("");
  // Pannello "Assegnato a" (stile vtenext): a me / tutti / agli altri / persone.
  // SI APRE SUL PROPRIO CALENDARIO (02/09/2026, richiesta dell'utente):
  // entrando col proprio utente si vuole vedere la propria giornata, non
  // quella di tutti. «Tutti» resta a un click. Se non si sa chi sei — il
  // selettore finto, o il primo avvio — si parte da «Tutti», altrimenti la
  // pagina sarebbe vuota e sembrerebbe rotta.
  const [selMode, setSelMode] = useState<"tutti" | "me" | "altri" | "custom">(
    "tutti",
  );
  const sceltaIniziale = useRef(false);
  useEffect(() => {
    if (sceltaIniziale.current || !chiSei) return;
    sceltaIniziale.current = true; // una volta sola: poi comanda chi guarda
    setSelMode("me");
  }, [chiSei]);
  const [selIds, setSelIds] = useState<string[]>([]);
  // Le cose che HO assegnato ad altri spariscono dal mio CRM;
  // questo filtro (spento di default) le fa rivedere per controllarle.
  // Il calendario mostra TUTTO: chi guardare si sceglie nel pannello
  // "Assegnato a" qui a destra (prima c'era anche una casella a parte,
  // tolta perché faceva la stessa cosa in modo più confuso).
  const [nuovo, setNuovo] = useState<"" | "personale" | "task" | "compito">("");
  const [dataNuovo, setDataNuovo] = useState<string | undefined>(undefined);

  // Apre il form di creazione, eventualmente precompilato su una data e ora
  // (dal "+" di un giorno o dal click su uno slot orario della griglia).
  const apriNuovo = (
    tipo: "personale" | "task" | "compito",
    data?: Date,
    ora?: string,
  ) => {
    setDataNuovo(data ? toInputDataOra(data, ora ?? "09:00") : undefined);
    setNuovo(tipo);
    if (typeof window !== "undefined")
      window.scrollTo({ top: 0, behavior: "smooth" });
  };

  // Evento aperto nella scheda (popup stile Outlook).
  const [schedaId, setSchedaId] = useState<string | null>(null);
  // L'ULTIMO SPOSTAMENTO, per chiedere il perché (02/09/2026). La cosa si
  // muove SUBITO: la spiegazione arriva dopo ed è facoltativa, altrimenti
  // un gesto che si fa venti volte al giorno diventa un modulo da compilare.
  const [ultimaModifica, setUltimaModifica] = useState<{
    id: string;
    titolo: string;
    cosa: CosaModificata;
    da?: string;
    a?: string;
  } | null>(null);

  const giornoTxt = (d: Date) =>
    d.toLocaleDateString("it-IT", { day: "2-digit", month: "2-digit" });

  /** Segna la modifica nel diario e chiede il perché (facoltativo). */
  const segnaModifica = (
    tipo: TipoModificato,
    dati: {
      riferimentoId: string;
      lavoroId?: string;
      titolo: string;
      cliente?: string;
      cosa: CosaModificata;
      da?: string;
      a?: string;
    },
  ) => {
    const id = registraModifica({
      tipo,
      riferimentoId: dati.riferimentoId,
      lavoroId: dati.lavoroId,
      titolo: dati.titolo,
      cliente: dati.cliente,
      cosa: dati.cosa,
      da: dati.da,
      a: dati.a,
      chiId: chiSei?.id,
      chiNome: chiSei?.nome,
    });
    setUltimaModifica({
      id,
      titolo: dati.titolo,
      cosa: dati.cosa,
      da: dati.da,
      a: dati.a,
    });
  };

  /** Scorciatoia per il caso più frequente: la data. */
  const segnaSpostamento = (
    tipo: TipoModificato,
    dati: {
      riferimentoId: string;
      lavoroId?: string;
      titolo: string;
      cliente?: string;
      da: Date;
      a: Date;
    },
  ) =>
    segnaModifica(tipo, {
      ...dati,
      cosa: "data",
      da: giornoTxt(dati.da),
      a: giornoTxt(dati.a),
    });
  // DUPLICA DI UNO STEP (27/08/2026): il tasto destro su un blocco-step
  // apre la finestrella per copiarlo su un altro giorno/orario col motivo.
  const [duplicaEv, setDuplicaEv] = useState<EventoCal | null>(null);

  // Chi può MODIFICARE una task (non solo lo stato): capo tutte; direttore le
  // operative; venditore quelle destinate ai venditori; operativo nessuna.
  const OPERATIVE = ["grafica", "marketing", "sviluppo", "esterni", "interni", "preventivista"];
  const puoModificareTask = (l: Lavoro): boolean => {
    if (role === "admin") return true;
    if (role === "responsabile") return OPERATIVE.includes(l.capability);
    if (role === "venditore") return l.capability === "venditore";
    return false;
  };

  // Chi può ELIMINARE un elemento del calendario: SOLO chi l'ha creato
  // (il capo può sempre, come super-profilo; i vecchi elementi senza autore
  // restano eliminabili solo dal capo).
  const puoEliminare = (creatoDaId?: string): boolean => {
    if (role === "admin") return true;
    return !!creatoDaId && chiSei?.id === creatoDaId;
  };

  // Chi vede un progetto (consegna e step) qui è LO STESSO della Sveglia
  // (18/09/2026): «Chi lo lavora» del prodotto — gruppo e specializzazione
  // — più Proprietà e Amministrazione. Prima il calendario aveva una copia
  // sua della regola, con creatore e «Assegnato a» che davano visibilità.
  const vedeTask = (l: Lavoro): boolean =>
    role === "admin" ||
    role === "responsabile" ||
    puoVedereProgetto(l, chiSei, (id) => membriTotali(gruppiLavoro, id));

  // ── Aggrega tutte le fonti in eventi calendario ──────────────────────
  const tutti = useMemo<EventoCal[]>(() => {
    const out: EventoCal[] = [];

    // Appuntamenti/azioni dei contatti (campo quando)
    contatti.forEach((c: Contatto) => {
      if (!c.quando) return;
      out.push({
        id: "c-" + c.id,
        tipo: "personale",
        data: new Date(c.quando),
        titolo: c.azienda || c.nome,
        sottotitolo:
          c.tipo === "incontrare"
            ? "Appuntamento"
            : c.tipo === "chiamare"
              ? "Chiamata"
              : "Da fare",
        cliente: c.azienda || c.nome,
        personeNomi: c.venditore ? [c.venditore] : undefined,
        fatto: c.fatto,
        href: `/vendita/${c.id}`,
        completa: () => toggleFatto(c.id),
        dettaglio: c.note,
        diario: { tipo: "azienda", id: c.id },
        telefono: c.telefono,
      });
    });

    // Appuntamenti fissati dal calendario
    eventi.forEach((e) => {
      out.push({
        id: "e-" + e.id,
        riferimentoId: e.id,
        diario: { tipo: "evento", id: e.id },
        tipo: "personale",
        data: new Date(e.quando),
        titolo: e.titolo,
        // a cosa è collegato: azienda, contatto, servizio, preventivo…
        sottotitolo: e.collegatoNome
          ? `${ARGOMENTO_LABELS[e.collegatoTipo ?? "azienda"]}: ${e.collegatoNome}`
          : e.contattoNome
            ? `Con ${e.contattoNome}`
            : "Personale",
        cliente: e.aziendaNome ?? e.contattoNome,
        personeIds: e.personaIds,
        personeNomi: e.personaNomi,
        colore: coloreCondiviso(e.personaIds, e.creatoDaId),
        proprietari: inCaricoA(e.personaIds ?? [], e.creatoDaId),
        loVedono: (() => {
          const ids = inCaricoA(e.personaIds ?? [], e.creatoDaId);
          const dentro =
            role === "admin" ||
            (!!chiSei && (ids.includes(chiSei.id) || e.creatoDaId === chiSei.id));
          const nomeDi = (id: string) =>
            team.find((t) => t.id === id)?.nome ??
            e.personaNomi?.[(e.personaIds ?? []).indexOf(id)] ??
            "";
          return {
            ids,
            aggiungi: dentro
              ? (p: Persona) => {
                  if (ids.includes(p.id)) return;
                  cambiaPartecipanti(e.id, [...ids, p.id], [...ids.map(nomeDi), p.nome], chiSei);
                }
              : undefined,
          };
        })(),
        fatto: e.fatto,
        // l'azienda vera prima (13/10/2026): contattoId è una copia che resta
        // solo nel browser e dopo un'unione può puntare alla doppia archiviata
        href: (e.aziendaId ?? e.contattoId) ? `/vendita/${e.aziendaId ?? e.contattoId}` : undefined,
        completa: () => toggleEventoFatto(e.id),
        // QUANTO OCCUPA (24/09/2026): prima non lo sapeva nessuno e il
        // blocco usciva sempre del minimo, tre ore o mezz'ora che fosse.
        durataMin: durataEvento(e),
        ridimensiona: puoEliminare(e.creatoDaId)
          ? (minuti) => updateEvento(e.id, { minuti: aMezzOre(minuti) })
          : undefined,
        dettaglio: e.note,
        creatoDaNome: e.creatoDaNome,
        // Si trascina in un altro giorno o a un altro orario.
        sposta: (nuova) => {
          const prima = new Date(e.quando);
          updateEvento(e.id, { quando: nuova.toISOString() });
          segnaSpostamento("evento", {
            riferimentoId: e.id,
            titolo: e.titolo,
            cliente: e.aziendaNome ?? e.contattoNome,
            da: prima,
            a: nuova,
          });
          return null;
        },
        // si corregge dalla scheda: giorno, ora, titolo e note
        evento: e,
        modificabile: puoEliminare(e.creatoDaId),
        // SOLO DAL MIO, O DA TUTTI? (24/09/2026, richiesta dell'utente).
        // Se l'impegno è di più persone e io sono una di quelle, posso
        // togliermelo dal calendario lasciandolo agli altri. Chi ne ha il
        // permesso può anche toglierlo a tutti. Quando si può fare tutte
        // e due le cose, il cestino CHIEDE quale delle due — sono cose
        // molto diverse e non si indovinano.
        // ⚠️ CHI È DENTRO PUÒ SEMPRE USCIRE, ANCHE SE È RIMASTO SOLO
        // (24/09/2026, difetto segnalato dall'utente). Prima si richiedeva
        // che i partecipanti fossero PIÙ DI UNO: così, quando uno usciva e
        // restava un collega solo, quel collega — non essendo il creatore
        // — si ritrovava senza cestino e non poteva togliersi l'impegno di
        // dosso. È successo a Kristal, e l'ha dovuta togliere l'utente
        // entrando nel calendario di lei. Ora basta esserci dentro; se non
        // resta nessuno, `esciDaEvento` cancella l'impegno per davvero.
        ...(() => {
          const invitati = e.personaIds ?? [];
          const sonoDentro = !!chiSei && invitati.includes(chiSei.id);
          return {
            rimuovi: puoEliminare(e.creatoDaId)
              ? () => removeEvento(e.id)
              : undefined,
            soloDalMio: sonoDentro
              ? () => esciDaEvento(e.id, chiSei!.id)
              : undefined,
            altriQuanti: sonoDentro ? invitati.length - 1 : undefined,
          };
        })(),
        serie: e.serieId
          ? {
              quante: contaSerieEventi(e.serieId),
              senzaFine: e.serieSenzaFine,
              rimuoviTutte: () => removeSerieEventi(e.serieId!),
            }
          : undefined,
      });
    });

    // STEP DI PROGETTO programmati: vanno nelle FASCE ORARIE, con la durata
    // che l'operativo ha dichiarato (il "tempo di realizzo"). Si trascinano
    // e si allargano, ma mai oltre la consegna del progetto.
    stepProgrammati(lavori).forEach(({ lavoro: l, sezione, step: s }) => {
      const vedono = chiVedeStep(l, s);
      // chi è stato aggiunto allo step lo vede anche senza il progetto
      if (!vedeTask(l) && !(chiSei && (s.ancheA ?? []).includes(chiSei.id))) return;
      const fatto = s.fatto;
      out.push({
        id: `s-${l.id}-${s.id}`,
        riferimentoId: s.id,
        tipo: "step",
        data: new Date(s.quando!),
        durataMin: durataStep(s),
        titolo: s.testo,
        sottotitolo: titoloProgetto(l),
        cliente: l.cliente,
        colore: fatto ? COLORE_STEP_CAL.fatto : COLORE_STEP_CAL.programmato,
        personeIds: vedono,
        personeNomi: nomiStep(l, s),
        proprietari: inCaricoA(vedono, l.creatoDaId),
        loVedono: {
          ids: inCaricoA(vedono, l.creatoDaId),
          aggiungi: chiSei ? (p) => aggiungiAStep(l, s, p, chiSei) : undefined,
          aggiunti: s.ancheA,
          togli: (id) => togliDaStep(l, s, id),
        },
        fatto,
        // spuntando lo step di un ALTRO si chiede chi l'ha fatto (12/10/2026)
        completa: () =>
          void aggiornaStepChiedendo(l, s, {
            fatto: !fatto,
            fattoAt: fatto ? undefined : new Date().toISOString(),
            // chi lo conclude, per i report di "chi ha fatto cosa"
            fattoDaId: fatto ? undefined : chiSei?.id,
            fattoDaNome: fatto ? undefined : chiSei?.nome,
            // il tempo è quello del blocco in agenda: si scrive, così resta
            // memorizzato anche quando valeva quello di fabbrica (01/10/2026)
            ...(fatto ? {} : { minuti: durataStep(s) }),
          }, chiSei),
        dettaglio: `${sezione.nome}${l.scadenza ? `\nConsegna del progetto: ${new Date(l.scadenza).toLocaleDateString("it-IT")}` : ""}`,
        step: { lavoro: l, step: s, sezione: sezione.nome },
        sposta: (nuova) => {
          const messaggio = fuoriScadenza(l, nuova);
          if (messaggio) return messaggio;
          const prima = s.quando ? new Date(s.quando) : nuova;
          aggiornaStep(l.id, s.id, {
            quando: nuova.toISOString(),
            // chi lo mette in agenda se lo prende, se non era già di qualcuno
            assegnatoA: s.assegnatoA ?? chiSei?.id,
            assegnatoNome: s.assegnatoNome ?? chiSei?.nome,
          });
          segnaSpostamento("step", {
            riferimentoId: s.id,
            lavoroId: l.id,
            titolo: s.testo,
            cliente: l.cliente,
            da: prima,
            a: nuova,
          });
          return null;
        },
        // allungando lo step di un ALTRO si chiede di chi è il tempo in più
        ridimensiona: (minuti) =>
          void aggiornaStepChiedendo(
            l,
            s,
            {
              minuti: aMezzOre(minuti),
              assegnatoA: s.assegnatoA ?? chiSei?.id,
              assegnatoNome: s.assegnatoNome ?? chiSei?.nome,
            },
            chiSei,
          ),
      });
    });

    // SCADENZE dei progetti accettati: nella banda alta del giorno di
    // consegna. Si popolano da sole e non si spostano: le tocca solo l'Admin.
    lavori.forEach((l) => {
      if (!vedeTask(l)) return;
      const coinvoltiTask = l.gruppoId
        ? (gruppiLavoro.find((g) => g.id === l.gruppoId)?.membri ?? [])
        : (l.assegnatiA ?? []);
      const completata = statoDi(l) === "completato";
      // SENZA DATA NON VA A CALENDARIO (01/09/2026): i progetti nascono
      // senza, e la mette l'operativo dalla Sveglia quando decide di
      // lavorarli. Prima un progetto senza data finiva sopra a «oggi», che
      // era una data inventata dal programma.
      if (!l.scadenza) return;
      out.push({
        colore: l.gruppoId
          ? "#475569"
          : coloreCondiviso(l.assegnatiA),
        proprietari: inCaricoA(coinvoltiTask, l.creatoDaId),
        id: "l-" + l.id,
        riferimentoId: l.id,
        diario: { tipo: "progetto", id: l.id },
        tipo: "task",
        // Sempre nella banda del giorno, non a un orario: è una scadenza.
        data: inizioGiorno(new Date(l.scadenza)),
        titolo: `🏁 ${l.cliente ? `${l.cliente} · ` : ""}${l.titolo}${
          l.pezziTotali && l.pezziTotali > 1
            ? ` (${l.numeroPezzo} di ${l.pezziTotali})`
            : ""
        }`,
        sottotitolo:
          [
            "Consegna del progetto",
            l.gruppoNome
              ? `gruppo ${l.gruppoNome}`
              : l.assegnatiNomi?.length
                ? l.assegnatiNomi.join(", ")
                : undefined,
            l.oreBudget != null ? `budget ${l.oreBudget}h` : undefined,
          ]
            .filter(Boolean)
            .join(" · ") || undefined,
        cliente: l.cliente,
        priorita: l.priorita,
        personeIds: l.assegnatiA,
        personeNomi: l.assegnatiNomi,
        fatto: statoDi(l) === "completato",
        completa: () =>
          setStatoLavoro(
            l.id,
            statoDi(l) === "completato" ? "da_fare" : "completato",
          ),
        dettaglio: l.note,
        link: l.link,
        statoTask: {
          stato: statoDi(l),
          set: (s: StatoLavoro) => setStatoLavoro(l.id, s),
        },
        // LA CONSEGNA nasce dal preventivo accettato, quindi è una data
        // pattuita col cliente: chi può spostarla lo decide l'interruttore
        // in Super Admin (di fabbrica solo gli amministratori). Prima era
        // fissa sull'Admin e un operativo non capiva perché non si
        // muoveva. Cancellarla resta comunque cosa da amministratore.
        sposta:
          spostaConsegne
            ? (nuova) => {
                const fine = new Date(nuova);
                fine.setHours(23, 59, 59, 999);
                const fuori = stepDi(l).filter(
                  (s) => s.quando && new Date(s.quando) > fine,
                );
                if (fuori.length > 0)
                  return `Ci sono ${fuori.length} step programmati dopo il ${fine.toLocaleDateString("it-IT")}: spostali prima di anticipare la consegna.`;
                const prima = new Date(l.scadenza as string);
                updateLavoro(l.id, { scadenza: nuova.toISOString() });
                segnaSpostamento("consegna", {
                  riferimentoId: l.id,
                  lavoroId: l.id,
                  titolo: l.titolo,
                  cliente: l.cliente,
                  da: prima,
                  a: nuova,
                });
                return null;
              }
            : undefined,
        rimuovi: role === "admin" ? () => removeLavoro(l.id) : undefined,
        lavoro: l,
        segnaModifica: (cosa, da, a) =>
          segnaModifica("consegna", {
            riferimentoId: l.id,
            lavoroId: l.id,
            titolo: l.titolo,
            cliente: l.cliente,
            cosa,
            da,
            a,
          }),
        modificabile: spostaConsegne && puoModificareTask(l),
        creatoDaNome: l.creatoDaNome,
      });
    });


    // ── LA CONSEGNA DEL PREVENTIVO (01/09/2026) ───────────────────────
    // L'UNICA data che il CRM mette a calendario da solo, e ce n'è UNA per
    // preventivo accettato: vale per tutto quello che il preventivo
    // contiene. I singoli progetti ci finiscono solo quando un operativo
    // decide quando farli. Prima erano i progetti a portarsi dietro una
    // consegna calcolata, e il calendario si riempiva di date che nessuno
    // aveva pattuito.
    preventivi.forEach((p) => {
      if (p.stato !== "accettato" || !p.scadenza) return;
      // si vede se hai almeno un progetto di quel preventivo sotto mano:
      // è il contratto di qualcuno, non una bacheca comune
      if (!lavori.some((l) => l.preventivoId === p.id && vedeTask(l))) return;
      const n = numeriPreventivi[p.id];
      out.push({
        colore: "#0f766e",
        proprietari: [],
        id: "prev-" + p.id,
        diario: { tipo: "preventivo", id: p.id },
        tipo: "task",
        data: inizioGiorno(new Date(p.scadenza)),
        titolo: `📄 ${p.cliente} · consegna del preventivo${n ? ` n. ${n}` : ""}`,
        sottotitolo: "Fine lavori concordata col cliente",
        cliente: p.cliente,
        href: `/preventivi?apri=${p.id}`,
        // non si trascina: per spostarla si cambia il preventivo, che è un
        // accordo col cliente e non una nota di lavoro
      });
    });

    // Compiti: da fare ENTRO una data → banda "Giornata" di quel giorno.
    compiti.forEach((c) => {
      out.push({
        id: "cp-" + c.id,
        riferimentoId: c.id,
        diario: { tipo: "compito", id: c.id },
        segnaModifica: (cosa, da, a) =>
          segnaModifica("compito", {
            riferimentoId: c.id,
            titolo: c.titolo,
            cliente: c.cliente ?? c.aziendaNome,
            cosa,
            da,
            a,
          }),
        tipo: "compito",
        data: inizioGiorno(new Date(c.entroData)),
        titolo: `${!c.fatto && !avvioCompleto(c) ? "🚦 " : ""}${c.titolo}`,
        sottotitolo: `Entro il ${new Date(c.entroData).toLocaleDateString("it-IT")}${c.assegnatoNome ? ` · ${c.assegnatoNome}` : ""}${c.oreStimate != null ? ` · ${c.oreStimate}h` : ""}`,
        cliente: c.cliente ?? c.aziendaNome,
        personeIds: chiVedeCompito(c).length ? chiVedeCompito(c) : undefined,
        personeNomi: nomiCompito(c).length ? nomiCompito(c) : undefined,
        fatto: c.fatto,
        // La CONCLUSIONE passa dalla scheda (checklist + ore effettive):
        // qui solo la riapertura di un compito già concluso.
        completa: c.fatto ? () => toggleCompito(c.id) : undefined,
        compito: c,
        // Si trascina da un giorno all'altro: la data DEL calendario è la
        // data entro cui va fatto, non c'è nessun altro limite.
        sposta: (nuova) => {
          const prima = new Date(c.entroData);
          updateCompito(c.id, {
            entroData: inizioGiorno(nuova).toISOString(),
          });
          segnaSpostamento("compito", {
            riferimentoId: c.id,
            titolo: c.titolo,
            cliente: c.cliente ?? c.aziendaNome,
            da: prima,
            a: nuova,
          });
          return null;
        },
        dettaglio: c.note,
        creatoDaNome: c.creatoDaNome,
        colore: colorDi(c.assegnatoA),
        proprietari: inCaricoA(chiVedeCompito(c), c.creatoDaId),
        loVedono: (() => {
          const ids = inCaricoA(chiVedeCompito(c), c.creatoDaId);
          const dentro =
            role === "admin" ||
            (!!chiSei && (ids.includes(chiSei.id) || c.creatoDaId === chiSei.id));
          return {
            ids,
            aggiungi: dentro ? (p: Persona) => aggiungiACompito(c, p, chiSei) : undefined,
            aggiunti: c.ancheA,
            togli: dentro ? (id: string) => togliDaCompito(c, id) : undefined,
          };
        })(),
        rimuovi: puoEliminare(c.creatoDaId)
          ? () => removeCompito(c.id)
          : undefined,
        serie: c.serieId
          ? {
              quante: contaSerieCompiti(c.serieId),
              senzaFine: c.serieSenzaFine,
              rimuoviTutte: () => removeSerieCompiti(c.serieId!),
            }
          : undefined,
      });
    });

    // Note tra persone (compaiono alla data indicata o al giorno di creazione)
    note.forEach((n) => {
      out.push({
        id: "n-" + n.id,
        tipo: "personale",
        data: new Date(n.quando || n.createdAt),
        titolo: n.testo,
        sottotitolo: `Da ${n.daNome} per ${n.aNome}`,
        cliente: n.cliente,
        personeIds: [n.aId, ...(n.daId ? [n.daId] : [])],
        personeNomi: [n.aNome, n.daNome],
        colore: colorDi(n.aId),
        proprietari: [n.aId, ...(n.daId ? [n.daId] : [])],
        fatto: n.letta,
        nonLetta: !n.letta,
        completa: () => segnaLetta(n.id, !n.letta),
        // Aprendo la nota si legge TUTTO il testo + mittente e data di invio.
        dettaglio: `${n.testo}\n\n— Da ${n.daNome} per ${n.aNome}, ${new Date(
          n.createdAt,
        ).toLocaleString("it-IT", {
          day: "2-digit",
          month: "2-digit",
          hour: "2-digit",
          minute: "2-digit",
        })}${n.cliente ? ` · Cliente: ${n.cliente}` : ""}`,
        creatoDaNome: n.daNome,
        nota: n,
        rimuovi: puoEliminare(n.daId) ? () => removeNota(n.id) : undefined,
      });
    });

    // L'AGENDA DEI VENDITORI (18/09/2026): si vede, non si tocca. Niente
    // trascinamento, niente «fatto», niente cestino: per lavorarci si va
    // in Vendite col pulsante della scheda. Il colore non c'è apposta —
    // la pastiglia azzurra tratteggiata dice «questo è dell'altro
    // calendario».
    vendite.forEach((v) => {
      out.push({
        id: v.id,
        riferimentoId: v.step.id,
        tipo: "vendita",
        data: v.data,
        durataMin: v.durataMin,
        titolo: v.titolo,
        sottotitolo: v.sottotitolo,
        proprietari: v.proprietari,
        personeNomi: v.creatoDaNome ? [v.creatoDaNome] : undefined,
        fatto: v.fatto,
        creatoDaNome: v.creatoDaNome,
        href: v.href,
        hrefLabel: "Apri in Vendite",
      });
    });

    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- helper di permesso: dipendono da role/chiSei/gruppi/team
  }, [
    contatti, eventi, lavori, note, compiti, role, chiSei,
    gruppiLavoro, team, vendite,
    // la consegna del preventivo e il suo numero entrano nel calendario
    preventivi, numeriPreventivi, spostaConsegne,
  ]);

  // ── Filtri ───────────────────────────────────────────────────────────
  const filtrati = useMemo(() => {
    const q = filtroCliente.trim().toLowerCase();
    // Insieme delle persone selezionate nel pannello "Assegnato a".
    const consentiti: string[] | null =
      selMode === "tutti"
        ? null
        : selMode === "me"
          ? chiSei
            ? [chiSei.id]
            : []
          : selMode === "altri"
            ? team.filter((p) => p.id !== chiSei?.id).map((p) => p.id)
            : selIds;

    return tutti.filter((e) => {
      // le vendite hanno la loro spunta; il resto passa dai quattro filtri
      if (e.tipo === "vendita") {
        if (!ancheVendite) return false;
      } else if (!tipiAttivi.includes(e.tipo)) return false;
      if (q) {
        // La ricerca guarda TUTTO quello che c'è sull'elemento: titolo,
        // sottotitolo, cliente, note/istruzioni, persone coinvolte, chi
        // l'ha creato, telefono, link e perfino il tipo ("appuntamento").
        const testo = [
          e.titolo,
          e.sottotitolo,
          e.cliente,
          e.dettaglio,
          e.creatoDaNome,
          e.telefono,
          e.link,
          TIPO_META[e.tipo].label,
          ...(e.personeNomi ?? []),
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();
        if (!testo.includes(q)) return false;
      }
      if (consentiti) {
        // Gli elementi senza proprietario (scadenze contratti, appuntamenti
        // dell'anagrafica) restano sempre visibili.
        if (e.proprietari && e.proprietari.length > 0) {
          if (!e.proprietari.some((id) => consentiti.includes(id)))
            return false;
        }
      }
      return true;
    });
  }, [tutti, tipiAttivi, ancheVendite, filtroCliente, selMode, selIds, chiSei, team]);

  /**
   * APERTURA DALL'INDIRIZZO (18/09/2026): `/calendario?apri=<id>` porta
   * sulla settimana di quella voce e ne apre la scheda. Lo usa il
   * calendario Vendite per rimandare qui («Apri nel calendario di
   * produzione»). Si legge una volta sola, appena le voci ci sono.
   */
  // Stato aggiustato DURANTE il disegno (come i filtri di Vendite): le voci
  // arrivano dopo il primo passaggio, e quando la voce cercata c'è si
  // salta lì una volta sola. L'indirizzo si legge solo nel browser.
  const [apertoDaIndirizzo, setApertoDaIndirizzo] = useState("");
  const daAprire =
    typeof window === "undefined"
      ? ""
      : (new URLSearchParams(window.location.search).get("apri") ?? "");
  if (daAprire && daAprire !== apertoDaIndirizzo) {
    const e = tutti.find((x) => x.id === daAprire);
    if (e) {
      setApertoDaIndirizzo(daAprire);
      setAncora(inizioGiorno(e.data));
      setVista("settimana");
      setSchedaId(e.id);
    }
  }

  const delGiorno = (d: Date) =>
    filtrati
      .filter((e) => stessoGiorno(e.data, d))
      .sort((a, b) => a.data.getTime() - b.data.getTime());

  // ── Intervallo della vista ───────────────────────────────────────────
  const giorniVista: Date[] = useMemo(() => {
    if (vista === "giorno") return [ancora];
    if (vista === "3giorni") return [0, 1, 2].map((n) => addGiorni(ancora, n));
    if (vista === "settimana") {
      const lun = inizioSettimana(ancora);
      return Array.from({ length: 7 }, (_, i) => addGiorni(lun, i));
    }
    return []; // mese: gestito a parte
  }, [vista, ancora]);

  const naviga = (dir: 1 | -1) => {
    if (vista === "giorno") setAncora(addGiorni(ancora, dir));
    else if (vista === "3giorni") setAncora(addGiorni(ancora, 3 * dir));
    else if (vista === "settimana") setAncora(addGiorni(ancora, 7 * dir));
    else {
      const m = new Date(ancora);
      m.setMonth(m.getMonth() + dir);
      setAncora(inizioGiorno(m));
    }
  };

  const titoloPeriodo =
    vista === "mese"
      ? ancora.toLocaleDateString("it-IT", { month: "long", year: "numeric" })
      : vista === "giorno"
        ? fmtGiorno(ancora)
        : `${fmtGiornoBreve(giorniVista[0])} — ${fmtGiornoBreve(giorniVista[giorniVista.length - 1])}`;

  const toggleTipo = (t: TipoCal) =>
    setTipiAttivi((prev) =>
      prev.includes(t) ? prev.filter((x) => x !== t) : [...prev, t],
    );

  // Se nel pannello di destra è selezionata UNA sola persona, stai guardando
  // il suo calendario: quello che inserisci nasce assegnato a lei. Con più
  // persone (o "Tutti") non si capirebbe a chi darlo, e resta tuo.
  const personaScelta: Persona | null =
    selMode === "custom" && selIds.length === 1
      ? (team.find((p) => p.id === selIds[0]) ?? null)
      : selMode === "me"
        ? chiSei
        : null;

  return (
    <div className="space-y-2">
      {/* Intestazione */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-lg font-semibold text-slate-900">Calendario</h1>
          <p className="text-xs text-slate-500">
            {nuovo !== ""
              ? "Stai registrando: compila e salva."
              : `${chiSei ? `Ciao ${chiSei.nome} — ` : ""}impegni personali, task, compiti e scadenze in un posto solo.`}
          </p>
        </div>
        {/* Niente pulsanti "+": si registra cliccando sul calendario. */}
        {nuovo === "" && (
          <span className="hidden text-xs text-slate-400 sm:block">
            Clicca su un orario o sulla banda di un giorno per registrare
          </span>
        )}
      </div>

      {/* Mentre registri il calendario sparisce: come nelle anagrafiche, o
          l'elenco o la scheda — vedere la griglia sotto confondeva. */}
      {nuovo !== "" && (
        <button
          type="button"
          onClick={() => {
            setNuovo("");
            setDataNuovo(undefined);
          }}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-500 hover:text-slate-800"
        >
          <ChevronLeft className="h-4 w-4" /> Torna al calendario
        </button>
      )}

      {/* Scelta del tipo DENTRO la registrazione: clicchi il calendario e
          decidi qui cosa stai inserendo. */}
      {nuovo !== "" && (
        <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2">
          <span className="mr-1 text-xs font-medium text-slate-500">
            Registra come:
          </span>
          {(
            [
              ["personale", "📅 Personale"],
              ["compito", "✅ Compito"],
            ] as const
          ).map(([t, label]) => (
            <button
              key={t}
              type="button"
              onClick={() => setNuovo(t)}
              className={cn(
                "rounded-full border px-3 py-1 text-xs font-medium transition-colors",
                nuovo === t
                  ? "border-slate-900 bg-slate-900 text-white"
                  : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50",
              )}
            >
              {label}
            </button>
          ))}
          <button
            type="button"
            onClick={() => {
              setNuovo("");
              setDataNuovo(undefined);
            }}
            aria-label="Chiudi registrazione"
            className="ml-auto grid h-6 w-6 place-items-center rounded-md text-slate-400 hover:bg-slate-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Form di creazione rapida (data precompilata se arrivi dal "+" di un
          giorno). Se nel pannello "Calendario" c'è UNA sola persona scelta,
          quello che inserisci nasce già assegnato a lei: è così che si mette
          qualcosa nel calendario di un altro. */}
      {nuovo === "personale" && (
        <NuovoAppuntamentoForm
          // cambiando persona nel pannello il modulo si riapre già suo
          key={personaScelta?.id ?? "io"}
          dataIniziale={dataNuovo}
          perPersona={personaScelta}
          onDone={() => {
            setNuovo("");
            setDataNuovo(undefined);
          }}
        />
      )}
      {nuovo === "compito" && (
        <NuovoCompitoForm
          key={personaScelta?.id ?? "io"}
          dataIniziale={dataNuovo}
          perPersona={personaScelta}
          onDone={() => {
            setNuovo("");
            setDataNuovo(undefined);
          }}
        />
      )}

      {/* Da qui in giù c'è il calendario vero: mentre registri non si vede. */}
      {nuovo === "" && (
        <>
      {/* Barra vista + periodo + navigazione: tutto su UNA riga, per non
          mangiare altezza al calendario. */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex gap-1">
          {VISTE.map((v) => (
            <button
              key={v.key}
              type="button"
              onClick={() => setVista(v.key)}
              className={cn(
                "rounded-full border px-2.5 py-0.5 text-xs font-medium",
                vista === v.key
                  ? "border-slate-900 bg-slate-900 text-white"
                  : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50",
              )}
            >
              {v.label}
            </button>
          ))}
        </div>
        {/* il periodo mostrato sta qui in mezzo, non su una riga sua */}
        <div className="order-last w-full text-xs font-medium capitalize text-slate-700 sm:order-none sm:w-auto">
          {titoloPeriodo}
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => naviga(-1)}
            aria-label="Periodo precedente"
            className="grid h-7 w-7 place-items-center rounded-lg border border-slate-200 text-slate-500 hover:bg-slate-50"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => setAncora(inizioGiorno(new Date()))}
            className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-50"
          >
            Oggi
          </button>
          <button
            type="button"
            onClick={() => naviga(1)}
            aria-label="Periodo successivo"
            className="grid h-7 w-7 place-items-center rounded-lg border border-slate-200 text-slate-500 hover:bg-slate-50"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Filtri + ricerca: anche questi su una riga sola */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex flex-wrap gap-1.5">
          {TIPI_PRODUZIONE.map((t) => {
            const M = TIPO_META[t];
            const on = tipiAttivi.includes(t);
            return (
              <button
                key={t}
                type="button"
                onClick={() => toggleTipo(t)}
                className={cn(
                  "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-medium",
                  on
                    ? "border-slate-900 bg-slate-900 text-white"
                    : "border-slate-200 bg-white text-slate-400",
                )}
              >
                <M.icon className="h-3 w-3" />
                {M.label}
              </button>
            );
          })}
          {/* L'ALTRO CALENDARIO (18/09/2026): la spunta a parte, tratteggiata
              come le sue voci, che fa vedere gli appuntamenti dei venditori
              in mezzo ai propri — solo per guardare. Resta ricordata. */}
          <button
            type="button"
            onClick={() => setAncheVendite(!ancheVendite)}
            title="Mostra anche gli appuntamenti del calendario Vendite (solo per guardare: si lavorano da Vendite)"
            className={cn(
              "ml-1 inline-flex items-center gap-1 rounded-full border border-dashed px-2 py-0.5 text-xs font-medium",
              ancheVendite
                ? "border-sky-700 bg-sky-700 text-white"
                : "border-slate-300 bg-white text-slate-400",
            )}
          >
            <TrendingUp className="h-3 w-3" />
            Anche le vendite
          </button>
        </div>
        {/* Il filtro "priorità" è stato tolto: nessuno degli elementi che
            finiscono in calendario ne ha una (la mettevi solo col vecchio
            "Assegna lavoro", che non c'è più). */}
        <input
          value={filtroCliente}
          onChange={(e) => setFiltroCliente(e.target.value)}
          placeholder="Cerca in tutto il calendario…"
          className="input max-w-[14rem] py-1 text-xs"
        />
      </div>

      {/* Corpo calendario + pannello "Assegnato a" (stile vtenext) */}
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1 space-y-3">
          {/* Su mobile il pannello diventa una riga di chips */}
          <div className="lg:hidden">
            <PannelloAssegnatoA
              team={team}
              chiSei={chiSei}
              selMode={selMode}
              selIds={selIds}
              setSelMode={setSelMode}
              setSelIds={setSelIds}
              compatto
            />
          </div>

          {vista === "mese" ? (
            <VistaMese
              ancora={ancora}
              eventiDi={delGiorno}
              onGiorno={(d) => {
                setAncora(d);
                setVista("giorno");
              }}
              onApri={(e) => setSchedaId(e.id)}
            />
          ) : (
            <GrigliaOraria
              giorni={giorniVista}
              eventiDi={delGiorno}
              onNuovo={apriNuovo}
              onApri={(e) => setSchedaId(e.id)}
              onDuplica={(e) => setDuplicaEv(e)}
            />
          )}
        </div>

        {/* larga quanto bastano i nomi: lo spazio che avanza va ai giorni */}
        <div className="hidden w-40 shrink-0 lg:block">
          <PannelloAssegnatoA
            team={team}
            chiSei={chiSei}
            selMode={selMode}
            selIds={selIds}
            setSelMode={setSelMode}
            setSelIds={setSelIds}
          />
        </div>
      </div>
        </>
      )}

      {/* l'anteprima al passaggio del mouse (25/09/2026) */}
      <AnteprimaCalendario />

      {/* Scheda evento (popup stile Outlook) — dati sempre freschi dallo store */}
      {(() => {
        // fra i visibili; se no fra tutti (aperta dall'indirizzo con un
        // filtro che la nasconderebbe)
        const ev = schedaId
          ? (filtrati.find((x) => x.id === schedaId) ??
            tutti.find((x) => x.id === schedaId))
          : null;
        return ev ? (
          <SchedaEvento e={ev} onClose={() => setSchedaId(null)} />
        ) : null;
      })()}

      {/* PERCHÉ L'HAI SPOSTATO? Compare dopo, in basso, e non blocca
          niente: lo spostamento è già avvenuto. Scrivere è facoltativo —
          ma quando qualcuno scrive, resta. */}
      {ultimaModifica && (
        <PerchéModificato
          dati={ultimaModifica}
          onChiudi={() => setUltimaModifica(null)}
        />
      )}

      {/* La finestrella del DUPLICA (tasto destro su uno step) */}
      {duplicaEv?.step && !duplicaEv.evento && (
        <div
          className="fixed inset-0 z-50 grid place-items-center bg-black/30 p-4"
          onClick={() => setDuplicaEv(null)}
        >
          <div
            className="w-full max-w-md rounded-xl bg-white p-4 shadow-2xl"
            onClick={(ev) => ev.stopPropagation()}
          >
            <div className="mb-2 flex items-start justify-between gap-2">
              <h3 className="min-w-0 text-sm font-semibold text-slate-900">
                <Copy className="mr-1 inline h-4 w-4 text-slate-400" />
                {duplicaEv.step.step.testo}
              </h3>
              <button
                type="button"
                onClick={() => setDuplicaEv(null)}
                aria-label="Chiudi"
                className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <DuplicaStepForm
              lavoro={duplicaEv.step.lavoro}
              step={duplicaEv.step.step}
              onFatto={() => setDuplicaEv(null)}
            />
          </div>
        </div>
      )}

      {/* Lo stesso, per un APPUNTAMENTO (24/09/2026, richiesta dell'utente:
          «tutto ciò che va a calendario si deve poter duplicare»). */}
      {duplicaEv?.evento && (
        <div
          className="fixed inset-0 z-50 grid place-items-center bg-black/30 p-4"
          onClick={() => setDuplicaEv(null)}
        >
          <div
            className="w-full max-w-md rounded-xl bg-white p-4 shadow-2xl"
            onClick={(ev) => ev.stopPropagation()}
          >
            <div className="mb-2 flex items-start justify-between gap-2">
              <h3 className="min-w-0 text-sm font-semibold text-slate-900">
                <Copy className="mr-1 inline h-4 w-4 text-slate-400" />
                {duplicaEv.evento.titolo}
              </h3>
              <button
                type="button"
                onClick={() => setDuplicaEv(null)}
                aria-label="Chiudi"
                className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <DuplicaAppuntamentoForm
              evento={duplicaEv.evento}
              onFatto={() => setDuplicaEv(null)}
            />
          </div>
        </div>
      )}

      {/* E lo stesso per un COMPITO (24/09/2026). */}
      {duplicaEv?.compito && !duplicaEv.evento && !duplicaEv.step && (
        <div
          className="fixed inset-0 z-50 grid place-items-center bg-black/30 p-4"
          onClick={() => setDuplicaEv(null)}
        >
          <div
            className="w-full max-w-md rounded-xl bg-white p-4 shadow-2xl"
            onClick={(ev) => ev.stopPropagation()}
          >
            <div className="mb-2 flex items-start justify-between gap-2">
              <h3 className="min-w-0 text-sm font-semibold text-slate-900">
                <Copy className="mr-1 inline h-4 w-4 text-slate-400" />
                {duplicaEv.compito.titolo}
              </h3>
              <button
                type="button"
                onClick={() => setDuplicaEv(null)}
                aria-label="Chiudi"
                className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <DuplicaCompitoForm
              compito={duplicaEv.compito}
              onFatto={() => setDuplicaEv(null)}
            />
          </div>
        </div>
      )}

      {/* E per una NOTA (25/09/2026): anche le note vanno a calendario. */}
      {duplicaEv?.nota && (
        <div
          className="fixed inset-0 z-50 grid place-items-center bg-black/30 p-4"
          onClick={() => setDuplicaEv(null)}
        >
          <div
            className="w-full max-w-md rounded-xl bg-white p-4 shadow-2xl"
            onClick={(ev) => ev.stopPropagation()}
          >
            <div className="mb-2 flex items-start justify-between gap-2">
              <h3 className="min-w-0 text-sm font-semibold text-slate-900">
                <Copy className="mr-1 inline h-4 w-4 text-slate-400" />
                {duplicaEv.nota.testo.slice(0, 80)}
              </h3>
              <button
                type="button"
                onClick={() => setDuplicaEv(null)}
                aria-label="Chiudi"
                className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <DuplicaNotaForm
              nota={duplicaEv.nota}
              onFatto={() => setDuplicaEv(null)}
            />
          </div>
        </div>
      )}
    </div>
  );
}

/**
 * Copia un compito su un'altra scadenza, e volendo su un'altra persona.
 * La copia nasce da fare e con le check-list tutte da spuntare: il lavoro
 * di quella di prima non si porta dietro.
 */
function DuplicaCompitoForm({
  compito,
  onFatto,
}: {
  compito: Compito;
  onFatto: () => void;
}) {
  const team = useTeam();
  const [entro, setEntro] = useState(
    new Date(compito.entroData).toISOString().slice(0, 10),
  );
  const [chi, setChi] = useState(compito.assegnatoA ?? "");
  const [errore, setErrore] = useState("");

  return (
    <div className="space-y-2.5">
      <p className="text-xs text-slate-500">
        Se ne fa una copia con un&apos;altra scadenza. Quella di adesso resta
        dov&apos;è, e la copia nasce da fare.
      </p>
      <label className="block">
        <span className="mb-1 block text-[11px] font-medium text-slate-500">
          Da fare entro
        </span>
        <input
          type="date"
          value={entro}
          onChange={(ev) => {
            setEntro(ev.target.value);
            if (errore) setErrore("");
          }}
          className={cn("input text-sm", errore && "border-red-400")}
          aria-label="Scadenza della copia"
        />
      </label>
      <label className="block">
        <span className="mb-1 block text-[11px] font-medium text-slate-500">
          A chi
        </span>
        <select
          value={chi}
          onChange={(ev) => setChi(ev.target.value)}
          className="input text-sm"
          aria-label="A chi va la copia"
        >
          <option value="">— nessuno —</option>
          {team.map((p) => (
            <option key={p.id} value={p.id}>
              {p.nome}
            </option>
          ))}
        </select>
      </label>
      {errore && <p className="text-xs font-medium text-red-600">{errore}</p>}
      <div className="flex items-center justify-end gap-2 pt-1">
        <button
          type="button"
          onClick={onFatto}
          className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50"
        >
          Annulla
        </button>
        <button
          type="button"
          onClick={() => {
            if (!entro) {
              setErrore("Scegli entro quando va fatta la copia.");
              return;
            }
            const persona = team.find((p) => p.id === chi);
            duplicaCompito(compito.id, {
              // come fa il modulo del compito: la data del campo si legge
              // così com'è, senza farle attraversare il fuso
              entroData: new Date(entro).toISOString(),
              assegnatoA: persona?.id,
              assegnatoNome: persona?.nome,
            });
            onFatto();
          }}
          className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800"
        >
          Duplica
        </button>
      </div>
    </div>
  );
}

/**
 * Copia una nota su un altro giorno, e volendo a un'altra persona. La
 * copia nasce da leggere: il destinatario la ritrova come una nota nuova.
 */
function DuplicaNotaForm({
  nota,
  onFatto,
}: {
  nota: Nota;
  onFatto: () => void;
}) {
  const team = useTeam();
  const origine = perInputLocale(new Date(nota.quando || nota.createdAt));
  const [giorno, setGiorno] = useState(origine.slice(0, 10));
  const [chi, setChi] = useState(nota.aId);
  const [errore, setErrore] = useState("");

  return (
    <div className="space-y-2.5">
      <p className="text-xs text-slate-500">
        Se ne fa una copia su un altro giorno. Quella di adesso resta
        dov&apos;è, e la copia arriva da leggere.
      </p>
      <label className="block">
        <span className="mb-1 block text-[11px] font-medium text-slate-500">
          Giorno della copia
        </span>
        <input
          type="date"
          value={giorno}
          onChange={(ev) => {
            setGiorno(ev.target.value);
            if (errore) setErrore("");
          }}
          className={cn("input text-sm", errore && "border-red-400")}
          aria-label="Giorno della copia"
        />
      </label>
      <label className="block">
        <span className="mb-1 block text-[11px] font-medium text-slate-500">
          Per chi
        </span>
        <select
          value={chi}
          onChange={(ev) => setChi(ev.target.value)}
          className="input text-sm"
          aria-label="Per chi è la copia"
        >
          {!team.some((p) => p.id === nota.aId) && (
            <option value={nota.aId}>{nota.aNome}</option>
          )}
          {team.map((p) => (
            <option key={p.id} value={p.id}>
              {p.nome}
            </option>
          ))}
        </select>
      </label>
      {errore && <p className="text-xs font-medium text-red-600">{errore}</p>}
      <div className="flex items-center justify-end gap-2 pt-1">
        <button
          type="button"
          onClick={onFatto}
          className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50"
        >
          Annulla
        </button>
        <button
          type="button"
          onClick={() => {
            if (!giorno) {
              setErrore("Scegli il giorno della copia.");
              return;
            }
            const persona = team.find((p) => p.id === chi);
            duplicaNota(nota.id, {
              // cambia il giorno, l'ora resta quella dell'originale
              quando: new Date(giorno + origine.slice(10)).toISOString(),
              aId: persona?.id ?? nota.aId,
              aNome: persona?.nome ?? nota.aNome,
            });
            onFatto();
          }}
          className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800"
        >
          Duplica
        </button>
      </div>
    </div>
  );
}

/**
 * Copia un appuntamento su un altro giorno e orario. La copia nasce da
 * fare e fuori dalla serie dell'originale: se no, cancellando la serie
 * sparirebbe anche lei. Titolo, partecipanti, argomento e note se li
 * porta dietro; giorno, ora e durata si decidono qui.
 */
function DuplicaAppuntamentoForm({
  evento,
  onFatto,
}: {
  evento: Evento;
  onFatto: () => void;
}) {
  const [quando, setQuando] = useState(
    perInputLocale(new Date(evento.quando)),
  );
  const [minuti, setMinuti] = useState(durataEvento(evento));
  const [errore, setErrore] = useState("");
  // CHI LO FA (12/10/2026, richiesta dell'utente): «se Kristal duplica un
  // appuntamento di un altro e poi ci va a fare delle attività» le ore della
  // copia devono essere sue. Di base la copia va a chi duplica; volendo,
  // resta alle stesse persone dell'originale o va a un altro.
  const team = useTeam();
  const chiSei = useChiSei();
  const nomiOriginale = (evento.personaNomi ?? []).join(", ");
  const [chi, setChi] = useState(chiSei?.id ?? "__originale");

  return (
    <div className="space-y-2.5">
      <p className="text-xs text-slate-500">
        Se ne fa una copia su un altro giorno o a un altro orario. Quella di
        adesso resta dov&apos;è.
      </p>
      <label className="block">
        <span className="mb-1 block text-[11px] font-medium text-slate-500">
          Giorno e ora della copia
        </span>
        <input
          type="datetime-local"
          value={quando}
          onChange={(ev) => {
            setQuando(ev.target.value);
            if (errore) setErrore("");
          }}
          className={cn("input text-sm", errore && "border-red-400")}
          aria-label="Giorno e ora della copia"
        />
      </label>
      <ScegliDurata minuti={minuti} onCambia={setMinuti} />
      <label className="block">
        <span className="mb-1 block text-[11px] font-medium text-slate-500">
          Chi lo fa <span className="text-slate-400">(le ore vanno a lui)</span>
        </span>
        <select
          value={chi}
          onChange={(ev) => setChi(ev.target.value)}
          className="input text-sm"
          aria-label="Chi fa la copia"
        >
          <option value="__originale">
            Come l&apos;originale{nomiOriginale ? `: ${nomiOriginale}` : ""}
          </option>
          {team.map((p) => (
            <option key={p.id} value={p.id}>
              {p.nome}
            </option>
          ))}
        </select>
      </label>
      {errore && <p className="text-xs font-medium text-red-600">{errore}</p>}
      <div className="flex items-center justify-end gap-2 pt-1">
        <button
          type="button"
          onClick={onFatto}
          className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50"
        >
          Annulla
        </button>
        <button
          type="button"
          onClick={() => {
            if (!quando) {
              setErrore("Scegli il giorno e l'ora della copia.");
              return;
            }
            const persona = team.find((p) => p.id === chi);
            duplicaEvento(evento.id, {
              quando: new Date(quando).toISOString(),
              minuti,
              ...(persona
                ? { personaIds: [persona.id], personaNomi: [persona.nome] }
                : {}),
            });
            onFatto();
          }}
          className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800"
        >
          Duplica
        </button>
      </div>
    </div>
  );
}

// Le tre voci fisse del pannello: A Me · Tutti · Agli Altri.
function VoceSpeciale({
  label,
  mode,
  attivo,
  compatto,
  onScegli,
}: {
  label: string;
  mode: "me" | "tutti" | "altri";
  attivo: boolean;
  compatto: boolean;
  onScegli: () => void;
}) {
  return (
    <label
      className={cn(
        "flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 text-xs font-medium",
        attivo ? "bg-slate-900 text-white" : "text-slate-600 hover:bg-slate-100",
        compatto && "shrink-0 border border-slate-200 bg-white",
        compatto && attivo && "border-slate-900 bg-slate-900",
      )}
      title={mode}
    >
      <input
        type="checkbox"
        checked={attivo}
        onChange={onScegli}
        className="h-3.5 w-3.5 rounded border-slate-300"
      />
      {label}
    </label>
  );
}

// ── Pannello "Calendario" (stile vtenext): di CHI stai guardando il
// calendario, coi colori delle persone. Scegliendone una sola, quello che
// inserisci nasce assegnato a lei. ──────────────────────────────────────
function PannelloAssegnatoA({
  team,
  chiSei,
  selMode,
  selIds,
  setSelMode,
  setSelIds,
  compatto = false,
}: {
  team: Persona[];
  chiSei: Persona | null;
  selMode: "tutti" | "me" | "altri" | "custom";
  selIds: string[];
  setSelMode: (m: "tutti" | "me" | "altri" | "custom") => void;
  setSelIds: (ids: string[]) => void;
  compatto?: boolean;
}) {
  const togglePersona = (id: string) => {
    const base = selMode === "custom" ? selIds : [];
    const next = base.includes(id)
      ? base.filter((x) => x !== id)
      : [...base, id];
    if (next.length === 0) setSelMode("tutti");
    else {
      setSelMode("custom");
      setSelIds(next);
    }
  };

  const attivoPersona = (id: string) =>
    selMode === "custom"
      ? selIds.includes(id)
      : selMode === "me"
        ? id === chiSei?.id
        : selMode === "altri"
          ? id !== chiSei?.id
          : false;

  const speciale = (label: string, mode: "me" | "tutti" | "altri") => (
    <VoceSpeciale
      key={mode}
      label={label}
      mode={mode}
      attivo={selMode === mode}
      compatto={compatto}
      onScegli={() => setSelMode(selMode === mode ? "tutti" : mode)}
    />
  );

  const contenuto = (
    <>
      {chiSei && speciale("A Me", "me")}
      {speciale("Tutti", "tutti")}
      {chiSei && speciale("Agli Altri", "altri")}
      {!compatto && <div className="my-1 border-t border-slate-100" />}
      {team.map((p) => (
        <label
          key={p.id}
          className={cn(
            "flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 text-xs font-medium",
            attivoPersona(p.id)
              ? "bg-slate-100 text-slate-900"
              : "text-slate-600 hover:bg-slate-50",
            compatto && "shrink-0 border border-slate-200 bg-white",
          )}
        >
          <input
            type="checkbox"
            checked={attivoPersona(p.id)}
            onChange={() => togglePersona(p.id)}
            className="h-3.5 w-3.5 rounded border-slate-300"
          />
          <span
            className="h-3 w-3 shrink-0 rounded-full"
            style={{ backgroundColor: colorePersona(p) }}
          />
          <span className="truncate">{p.nome}</span>
        </label>
      ))}
    </>
  );

  if (compatto) {
    return (
      <div className="flex gap-1.5 overflow-x-auto pb-1">{contenuto}</div>
    );
  }
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-2">
      {/* Si chiama "Calendario" e basta: è la scelta di CHI stai guardando —
          e, se ne scegli una sola, di chi riceverà quello che inserisci. */}
      <span className="block px-2 pb-1 pt-0.5 text-[10px] font-semibold uppercase tracking-wide text-slate-400">
        Calendario
      </span>
      <div className="space-y-0.5">{contenuto}</div>
    </div>
  );
}

// ── Vista mese ──────────────────────────────────────────────────────────
function VistaMese({
  ancora,
  eventiDi,
  onGiorno,
  onApri,
}: {
  ancora: Date;
  eventiDi: (d: Date) => EventoCal[];
  onGiorno: (d: Date) => void;
  onApri: (e: EventoCal) => void;
}) {
  const primoDelMese = new Date(ancora.getFullYear(), ancora.getMonth(), 1);
  const inizio = inizioSettimana(primoDelMese);
  const celle = Array.from({ length: 42 }, (_, i) => addGiorni(inizio, i));
  const oggi = inizioGiorno(new Date());

  /**
   * ⬅️➡️ SI TRASCINA ANCHE NEL MESE (11/09/2026, richiesta dell'utente).
   *
   * Nelle viste a ore si sposta solo dentro i giorni che si vedono: per
   * portare un appuntamento due settimane più in là bisognava aprirlo e
   * riscrivere la data. Qui invece il mese intero è davanti agli occhi, e
   * basta portare la riga sulla casella giusta.
   *
   * Dove si è mollato lo dice il DOM, non un conto sui pixel: ogni casella
   * porta scritto il suo giorno e al rilascio si guarda cosa c'è sotto il
   * dito. Così righe alte diverse, mesi da cinque o sei settimane e schermi
   * stretti non spostano niente di traverso. L'ora resta quella: cambia
   * solo il giorno.
   */
  // ⚠️ la chiave del giorno si calcola sull'ora DI CASA, non su quella di
  // Greenwich: `chiaveGiorno` usa toISOString e in Italia, a mezzanotte,
  // tornerebbe il giorno prima — è il difetto che l'08/09 aveva fatto
  // perdere un giorno a ogni spostamento
  const giornoDi = (d: Date) => perInputLocale(d).slice(0, 10);
  const [trascinato, setTrascinato] = useState<string | null>(null);
  const [sopra, setSopra] = useState<string | null>(null);
  const [avviso, setAvviso] = useState("");
  const partenza = useRef<{
    x: number;
    y: number;
    mosso: boolean;
    /** preso col dito: lo spostamento chiede conferma (12/10/2026) */
    tocco: boolean;
  } | null>(null);

  const giornoSotto = (x: number, y: number): string | null => {
    const el = document.elementFromPoint(x, y);
    const cella = el?.closest("[data-giorno]") as HTMLElement | null;
    return cella?.dataset.giorno ?? null;
  };

  const prendi = (ev: React.PointerEvent, e: EventoCal) => {
    if (ev.button !== 0 || !e.sposta) return;
    partenza.current = {
      x: ev.clientX,
      y: ev.clientY,
      mosso: false,
      tocco: ev.pointerType !== "mouse",
    };
    setTrascinato(e.id);
    setAvviso("");
    try {
      (ev.currentTarget as HTMLElement).setPointerCapture(ev.pointerId);
    } catch {
      // niente: il trascinamento funziona comunque
    }
  };

  const muovi = (ev: React.PointerEvent, e: EventoCal) => {
    const p = partenza.current;
    if (!p || trascinato !== e.id) return;
    if (!p.mosso && Math.abs(ev.clientX - p.x) + Math.abs(ev.clientY - p.y) > 5)
      p.mosso = true;
    if (p.mosso) setSopra(giornoSotto(ev.clientX, ev.clientY));
  };

  const molla = (ev: React.PointerEvent, e: EventoCal, suo: string) => {
    const p = partenza.current;
    partenza.current = null;
    setTrascinato(null);
    setSopra(null);
    if (!p) return;
    // fermo dov'era: era un clic, si apre la scheda
    if (!p.mosso) {
      onApri(e);
      return;
    }
    const arrivo = giornoSotto(ev.clientX, ev.clientY);
    if (!arrivo || arrivo === suo) return;
    const [a, m, g] = arrivo.split("-").map(Number);
    const nuova = new Date(e.data);
    nuova.setFullYear(a, m - 1, g);
    void confermaSpostamento(p.tocco, e.titolo, quandoLeggibile(nuova, false)).then(
      (ok) => {
        if (ok) setAvviso(e.sposta?.(nuova) ?? "");
      },
    );
  };

  return (
    <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
      <div className="grid grid-cols-7 border-b border-slate-100 text-center text-[11px] font-medium text-slate-400">
        {["Lun", "Mar", "Mer", "Gio", "Ven", "Sab", "Dom"].map((g) => (
          <div key={g} className="py-1.5">
            {g}
          </div>
        ))}
      </div>
      {/* dove si è mollato fuori posto, o un rifiuto (es. oltre la consegna) */}
      {avviso && (
        <div className="flex items-center justify-between gap-2 border-b border-red-200 bg-red-50 px-3 py-1.5 text-xs font-medium text-red-700">
          {avviso}
          <button
            type="button"
            onClick={() => setAvviso("")}
            aria-label="Chiudi avviso"
            className="rounded p-0.5 hover:bg-red-100"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
      <div className="grid grid-cols-7">
        {celle.map((d) => {
          const ev = eventiDi(d);
          const fuoriMese = d.getMonth() !== ancora.getMonth();
          const isOggi = stessoGiorno(d, oggi);
          const chiave = giornoDi(d);
          return (
            <div
              key={d.toISOString()}
              role="button"
              tabIndex={0}
              data-giorno={chiave}
              onClick={() => onGiorno(d)}
              onKeyDown={(k) => k.key === "Enter" && onGiorno(d)}
              className={cn(
                "min-h-16 cursor-pointer border-b border-r border-slate-100 p-1 text-left align-top hover:bg-slate-50",
                fuoriMese && "bg-slate-50/60 text-slate-300",
                // la casella sotto il dito mentre si trascina
                sopra === chiave && trascinato && "bg-blue-50 ring-1 ring-inset ring-blue-300",
              )}
            >
              <span
                className={cn(
                  "grid h-6 w-6 place-items-center rounded-full text-xs",
                  isOggi
                    ? "bg-slate-900 font-semibold text-white"
                    : "text-slate-600",
                )}
              >
                {d.getDate()}
              </span>
              <div className="mt-0.5 space-y-0.5">
                {ev.slice(0, 3).map((e) => (
                  <button
                    key={e.id}
                    type="button"
                    // si prende e si porta su un altro giorno; senza
                    // spostarsi è un clic e apre la scheda (vedi `molla`)
                    onPointerDown={(k) => {
                      k.stopPropagation();
                      prendi(k, e);
                    }}
                    onPointerMove={(k) => muovi(k, e)}
                    onPointerUp={(k) => {
                      k.stopPropagation();
                      molla(k, e, chiave);
                    }}
                    onPointerCancel={() => {
                      partenza.current = null;
                      setTrascinato(null);
                      setSopra(null);
                    }}
                    onClick={(k) => k.stopPropagation()}
                    {...passaggio(e)}
                    className={cn(
                      "block w-full truncate rounded px-1 text-left text-[10px] leading-4 hover:opacity-80",
                      e.colore ? "text-white" : TIPO_META[e.tipo].badge,
                      e.fatto && "line-through opacity-50",
                      e.sposta && "cursor-grab active:cursor-grabbing",
                      trascinato === e.id && "opacity-60 ring-1 ring-slate-900",
                    )}
                    style={e.colore ? { backgroundColor: e.colore } : undefined}
                  >
                    {e.titolo}
                  </button>
                ))}
                {ev.length > 3 && (
                  <div className="px-1 text-[10px] text-slate-400">
                    +{ev.length - 3}
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ── Griglia oraria stile Outlook (viste giorno/3gg/settimana) ───────────
// Altezza di un'ora in px. Bassa di proposito (richiesta dell'utente): così
// TUTTA la giornata, mezzanotte compresa, sta in una schermata sola e non si
// deve più scorrere in verticale. 24 × 24 = 576px di griglia.
const ORA_H = 24;

// Quanto dura un blocco: gli step portano il loro tempo di realizzo, gli
// altri impegni un blocchetto di tre quarti d'ora.
const DURATA_BASE = 45;
const durataDi = (e: EventoCal) => Math.max(15, e.durataMin ?? DURATA_BASE);
const minutiDi = (d: Date) => d.getHours() * 60 + d.getMinutes();

// Posiziona i blocchi: eventi sovrapposti si dividono la larghezza (corsie).
function posizionaEventi(eventi: EventoCal[]) {
  const ordinati = [...eventi].sort(
    (a, b) => a.data.getTime() - b.data.getTime(),
  );
  const out: { e: EventoCal; lane: number; lanes: number }[] = [];
  let cluster: { e: EventoCal; lane: number }[] = [];
  let fineCluster = -1;
  const flush = () => {
    if (cluster.length === 0) return;
    const lanes = Math.max(...cluster.map((x) => x.lane + 1));
    cluster.forEach((x) => out.push({ e: x.e, lane: x.lane, lanes }));
    cluster = [];
  };
  for (const e of ordinati) {
    const start = minutiDi(e.data);
    if (cluster.length && start >= fineCluster) flush();
    const occupate = new Set(
      cluster
        .filter((x) => minutiDi(x.e.data) + durataDi(x.e) > start)
        .map((x) => x.lane),
    );
    let lane = 0;
    while (occupate.has(lane)) lane++;
    cluster.push({ e, lane });
    fineCluster = Math.max(fineCluster, start + durataDi(e));
  }
  flush();
  return out;
}

// Intestazione colonna giorno: solo la data. Per registrare qualcosa si
// tocca la banda del giorno o l'orario nella griglia sotto.
function IntestazioneGiorno({
  data,
  isOggi,
}: {
  data: Date;
  isOggi: boolean;
}) {
  return (
    <div
      className={cn(
        "flex items-center justify-between gap-1 border-l border-slate-100 px-2 py-1.5",
        isOggi ? "bg-blue-600" : "bg-slate-50",
      )}
    >
      <span
        className={cn(
          "truncate text-xs font-semibold capitalize",
          isOggi ? "text-white" : "text-slate-700",
        )}
      >
        {fmtGiornoBreve(data)}
        {isOggi && <span className="ml-1 font-normal">· oggi</span>}
      </span>
      {/* Niente "+" qui: per registrare qualcosa si tocca la banda del
          giorno o direttamente l'orario nella griglia sotto. */}
    </div>
  );
}

function GrigliaOraria({
  giorni,
  eventiDi,
  onNuovo,
  onApri,
  onDuplica,
}: {
  giorni: Date[];
  eventiDi: (d: Date) => EventoCal[];
  onNuovo: (
    tipo: "personale" | "task" | "compito",
    data?: Date,
    ora?: string,
  ) => void;
  onApri: (e: EventoCal) => void;
  /** tasto destro su uno step: apre la finestrella del duplica */
  onDuplica: (e: EventoCal) => void;
}) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const [adesso, setAdesso] = useState(() => new Date());

  // Linea "adesso" aggiornata ogni minuto; all'apertura scrolla sulle 07:00.
  useEffect(() => {
    const t = setInterval(() => setAdesso(new Date()), 60000);
    if (scrollRef.current) scrollRef.current.scrollTop = 7 * ORA_H - 6;
    return () => clearInterval(t);
  }, []);

  const senzaOrario = (e: EventoCal) =>
    e.data.getHours() === 0 && e.data.getMinutes() === 0;
  // prima colonna un filo più larga: ci deve stare la dicitura della banda
  const colonne = `68px repeat(${giorni.length}, minmax(110px, 1fr))`;

  // ── TRASCINAMENTO E ALLARGAMENTO ─────────────────────────────────────
  // Si prende il blocco e lo si porta dove serve (anche in un altro
  // giorno); tirando il bordo di sotto si cambia il tempo di lavoro, a
  // mezz'ore. Funziona col mouse e col dito (pointer events).
  const grigliaRef = useRef<HTMLDivElement>(null);
  // quale giorno ha la banda alta aperta per intero (uno alla volta)
  const [giornoEsteso, setGiornoEsteso] = useState<string | null>(null);
  const [trascina, setTrascina] = useState<{
    id: string;
    /** sposta = blocco nella griglia · durata = bordo di sotto ·
     *  banda = compiti e scadenze in alto, che cambiano solo giorno */
    modo: "sposta" | "durata" | "banda";
    xIniziale: number;
    yIniziale: number;
    durataIniziale: number;
    /** larghezza di una colonna, misurata quando si prende il blocco */
    colonnaPx: number;
    deltaMin: number;
    deltaGiorni: number;
    durata: number;
    mosso: boolean;
    /** preso col dito: lo spostamento chiede conferma (12/10/2026) */
    tocco: boolean;
  } | null>(null);
  const [avviso, setAvviso] = useState("");

  const larghezzaColonna = () => {
    const rect = grigliaRef.current?.getBoundingClientRect();
    if (!rect) return 0;
    return (rect.width - 56) / Math.max(1, giorni.length);
  };

  const inizia = (
    ev: React.PointerEvent,
    e: EventoCal,
    modo: "sposta" | "durata" | "banda",
  ) => {
    // si trascina solo col tasto principale: il destro apre il Duplica
    if (ev.pointerType === "mouse" && ev.button !== 0) return;
    if (modo !== "durata" && !e.sposta) return;
    if (modo === "durata" && !e.ridimensiona) return;
    ev.stopPropagation();
    // Il "cattura puntatore" tiene il trascinamento anche se il dito esce dal
    // blocco. Se il browser lo rifiuta si prosegue lo stesso.
    try {
      (ev.currentTarget as HTMLElement).setPointerCapture?.(ev.pointerId);
    } catch {
      // niente: il trascinamento funziona comunque
    }
    setAvviso("");
    setTrascina({
      id: e.id,
      modo,
      xIniziale: ev.clientX,
      yIniziale: ev.clientY,
      durataIniziale: durataDi(e),
      colonnaPx: larghezzaColonna(),
      deltaMin: 0,
      deltaGiorni: 0,
      durata: durataDi(e),
      mosso: false,
      tocco: ev.pointerType !== "mouse",
    });
  };

  const muovi = (ev: React.PointerEvent, e: EventoCal) => {
    if (!trascina || trascina.id !== e.id) return;
    const dy = ev.clientY - trascina.yIniziale;
    const dx = ev.clientX - trascina.xIniziale;
    const mosso = trascina.mosso || Math.abs(dy) > 4 || Math.abs(dx) > 4;
    if (trascina.modo === "sposta" || trascina.modo === "banda") {
      const colW = trascina.colonnaPx;
      setTrascina({
        ...trascina,
        // in banda si cambia solo giorno; nella griglia anche l'ora, a
        // scatti di mezz'ora (mai orari strani tipo le 10:07)
        deltaMin:
          trascina.modo === "banda" ? 0 : Math.round((dy / ORA_H) * 2) * 30,
        deltaGiorni: colW > 0 ? Math.round(dx / colW) : 0,
        mosso,
      });
    } else {
      setTrascina({
        ...trascina,
        durata: aMezzOre(trascina.durataIniziale + (dy / ORA_H) * 60),
        mosso,
      });
    }
  };

  const concludi = (e: EventoCal) => {
    if (!trascina || trascina.id !== e.id) return;
    const t = trascina;
    setTrascina(null);
    // Non si è mosso: era un clic, quindi si apre la scheda.
    if (!t.mosso) {
      onApri(e);
      return;
    }
    if (t.modo === "durata") {
      void confermaSpostamento(
        t.tocco,
        e.titolo,
        `durata ${oreMinuti(t.durata)}`,
      ).then((ok) => {
        if (ok) e.ridimensiona?.(t.durata);
      });
      return;
    }
    const nuova = new Date(e.data);
    nuova.setDate(nuova.getDate() + t.deltaGiorni);
    nuova.setMinutes(nuova.getMinutes() + t.deltaMin);
    void confermaSpostamento(
      t.tocco,
      e.titolo,
      quandoLeggibile(nuova, t.modo !== "banda"),
    ).then((ok) => {
      if (!ok) return;
      const errore = e.sposta?.(nuova);
      setAvviso(errore ?? "");
    });
  };

  return (
    <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
      <div className="overflow-x-auto">
        {/* LARGA QUANTO SERVE AI GIORNI (28/09/2026). Prima era fissata a
            700px, ma ogni giorno vuole almeno 110px: con la settimana (68 +
            7×110 = 838) le colonne sporgevano di lato. Intestazione e banda
            dei compiti sporgevano libere, la griglia delle ore no — e sul
            telefono lo sfioramento spostava solo le ore. Ora le tre parti
            hanno la stessa larghezza e scorrono insieme. */}
        <div style={{ minWidth: 68 + giorni.length * 110 }}>
          {/* Intestazione giorni */}
          <div
            className="grid border-b border-slate-200"
            style={{ gridTemplateColumns: colonne }}
          >
            <div className="bg-slate-50" />
            {giorni.map((d) => (
              <IntestazioneGiorno key={d.toISOString()} data={d} isOggi={stessoGiorno(d, adesso)} />
            ))}
          </div>

          {/* BANDA ALTA — qui ci vanno SOLO compiti e scadenze dei progetti,
              niente orari. Fondo ambra per staccarla dalla griglia delle ore
              e dicitura esplicita, così si capisce a cosa serve. */}
          <div
            className="grid border-b-2 border-amber-200 bg-amber-50"
            style={{ gridTemplateColumns: colonne }}
          >
            <div className="px-1.5 py-1 text-right text-[9px] font-semibold uppercase leading-tight tracking-wide text-amber-700/80">
              Compiti e scadenze
            </div>
            {giorni.map((d) => (
              <div
                key={d.toISOString()}
                className="min-h-7 cursor-pointer space-y-0.5 border-l border-amber-100 p-1 hover:bg-amber-100/60"
                title="Compiti e scadenze del giorno (senza orario)"
                onClick={(ev) => {
                  // Click sulla banda vuota = registra un impegno di GIORNATA
                  // su quella data (compito: banda alta, senza orario).
                  if (ev.target === ev.currentTarget) onNuovo("compito", d);
                }}
              >
                {(() => {
                  const tutte = eventiDi(d).filter(senzaOrario);
                  // ⚠️ LA BANDA NON CRESCE ALL'INFINITO (02/09/2026,
                  // richiesta dell'utente). Con dieci scadenze nello stesso
                  // giorno spingeva la griglia delle ore fuori schermo. Se
                  // ce ne sono più di cinque se ne vedono cinque e sotto
                  // compare «+N»: un click apre quel giorno, un altro lo
                  // richiude. Il giorno aperto è UNO alla volta.
                  const aperto = giornoEsteso === chiaveGiorno(d);
                  return aperto ? tutte : tutte.slice(0, BANDA_MAX);
                })().map((e) => {
                    const inMano = trascina?.id === e.id;
                    return (
                      <div
                        key={e.id}
                        role="button"
                        tabIndex={0}
                        onPointerDown={(ev) => inizia(ev, e, "banda")}
                        onPointerMove={(ev) => muovi(ev, e)}
                        onPointerUp={() => concludi(e)}
                        onPointerCancel={() => setTrascina(null)}
                        onClick={(ev) => {
                          ev.stopPropagation();
                          // senza trascinamento il pointer non parte: qui il
                          // clic normale apre comunque la scheda
                          if (!e.sposta) onApri(e);
                        }}
                        onKeyDown={(k) => k.key === "Enter" && onApri(e)}
                        {...passaggio(e)}
                        className={cn(
                          "block w-full cursor-pointer truncate rounded px-1.5 py-0.5 text-left text-[10px] font-medium leading-4 hover:opacity-80",
                          e.colore ? "text-white" : TIPO_META[e.tipo].badge,
                          e.fatto && "line-through opacity-50",
                          e.sposta && "cursor-grab active:cursor-grabbing",
                          inMano && "opacity-90 shadow-lg ring-2 ring-slate-900/20",
                        )}
                        style={{
                          touchAction: "none",
                          transform: inMano
                            ? `translateX(${trascina!.deltaGiorni * trascina!.colonnaPx}px)`
                            : undefined,
                          ...(e.colore
                            ? { backgroundColor: e.colore }
                            : {}),
                        }}
                      >
                        {e.nonLetta && "🔴 "}
                        {e.titolo}
                      </div>
                    );
                  })}
                {(() => {
                  const quante = eventiDi(d).filter(senzaOrario).length;
                  if (quante <= BANDA_MAX) return null;
                  const aperto = giornoEsteso === chiaveGiorno(d);
                  return (
                    <button
                      type="button"
                      onClick={(ev) => {
                        ev.stopPropagation();
                        setGiornoEsteso(aperto ? null : chiaveGiorno(d));
                      }}
                      className="block w-full rounded px-1.5 py-0.5 text-left text-[10px] font-semibold text-amber-800 hover:bg-amber-100"
                    >
                      {aperto
                        ? "− chiudi"
                        : `+${quante - BANDA_MAX} altr${quante - BANDA_MAX === 1 ? "o" : "i"}`}
                    </button>
                  );
                })()}
              </div>
            ))}
          </div>

          {/* Griglia 00–24 (scroll verticale). Click su uno slot = nuovo
              appuntamento a quell'ora. */}
          {/* Avviso del trascinamento: es. oltre la consegna del progetto */}
          {avviso && (
            <div className="flex items-center justify-between gap-2 border-b border-red-200 bg-red-50 px-3 py-1.5 text-xs font-medium text-red-700">
              {avviso}
              <button
                type="button"
                onClick={() => setAvviso("")}
                aria-label="Chiudi avviso"
                className="rounded p-0.5 hover:bg-red-100"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          {/* Alta quanto lo spazio che resta sotto le barre: con le ore basse
              la giornata intera ci sta dentro e lo scroll non serve.
              ⚠️ SOLO IN VERTICALE (28/09/2026): con overflow-y il browser
              rende scorrevole anche il lato, e se qualcosa sporgeva di pochi
              pixel, sul telefono lo sfioramento orizzontale spostava SOLO le
              ore, lasciando ferme intestazione e banda dei compiti. Così il
              gesto passa al contenitore di fuori e si muove tutto insieme. */}
          <div
            ref={scrollRef}
            className="max-h-[calc(100dvh-16rem)] overflow-y-auto overflow-x-hidden"
          >
            <div
              ref={grigliaRef}
              className="relative grid"
              style={{ gridTemplateColumns: colonne, height: 24 * ORA_H }}
            >
              {/* Colonna ore */}
              <div className="relative border-r border-slate-100">
                {/* A COSA SERVE QUESTA PARTE: qui dentro ci vanno le cose a
                    ORARIO — appuntamenti personali e step dei progetti
                    trascinati dalla sveglia. L'etichetta è VERTICALE e corre
                    da mezzanotte a mezzanotte, così si vede a colpo d'occhio
                    fin dove arriva l'area (la banda dei compiti, sopra, ha la
                    sua scritta in orizzontale). Sta nella striscia di sinistra
                    della colonna, dove le ore non scrivono. */}
                <span
                  title="Le cose a orario: appuntamenti personali e step dei progetti programmati"
                  className="pointer-events-none absolute bottom-0 left-0 top-0 flex w-3.5 items-center justify-center rounded-sm bg-slate-100/80 text-[9px] font-semibold uppercase tracking-widest text-slate-400 [writing-mode:vertical-rl] rotate-180"
                >
                  Personale e step programmati
                </span>
                {Array.from({ length: 24 }, (_, h) => (
                  <span
                    key={h}
                    className="absolute right-1.5 -translate-y-1/2 text-[10px] text-slate-400"
                    style={{ top: h * ORA_H }}
                  >
                    {h > 0 ? `${String(h).padStart(2, "0")}:00` : ""}
                  </span>
                ))}
              </div>

              {giorni.map((d) => {
                const isOggi = stessoGiorno(d, adesso);
                const blocchi = posizionaEventi(
                  eventiDi(d).filter((e) => !senzaOrario(e)),
                );
                return (
                  <div
                    key={d.toISOString()}
                    // Bersaglio per il trascinamento degli step DALLA SVEGLIA:
                    // il pannello legge questi due dati per capire su che
                    // giorno e a che ora l'hai lasciato cadere.
                    data-giorno={d.toISOString()}
                    data-ora-h={ORA_H}
                    className={cn(
                      "relative cursor-pointer border-l border-slate-100",
                      isOggi && "bg-blue-50/40",
                    )}
                    onClick={(ev) => {
                      const rect = ev.currentTarget.getBoundingClientRect();
                      const y = ev.clientY - rect.top;
                      const mezzore = Math.max(
                        0,
                        Math.min(47, Math.floor(y / (ORA_H / 2))),
                      );
                      const hh = Math.floor(mezzore / 2);
                      const mm = mezzore % 2 === 0 ? "00" : "30";
                      onNuovo(
                        "personale",
                        d,
                        `${String(hh).padStart(2, "0")}:${mm}`,
                      );
                    }}
                  >
                    {Array.from({ length: 24 }, (_, h) => (
                      <div
                        key={h}
                        className="absolute inset-x-0 border-t border-slate-100"
                        style={{ top: h * ORA_H }}
                      />
                    ))}

                    {/* linea rossa dell'ora attuale */}
                    {isOggi && (
                      <div
                        className="absolute inset-x-0 z-10 border-t-2 border-red-500"
                        style={{
                          top:
                            (adesso.getHours() + adesso.getMinutes() / 60) *
                            ORA_H,
                        }}
                      >
                        <span className="absolute -left-1 -top-[5px] h-2 w-2 rounded-full bg-red-500" />
                      </div>
                    )}

                    {/* blocchi evento: si trascinano e si allargano */}
                    {blocchi.map(({ e, lane, lanes }) => {
                      const inMano = trascina?.id === e.id;
                      const spostando = inMano && trascina!.modo === "sposta";
                      const durata =
                        inMano && trascina!.modo === "durata"
                          ? trascina!.durata
                          : durataDi(e);
                      const trasferimento = spostando
                        ? `translate(${trascina!.deltaGiorni * trascina!.colonnaPx}px, ${(trascina!.deltaMin / 60) * ORA_H}px)`
                        : undefined;
                      return (
                        <div
                          key={e.id}
                          role="button"
                          tabIndex={0}
                          onPointerDown={(ev) => inizia(ev, e, "sposta")}
                          onPointerMove={(ev) => muovi(ev, e)}
                          onPointerUp={() => concludi(e)}
                          onPointerCancel={() => setTrascina(null)}
                          onClick={(ev) => {
                            ev.stopPropagation();
                            // senza trascinamento il pointer non parte (è
                            // il caso degli step di Vendite, in sola
                            // lettura): il clic normale apre la scheda
                            if (!e.sposta) onApri(e);
                          }}
                          // tasto destro stile Outlook: duplica su un altro
                          // giorno/orario. Vale per gli step dei progetti e
                          // — dal 24/09/2026 — anche per gli appuntamenti.
                          onContextMenu={(ev) => {
                            if (!e.step && !e.evento && !e.compito && !e.nota) return;
                            ev.preventDefault();
                            ev.stopPropagation();
                            setTrascina(null);
                            onDuplica(e);
                          }}
                          onKeyDown={(k) => {
                            if (k.key === "Enter") {
                              k.stopPropagation();
                              onApri(e);
                            }
                            // Canc/Backspace: lo step esce dal calendario e
                            // torna nella sveglia come da fare.
                            if (
                              (k.key === "Delete" || k.key === "Backspace") &&
                              e.step
                            ) {
                              k.preventDefault();
                              k.stopPropagation();
                              togliDalCalendario(e.step.lavoro.id, e.step.step.id);
                            }
                          }}
                          {...passaggio(e)}
                          className={cn(
                            "absolute z-10 overflow-hidden rounded-md px-1.5 py-0.5 text-left shadow-sm ring-1 ring-black/5 hover:opacity-90",
                            e.colore ? "text-white" : TIPO_META[e.tipo].badge,
                            // ⚠️ FATTO SI DEVE VEDERE (08/09/2026, segnalato
                            // dall'utente: «rivedo attivi dei promemoria in
                            // orari che avevo detto Fatto»). Prima l'unico
                            // segno era un filo di trasparenza: a questa
                            // dimensione un blu appena più pallido non si
                            // distingue da uno attivo. Ora c'è anche la
                            // spunta e il titolo barrato.
                            e.fatto && "opacity-60 saturate-50",
                            e.sposta && "cursor-grab active:cursor-grabbing",
                            inMano && "z-30 opacity-90 shadow-lg ring-2 ring-slate-900/20",
                          )}
                          style={{
                            top:
                              (e.data.getHours() + e.data.getMinutes() / 60) *
                                ORA_H +
                              1,
                            // minimo 11px: una mezz'ora deve restare dentro
                            // la sua fascia, non sbordare su quella dopo
                            height: Math.max(11, (durata / 60) * ORA_H - 2),
                            left: `calc(${(lane / lanes) * 100}% + 2px)`,
                            width: `calc(${100 / lanes}% - 5px)`,
                            transform: trasferimento,
                            touchAction: "none",
                            ...(e.colore ? { backgroundColor: e.colore } : {}),
                          }}
                        >
                          <span
                            className={cn(
                              "block truncate text-[10px] font-semibold leading-tight",
                              e.fatto && "line-through",
                            )}
                          >
                            {e.fatto ? "✓ " : ""}
                            {fmtOra(e.data)} {e.titolo}
                          </span>
                          {e.sottotitolo && (
                            <span className="block truncate text-[9px] leading-tight opacity-80">
                              {e.sottotitolo}
                            </span>
                          )}
                          {durata >= 60 && (
                            <span className="block truncate text-[9px] leading-tight opacity-70">
                              {oreMinuti(durata)}
                            </span>
                          )}
                          {/* maniglia per allargare le ore */}
                          {e.ridimensiona && (
                            <div
                              onPointerDown={(ev) => inizia(ev, e, "durata")}
                              onPointerMove={(ev) => muovi(ev, e)}
                              onPointerUp={(ev) => {
                                ev.stopPropagation();
                                concludi(e);
                              }}
                              className="absolute inset-x-0 bottom-0 h-2 cursor-ns-resize"
                              style={{ touchAction: "none" }}
                            />
                          )}
                        </div>
                      );
                    })}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

// ── «Lo vedono»: chi ha l'impegno, e un clic per aggiungere una collega ─
function RigaLoVedono({ v }: { v: NonNullable<EventoCal["loVedono"]> }) {
  const team = useTeam();
  const [scegli, setScegli] = useState(false);
  const nome = (id: string) => team.find((t) => t.id === id)?.nome ?? "—";
  const altri = team.filter((t) => !v.ids.includes(t.id));
  return (
    <div className="mb-2 flex flex-wrap items-center gap-1.5 rounded-lg bg-slate-50 px-2.5 py-1.5 text-xs">
      <span className="font-medium text-slate-500">Lo vedono:</span>
      {v.ids.length === 0 && <span className="text-slate-400">nessuno</span>}
      {v.ids.map((id) => (
        <span
          key={id}
          className="inline-flex items-center gap-1 rounded-full bg-white px-2 py-0.5 font-medium text-slate-700 ring-1 ring-slate-200"
        >
          <span
            className="h-2 w-2 rounded-full"
            style={{ backgroundColor: colorePersona(team.find((t) => t.id === id)) }}
          />
          {nome(id)}
          {v.togli && v.aggiunti?.includes(id) && (
            <button
              type="button"
              onClick={() => v.togli?.(id)}
              aria-label={`Togli ${nome(id)}`}
              title="Non lo vede più"
              className="rounded-full text-slate-300 hover:text-red-600"
            >
              <X className="h-3 w-3" />
            </button>
          )}
        </span>
      ))}
      {v.aggiungi && altri.length > 0 && (
        scegli ? (
          <select
            autoFocus
            defaultValue=""
            onChange={(ev) => {
              const p = team.find((t) => t.id === ev.target.value);
              if (p) v.aggiungi?.(p);
              setScegli(false);
            }}
            onBlur={() => setScegli(false)}
            className="rounded-md border border-slate-300 bg-white px-1.5 py-0.5 text-xs"
            aria-label="Chi lo deve vedere"
          >
            <option value="" disabled>
              Chi lo deve vedere?
            </option>
            {altri.map((t) => (
              <option key={t.id} value={t.id}>
                {t.nome}
              </option>
            ))}
          </select>
        ) : (
          <button
            type="button"
            onClick={() => setScegli(true)}
            className="inline-flex items-center gap-1 rounded-full border border-dashed border-slate-300 px-2 py-0.5 font-medium text-slate-600 hover:border-slate-500 hover:bg-white"
          >
            <UserPlus className="h-3 w-3" /> aggiungi
          </button>
        )
      )}
    </div>
  );
}

// ── Scheda evento: popup stile Outlook con dettagli e azioni ────────────
function SchedaEvento({ e, onClose }: { e: EventoCal; onClose: () => void }) {
  const M = TIPO_META[e.tipo];
  const [modifica, setModifica] = useState(false);
  // copia su un altro giorno: il tasto destro sul blocco fa lo stesso, ma
  // dalla scheda si vede (24/09/2026)
  const [duplica, setDuplica] = useState(false);
  // «solo questo o tutta la serie?»: aperta solo per le ricorrenze
  const [chiediSerie, setChiediSerie] = useState(false);
  // «solo dal mio calendario o da tutti?»: per gli impegni di più persone
  const [chiediCondiviso, setChiediCondiviso] = useState(false);
  // ce l'ho io e ce l'ha anche qualcun altro: solo allora la domanda ha
  // senso — se resto solo io, togliermelo e cancellarlo sono la stessa cosa
  const conAltri = !!e.soloDalMio && (e.altriQuanti ?? 0) > 0;
  const conOrario =
    e.data.getHours() !== 0 || e.data.getMinutes() !== 0;

  return (
    <div
      className="fixed inset-0 z-50 grid place-items-center bg-black/30 p-4"
      onClick={onClose}
    >
      <div
        className="max-h-[85vh] w-full max-w-md overflow-y-auto rounded-xl bg-white p-4 shadow-2xl"
        onClick={(ev) => ev.stopPropagation()}
      >
        {/* Intestazione */}
        <div className="mb-2 flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              {e.colore && (
                <span
                  className="h-3 w-3 shrink-0 rounded-full"
                  style={{ backgroundColor: e.colore }}
                  title="Colore dell'assegnatario"
                />
              )}
              <span
                className={cn(
                  "rounded-full px-2 py-0.5 text-[11px] font-medium",
                  M.badge,
                )}
              >
                {M.label.replace(/i$/, "o").replace("Note", "Nota")}
              </span>
              <span className="text-xs font-medium text-slate-500">
                {e.data.toLocaleDateString("it-IT", {
                  weekday: "long",
                  day: "numeric",
                  month: "long",
                })}
                {conOrario && ` · ${fmtOra(e.data)}`}
              </span>
              {e.priorita && (
                <span className="text-[11px]">
                  {PRIORITA_LABELS[e.priorita]}
                </span>
              )}
              {e.nonLetta && (
                <span className="rounded-full bg-red-100 px-1.5 text-[10px] font-medium text-red-600">
                  da leggere
                </span>
              )}
            </div>
            <h3
              className={cn(
                "mt-1 text-base font-semibold text-slate-900",
                e.fatto && "text-slate-400 line-through",
              )}
            >
              {e.titolo}
            </h3>
            {e.sottotitolo && (
              <p className="text-xs text-slate-400">{e.sottotitolo}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Chiudi scheda"
            className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-slate-400 hover:bg-slate-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {e.loVedono && <RigaLoVedono v={e.loVedono} />}

        {/* Segna fatto / letta. Sugli STEP no: il fatto sta nel riquadro
            qui sotto, che salva anche giorno e tempo di realizzo — due
            pulsanti che fanno la stessa cosa confondevano. */}
        {e.completa && !e.step && (
          <button
            type="button"
            onClick={e.completa}
            className={cn(
              "mb-2 inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium",
              e.fatto
                ? "border-emerald-600 bg-emerald-50 text-emerald-700"
                : "border-slate-200 text-slate-600 hover:bg-slate-50",
            )}
          >
            <Check className="h-3.5 w-3.5" />
            {e.fatto
              ? "Fatto ✓ (tocca per riaprire)"
              : "Segna come fatto"}
          </button>
        )}

        <div className="space-y-2 rounded-lg bg-slate-50 p-2.5">
          {/* Scheda completa della task */}
          {e.lavoro && (
            <div className="grid gap-x-4 gap-y-1 text-xs text-slate-600 sm:grid-cols-2">
              {e.lavoro.cliente && (
                <span>
                  🏢 Cliente:{" "}
                  <strong className="text-slate-800">{e.lavoro.cliente}</strong>
                </span>
              )}
              <span>
                🗂 Gruppo:{" "}
                {DEST_LABELS[e.lavoro.capability as keyof typeof DEST_LABELS] ??
                  e.lavoro.capability}
              </span>
              {e.lavoro.creatoDaNome && (
                <span>✍️ Assegnata da: {e.lavoro.creatoDaNome}</span>
              )}
              {e.lavoro.scadenza && (
                <span>
                  ⏰ Scadenza:{" "}
                  {new Date(e.lavoro.scadenza).toLocaleString("it-IT", {
                    day: "2-digit",
                    month: "2-digit",
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </span>
              )}
              {e.lavoro.priorita && (
                <span>Priorità: {PRIORITA_LABELS[e.lavoro.priorita]}</span>
              )}
            </div>
          )}
          {!e.lavoro && e.creatoDaNome && (
            <p className="text-xs text-slate-500">
              ✍️ Creato da: {e.creatoDaNome}
            </p>
          )}
          {e.dettaglio && (
            <p className="whitespace-pre-wrap rounded-md bg-white p-2 text-xs text-slate-600">
              📋 {e.dettaglio}
            </p>
          )}
          {/* IL DIARIO DELLE NOTE (13/10/2026): ognuno aggiunge la sua,
              col suo nome e l'ora; le vecchie restano come storico */}
          {e.diario && (
            <div className="rounded-md bg-white p-1.5">
              <NoteDiario
                tipo={e.diario.tipo}
                riferimentoId={e.diario.id}
                aTendina
              />
            </div>
          )}
          {/* LE ORE DI CIASCUNO (12/10/2026): negli appuntamenti con le
              persone del team, ognuno mette le sue — contano nei report */}
          {e.evento && (e.evento.personaIds?.length ?? 0) > 0 ? (
            <OreDeiPartecipanti evento={e.evento} />
          ) : (
            e.personeNomi &&
            e.personeNomi.length > 0 && (
              <p className="text-xs text-slate-500">
                👥 {e.personeNomi.join(", ")}
              </p>
            )
          )}
          <div className="flex flex-wrap items-center gap-1.5">
            {e.statoTask && (
              <select
                value={e.statoTask.stato}
                onChange={(ev) =>
                  e.statoTask!.set(ev.target.value as StatoLavoro)
                }
                className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs text-slate-600"
                aria-label="Stato task"
              >
                {(Object.keys(STATO_LAVORO_LABELS) as StatoLavoro[]).map(
                  (s) => (
                    <option key={s} value={s}>
                      {STATO_LAVORO_LABELS[s]}
                    </option>
                  ),
                )}
              </select>
            )}
            {e.telefono && (
              <a
                href={`tel:${e.telefono}`}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs font-medium text-slate-600 hover:bg-slate-100"
              >
                <Phone className="h-3 w-3" /> Chiama
              </a>
            )}
            {e.link && (
              <a
                href={e.link}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs font-medium text-slate-600 hover:bg-slate-100"
              >
                <ExternalLink className="h-3 w-3" /> Apri link
              </a>
            )}
            {e.href && (
              <Link
                href={e.href}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs font-medium text-slate-600 hover:bg-slate-100"
              >
                <ArrowRight className="h-3 w-3" /> {e.hrefLabel ?? "Profilo"}
              </Link>
            )}
            {(e.lavoro || e.evento) && e.modificabile && (
              <button
                type="button"
                onClick={() => setModifica((v) => !v)}
                className={cn(
                  "inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-xs font-medium",
                  modifica
                    ? "border-slate-900 bg-slate-900 text-white"
                    : "border-slate-200 bg-white text-slate-600 hover:bg-slate-100",
                )}
              >
                ✏️ Modifica
              </button>
            )}
            {/* DUPLICA (24/09/2026): copia l'appuntamento su un altro
                giorno. Col tasto destro sul blocco si fa lo stesso, ma qui
                si vede senza doverlo sapere. */}
            {(e.evento || e.compito || e.nota) && (
              <button
                type="button"
                onClick={() => setDuplica((v) => !v)}
                className={cn(
                  "inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-xs font-medium",
                  duplica
                    ? "border-slate-900 bg-slate-900 text-white"
                    : "border-slate-200 bg-white text-slate-600 hover:bg-slate-100",
                )}
              >
                <Copy className="h-3 w-3" /> Duplica
              </button>
            )}
            {(e.rimuovi || e.soloDalMio) && (
              <button
                type="button"
                onClick={() => {
                  // L'ho anch'io E ce l'hanno altri: sono due cose diverse,
                  // si chiede quale.
                  if (conAltri && e.rimuovi) setChiediCondiviso(true);
                  // ce l'hanno altri ma io posso solo uscirne: esco
                  else if (conAltri) e.soloDalMio!();
                  // Se si ripete, prima si chiede: cancellarne una sola o
                  // tutte quante non è la stessa cosa.
                  else if (e.serie && e.serie.quante > 1) setChiediSerie(true);
                  // resto solo io (o non sono fra i partecipanti): una via
                  // sola, e uscendo per ultimo l'impegno si cancella
                  else (e.rimuovi ?? e.soloDalMio)!();
                }}
                className="ml-auto inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-slate-400 hover:bg-red-50 hover:text-red-600"
              >
                <Trash2 className="h-3 w-3" />{" "}
                {conAltri && !e.rimuovi ? "Togli dal mio calendario" : "Elimina"}
              </button>
            )}
          </div>

          {/* SOLO DAL MIO O DA TUTTI? (24/09/2026, richiesta dell'utente).
              Togliersi da una riunione e cancellarla a tutti i colleghi
              sono due cose molto diverse: si chiede, non si indovina. */}
          {chiediCondiviso && conAltri && e.rimuovi && (
            <div className="rounded-lg border border-amber-200 bg-amber-50 p-2">
              <p className="mb-2 text-xs text-amber-900">
                {e.altriQuanti === 1 ? (
                  <>
                    Questo impegno ce l&apos;ha anche{" "}
                    <b>un&apos;altra persona</b>.
                  </>
                ) : (
                  <>
                    Questo impegno ce l&apos;hanno anche{" "}
                    <b>altre {e.altriQuanti} persone</b>.
                  </>
                )}{" "}
                Lo tolgo solo a te o a tutti?
              </p>
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setChiediCondiviso(false);
                    e.soloDalMio!();
                  }}
                  className="rounded-lg border border-amber-300 bg-white px-2 py-1 text-xs font-medium text-amber-900 hover:bg-amber-100"
                >
                  Solo dal mio calendario
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setChiediCondiviso(false);
                    // se si ripete, resta da chiedere «questo o tutti»
                    if (e.serie && e.serie.quante > 1) setChiediSerie(true);
                    else e.rimuovi!();
                  }}
                  className="rounded-lg bg-red-600 px-2 py-1 text-xs font-medium text-white hover:bg-red-700"
                >
                  A tutti
                </button>
                <button
                  type="button"
                  onClick={() => setChiediCondiviso(false)}
                  className="rounded-lg px-2 py-1 text-xs font-medium text-amber-900 hover:bg-amber-100"
                >
                  Lascia stare
                </button>
              </div>
            </div>
          )}

          {/* SOLO QUESTO O TUTTA LA SERIE? (08/09/2026, «come fa Outlook»).
              Nessuna scorciatoia: chi cancella deve dire quale delle due
              cose intende, perché una è un attimo e l'altra è un mese. */}
          {chiediSerie && e.serie && e.rimuovi && (
            <div className="rounded-lg border border-amber-200 bg-amber-50 p-2">
              <p className="mb-2 text-xs text-amber-900">
                Questo si ripete
                {e.serie.senzaFine ? " senza fine" : ""}: in programma ce ne
                sono <b>{e.serie.quante}</b>. Cosa elimino?
              </p>
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setChiediSerie(false);
                    e.rimuovi!();
                  }}
                  className="rounded-lg border border-amber-300 bg-white px-2 py-1 text-xs font-medium text-amber-900 hover:bg-amber-100"
                >
                  Solo questo
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setChiediSerie(false);
                    e.serie!.rimuoviTutte();
                  }}
                  className="rounded-lg bg-red-600 px-2 py-1 text-xs font-medium text-white hover:bg-red-700"
                >
                  Tutta la serie ({e.serie.quante})
                </button>
                <button
                  type="button"
                  onClick={() => setChiediSerie(false)}
                  className="rounded-lg px-2 py-1 text-xs font-medium text-amber-700 hover:bg-amber-100"
                >
                  Lascia stare
                </button>
              </div>
              <p className="mt-1.5 text-[11px] text-amber-700">
                Quelli già conclusi restano comunque: portano le ore fatte.
              </p>
            </div>
          )}

          {/* Step di progetto: giorno, tempo di realizzo e fatto/non fatto */}
          {e.step && <PannelloStep dati={e.step} />}

          {/* Compito: doppie check-list bloccanti, rischedulazione, ore */}
          {e.compito && <PannelloCompito c={e.compito} />}

          {/* CAMBIARE TESTO SENZA SPOSTARE LA DATA (02/09/2026, richiesta
              dell'utente): il titolo e la nota di un compito si correggono
              qui, e la correzione finisce nel diario come tutto il resto. */}
          {e.compito && e.segnaModifica && (
            <CorreggiCompito c={e.compito} onModifica={e.segnaModifica} />
          )}

          {/* Modifica della task direttamente dal calendario (permessi già
              verificati a monte: il pulsante compare solo se consentito) */}
          {modifica && e.lavoro && (
            <ModificaTaskForm
              lavoro={e.lavoro}
              onDone={() => setModifica(false)}
              onModifica={(cosa, da, a) =>
                e.segnaModifica?.(cosa, da, a)
              }
            />
          )}

          {/* L'APPUNTAMENTO SI CORREGGE (11/09/2026, segnalazione di
              Kristal): prima si poteva solo trascinarlo, e trascinando non
              si esce dai giorni che si vedono — spostarlo alla settimana
              dopo era impossibile. Qui si scrive il giorno che si vuole. */}
          {modifica && !e.lavoro && e.evento && (
            <ModificaAppuntamentoForm
              evento={e.evento}
              onDone={() => setModifica(false)}
            />
          )}

          {duplica && e.evento && (
            <div className="rounded-lg border border-slate-200 bg-white p-2.5">
              <DuplicaAppuntamentoForm
                evento={e.evento}
                onFatto={() => setDuplica(false)}
              />
            </div>
          )}

          {duplica && !e.evento && e.compito && (
            <div className="rounded-lg border border-slate-200 bg-white p-2.5">
              <DuplicaCompitoForm
                compito={e.compito}
                onFatto={() => setDuplica(false)}
              />
            </div>
          )}

          {duplica && e.nota && (
            <div className="rounded-lg border border-slate-200 bg-white p-2.5">
              <DuplicaNotaForm
                nota={e.nota}
                onFatto={() => setDuplica(false)}
              />
            </div>
          )}

          {/* IL DIARIO: tutte le modifiche fatte a questa cosa nel tempo,
              col motivo quando è stato scritto. È il punto della richiesta:
              «un domani, rivedendo gli step, poter vedere tutte le note e le
              modifiche fatte nel tempo». */}
          {e.riferimentoId && <DiarioModifiche riferimentoId={e.riferimentoId} />}

          {/* Nota rapida sulla task: se sei bloccato (o devi segnalare
              qualcosa) lo comunichi a una persona senza uscire dal calendario */}
          {e.lavoro && (
            <NotaRapidaTask
              titolo={e.lavoro.titolo}
              cliente={e.lavoro.cliente}
              bloccata={e.statoTask?.stato === "bloccato"}
            />
          )}
        </div>
      </div>
    </div>
  );
}

// ── Nota rapida legata a una task (es. "sono bloccato perché…") ─────────
function NotaRapidaTask({
  titolo,
  cliente,
  bloccata,
}: {
  titolo: string;
  cliente?: string;
  bloccata?: boolean;
}) {
  const team = useTeam();
  const chiSei = useChiSei();
  const { role } = useRole();
  const [testo, setTesto] = useState("");
  const [menu, setMenu] = useState(false);
  const [inviataA, setInviataA] = useState("");

  if (team.length === 0) return null;

  const invia = (personaId: string) => {
    const dest = team.find((p) => p.id === personaId);
    if (!dest || !testo.trim()) return;
    addNota({
      testo: `${bloccata ? "⛔ BLOCCATO — " : ""}${titolo}${cliente ? ` (${cliente})` : ""}: ${testo.trim()}`,
      daId: chiSei?.id,
      daNome: chiSei?.nome ?? `(${role})`,
      aId: dest.id,
      aNome: dest.nome,
      cliente,
    });
    setMenu(false);
    setTesto("");
    setInviataA(dest.nome);
  };

  return (
    <div>
      <div className="flex items-center gap-1.5">
        <input
          value={testo}
          onChange={(ev) => setTesto(ev.target.value)}
          placeholder={
            bloccata
              ? "Perché sei bloccato? Scrivilo e invialo a chi può sbloccarti…"
              : "Segnala qualcosa su questa task…"
          }
          className="input flex-1 text-xs"
        />
        <div className="relative shrink-0">
          <button
            type="button"
            onClick={() => setMenu((v) => !v)}
            disabled={!testo.trim()}
            className="rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100 disabled:opacity-40"
          >
            Invia a ▾
          </button>
          {menu && (
            <>
              <div className="fixed inset-0 z-30" onClick={() => setMenu(false)} />
              <div className="absolute right-0 top-9 z-40 w-44 overflow-hidden rounded-lg border border-slate-200 bg-white shadow-lg">
                {team.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => invia(p.id)}
                    className="block w-full px-3 py-2 text-left text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    {p.nome}
                  </button>
                ))}
              </div>
            </>
          )}
        </div>
      </div>
      {inviataA && (
        <p className="mt-1 text-[11px] text-emerald-600">
          ✓ Nota inviata a {inviataA} — la vedrà in campanella e calendario.
        </p>
      )}
    </div>
  );
}

// ── Form: modifica task esistente ───────────────────────────────────────
function ModificaTaskForm({
  lavoro,
  onDone,
  onModifica,
}: {
  lavoro: Lavoro;
  onDone: () => void;
  /** Segna nel diario cosa è cambiato (il perché lo chiede il riquadro). */
  onModifica: (cosa: CosaModificata, da: string, a: string) => void;
}) {
  const team = useTeam();
  const [titolo, setTitolo] = useState(lavoro.titolo);
  const [scadenza, setScadenza] = useState(
    lavoro.scadenza ? lavoro.scadenza.slice(0, 16) : "",
  );
  const [priorita, setPriorita] = useState<Priorita>(
    lavoro.priorita ?? "media",
  );
  const [persone, setPersone] = useState<string[]>(lavoro.assegnatiA ?? []);
  const [link, setLink] = useState(lavoro.link ?? "");
  const [note, setNote] = useState(lavoro.note ?? "");

  const togglePersona = (id: string) =>
    setPersone((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );

  const salva = () => {
    if (!titolo.trim()) return;
    const scelti = team.filter((p) => persone.includes(p.id));
    // NEL DIARIO, PRIMA DI SCRIVERE (02/09/2026): si confronta con com'era,
    // così resta la storia e non solo l'ultimo stato. Una riga per genere di
    // modifica: la data e la descrizione si leggono separate.
    const breve = (v?: string) =>
      v ? new Date(v).toLocaleDateString("it-IT") : "—";
    if ((scadenza || undefined) !== (lavoro.scadenza || undefined))
      onModifica("data", breve(lavoro.scadenza), breve(scadenza || undefined));
    if (titolo.trim() !== lavoro.titolo)
      onModifica("descrizione", lavoro.titolo, titolo.trim());
    if ((note.trim() || undefined) !== (lavoro.note || undefined))
      onModifica(
        "descrizione",
        lavoro.note || "(nessuna nota)",
        note.trim() || "(nessuna nota)",
      );
    updateLavoro(lavoro.id, {
      titolo: titolo.trim(),
      scadenza: scadenza || undefined,
      priorita,
      assegnatiA: scelti.length ? scelti.map((p) => p.id) : undefined,
      assegnatiNomi: scelti.length ? scelti.map((p) => p.nome) : undefined,
      link: link.trim() || undefined,
      note: note.trim() || undefined,
    });
    onDone();
  };

  return (
    <div className="space-y-2 rounded-lg border border-slate-200 bg-white p-2.5">
      <input
        value={titolo}
        onChange={(ev) => setTitolo(ev.target.value)}
        className="input text-sm"
        aria-label="Titolo task"
      />
      <div className="grid gap-2 sm:grid-cols-2">
        <input
          type="datetime-local"
          value={scadenza}
          onChange={(ev) => setScadenza(ev.target.value)}
          className="input text-sm"
          aria-label="Scadenza"
        />
        <div className="flex gap-1.5">
          {PRIORITA.map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => setPriorita(p)}
              className={cn(
                "flex-1 rounded-lg border px-2 py-1.5 text-xs font-medium",
                priorita === p
                  ? "border-slate-900 bg-slate-900 text-white"
                  : "border-slate-200 bg-white text-slate-600",
              )}
            >
              {PRIORITA_LABELS[p]}
            </button>
          ))}
        </div>
      </div>
      {team.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {team.map((p) => {
            const on = persone.includes(p.id);
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => togglePersona(p.id)}
                className={cn(
                  "rounded-full border px-2.5 py-1 text-xs font-medium",
                  on
                    ? "border-emerald-600 bg-emerald-600 text-white"
                    : "border-slate-200 bg-white text-slate-600",
                )}
              >
                {on ? "✓ " : ""}
                {p.nome}
              </button>
            );
          })}
        </div>
      )}
      <input
        value={link}
        onChange={(ev) => setLink(ev.target.value)}
        placeholder="Link / allegato (https://…)"
        className="input text-sm"
        aria-label="Link allegato"
      />
      <textarea
        value={note}
        onChange={(ev) => setNote(ev.target.value)}
        rows={2}
        placeholder="Istruzioni…"
        className="input resize-none text-sm"
        aria-label="Istruzioni"
      />
      <div className="flex justify-end gap-2">
        <button
          type="button"
          onClick={onDone}
          className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50"
        >
          Annulla
        </button>
        <button
          type="button"
          onClick={salva}
          className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800"
        >
          Salva modifiche
        </button>
      </div>
    </div>
  );
}

/**
 * LE DURATE CHE SI SCELGONO A MANO (24/09/2026). Sono i tagli che
 * servono davvero per un appuntamento; per tutto il resto c'è il bordo di
 * sotto del blocco, che si trascina a mezz'ore come per gli step.
 */
const DURATE_APPUNTAMENTO = [15, 30, 45, 60, 90, 120, 180, 240, 300, 360, 480];

/** La tendina «Durata», uguale nel modulo che crea e in quello che corregge. */
/** Le ore di ciascun partecipante di un appuntamento: di base la durata,
 *  ognuno corregge le sue (e, se un collega è assente, anche le sue). */
function OreDeiPartecipanti({ evento }: { evento: Evento }) {
  const ids = evento.personaIds ?? [];
  const nomi = evento.personaNomi ?? [];
  const durata = durataEvento(evento);
  return (
    <div className="space-y-1 rounded-md bg-white p-2 text-xs">
      <p className="font-medium text-slate-600">
        👥 Le ore di ciascuno{" "}
        <span className="font-normal text-slate-400">
          (di base {oreMinuti(durata)}; contano nei report del cliente)
        </span>
      </p>
      {ids.map((id, i) => {
        const proprie = evento.minutiPersone?.[id];
        return (
          <label key={id} className="flex items-center gap-2">
            <span className="min-w-0 flex-1 truncate text-slate-700">
              {nomi[i] ?? id}
            </span>
            <select
              value={typeof proprie === "number" ? proprie : -1}
              onChange={(ev) => {
                const v = Number(ev.target.value);
                orePartecipante(evento.id, id, v < 0 ? null : v);
              }}
              aria-label={`Ore di ${nomi[i] ?? id}`}
              className="rounded-md border border-slate-300 bg-white px-1.5 py-0.5 text-xs"
            >
              <option value={-1}>come l&apos;appuntamento ({oreMinuti(durata)})</option>
              <option value={0}>nessuna (non c&apos;era)</option>
              {DURATE_STEP.map((m) => (
                <option key={m} value={m}>
                  {oreMinuti(m)}
                </option>
              ))}
            </select>
          </label>
        );
      })}
    </div>
  );
}

function ScegliDurata({
  minuti,
  onCambia,
}: {
  minuti: number;
  onCambia: (m: number) => void;
}) {
  // se un impegno ha una durata sua, presa trascinando, non va persa
  const opzioni = DURATE_APPUNTAMENTO.includes(minuti)
    ? DURATE_APPUNTAMENTO
    : [...DURATE_APPUNTAMENTO, minuti].sort((a, b) => a - b);
  return (
    <label className="block">
      <span className="mb-1 block text-[11px] font-medium text-slate-500">
        Durata
      </span>
      <select
        value={minuti}
        onChange={(ev) => onCambia(Number(ev.target.value))}
        className="input text-sm"
        aria-label="Quanto dura l'appuntamento"
      >
        {opzioni.map((m) => (
          <option key={m} value={m}>
            {oreMinuti(m)}
            {m === 240 ? " (mezza giornata)" : m === 480 ? " (giornata)" : ""}
          </option>
        ))}
      </select>
    </label>
  );
}

// ── Form: nuovo appuntamento dal calendario ─────────────────────────────
/**
 * CORREGGERE UN APPUNTAMENTO GIÀ FISSATO (11/09/2026).
 *
 * Segnalazione di Kristal: un appuntamento personale si poteva SOLO
 * trascinare, e trascinando non si esce dai giorni che si vedono — da un
 * giorno all'altro sì, alla settimana dopo no. Mancava semplicemente il
 * modo di riscrivere la data: c'era il modulo per crearlo, non per
 * correggerlo. Qui si cambiano giorno, ora, titolo e note, e lo
 * spostamento finisce nel diario delle modifiche come quelli trascinati.
 */
function ModificaAppuntamentoForm({
  evento,
  onDone,
}: {
  evento: Evento;
  onDone: () => void;
}) {
  const chiSei = useChiSei();
  const team = useTeam();
  const gruppi = useGruppi();
  const [titolo, setTitolo] = useState(evento.titolo);
  const [quando, setQuando] = useState(perInputLocale(new Date(evento.quando)));
  const [minuti, setMinuti] = useState(durataEvento(evento));
  const [note, setNote] = useState(evento.note ?? "");
  // CHI PARTECIPA si cambia anche dopo (12/10/2026): chi entra ora riceve
  // la notifica, come alla creazione
  const [persone, setPersone] = useState<string[]>(evento.personaIds ?? []);
  const [errore, setErrore] = useState("");

  const salva = () => {
    if (!titolo.trim()) {
      setErrore("Scrivi cosa c'è da fare.");
      return;
    }
    if (!quando) {
      setErrore("Scegli il giorno e l'ora.");
      return;
    }
    const prima = new Date(evento.quando);
    const dopo = new Date(quando);
    updateEvento(evento.id, {
      titolo: titolo.trim(),
      quando: dopo.toISOString(),
      minuti,
      note: note.trim() || undefined,
    });
    // i partecipanti, solo se sono cambiati (un gruppo vale i suoi membri)
    const invitati = personeDa(persone, gruppi);
    const scelti = team.filter((p) => invitati.includes(p.id));
    const primaIds = [...(evento.personaIds ?? [])].sort().join(",");
    if (scelti.map((p) => p.id).sort().join(",") !== primaIds)
      cambiaPartecipanti(
        evento.id,
        scelti.map((p) => p.id),
        scelti.map((p) => p.nome),
        chiSei,
      );
    // lo spostamento si legge nel diario, come quando si trascina
    const giorno = (d: Date) =>
      d.toLocaleDateString("it-IT", { day: "2-digit", month: "2-digit" });
    if (prima.getTime() !== dopo.getTime())
      registraModifica({
        tipo: "evento",
        riferimentoId: evento.id,
        titolo: titolo.trim(),
        cliente: evento.contattoNome,
        cosa: "data",
        da: giorno(prima),
        a: giorno(dopo),
        chiId: chiSei?.id,
        chiNome: chiSei?.nome,
      });
    onDone();
  };

  return (
    <div className="space-y-2 rounded-lg border border-slate-200 bg-white p-2.5">
      <input
        value={titolo}
        onChange={(ev) => setTitolo(ev.target.value)}
        className="input text-sm"
        aria-label="Titolo dell'appuntamento"
      />
      <label className="block">
        <span className="mb-1 block text-[11px] font-medium text-slate-500">
          Giorno e ora
        </span>
        <input
          type="datetime-local"
          value={quando}
          onChange={(ev) => setQuando(ev.target.value)}
          className="input text-sm"
          aria-label="Giorno e ora dell'appuntamento"
        />
      </label>
      <ScegliDurata minuti={minuti} onCambia={setMinuti} />
      <AssegnatoA
        value={persone}
        onChange={setPersone}
        label="Chi partecipa"
        hint="Chi aggiungi ora riceve la notifica e se lo vede in calendario. Vale anche un gruppo di lavoro."
      />
      <textarea
        rows={2}
        value={note}
        onChange={(ev) => setNote(ev.target.value)}
        placeholder="Note (facoltative)"
        className="input text-sm"
        aria-label="Note dell'appuntamento"
      />
      {errore && <p className="text-xs font-medium text-red-600">{errore}</p>}
      <div className="flex items-center justify-end gap-2">
        <button
          type="button"
          onClick={onDone}
          className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50"
        >
          Annulla
        </button>
        <button
          type="button"
          onClick={salva}
          className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800"
        >
          Salva
        </button>
      </div>
    </div>
  );
}

function NuovoAppuntamentoForm({
  dataIniziale,
  perPersona,
  onDone,
}: {
  dataIniziale?: string;
  /** Persona scelta nel pannello "Calendario": l'impegno nasce già suo. */
  perPersona?: Persona | null;
  onDone: () => void;
}) {
  const team = useTeam();
  const gruppi = useGruppi();
  const chiSei = useChiSei();
  const [titolo, setTitolo] = useState("");
  const [quando, setQuando] = useState(dataIniziale ?? "");
  const [minuti, setMinuti] = useState(DURATA_EVENTO_DEFAULT);
  const [argomento, setArgomento] = useState<Argomento>({});
  const [persone, setPersone] = useState<string[]>(
    perPersona ? [perPersona.id] : [],
  );
  const [note, setNote] = useState("");
  const [cadenza, setCadenza] = useState<Cadenza>("");
  const [quante, setQuante] = useState(12);
  const [senzaFine, setSenzaFine] = useState(false);

  const [errore, setErrore] = useState("");

  const salva = () => {
    if (!titolo.trim() || !quando) {
      setErrore(
        !titolo.trim()
          ? "Scrivi il titolo dell'appuntamento."
          : "Indica data e ora.",
      );
      return;
    }
    setErrore("");

    // Un gruppo invita tutti i suoi membri.
    const invitati = personeDa(persone, gruppi);
    const scelti = team.filter((p) => invitati.includes(p.id));
    // Il filo che tiene insieme le copie nate ora: serve a cancellarle in
    // blocco e ad allungare da sole quelle «senza fine».
    const serieId = cadenza ? crypto.randomUUID() : undefined;
    dateRicorrenti(
      new Date(quando),
      cadenza,
      senzaFine ? quanteSenzaFine(cadenza) : quante,
    ).forEach((giorno) =>
    addEvento({
      titolo: titolo.trim(),
      quando: giorno.toISOString(),
      minuti,
      serieId,
      serieCadenza: serieId ? cadenza : undefined,
      serieSenzaFine: serieId && senzaFine ? true : undefined,
      ...argomento,
      contattoId: argomento.aziendaId,
      contattoNome: argomento.aziendaNome,
      personaIds: scelti.length ? scelti.map((p) => p.id) : undefined,
      personaNomi: scelti.length ? scelti.map((p) => p.nome) : undefined,
      note: note.trim() || undefined,
      creatoDaId: chiSei?.id,
      creatoDaNome: chiSei?.nome,
    }),
    );
    onDone();
  };

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        salva();
      }}
      className="space-y-3 rounded-xl border border-slate-200 bg-white p-4"
    >
      <div className="flex items-center justify-between">
        <span className="text-sm font-semibold text-slate-800">
          Nuovo impegno personale
        </span>
        <button type="button" onClick={onDone} aria-label="Chiudi">
          <X className="h-4 w-4 text-slate-400" />
        </button>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="relative block">
          <span className="mb-1 block text-xs font-medium text-slate-500">
            Titolo *
          </span>
          <input
            value={titolo}
            onChange={(e) => {
              setTitolo(e.target.value);
              if (errore) setErrore("");
            }}
            autoFocus
            placeholder="Es. Incontro presentazione preventivo"
            className={cn("input", errore && !titolo.trim() && "border-red-400")}
          />
          <AvvisoCampo testo={!titolo.trim() ? errore : ""} />
        </label>
        <label className="relative block">
          <span className="mb-1 block text-xs font-medium text-slate-500">
            Data e ora *
          </span>
          <input
            type="datetime-local"
            value={quando}
            onChange={(e) => {
              setQuando(e.target.value);
              if (errore) setErrore("");
            }}
            className={cn("input", errore && !quando && "border-red-400")}
          />
          <AvvisoCampo testo={titolo.trim() && !quando ? errore : ""} />
        </label>
      </div>
      {/* QUANTO DURA (24/09/2026): decide quanto spazio si prende in
          calendario. Si corregge anche dopo, trascinando il bordo di
          sotto del blocco. */}
      <div className="sm:w-1/2 sm:pr-1.5">
        <ScegliDurata minuti={minuti} onCambia={setMinuti} />
      </div>
      {/* A cosa si riferisce: azienda, contatto, servizio, preventivo… */}
      <ScegliArgomento
        tipo={argomento.collegatoTipo ?? "azienda"}
        id={argomento.collegatoId ?? ""}
        onChange={(scelta) => setArgomento(scelta)}
        etichetta="Collegato a"
      />
      {/* Zona dedicata: chi partecipa all'appuntamento */}
      <AssegnatoA
        value={persone}
        onChange={setPersone}
        label="Chi partecipa"
        hint="Chi è qui riceve l'invito con la notifica e se lo vede in calendario. Vale anche un gruppo di lavoro."
      />
      {/* ⚠️ A QUELL'ORA C'È GIÀ (08/11/2026): guarda anche il calendario
          vendite, per me e per chi partecipa */}
      <AvvisoSovrapposizioni
        quando={quando || undefined}
        durataMin={minuti}
        persone={[
          ...(chiSei?.id ? [chiSei.id] : []),
          ...personeDa(persone, gruppi),
        ]}
      />
      <SceltaRicorrenza
        cadenza={cadenza}
        setCadenza={setCadenza}
        quante={quante}
        setQuante={setQuante}
        senzaFine={senzaFine}
        setSenzaFine={setSenzaFine}
        inizio={quando ? new Date(quando) : undefined}
      />
      <label className="block">
        <span className="mb-1 block text-xs font-medium text-slate-500">
          Note (facoltative)
        </span>
        <textarea
          value={note}
          onChange={(e) => setNote(e.target.value)}
          rows={2}
          placeholder="Dove, cosa portare…"
          className="input resize-none"
        />
      </label>
      <div className="flex justify-end gap-2">
        <button
          type="button"
          onClick={onDone}
          className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50"
        >
          Annulla
        </button>
        <BottoneSalva onSalva={salva}>Salva</BottoneSalva>
      </div>
    </form>
  );
}

// ── Form: nuovo COMPITO (da fare entro una data, senza orario) ──────────
function NuovoCompitoForm({
  dataIniziale,
  perPersona,
  onDone,
}: {
  dataIniziale?: string;
  /** Persona scelta nel pannello "Calendario": il compito nasce già suo. */
  perPersona?: Persona | null;
  onDone: () => void;
}) {
  const team = useTeam();
  const gruppi = useGruppi();
  const chiSei = useChiSei();
  const [titolo, setTitolo] = useState("");
  const [entroData, setEntroData] = useState(
    dataIniziale ? dataIniziale.slice(0, 10) : new Date().toISOString().slice(0, 10),
  );
  const [assegnati, setAssegnati] = useState<string[]>(
    perPersona ? [perPersona.id] : [],
  );
  const [argomento, setArgomento] = useState<Argomento>({});
  const [note, setNote] = useState("");
  const [cadenza, setCadenza] = useState<Cadenza>("");
  const [quante, setQuante] = useState(12);
  const [senzaFine, setSenzaFine] = useState(false);

  const [errore, setErrore] = useState("");

  const salva = () => {
    if (!titolo.trim() || !entroData) {
      setErrore(
        !titolo.trim() ? "Scrivi cosa va fatto." : "Indica entro quando.",
      );
      return;
    }
    setErrore("");
    // Un compito per ciascuna persona assegnata (un gruppo lo dà a tutti i
    // membri: il compito è lavoro personale, ognuno se lo organizza).
    // Senza nessuno resta un compito tutto tuo.
    const destinatari = personeDa(assegnati, gruppi)
      .map((id) => team.find((x) => x.id === id))
      .filter((p): p is Persona => !!p);
    const perChi: (Persona | undefined)[] = destinatari.length
      ? destinatari
      : [undefined];
    // «Si ripete»: si creano davvero le copie, una per data (vedi il
    // commento in ricorrenza-nuovo.tsx: un compito si spunta e porta le ore,
    // quindi ogni ripetizione dev'essere una cosa a sé).
    const quando = dateRicorrenti(
      new Date(entroData),
      cadenza,
      senzaFine ? quanteSenzaFine(cadenza) : quante,
    );
    // Una serie per ciascuna persona: se Anna cancella tutta la sua, quella
    // di Marco resta in piedi.
    perChi.forEach((p) => {
      const serieId = cadenza ? crypto.randomUUID() : undefined;
      quando.forEach((giorno) =>
      addCompito({
        titolo: titolo.trim(),
        entroData: giorno.toISOString(),
        serieId,
        serieCadenza: serieId ? cadenza : undefined,
        serieSenzaFine: serieId && senzaFine ? true : undefined,
        assegnatoA: p?.id,
        assegnatoNome: p?.nome,
        ...argomento,
        cliente: argomento.collegatoNome ?? argomento.aziendaNome,
        note: note.trim() || undefined,
        creatoDaId: chiSei?.id,
        creatoDaNome: chiSei?.nome,
      }),
      );
    });
    onDone();
  };

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        salva();
      }}
      className="space-y-3 rounded-xl border border-slate-200 bg-white p-4"
    >
      <span className="block text-sm font-semibold text-slate-800">
        ✅ Nuovo compito — da completare ENTRO la data
      </span>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="relative block">
          <span className="mb-1 block text-xs font-medium text-slate-500">
            Cosa va fatto *
          </span>
          <input
            value={titolo}
            onChange={(e) => {
              setTitolo(e.target.value);
              if (errore) setErrore("");
            }}
            autoFocus
            placeholder="Es. Consegnare bozza logo"
            className={cn("input", errore && !titolo.trim() && "border-red-400")}
          />
          <AvvisoCampo testo={errore} />
        </label>
        <label className="block">
          <span className="mb-1 block text-xs font-medium text-slate-500">
            Entro il *
          </span>
          <input
            type="date"
            value={entroData}
            onChange={(e) => setEntroData(e.target.value)}
            className="input"
          />
        </label>
      </div>

      {/* A cosa si riferisce: azienda, contatto, servizio, preventivo… */}
      <ScegliArgomento
        tipo={argomento.collegatoTipo ?? "azienda"}
        id={argomento.collegatoId ?? ""}
        onChange={(scelta) => setArgomento(scelta)}
        etichetta="Collegato a"
      />

      {/* Zona dedicata: a chi va assegnato il compito */}
      <AssegnatoA
        value={assegnati}
        onChange={setAssegnati}
        label="Chi lo fa"
        hint="Ognuno riceve il suo compito con la notifica e se lo vede in calendario; con un gruppo lo ricevono tutti i membri."
      />
      <SceltaRicorrenza
        cadenza={cadenza}
        setCadenza={setCadenza}
        quante={quante}
        setQuante={setQuante}
        senzaFine={senzaFine}
        setSenzaFine={setSenzaFine}
        inizio={entroData ? new Date(entroData) : undefined}
      />
      <label className="block">
        <span className="mb-1 block text-xs font-medium text-slate-500">
          Note
        </span>
        <textarea
          value={note}
          onChange={(e) => setNote(e.target.value)}
          rows={2}
          className="input resize-none"
        />
      </label>
      <div className="flex justify-end gap-2">
        <button
          type="button"
          onClick={onDone}
          className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50"
        >
          Annulla
        </button>
        <BottoneSalva onSalva={salva}>Salva compito</BottoneSalva>
      </div>
    </form>
  );
}

// ── Pannello STEP nella scheda del calendario ───────────────────────────
// Le stesse tre cose della sveglia: giorno, TEMPO DI REALIZZO (a mezz'ore,
// ed è anche la fascia che occupa qui) e fatto / non fatto ancora.
// Mai oltre la consegna del progetto.
function PannelloStep({
  dati,
}: {
  dati: { lavoro: Lavoro; step: StepProgetto; sezione: string };
}) {
  const { lavoro, step: s, sezione } = dati;
  const chiSei = useChiSei();
  const [quando, setQuando] = useState(
    s.quando ? perInputLocale(new Date(s.quando)) : "",
  );
  const [durata, setDurata] = useState(durataStep(s));
  const [errore, setErrore] = useState("");
  const [salvato, setSalvato] = useState(false);
  // la copia su un altro giorno/orario (doppio lavoro), col suo motivo
  const [duplica, setDuplica] = useState(false);
  const [esitoDuplica, setEsitoDuplica] = useState("");
  const stato = statoStep(s);

  const salva = (concludi?: boolean) => {
    if (!quando) {
      setErrore("Scegli il giorno.");
      return;
    }
    const messaggio = fuoriScadenza(lavoro, quando);
    if (messaggio) {
      setErrore(messaggio);
      return;
    }
    setErrore("");
    // se lo step è di un ALTRO, chiede di chi sono le ore (12/10/2026)
    void aggiornaStepChiedendo(lavoro, s, {
      quando: new Date(quando).toISOString(),
      minuti: durata,
      // chi se l'è preso (se non era già di qualcuno) e, quando lo chiude,
      // chi l'ha davvero fatto: sono i dati su cui gireranno i report
      assegnatoA: s.assegnatoA ?? chiSei?.id,
      assegnatoNome: s.assegnatoNome ?? chiSei?.nome,
      ...(concludi === undefined
        ? {}
        : concludi
          ? {
              fatto: true,
              fattoAt: new Date().toISOString(),
              fattoDaId: chiSei?.id,
              fattoDaNome: chiSei?.nome,
            }
          : {
              fatto: false,
              fattoAt: undefined,
              fattoDaId: undefined,
              fattoDaNome: undefined,
            }),
    }, chiSei).then((fatto) => {
      if (fatto) setSalvato(true);
    });
  };

  return (
    <div className="space-y-2 rounded-lg border border-slate-200 bg-white p-2.5">
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="text-xs font-semibold text-slate-800">
          Step del progetto
        </span>
        <span className="rounded-full bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-500">
          {sezione}
        </span>
        <span
          className={cn(
            "rounded-full px-1.5 py-0.5 text-[10px] font-semibold",
            stato === "fatto"
              ? "bg-emerald-100 text-emerald-700"
              : "bg-amber-100 text-amber-800",
          )}
        >
          {stato === "fatto" ? "Fatto" : "Da fare"}
        </span>
        {/* ▶ chi ha il timer acceso qui adesso (10/12/2026, task F2) */}
        <BadgeStepInCorso stepId={s.id} grande />
        {/* la nota del preventivo per questo step (20/11/2026) */}
        <span className="ml-auto">
          <IconaNotaPreventivo
            preventivoId={lavoro.preventivoId}
            codice={lavoro.servizioCodice}
            lavoroId={lavoro.id}
            sezione={sezione}
            testo={s.testo}
            grande
            // anche dal calendario la scrivono tutti (07/12/2026)
            puoScrivere
          />
        </span>
        {/* le comunicazioni di Produzione su questo step (07/12/2026) */}
        <IconaComunicazioni
          preventivoId={lavoro.preventivoId}
          rigaId={lavoro.rigaId}
          stepChiave={chiaveStep(sezione, s.testo)}
          titolo={s.testo}
          grande
        />
      </div>
      {/* IL TIMER e i tempi di lavoro (12/10/2026): solo da fare */}
      {!s.fatto && <PannelloTimer lavoro={lavoro} s={s} />}
      <p className="text-[11px] text-slate-500">
        {titoloProgetto(lavoro)}
        {lavoro.scadenza && (
          <> · consegna {new Date(lavoro.scadenza).toLocaleDateString("it-IT")}</>
        )}
      </p>
      {/* se lo step è nato duplicandone un altro, il perché resta qui */}
      {(s.motivo || s.motivoTipo) && (
        <p className="rounded-md bg-amber-50 px-2 py-1 text-[11px] text-amber-800">
          <Copy className="mr-1 inline h-3 w-3" /> Nato da una duplica —
          motivo: {[s.motivoTipo, s.motivo].filter(Boolean).join(" · ")}
        </p>
      )}

      <div className="flex flex-wrap items-center gap-1.5">
        <input
          type="datetime-local"
          value={quando}
          onChange={(ev) => {
            setQuando(ev.target.value);
            setErrore("");
            setSalvato(false);
          }}
          max={
            lavoro.scadenza ? `${lavoro.scadenza.slice(0, 10)}T23:59` : undefined
          }
          className="rounded-md border border-slate-300 bg-white px-2 py-1 text-xs"
        />
        <select
          value={durata}
          onChange={(ev) => {
            setDurata(Number(ev.target.value));
            setSalvato(false);
          }}
          aria-label="Tempo di realizzo"
          className="rounded-md border border-slate-300 bg-white px-1.5 py-1 text-xs"
        >
          {DURATE_STEP.map((m) => (
            <option key={m} value={m}>
              {oreMinuti(m)}
            </option>
          ))}
        </select>
        <button
          type="button"
          onClick={() => salva()}
          className="rounded-md bg-slate-900 px-2 py-1 text-xs font-medium text-white hover:bg-slate-800"
        >
          Salva
        </button>
        {stato === "fatto" ? (
          <button
            type="button"
            onClick={() => salva(false)}
            className="rounded-md border border-slate-200 px-2 py-1 text-xs font-medium text-slate-600 hover:bg-slate-50"
          >
            Rimetti da fare
          </button>
        ) : (
          <button
            type="button"
            onClick={() => salva(true)}
            className="rounded-md bg-emerald-600 px-2 py-1 text-xs font-medium text-white hover:bg-emerald-700"
          >
            Fatto
          </button>
        )}
        {/* Copia dello step su un altro giorno/orario (doppio lavoro) */}
        <button
          type="button"
          onClick={() => {
            setDuplica((v) => !v);
            setEsitoDuplica("");
          }}
          title="Duplica lo step su un altro giorno/orario (anche col tasto destro sul calendario)"
          className={cn(
            "inline-flex items-center gap-1 rounded-md border px-2 py-1 text-xs font-medium",
            duplica
              ? "border-slate-900 bg-slate-900 text-white"
              : "border-slate-200 text-slate-600 hover:bg-slate-50",
          )}
        >
          <Copy className="h-3 w-3" /> Duplica
        </button>
        {/* Via dal calendario: lo step torna nella sveglia come da fare */}
        <button
          type="button"
          onClick={() => togliDalCalendario(lavoro.id, s.id)}
          title="Toglilo dal calendario: torna nella sveglia come da fare"
          className="ml-auto inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-slate-400 hover:bg-red-50 hover:text-red-600"
        >
          <Trash2 className="h-3 w-3" /> Togli dal calendario
        </button>
      </div>

      {duplica && (
        <DuplicaStepForm
          lavoro={lavoro}
          step={s}
          onFatto={(esito) => {
            setDuplica(false);
            setEsitoDuplica(esito);
          }}
        />
      )}

      {/* LE NOTE DELLO STEP (09/10/2026): le stesse della sveglia, a
          tendina — chiuse occupano una riga */}
      <NoteStep lavoroId={lavoro.id} stepId={s.id} aTendina />

      {errore ? (
        <p className="text-[11px] font-medium text-red-700">{errore}</p>
      ) : salvato ? (
        <p className="text-[11px] font-medium text-emerald-700">Salvato.</p>
      ) : esitoDuplica ? (
        <p className="text-[11px] font-medium text-emerald-700">
          {esitoDuplica}
        </p>
      ) : null}
    </div>
  );
}

// ── Duplica di uno step (27/08/2026, stile Outlook) ─────────────────────
// La copia nasce NELLO STESSO progetto dell'originale (cliente, servizio e
// tutto viaggiano con lei), su giorno/orario scelti, con la MOTIVAZIONE che
// resta registrata: si legge nella scheda e nel report «Step fatti».
// Parte «da fare»: la spunta chi la lavora, così i conteggi ore registrano
// chi e quanto, come per ogni altro step.
function DuplicaStepForm({
  lavoro,
  step: s,
  onFatto,
}: {
  lavoro: Lavoro;
  step: StepProgetto;
  onFatto: (esito: string) => void;
}) {
  const [quando, setQuando] = useState(
    s.quando ? perInputLocale(new Date(s.quando)) : "",
  );
  const [durata, setDurata] = useState(durataStep(s));
  const [motivo, setMotivo] = useState("");
  // il MOTIVO dall'elenco di Super Admin (01/10/2026): obbligatorio, così i
  // report contano le rilavorazioni per motivo; la nota resta libera
  const anagraficaMotivi = useMotiviDuplica();
  const motivi =
    anagraficaMotivi.length > 0
      ? anagraficaMotivi.map((m) => m.nome)
      : MOTIVI_DUPLICA_DI_PARTENZA;
  const [motivoTipo, setMotivoTipo] = useState("");
  const [errore, setErrore] = useState("");
  // A CHI VA LA COPIA (12/10/2026, richiesta dell'utente): «se Kristal
  // duplica uno step di un altro e poi ci va a fare delle attività» la copia
  // deve stare nel SUO calendario e le ore essere sue. Di base va a chi
  // duplica; si può lasciare a chi aveva l'originale o darla a un altro.
  const team = useTeam();
  const chiSei = useChiSei();
  const [chi, setChi] = useState(chiSei?.id ?? s.assegnatoA ?? "");

  const invia = () => {
    if (!quando) {
      setErrore("Scegli giorno e orario della copia.");
      return;
    }
    if (!motivoTipo) {
      setErrore("Scegli il motivo della duplica.");
      return;
    }
    const persona = team.find((p) => p.id === chi);
    duplicaStep(lavoro.id, s.id, {
      quando: new Date(quando).toISOString(),
      minuti: durata,
      motivo,
      motivoTipo,
      assegnatoA: persona?.id,
      assegnatoNome: persona?.nome,
    });
    onFatto(
      `Step duplicato: «${s.testo}» anche ${new Date(quando).toLocaleString(
        "it-IT",
        {
          weekday: "long",
          day: "numeric",
          month: "long",
          hour: "2-digit",
          minute: "2-digit",
        },
      )}.`,
    );
  };

  return (
    <div className="space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-2.5">
      <p className="text-xs font-semibold text-slate-800">
        Duplica: stessa attività, altro giorno/orario
      </p>
      <p className="text-[11px] text-slate-500">
        La copia nasce nello stesso progetto — {titoloProgetto(lavoro)} —
        parte «da fare» e, una volta spuntata, conta nei report ore come
        ogni altro step.
      </p>
      <div className="flex flex-wrap items-center gap-1.5">
        <input
          type="datetime-local"
          value={quando}
          onChange={(ev) => {
            setQuando(ev.target.value);
            setErrore("");
          }}
          aria-label="Giorno e orario della copia"
          className="rounded-md border border-slate-300 bg-white px-2 py-1 text-xs"
        />
        <select
          value={durata}
          onChange={(ev) => setDurata(Number(ev.target.value))}
          aria-label="Tempo di realizzo della copia"
          className="rounded-md border border-slate-300 bg-white px-1.5 py-1 text-xs"
        >
          {DURATE_STEP.map((m) => (
            <option key={m} value={m}>
              {oreMinuti(m)}
            </option>
          ))}
        </select>
      </div>
      <select
        value={chi}
        onChange={(ev) => setChi(ev.target.value)}
        aria-label="A chi va la copia"
        title="Chi la fa: la copia va nel suo calendario e le ore sono sue"
        className="w-full rounded-md border border-slate-300 bg-white px-2 py-1 text-xs"
      >
        <option value="">A chi va la copia: nessuno</option>
        {team.map((p) => (
          <option key={p.id} value={p.id}>
            A chi va la copia: {p.nome}
            {p.id === s.assegnatoA ? " (come l'originale)" : ""}
          </option>
        ))}
      </select>
      <select
        value={motivoTipo}
        onChange={(ev) => {
          setMotivoTipo(ev.target.value);
          setErrore("");
        }}
        aria-label="Motivo della duplica"
        className="w-full rounded-md border border-slate-300 bg-white px-2 py-1 text-xs"
      >
        <option value="">Motivo della duplica…</option>
        {motivi.map((m) => (
          <option key={m} value={m}>
            {m}
          </option>
        ))}
      </select>
      <textarea
        value={motivo}
        onChange={(ev) => setMotivo(ev.target.value)}
        rows={2}
        placeholder="Nota (facoltativa): cosa cambia, es. il cliente vuole un'altra foto — resta registrata"
        className="w-full rounded-md border border-slate-300 bg-white px-2 py-1 text-xs"
      />
      {errore && (
        <p className="text-[11px] font-medium text-red-700">{errore}</p>
      )}
      <button
        type="button"
        onClick={invia}
        className="inline-flex items-center gap-1 rounded-md bg-slate-900 px-2.5 py-1 text-xs font-medium text-white hover:bg-slate-800"
      >
        <Copy className="h-3 w-3" /> Duplica lo step
      </button>
    </div>
  );
}
// ── Una check-list del compito (avvio o chiusura), spuntabile ───────────
function ChecklistCompito({
  titolo,
  voci,
  disabled,
  onToggle,
}: {
  titolo: string;
  voci: { testo: string; fatto: boolean }[];
  disabled: boolean;
  onToggle: (i: number) => void;
}) {
  if (voci.length === 0) return null;
  return (
    <div>
      <span className="text-xs font-semibold text-slate-700">
        {titolo} ({voci.filter((v) => v.fatto).length}/{voci.length})
      </span>
      <ul className="mt-1 space-y-0.5">
        {voci.map((v, i) => (
          <li key={i}>
            <label
              className={cn(
                "flex items-center gap-2 rounded-md bg-white px-2 py-1 text-xs text-slate-700",
                disabled ? "opacity-50" : "cursor-pointer",
              )}
            >
              <input
                type="checkbox"
                checked={v.fatto}
                onChange={() => onToggle(i)}
                disabled={disabled}
                className="h-3.5 w-3.5 rounded border-slate-300"
              />
              <span className={cn(v.fatto && "text-slate-400 line-through")}>
                {i + 1}. {v.testo}
              </span>
            </label>
          </li>
        ))}
      </ul>
    </div>
  );
}

function PannelloCompito({ c }: { c: Compito }) {
  const [ore, setOre] = useState(
    c.oreEffettive != null ? String(c.oreEffettive) : "",
  );
  const avvioOk = avvioCompleto(c);
  const chiusuraOk = chiusuraCompleta(c);
  const oreNum = Number(ore.replace(",", "."));
  // ZERO ORE È UNA RISPOSTA VALIDA (08/09/2026, richiesta dell'utente):
  // molti compiti sono promemoria — «ricordarsi di sentire il cliente» — e
  // pretendere un numero maggiore di zero costringeva a inventare mezz'ora
  // di lavoro mai fatta, che poi finiva nei report delle ore. Il campo
  // resta obbligatorio (bisogna dire QUALCOSA), ma può dire «0».
  const puoConcludere =
    !c.fatto && avvioOk && chiusuraOk && ore.trim() !== "" && oreNum >= 0;

  // Spunta una voce di una delle check-list del compito.
  const toggleVoce = (
    campo: "checklistAvvio" | "checklistChiusura" | "checklist",
    i: number,
  ) => {
    const voci = c[campo];
    if (!voci) return;
    updateCompito(c.id, {
      [campo]: voci.map((v, j) => (j === i ? { ...v, fatto: !v.fatto } : v)),
    });
  };

  return (
    <div className="space-y-2 rounded-lg border border-teal-200 bg-teal-50/50 p-2.5">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600">
        {c.oreStimate != null && (
          <span>
            ⏱ Stimate: <strong>{c.oreStimate} h</strong>
          </span>
        )}
        {c.oreEffettive != null && (
          <span>
            ✅ Effettive: <strong>{c.oreEffettive} h</strong>
          </span>
        )}
      </div>

      {/* CHECK-LIST DI AVVIO: senza compilarla non si procede col lavoro */}
      {c.checklistAvvio && c.checklistAvvio.length > 0 && (
        <ChecklistCompito
          titolo="✳️ Check-list di AVVIO"
          voci={c.checklistAvvio}
          disabled={c.fatto}
          onToggle={(i) => toggleVoce("checklistAvvio", i)}
        />
      )}
      {!avvioOk && !c.fatto && (
        <p className="rounded-md bg-amber-50 px-2 py-1.5 text-xs font-medium text-amber-700">
          🚦 Compila la check-list di avvio per poter procedere col compito.
        </p>
      )}

      {/* Checklist legacy (compiti vecchi con lista unica) */}
      {c.checklist && c.checklist.length > 0 && (
        <ChecklistCompito
          titolo="Checklist operativa"
          voci={c.checklist}
          disabled={c.fatto || !avvioOk}
          onToggle={(i) => toggleVoce("checklist", i)}
        />
      )}

      {/* CHECK-LIST DI CHIUSURA: senza non si dà l'ok definitivo */}
      {c.checklistChiusura && c.checklistChiusura.length > 0 && (
        <ChecklistCompito
          titolo="🏁 Check-list di CHIUSURA"
          voci={c.checklistChiusura}
          disabled={c.fatto || !avvioOk}
          onToggle={(i) => toggleVoce("checklistChiusura", i)}
        />
      )}

      {/* La data del compito è "entro quando va fatto": si cambia qui o
          trascinandolo in un altro giorno. Nessun altro limite. */}
      {!c.fatto && (
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="text-slate-500">Da fare entro il:</span>
          <input
            type="date"
            value={c.entroData.slice(0, 10)}
            onChange={(e) => {
              if (!e.target.value) return;
              updateCompito(c.id, {
                entroData: new Date(e.target.value).toISOString(),
              });
            }}
            className="rounded-md border border-slate-200 px-2 py-1 text-xs"
            aria-label="Data entro cui fare il compito"
          />
        </div>
      )}

      {/* Conclusione: ore effettive OBBLIGATORIE */}
      {!c.fatto && (
        <div className="flex flex-wrap items-center gap-2 border-t border-teal-100 pt-2">
          <label className="inline-flex items-center gap-1.5 text-xs text-slate-600">
            Ore effettive impiegate *
            <input
              type="number"
              step="0.5"
              // zero ammesso: un promemoria non è lavoro (08/09/2026)
              min="0"
              value={ore}
              onChange={(e) => setOre(e.target.value)}
              placeholder="0"
              className="w-20 rounded-md border border-slate-200 px-2 py-1 text-xs"
              aria-label="Ore effettive"
            />
          </label>
          <button
            type="button"
            disabled={!puoConcludere}
            onClick={() =>
              updateCompito(c.id, {
                fatto: true,
                oreEffettive: oreNum,
                conclusoAt: new Date().toISOString(),
              })
            }
            title={
              !avvioOk
                ? "Compila prima la check-list di avvio"
                : !chiusuraOk
                  ? "Completa la check-list di chiusura per l'ok definitivo"
                  : ore.trim() === ""
                    ? "Inserisci le ore effettive"
                    : "Concludi il compito"
            }
            className="rounded-lg bg-teal-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-teal-700 disabled:cursor-not-allowed disabled:opacity-40"
          >
            ✓ Concludi compito
          </button>
          {avvioOk && !chiusuraOk && (
            <span className="text-[10px] text-amber-600">
              Per l&apos;ok definitivo completa la check-list di chiusura.
            </span>
          )}
        </div>
      )}
    </div>
  );
}


/** Testo accorciato con i puntini: i riassunti non devono allagare. */
const corto = (t: string, quanti: number) =>
  t.length > quanti ? `${t.slice(0, quanti).trimEnd()}…` : t;

/**
 * IL RIQUADRO «PERCHÉ L'HAI CAMBIATO» (02/09/2026, richiesta dell'utente).
 * Sta in basso e non blocca niente: la modifica è già fatta e già segnata
 * nel diario. Questa è solo la spiegazione, ed è facoltativa — se non si
 * scrive resta comunque la riga «data: 12/09 → 19/09, di Simone», che è già
 * un'informazione.
 */
function PerchéModificato({
  dati,
  onChiudi,
}: {
  dati: {
    id: string;
    titolo: string;
    cosa: CosaModificata;
    da?: string;
    a?: string;
  };
  onChiudi: () => void;
}) {
  const [motivo, setMotivo] = useState("");
  const [salvato, setSalvato] = useState(false);

  // ⚠️ NON SPARISCE MENTRE SCRIVI (corretto l'08/09/2026, segnalato
  // dall'utente). Prima si chiudeva da solo dopo venti secondi: chi si
  // fermava a pensare la frase se la vedeva sparire sotto le dita, e il
  // testo era perso. Ora resta finché non decidi tu — con «Salva», con
  // «Chiudi» o con Esc. Solo DOPO aver salvato si toglie di mezzo da solo.
  useEffect(() => {
    if (!salvato) return;
    const t = window.setTimeout(onChiudi, 1500);
    return () => window.clearTimeout(t);
  }, [onChiudi, salvato]);

  // Esc chiude, come ovunque nel CRM
  useEffect(() => {
    const esc = (e: KeyboardEvent) => {
      if (e.key === "Escape") onChiudi();
    };
    document.addEventListener("keydown", esc);
    return () => document.removeEventListener("keydown", esc);
  }, [onChiudi]);

  return (
    <div className="fixed bottom-4 left-1/2 z-50 w-[min(30rem,92vw)] -translate-x-1/2 rounded-xl border border-slate-200 bg-white p-3 shadow-2xl">
      {salvato ? (
        <p className="text-sm font-medium text-emerald-700">
          ✓ Motivo registrato nel diario.
        </p>
      ) : (
        <>
          {/* il prima/dopo si accorcia: su una descrizione lunga riempiva
              tre righe e il campo per scrivere finiva schiacciato in fondo */}
          <p className="text-xs leading-snug text-slate-500">
            <span className="font-medium text-slate-700">
              {corto(dati.titolo, 60)}
            </span>{" "}
            · {COSA_MODIFICATA_LABELS[dati.cosa].toLowerCase()}
            {dati.da && dati.a
              ? `: ${corto(dati.da, 32)} → ${corto(dati.a, 32)}`
              : " cambiata"}
          </p>
          <p className="mt-1 text-xs font-medium text-slate-700">
            Perché?{" "}
            <span className="font-normal text-slate-400">
              (facoltativo — resta nel diario di questo elemento)
            </span>
          </p>
          <form
            className="mt-1.5"
            onSubmit={(ev) => {
              ev.preventDefault();
              if (!motivo.trim()) {
                onChiudi();
                return;
              }
              scriviMotivo(dati.id, motivo);
              setSalvato(true);
            }}
          >
            {/* CAMPO GRANDE (08/09/2026): una riga sola invitava a scrivere
                tre parole. Qui ci sta una spiegazione vera, e si allarga
                trascinando l'angolo se serve ancora più spazio. */}
            <textarea
              value={motivo}
              onChange={(ev) => setMotivo(ev.target.value)}
              onKeyDown={(ev) => {
                // Invio manda, A-capo con Maiusc+Invio: come nelle chat
                if (ev.key === "Enter" && !ev.shiftKey) {
                  ev.preventDefault();
                  ev.currentTarget.form?.requestSubmit();
                }
              }}
              autoFocus
              rows={3}
              placeholder="Es. il cliente ha chiesto di rimandare a dopo la fiera, ci risente lui la settimana prossima"
              className="input w-full resize-y text-sm"
            />
            <div className="mt-1.5 flex items-center gap-2">
              <button
                type="submit"
                className="rounded-lg bg-slate-900 px-3 py-2 text-sm font-medium text-white hover:bg-slate-800"
              >
                Salva
              </button>
              <button
                type="button"
                onClick={onChiudi}
                className="rounded-lg px-2 py-2 text-sm text-slate-400 hover:text-slate-700"
              >
                Chiudi
              </button>
              <span className="ml-auto text-[10px] text-slate-400">
                Invio per salvare · Maiusc+Invio per andare a capo
              </span>
            </div>
          </form>
        </>
      )}
    </div>
  );
}


/**
 * IL DIARIO DI UNA COSA: cosa è cambiato, quando, per mano di chi e —
 * quando qualcuno l'ha scritto — perché. Compare solo se c'è qualcosa da
 * mostrare: su una cosa mai toccata sarebbe una scatola vuota.
 */
function DiarioModifiche({ riferimentoId }: { riferimentoId: string }) {
  const righe = useModifiche(riferimentoId);
  if (righe.length === 0) return null;
  return (
    <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-2.5">
      <p className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
        Modifiche nel tempo ({righe.length})
      </p>
      <ul className="space-y-1">
        {righe.map((m) => (
          <li key={m.id} className="text-[11px] leading-snug text-slate-600">
            <span className="font-medium text-slate-700">
              {COSA_MODIFICATA_LABELS[m.cosa]}
            </span>
            {m.da && m.a ? `: ${m.da} → ${m.a}` : ""}
            <span className="text-slate-400">
              {" · "}
              {new Date(m.createdAt).toLocaleDateString("it-IT")}
              {m.chiNome ? ` · ${m.chiNome}` : ""}
            </span>
            {m.motivo && (
              <span className="block italic text-slate-500">
                «{m.motivo}»
              </span>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}


/**
 * CORREGGERE UN COMPITO SENZA SPOSTARLO. Capita di dover precisare cosa va
 * fatto, o di aggiungere una nota, senza toccare la data: prima si poteva
 * solo spuntarlo o rimandarlo. Ogni correzione finisce nel diario.
 */
function CorreggiCompito({
  c,
  onModifica,
}: {
  c: Compito;
  onModifica: (cosa: CosaModificata, da: string, a: string) => void;
}) {
  const [apri, setApri] = useState(false);
  const [titolo, setTitolo] = useState(c.titolo);
  const [note, setNote] = useState(c.note ?? "");
  const cambiato = titolo.trim() !== c.titolo || note.trim() !== (c.note ?? "");

  if (!apri)
    return (
      <button
        type="button"
        onClick={() => setApri(true)}
        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2 py-1 text-xs font-medium text-slate-600 hover:bg-slate-50"
      >
        ✏️ Correggi testo o nota
      </button>
    );

  return (
    <form
      onSubmit={(ev) => {
        ev.preventDefault();
        if (!titolo.trim() || !cambiato) {
          setApri(false);
          return;
        }
        if (titolo.trim() !== c.titolo)
          onModifica("descrizione", c.titolo, titolo.trim());
        if (note.trim() !== (c.note ?? ""))
          onModifica(
            "descrizione",
            c.note || "(nessuna nota)",
            note.trim() || "(nessuna nota)",
          );
        updateCompito(c.id, {
          titolo: titolo.trim(),
          note: note.trim() || undefined,
        });
        setApri(false);
      }}
      className="space-y-2 rounded-lg border border-slate-200 bg-white p-2.5"
    >
      <label className="block">
        <span className="mb-1 block text-[11px] font-medium text-slate-500">
          Cosa va fatto
        </span>
        <input
          value={titolo}
          onChange={(ev) => setTitolo(ev.target.value)}
          className="input text-sm"
        />
      </label>
      <label className="block">
        <span className="mb-1 block text-[11px] font-medium text-slate-500">
          Nota
        </span>
        <textarea
          value={note}
          onChange={(ev) => setNote(ev.target.value)}
          rows={2}
          className="input resize-none text-sm"
        />
      </label>
      <div className="flex items-center gap-2">
        <button
          type="submit"
          disabled={!cambiato}
          className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-40"
        >
          Salva
        </button>
        <button
          type="button"
          onClick={() => setApri(false)}
          className="text-xs text-slate-400 hover:text-slate-700"
        >
          Annulla
        </button>
      </div>
    </form>
  );
}
