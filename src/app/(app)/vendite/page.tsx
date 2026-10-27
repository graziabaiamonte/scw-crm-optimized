"use client";

// VENDITE (09/09/2026) — il calendario A PARTE dei venditori, per i
// contatti a freddo. Non c'entra con quello di produzione (step dei
// progetti, appunti personali): qui ci sono solo gli STEP coi contatti —
// chiamate, email, WhatsApp, incontri — fatti e in programma.
//
// ⚠️ SEZIONE SUA, NON DENTRO AI CONTATTI (11/09/2026, richiesta
// dell'utente). Prima stava sotto /contatti/calendario, ma è un posto di
// lavoro a sé: «un venditore deve vedere con un quadro completo la
// situazione di tutti». Quindi voce di menù «Vendite», e nella scheda di
// un contatto o di un'azienda resta la timeline di QUELLO soltanto.
//
// Tre modi di guardare lo stesso periodo: MESE (il colpo d'occhio),
// SETTIMANA (le colonne coi giorni, dove si trascina) ed ELENCO. Avanti e
// indietro nel tempo col passo della vista: un mese o sette giorni.
//
// In cima i filtri CONTATTO e AZIENDA (più la ricerca libera). Con un
// filtro impostato compaiono le TIMELINE delle opportunità di quel
// contatto/azienda, una per area operativa: gli step fatti e quelli da
// fare, in fila. Senza filtro si vedono le timeline di TUTTE le
// opportunità aperte, che è poi il quadro d'insieme.
//
// Uno step è una voce del diario (`interazioni-store`): la stessa cosa
// che si vede sotto la scheda del contatto. Le operazioni passano da
// `vendite.ts`, che tiene allineato il «risentire il» della persona.
import { Suspense, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  ChevronLeft,
  ChevronRight,
  Plus,
  Check,
  Trash2,
  X,
  CalendarDays,
  List,
  Search,
  TrendingUp,
  RotateCcw,
  Sparkles,
  Wrench,
  Flag,
  ArrowRight,
} from "lucide-react";
import {
  useImpegniProduzione,
  useSpuntaRicordata,
  TIPO_IMPEGNO_LABELS,
  type ImpegnoProduzione,
  type TipoImpegnoProduzione,
} from "@/lib/calendari-incrociati";
import { cn } from "@/lib/utils";
import { useRole } from "@/components/role-context";
import { ComboRicerca } from "@/components/combo-ricerca";
import { ComboAzienda } from "@/components/combo-azienda";
import { useChiSei } from "@/lib/team-store";
import { usePersone } from "@/lib/persone-store";
import { useContatti, relazioneDi, zoneVisibili } from "@/lib/contatti-store";
import {
  useTutteInterazioni,
  ultimoStepFatto,
  TIPI_INTERAZIONE,
  TIPO_INTERAZIONE_LABELS,
  type Interazione,
  type TipoInterazione,
} from "@/lib/interazioni-store";
import {
  useOpportunita,
  opportunitaDi,
  faseDi,
  FASE_LABELS,
  FASE_BADGE,
  type Opportunita,
} from "@/lib/opportunita-store";
import { useAreeOperative } from "@/lib/aree-operative-store";
import {
  pianificaStep,
  segnaStepFatto,
  riapriStep,
  modificaStep,
  eliminaStep,
  spostaStep,
  apriOpportunita,
} from "@/lib/vendite";
import { TimelineOpportunita } from "@/components/timeline-opportunita";
import {
  ICONA_INTERAZIONE,
  SceltaOpportunita,
} from "@/components/diario-contatto";

// ── date ─────────────────────────────────────────────────────────────
const GIORNI = ["Lun", "Mar", "Mer", "Gio", "Ven", "Sab", "Dom"];
const DURATE = [15, 30, 45, 60, 90, 120];

// I tre modi di guardare il periodo (11/09/2026).
type Vista = "mese" | "settimana" | "elenco";
const VISTE: { key: Vista; label: string }[] = [
  { key: "mese", label: "Mese" },
  { key: "settimana", label: "Settimana" },
  { key: "elenco", label: "Elenco" },
];
/** Quanti step si leggono in una casella del mese prima del «+N altri». */
const NEL_GIORNO = 3;

// L'ALTRO CALENDARIO (18/09/2026): le voci di produzione si vedono in
// grigio, con l'icona del loro tipo, e non si toccano da qui.
const ICONA_PRODUZIONE: Record<
  TipoImpegnoProduzione,
  React.ComponentType<{ className?: string }>
> = {
  step: Wrench,
  task: Flag,
  personale: CalendarDays,
  compito: Check,
};

function lunediDi(d: Date): Date {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  x.setDate(x.getDate() - ((x.getDay() + 6) % 7));
  return x;
}
function piuGiorni(d: Date, n: number): Date {
  const x = new Date(d);
  x.setDate(x.getDate() + n);
  return x;
}
const due = (n: number) => String(n).padStart(2, "0");
const ymd = (d: Date) => `${d.getFullYear()}-${due(d.getMonth() + 1)}-${due(d.getDate())}`;
/** ISO → valore per <input type="datetime-local"> (ora locale) */
const perCampo = (iso: string) => {
  const d = new Date(iso);
  return `${ymd(d)}T${due(d.getHours())}:${due(d.getMinutes())}`;
};
const daCampo = (v: string) => new Date(v).toISOString();
const fmtOra = (iso: string) =>
  new Date(iso).toLocaleTimeString("it-IT", { hour: "2-digit", minute: "2-digit" });
const fmtGiornoLungo = (iso: string) =>
  new Date(iso).toLocaleDateString("it-IT", {
    weekday: "short",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
/** domani alle 9, nel formato del campo */
function domaniAlleNove(): string {
  const d = piuGiorni(new Date(), 1);
  d.setHours(9, 0, 0, 0);
  return d.toISOString();
}

// I parametri dell'indirizzo (?contatto=…) richiedono il contorno Suspense.
export default function CalendarioVenditePage() {
  return (
    <Suspense fallback={null}>
      <Pagina />
    </Suspense>
  );
}

function Pagina() {
  const params = useSearchParams();
  const { role } = useRole();
  const chiSei = useChiSei();
  const vedeTutto = role === "admin" || role === "responsabile";
  const persone = usePersone();
  const aziende = useContatti();
  const tutte = useTutteInterazioni();
  const opps = useOpportunita();
  const aree = useAreeOperative();

  const [personaId, setPersonaId] = useState(params.get("contatto") ?? "");
  const [aziendaId, setAziendaId] = useState(params.get("azienda") ?? "");
  const [oppEvidenziata, setOppEvidenziata] = useState(
    params.get("opportunita") ?? "",
  );
  // se l'indirizzo cambia mentre si è già qui (dalle Relazioni), i filtri
  // seguono: stato derivato, aggiustato durante il disegno
  const chiaveParams = `${params.get("contatto")}|${params.get("azienda")}|${params.get("opportunita")}`;
  const [ultimaChiave, setUltimaChiave] = useState(chiaveParams);
  if (chiaveParams !== ultimaChiave) {
    setUltimaChiave(chiaveParams);
    setPersonaId(params.get("contatto") ?? "");
    setAziendaId(params.get("azienda") ?? "");
    setOppEvidenziata(params.get("opportunita") ?? "");
  }

  const [cerca, setCerca] = useState("");
  // il venditore vede i suoi; direzione e capo partono da «tutti»
  const [soloMiei, setSoloMiei] = useState(!vedeTutto);
  // MESE, SETTIMANA, ELENCO (11/09/2026). Si parte dal mese: è il quadro
  // d'insieme che serve al venditore. La settimana resta per lavorarci
  // dentro (è lì che si trascinano gli step da un giorno all'altro).
  const [vista, setVista] = useState<Vista>("mese");
  // una sola data tiene il posto nel tempo per tutte e tre le viste
  const [ancora, setAncora] = useState(() => {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    return d;
  });
  const lunedi = lunediDi(ancora);
  const [nuovo, setNuovo] = useState<null | {
    quando?: string;
    opp?: Opportunita;
  }>(null);
  const [apertoId, setApertoId] = useState<string | null>(null);
  // la casella del mese aperta per intero («+N altri»)
  const [giornoAperto, setGiornoAperto] = useState("");
  // senza filtro: le timeline di TUTTE le opportunità aperte, a gruppi di 10
  const [timelineTutte, setTimelineTutte] = useState(false);
  // UNA SOLA TIMELINE, QUELLA CHE MI SERVE (11/09/2026, richiesta
  // dell'utente): col calendario pulito sopra, si clicca un appuntamento e
  // compare la sua striscia; cliccandone un altro, prende il posto della
  // precedente. Qui si tiene l'opportunità dell'ultimo step toccato.
  const [oppSingola, setOppSingola] = useState("");
  const [quanteTimeline, setQuanteTimeline] = useState(10);

  // ── L'ALTRO CALENDARIO (18/09/2026, richiesta dell'utente) ────────────
  // Chi vende e produce insieme deve fissare un appuntamento sapendo se in
  // quell'ora ha già un impegno di produzione. Con la spunta si vedono
  // anche quelli, in grigio: solo per guardare, e si aprono di là. La
  // spunta resta ricordata sul browser.
  const [ancheProduzione, setAncheProduzione] = useSpuntaRicordata(
    "crm-vendite-anche-produzione",
  );
  const produzioneTutta = useImpegniProduzione();
  const [prodAperto, setProdAperto] = useState<ImpegnoProduzione | null>(null);

  /**
   * Cliccando un appuntamento si apre il suo dettaglio e, di fianco, si
   * ricorda a quale opportunità appartiene: se le timeline sono chiuse,
   * quella dello step compare da sola in cima. Un altro click la cambia.
   */
  const apriStep = (s: Interazione) => {
    setApertoId(s.id);
    setOppSingola(s.opportunitaId ?? "");
  };

  /**
   * ⬅️➡️ SI TRASCINA ANCHE NEL MESE (11/09/2026, richiesta dell'utente).
   * Nella settimana si sposta solo dentro i sette giorni che si vedono;
   * qui il mese intero è davanti, e uno step si porta dove serve anche di
   * tre settimane. Dove si è mollato lo dice il DOM — ogni casella porta
   * scritto il suo giorno — non un conto sui pixel. L'ora resta quella.
   */
  const [presoNelMese, setPresoNelMese] = useState<string | null>(null);
  const [sopraGiorno, setSopraGiorno] = useState<string | null>(null);
  const inizioTocco = useRef<{ x: number; y: number; mosso: boolean } | null>(
    null,
  );
  const giornoSotto = (x: number, y: number): string | null => {
    const el = document.elementFromPoint(x, y);
    return (el?.closest("[data-giorno]") as HTMLElement | null)?.dataset.giorno ?? null;
  };
  const prendiNelMese = (ev: React.PointerEvent, s: Interazione) => {
    if (ev.button !== 0) return;
    inizioTocco.current = { x: ev.clientX, y: ev.clientY, mosso: false };
    setPresoNelMese(s.id);
    try {
      (ev.currentTarget as HTMLElement).setPointerCapture(ev.pointerId);
    } catch {
      // niente: il trascinamento funziona comunque
    }
  };
  const muoviNelMese = (ev: React.PointerEvent, s: Interazione) => {
    const p = inizioTocco.current;
    if (!p || presoNelMese !== s.id) return;
    if (!p.mosso && Math.abs(ev.clientX - p.x) + Math.abs(ev.clientY - p.y) > 5)
      p.mosso = true;
    if (p.mosso) setSopraGiorno(giornoSotto(ev.clientX, ev.clientY));
  };
  const mollaNelMese = (ev: React.PointerEvent, s: Interazione, suo: string) => {
    const p = inizioTocco.current;
    inizioTocco.current = null;
    setPresoNelMese(null);
    setSopraGiorno(null);
    if (!p) return;
    if (!p.mosso) {
      apriStep(s);
      return;
    }
    const arrivo = giornoSotto(ev.clientX, ev.clientY);
    if (!arrivo || arrivo === suo) return;
    const [a, m, g] = arrivo.split("-").map(Number);
    const nuova = new Date(s.data);
    nuova.setFullYear(a, m - 1, g);
    spostaStep(s.id, nuova.toISOString());
  };

  // ── IL TRASCINAMENTO da un giorno all'altro (come in produzione) ─────
  // Si prende la card col puntatore e la si porta in un'altra colonna:
  // l'ora resta quella, cambia il giorno. Senza movimento è un clic e si
  // apre il dettaglio. Il «cattura puntatore» tiene il trascinamento
  // anche se il dito esce dalla card.
  const grigliaRef = useRef<HTMLDivElement>(null);
  const [trascina, setTrascina] = useState<{
    id: string;
    xIniziale: number;
    yIniziale: number;
    colonnaPx: number;
    deltaGiorni: number;
    mosso: boolean;
  } | null>(null);
  const larghezzaColonna = () => {
    const rect = grigliaRef.current?.getBoundingClientRect();
    return rect ? rect.width / 7 : 0;
  };
  const iniziaTrascino = (ev: React.PointerEvent, s: Interazione) => {
    if (ev.pointerType === "mouse" && ev.button !== 0) return;
    try {
      (ev.currentTarget as HTMLElement).setPointerCapture?.(ev.pointerId);
    } catch {
      // niente: il trascinamento funziona comunque
    }
    setTrascina({
      id: s.id,
      xIniziale: ev.clientX,
      yIniziale: ev.clientY,
      colonnaPx: larghezzaColonna(),
      deltaGiorni: 0,
      mosso: false,
    });
  };
  const muoviTrascino = (ev: React.PointerEvent, s: Interazione) => {
    if (!trascina || trascina.id !== s.id) return;
    const dx = ev.clientX - trascina.xIniziale;
    const dy = ev.clientY - trascina.yIniziale;
    setTrascina({
      ...trascina,
      deltaGiorni:
        trascina.colonnaPx > 0 ? Math.round(dx / trascina.colonnaPx) : 0,
      mosso: trascina.mosso || Math.abs(dx) > 4 || Math.abs(dy) > 4,
    });
  };
  const concludiTrascino = (s: Interazione) => {
    if (!trascina || trascina.id !== s.id) return;
    const t = trascina;
    setTrascina(null);
    if (!t.mosso) {
      apriStep(s);
      return;
    }
    if (t.deltaGiorni === 0) return;
    const nuova = new Date(s.data);
    nuova.setDate(nuova.getDate() + t.deltaGiorni);
    spostaStep(s.id, nuova.toISOString());
  };

  const zone = zoneVisibili(role);
  const aziendeVisibili = aziende
    .filter((a) => zone.includes(relazioneDi(a)))
    .map((a) => ({ id: a.id, label: a.azienda || a.nome }))
    .sort((a, b) => a.label.localeCompare(b.label));
  const personeOpzioni = persone
    .map((p) => ({
      id: p.id,
      label: p.aziendaNome ? `${p.nome} · ${p.aziendaNome}` : p.nome,
    }))
    .sort((a, b) => a.label.localeCompare(b.label));

  const nomePersona = (id?: string) =>
    id ? (persone.find((p) => p.id === id)?.nome ?? "") : "";
  const nomeAzienda = (id?: string) => {
    if (!id) return "";
    const a = aziende.find((x) => x.id === id);
    return a ? a.azienda || a.nome : "";
  };
  const areaDi = (id?: string) =>
    id ? opps.find((o) => o.id === id)?.areaNome : undefined;

  // ── gli step che passano i filtri ────────────────────────────────────
  const q = cerca.trim().toLowerCase();
  const step = tutte.filter((i) => {
    if (personaId && i.personaId !== personaId) return false;
    if (aziendaId && i.aziendaId !== aziendaId) return false;
    if (soloMiei && i.creatoDaId && i.creatoDaId !== chiSei?.id) return false;
    if (q) {
      const testo = [
        i.testo,
        nomePersona(i.personaId),
        nomeAzienda(i.aziendaId),
        areaDi(i.opportunitaId),
        TIPO_INTERAZIONE_LABELS[i.tipo],
      ]
        .join(" ")
        .toLowerCase();
      if (!testo.includes(q)) return false;
    }
    return true;
  });

  // gli impegni di produzione che passano gli stessi filtri: i miei o di
  // tutti, e la ricerca libera (contatto e azienda qui non c'entrano: lo
  // scopo è vedere l'ora occupata)
  const produzione = ancheProduzione
    ? produzioneTutta.filter((p) => {
        if (
          soloMiei &&
          p.proprietari.length > 0 &&
          !p.proprietari.includes(chiSei?.id ?? "")
        )
          return false;
        if (q) {
          const testo = [p.titolo, p.sottotitolo, TIPO_IMPEGNO_LABELS[p.tipo]]
            .join(" ")
            .toLowerCase();
          if (!testo.includes(q)) return false;
        }
        return true;
      })
    : [];

  const giorni = Array.from({ length: 7 }, (_, i) => piuGiorni(lunedi, i));
  const oggi = ymd(new Date());
  const adesso = new Date().toISOString();
  const perGiorno = (d: Date) =>
    step
      .filter((s) => ymd(new Date(s.data)) === ymd(d))
      .sort((a, b) => a.data.localeCompare(b.data));
  const produzioneDelGiorno = (d: Date) =>
    produzione
      .filter((p) => ymd(p.data) === ymd(d))
      .sort((a, b) => a.data.getTime() - b.data.getTime());

  // ── IL PERIODO CHE SI STA GUARDANDO (11/09/2026) ──────────────────────
  // La settimana quando si lavora nelle colonne; il MESE con la vista mese
  // e con l'elenco, che è il mese letto riga per riga. Da qui esce tutto:
  // le caselle da disegnare, gli step da contare, l'etichetta in alto e il
  // passo di avanti/indietro.
  const suMese = vista !== "settimana";
  // le 42 caselle del mese: sei righe piene, come nel calendario di
  // produzione — la griglia non balla cambiando mese
  const celleMese = Array.from({ length: 42 }, (_, i) =>
    piuGiorni(lunediDi(new Date(ancora.getFullYear(), ancora.getMonth(), 1)), i),
  );
  const giorniPeriodo = suMese ? celleMese : giorni;
  const nelPeriodo = suMese
    ? step
        .filter((s) => {
          const d = new Date(s.data);
          return (
            d.getFullYear() === ancora.getFullYear() &&
            d.getMonth() === ancora.getMonth()
          );
        })
        .sort((a, b) => a.data.localeCompare(b.data))
    : giorni.flatMap(perGiorno);
  const produzioneNelPeriodo = suMese
    ? produzione.filter(
        (p) =>
          p.data.getFullYear() === ancora.getFullYear() &&
          p.data.getMonth() === ancora.getMonth(),
      )
    : giorni.flatMap(produzioneDelGiorno);
  // l'elenco mette in fila step e produzione per data
  const righeElenco: ({ genere: "step"; s: Interazione } | { genere: "prod"; p: ImpegnoProduzione })[] = [
    ...nelPeriodo.map((s) => ({ genere: "step" as const, s })),
    ...produzioneNelPeriodo.map((p) => ({ genere: "prod" as const, p })),
  ].sort((a, b) => {
    const ta = a.genere === "step" ? new Date(a.s.data).getTime() : a.p.data.getTime();
    const tb = b.genere === "step" ? new Date(b.s.data).getTime() : b.p.data.getTime();
    return ta - tb;
  });

  /**
   * APERTURA DALL'INDIRIZZO (18/09/2026): `/vendite?step=<id>` porta sul
   * periodo di quello step e ne apre il dettaglio. Lo usa il calendario di
   * produzione per rimandare qui («Apri in Vendite»). Una volta sola,
   * appena gli step ci sono.
   */
  // Stato aggiustato DURANTE il disegno, come i filtri qui sopra: gli step
  // arrivano dopo il primo passaggio, e quando quello cercato c'è si salta
  // lì una volta sola.
  const stepDaIndirizzo = params.get("step") ?? "";
  const [apertoDaIndirizzo, setApertoDaIndirizzo] = useState("");
  if (stepDaIndirizzo && stepDaIndirizzo !== apertoDaIndirizzo) {
    const s = tutte.find((i) => i.id === stepDaIndirizzo);
    if (s) {
      setApertoDaIndirizzo(stepDaIndirizzo);
      setAncora(new Date(new Date(s.data).setHours(0, 0, 0, 0)));
      setApertoId(s.id);
      setOppSingola(s.opportunitaId ?? "");
    }
  }

  /** Avanti e indietro col passo della vista: un mese, oppure sette giorni. */
  const naviga = (verso: 1 | -1) => {
    const d = new Date(ancora);
    if (suMese) d.setMonth(d.getMonth() + verso);
    else d.setDate(d.getDate() + 7 * verso);
    d.setHours(0, 0, 0, 0);
    setAncora(d);
  };

  // ── le opportunità del filtro (o il riepilogo di quelle aperte) ──────
  const filtroAttivo = !!personaId || !!aziendaId;
  const oppFiltro = filtroAttivo
    ? opportunitaDi(opps, {
        personaId: personaId || undefined,
        aziendaId: personaId ? undefined : aziendaId || undefined,
      })
    : [];
  const oppAperte = opps
    .filter((o) => o.stato === "aperta")
    .filter((o) => !soloMiei || !o.creatoDaId || o.creatoDaId === chiSei?.id)
    .sort((a, b) => b.apertaIl.localeCompare(a.apertaIl));
  const areeLibere = aree.filter(
    (a) => !oppFiltro.some((o) => o.areaId === a.id && o.stato === "aperta"),
  );

  const aperto = apertoId ? tutte.find((i) => i.id === apertoId) : undefined;
  // l'opportunità dell'ultimo appuntamento aperto: la sua timeline si
  // mostra da sola quando quelle di tutti sono chiuse
  const singola = oppSingola ? opps.find((o) => o.id === oppSingola) : undefined;

  const etichettaPeriodo = suMese
    ? ancora.toLocaleDateString("it-IT", { month: "long", year: "numeric" })
    : `${giorni[0].toLocaleDateString("it-IT", { day: "2-digit", month: "2-digit" })} – ${giorni[6].toLocaleDateString("it-IT", { day: "2-digit", month: "2-digit", year: "numeric" })}`;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-semibold text-slate-900">
            <TrendingUp className="h-6 w-6" /> Vendite
          </h1>
          <p className="text-sm text-slate-500">
            Gli step coi contatti a freddo: fatti e in programma, mese per
            mese. Con «Anche la produzione» vedi pure gli impegni
            dell&apos;altro calendario, solo per guardare.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setNuovo({})}
          className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-2 text-sm font-medium text-white hover:bg-emerald-700"
        >
          <Plus className="h-4 w-4" /> Nuovo step
        </button>
      </div>

      {/* ── I FILTRI: contatto, azienda, ricerca, miei/tutti ── */}
      <div className="grid gap-2 rounded-xl border border-slate-200 bg-white p-3 sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <span className="mb-1 block text-xs font-medium text-slate-500">
            Contatto
          </span>
          <ComboRicerca
            ariaLabel="Contatto"
            valore={personaId}
            opzioni={personeOpzioni}
            onChange={(id) => {
              setPersonaId(id);
              setOppEvidenziata("");
            }}
            etichettaVuoto="— Tutti —"
            placeholder="Scrivi per cercare…"
          />
        </div>
        <div>
          <span className="mb-1 block text-xs font-medium text-slate-500">
            Azienda
          </span>
          <ComboRicerca
            ariaLabel="Azienda"
            valore={aziendaId}
            opzioni={aziendeVisibili}
            onChange={(id) => {
              setAziendaId(id);
              setOppEvidenziata("");
            }}
            etichettaVuoto="— Tutte —"
            placeholder="Scrivi per cercare…"
          />
        </div>
        <label className="block">
          <span className="mb-1 block text-xs font-medium text-slate-500">
            Cerca ovunque
          </span>
          <span className="relative block">
            <Search className="pointer-events-none absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              value={cerca}
              onChange={(e) => setCerca(e.target.value)}
              placeholder="testo, nome, area…"
              className="input !pl-7"
            />
          </span>
        </label>
        <div className="flex items-end gap-1">
          {vedeTutto && (
            <button
              type="button"
              onClick={() => setSoloMiei((v) => !v)}
              className={cn(
                "rounded-lg border px-3 py-2 text-xs font-medium",
                soloMiei
                  ? "border-slate-900 bg-slate-900 text-white"
                  : "border-slate-200 text-slate-600 hover:bg-slate-50",
              )}
            >
              {soloMiei ? "Solo i miei" : "Di tutti"}
            </button>
          )}
          <button
            type="button"
            onClick={() => setAncheProduzione(!ancheProduzione)}
            title="Mostra anche gli impegni del calendario di produzione (solo per guardare: si lavorano di là)"
            className={cn(
              "inline-flex items-center gap-1 rounded-lg border border-dashed px-3 py-2 text-xs font-medium",
              ancheProduzione
                ? "border-slate-700 bg-slate-700 text-white"
                : "border-slate-300 text-slate-500 hover:bg-slate-50",
            )}
          >
            <Wrench className="h-3.5 w-3.5" />
            Anche la produzione
          </button>
          {(personaId || aziendaId || cerca) && (
            <button
              type="button"
              onClick={() => {
                setPersonaId("");
                setAziendaId("");
                setCerca("");
                setOppEvidenziata("");
              }}
              className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-600 hover:bg-slate-50"
            >
              Azzera filtri
            </button>
          )}
        </div>
      </div>

      {/* ── LE TIMELINE (col filtro) o il riepilogo delle aperte ── */}
      {filtroAttivo ? (
        <section className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-slate-800">
              Opportunità di{" "}
              {personaId ? nomePersona(personaId) : nomeAzienda(aziendaId)}
              <span className="ml-1.5 text-xs font-normal text-slate-400">
                una timeline per area operativa
              </span>
            </h2>
            <select
              value=""
              aria-label="Apri una nuova opportunità"
              onChange={(e) => {
                if (!e.target.value) return;
                const o = apriOpportunita({
                  personaId: personaId || undefined,
                  aziendaId: personaId ? undefined : aziendaId || undefined,
                  areaId: e.target.value,
                });
                setOppEvidenziata(o.id);
              }}
              disabled={areeLibere.length === 0}
              className="input !w-auto !py-1 text-xs"
            >
              <option value="">+ Nuova opportunità su area…</option>
              {areeLibere.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.nome}
                </option>
              ))}
            </select>
          </div>
          {oppFiltro.length === 0 ? (
            <p className="rounded-xl border border-dashed border-slate-200 px-4 py-6 text-center text-xs text-slate-400">
              Nessuna opportunità ancora: aprine una scegliendo l&apos;area qui
              sopra. Gli step senza opportunità restano comunque nel calendario.
            </p>
          ) : (
            oppFiltro.map((o) => (
              <TimelineOpportunita
                key={o.id}
                opp={o}
                step={tutte.filter((i) => i.opportunitaId === o.id)}
                evidenziata={o.id === oppEvidenziata}
                onNuovoStep={(opp) => setNuovo({ opp })}
                onApriStep={(s) => {
                  setAncora(new Date(s.data));
                  apriStep(s);
                }}
              />
            ))
          )}
        </section>
      ) : (
        <section className="rounded-xl border border-slate-200 bg-white p-3">
          <h2 className="flex items-center gap-1.5 text-sm font-semibold text-slate-800">
            <Sparkles className="h-4 w-4 text-slate-400" /> Opportunità aperte
            <span className="rounded-full bg-slate-900 px-1.5 py-0.5 text-[11px] text-white">
              {oppAperte.length}
            </span>
            <span className="text-xs font-normal text-slate-400">
              il quadro d&apos;insieme: dove siamo con ognuno
            </span>
            {oppAperte.length > 0 && (
              <button
                type="button"
                onClick={() => setTimelineTutte(!timelineTutte)}
                className="ml-auto rounded-md border border-slate-200 px-2 py-0.5 text-[11px] font-medium text-slate-600 hover:bg-slate-50"
              >
                {timelineTutte ? "Nascondi le timeline" : "Vedi le timeline"}
              </button>
            )}
          </h2>
          {oppAperte.length > 0 && (
            <ul className="mt-2 grid gap-1 sm:grid-cols-2 lg:grid-cols-3">
              {oppAperte.slice(0, 12).map((o) => {
                const ultimo = ultimoStepFatto(tutte, { opportunitaId: o.id });
                return (
                  <li key={o.id}>
                    <button
                      type="button"
                      onClick={() => {
                        if (o.personaId) setPersonaId(o.personaId);
                        else if (o.aziendaId) setAziendaId(o.aziendaId);
                        setOppEvidenziata(o.id);
                      }}
                      className="flex w-full items-center gap-2 rounded-lg border border-slate-100 px-2 py-1 text-left hover:bg-slate-50"
                    >
                      <span className="shrink-0 rounded-full bg-slate-900 px-1.5 py-0.5 text-[10px] font-semibold text-white">
                        {o.areaNome}
                      </span>
                      <span
                        className={cn(
                          "shrink-0 rounded-full px-1.5 py-0.5 text-[10px] font-medium",
                          FASE_BADGE[faseDi(o)],
                        )}
                      >
                        {FASE_LABELS[faseDi(o)]}
                      </span>
                      <span className="min-w-0 flex-1 truncate text-xs text-slate-700">
                        {o.personaNome ?? o.aziendaNome}
                        <span className="text-slate-400">
                          {ultimo
                            ? ` · ${TIPO_INTERAZIONE_LABELS[ultimo.tipo]} ${new Date(ultimo.data).toLocaleDateString("it-IT", { day: "2-digit", month: "2-digit" })}`
                            : " · nessuno step ancora"}
                        </span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
          {/* UNA SOLA, QUELLA DELLO STEP APPENA TOCCATO (11/09/2026).
              Col calendario pulito sopra, si clicca un appuntamento e
              compare la sua striscia; cliccandone un altro, prende il
              posto della precedente. */}
          {!timelineTutte && singola && (
            <div className="mt-3 space-y-1">
              <div className="flex items-center gap-2 text-[11px] text-slate-500">
                <span>
                  La storia di{" "}
                  <strong className="font-medium text-slate-700">
                    {singola.personaNome ?? singola.aziendaNome}
                  </strong>{" "}
                  su {singola.areaNome} — dall&apos;appuntamento che hai aperto
                </span>
                <button
                  type="button"
                  onClick={() => setOppSingola("")}
                  className="ml-auto inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 font-medium text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                >
                  <X className="h-3 w-3" /> chiudi
                </button>
              </div>
              <TimelineOpportunita
                opp={singola}
                step={tutte.filter((i) => i.opportunitaId === singola.id)}
                onNuovoStep={(opp) => setNuovo({ opp })}
                onApriStep={(s) => {
                  setAncora(new Date(s.data));
                  apriStep(s);
                }}
              />
            </div>
          )}

          {/* LE TIMELINE DI TUTTI (11/09/2026): senza scegliere nessuno, in
              fila, per vedere a che punto è ognuno. Poche per volta, così
              la pagina resta leggera anche con cento opportunità aperte. */}
          {timelineTutte && oppAperte.length > 0 && (
            <div className="mt-3 space-y-2">
              {oppAperte.slice(0, quanteTimeline).map((o) => (
                <TimelineOpportunita
                  key={o.id}
                  opp={o}
                  step={tutte.filter((i) => i.opportunitaId === o.id)}
                  onNuovoStep={(opp) => setNuovo({ opp })}
                  onApriStep={(s) => {
                    setAncora(new Date(s.data));
                    apriStep(s);
                  }}
                />
              ))}
              {oppAperte.length > quanteTimeline && (
                <button
                  type="button"
                  onClick={() => setQuanteTimeline(quanteTimeline + 10)}
                  className="w-full rounded-lg border border-dashed border-slate-200 py-2 text-xs font-medium text-slate-500 hover:bg-slate-50"
                >
                  Mostra altre {Math.min(10, oppAperte.length - quanteTimeline)}{" "}
                  di {oppAperte.length}
                </button>
              )}
            </div>
          )}
        </section>
      )}

      {/* ── LA SETTIMANA ── */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-3 py-2">
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => naviga(-1)}
              aria-label={suMese ? "Mese precedente" : "Settimana precedente"}
              className="grid h-7 w-7 place-items-center rounded-md text-slate-500 hover:bg-slate-100"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => {
                const d = new Date();
                d.setHours(0, 0, 0, 0);
                setAncora(d);
              }}
              className="rounded-md border border-slate-200 px-2 py-0.5 text-xs font-medium text-slate-600 hover:bg-slate-50"
            >
              Oggi
            </button>
            <button
              type="button"
              onClick={() => naviga(1)}
              aria-label={suMese ? "Mese successivo" : "Settimana successiva"}
              className="grid h-7 w-7 place-items-center rounded-md text-slate-500 hover:bg-slate-100"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
            <span className="ml-2 text-sm font-medium capitalize text-slate-800">
              {etichettaPeriodo}
            </span>
            <span className="ml-2 text-[11px] text-slate-400">
              {nelPeriodo.length} step
              {ancheProduzione && ` · ${produzioneNelPeriodo.length} di produzione`}
            </span>
          </div>
          <div className="flex items-center gap-1">
            {VISTE.map((v) => (
              <button
                key={v.key}
                type="button"
                onClick={() => setVista(v.key)}
                className={cn(
                  "inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium",
                  vista === v.key
                    ? "bg-slate-900 text-white"
                    : "text-slate-600 hover:bg-slate-100",
                )}
              >
                {v.key === "elenco" ? (
                  <List className="h-3.5 w-3.5" />
                ) : (
                  <CalendarDays className="h-3.5 w-3.5" />
                )}
                {v.label}
              </button>
            ))}
          </div>
        </div>

        {vista === "mese" ? (
          /* ── IL MESE INTERO: il colpo d'occhio su tutti i contatti ──
             Sei righe fisse da sette giorni, come in produzione. In ogni
             casella i primi step; il resto si apre col «+N altri». */
          <div>
            <div className="grid grid-cols-7 border-b border-slate-100 bg-slate-50">
              {GIORNI.map((g) => (
                <div
                  key={g}
                  className="px-2 py-1 text-center text-[11px] font-medium text-slate-500"
                >
                  {g}
                </div>
              ))}
            </div>
            <div className="grid grid-cols-7">
              {celleMese.map((d) => {
                const chiave = ymd(d);
                const eOggi = chiave === oggi;
                const fuori = d.getMonth() !== ancora.getMonth();
                const delGiorno = perGiorno(d);
                const tutti = giornoAperto === chiave;
                const mostrati = tutti
                  ? delGiorno
                  : delGiorno.slice(0, NEL_GIORNO);
                return (
                  <div
                    key={chiave}
                    data-giorno={chiave}
                    className={cn(
                      "min-h-[5.5rem] border-b border-r border-slate-100 p-1",
                      fuori && "bg-slate-50/60",
                      sopraGiorno === chiave &&
                        presoNelMese &&
                        "bg-blue-50 ring-1 ring-inset ring-blue-300",
                    )}
                  >
                    <div className="flex items-center justify-between">
                      <button
                        type="button"
                        onClick={() => {
                          setAncora(d);
                          setVista("settimana");
                        }}
                        title="Apri la settimana di questo giorno"
                        className={cn(
                          "grid h-5 min-w-5 place-items-center rounded-full px-1 text-[11px] font-medium tabular-nums",
                          eOggi
                            ? "bg-slate-900 text-white"
                            : fuori
                              ? "text-slate-300 hover:bg-slate-100"
                              : "text-slate-600 hover:bg-slate-100",
                        )}
                      >
                        {d.getDate()}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const q = new Date(d);
                          q.setHours(9, 0, 0, 0);
                          setNuovo({ quando: q.toISOString() });
                        }}
                        aria-label="Nuovo step in questo giorno"
                        className="grid h-5 w-5 place-items-center rounded text-slate-300 hover:bg-slate-100 hover:text-slate-900"
                      >
                        <Plus className="h-3 w-3" />
                      </button>
                    </div>
                    <ul className="mt-0.5 space-y-0.5">
                      {mostrati.map((s) => {
                        const ritardo = !s.fatto && s.data < adesso;
                        const chi =
                          nomePersona(s.personaId) ||
                          nomeAzienda(s.aziendaId) ||
                          TIPO_INTERAZIONE_LABELS[s.tipo];
                        return (
                          <li key={s.id}>
                            <button
                              type="button"
                              // si prende e si porta su un altro giorno del
                              // mese; fermo dov'è, è un clic e apre il
                              // dettaglio (11/09/2026)
                              onPointerDown={(k) => prendiNelMese(k, s)}
                              onPointerMove={(k) => muoviNelMese(k, s)}
                              onPointerUp={(k) => mollaNelMese(k, s, chiave)}
                              onPointerCancel={() => {
                                inizioTocco.current = null;
                                setPresoNelMese(null);
                                setSopraGiorno(null);
                              }}
                              title={`${fmtOra(s.data)} · ${chi}${s.testo ? ` · ${s.testo}` : ""} — trascinalo su un altro giorno`}
                              className={cn(
                                "block w-full cursor-grab truncate rounded px-1 py-0.5 text-left text-[10px] font-medium leading-4 hover:opacity-80 active:cursor-grabbing",
                                presoNelMese === s.id && "opacity-60 ring-1 ring-slate-900",
                                s.fatto
                                  ? "bg-emerald-100 text-emerald-700 line-through opacity-60"
                                  : ritardo
                                    ? "bg-red-100 text-red-700"
                                    : "bg-blue-100 text-blue-700",
                              )}
                            >
                              {fmtOra(s.data)} {chi}
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                    {/* la produzione del giorno, in grigio: si vede,
                        non si trascina; cliccata, dice cos'è e rimanda di là */}
                    {ancheProduzione && (
                      <ProduzioneDelGiorno
                        voci={produzioneDelGiorno(d)}
                        tutte={tutti}
                        onApri={setProdAperto}
                      />
                    )}
                    {delGiorno.length > NEL_GIORNO && (
                      <button
                        type="button"
                        onClick={() => setGiornoAperto(tutti ? "" : chiave)}
                        className="mt-0.5 text-[10px] font-medium text-slate-400 hover:text-slate-700"
                      >
                        {tutti
                          ? "− chiudi"
                          : `+${delGiorno.length - NEL_GIORNO} altri`}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        ) : vista === "settimana" ? (
          <div ref={grigliaRef} className="grid grid-cols-7 divide-x divide-slate-100">
            {giorni.map((d, i) => {
              const chiave = ymd(d);
              const eOggi = chiave === oggi;
              const delGiorno = perGiorno(d);
              return (
                <div key={chiave} className="min-h-[14rem]">
                  <div
                    className={cn(
                      "flex items-center justify-between border-b border-slate-100 px-1.5 py-1",
                      eOggi && "bg-amber-50",
                    )}
                  >
                    <span
                      className={cn(
                        "text-[11px] font-medium",
                        eOggi ? "text-amber-800" : "text-slate-500",
                      )}
                    >
                      {GIORNI[i]}{" "}
                      <span className="tabular-nums">{d.getDate()}</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        const q = new Date(d);
                        q.setHours(9, 0, 0, 0);
                        setNuovo({ quando: q.toISOString() });
                      }}
                      aria-label="Nuovo step in questo giorno"
                      className="grid h-5 w-5 place-items-center rounded text-slate-300 hover:bg-slate-100 hover:text-slate-900"
                    >
                      <Plus className="h-3 w-3" />
                    </button>
                  </div>
                  <ul className="space-y-1 p-1">
                    {delGiorno.map((s) => {
                      const inMano = trascina?.id === s.id;
                      return (
                        <li
                          key={s.id}
                          className={cn("relative", inMano && "z-20")}
                          style={
                            inMano && trascina
                              ? {
                                  transform: `translateX(${trascina.deltaGiorni * trascina.colonnaPx}px)`,
                                  opacity: trascina.mosso ? 0.85 : 1,
                                  boxShadow: trascina.mosso
                                    ? "0 8px 20px rgba(15,23,42,0.25)"
                                    : undefined,
                                }
                              : undefined
                          }
                        >
                          <CardStep
                            s={s}
                            persona={nomePersona(s.personaId)}
                            azienda={nomeAzienda(s.aziendaId)}
                            area={areaDi(s.opportunitaId)}
                            ritardo={!s.fatto && s.data < adesso}
                            onPointerDown={(ev) => iniziaTrascino(ev, s)}
                            onPointerMove={(ev) => muoviTrascino(ev, s)}
                            onPointerUp={() => concludiTrascino(s)}
                            onPointerCancel={() => setTrascina(null)}
                          />
                        </li>
                      );
                    })}
                  </ul>
                  {ancheProduzione && (
                    <div className="px-1 pb-1">
                      <ProduzioneDelGiorno
                        voci={produzioneDelGiorno(d)}
                        tutte
                        onApri={setProdAperto}
                      />
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        ) : righeElenco.length === 0 ? (
          <p className="px-4 py-8 text-center text-sm text-slate-400">
            Nessuno step in questo mese.
          </p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {righeElenco.map((r) => {
              if (r.genere === "prod") {
                const p = r.p;
                const Icona = ICONA_PRODUZIONE[p.tipo];
                return (
                  <li key={p.id} className="bg-slate-50/70">
                    <button
                      type="button"
                      onClick={() => setProdAperto(p)}
                      title="Impegno del calendario di produzione: si apre di là"
                      className="flex w-full items-center gap-2 px-3 py-1 text-left leading-tight text-slate-500 hover:bg-slate-100"
                    >
                      <span className="w-24 shrink-0 text-[11px] tabular-nums">
                        {fmtGiornoLungo(p.data.toISOString())}
                      </span>
                      <span className="w-10 shrink-0 text-[11px] tabular-nums">
                        {p.tuttoIlGiorno ? "—" : fmtOra(p.data.toISOString())}
                      </span>
                      <Icona className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                      <span className="min-w-0 flex-1 truncate text-xs">
                        <span className={cn("font-medium", p.fatto && "line-through")}>
                          {p.titolo}
                        </span>
                        {p.sottotitolo && (
                          <span className="text-slate-400"> · {p.sottotitolo}</span>
                        )}
                      </span>
                      <span className="shrink-0 rounded-full border border-dashed border-slate-300 px-1.5 py-0.5 text-[11px] font-medium text-slate-500">
                        {TIPO_IMPEGNO_LABELS[p.tipo]}
                      </span>
                    </button>
                  </li>
                );
              }
              const s = r.s;
              const Icona = ICONA_INTERAZIONE[s.tipo];
              const ritardo = !s.fatto && s.data < adesso;
              return (
                <li key={s.id}>
                  <button
                    type="button"
                    onClick={() => apriStep(s)}
                    className="flex w-full items-center gap-2 px-3 py-1 text-left leading-tight hover:bg-slate-50"
                  >
                    <span className="w-24 shrink-0 text-[11px] tabular-nums text-slate-500">
                      {fmtGiornoLungo(s.data)}
                    </span>
                    <span className="w-10 shrink-0 text-[11px] tabular-nums text-slate-500">
                      {fmtOra(s.data)}
                    </span>
                    <Icona className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                    <span className="min-w-0 flex-1 truncate text-xs text-slate-800">
                      <span className="font-medium">
                        {nomePersona(s.personaId) || nomeAzienda(s.aziendaId) || "—"}
                      </span>
                      {s.personaId && nomeAzienda(s.aziendaId) && (
                        <span className="text-slate-400"> · {nomeAzienda(s.aziendaId)}</span>
                      )}
                      {s.testo && <span className="text-slate-500"> · {s.testo}</span>}
                    </span>
                    {areaDi(s.opportunitaId) && (
                      <span className="shrink-0 rounded-full bg-blue-100 px-1.5 text-[10px] font-medium text-blue-700">
                        {areaDi(s.opportunitaId)}
                      </span>
                    )}
                    <span
                      className={cn(
                        "shrink-0 rounded-full px-1.5 py-0.5 text-[11px] font-medium",
                        s.fatto
                          ? "bg-emerald-100 text-emerald-700"
                          : ritardo
                            ? "bg-red-100 text-red-700"
                            : "bg-blue-100 text-blue-700",
                      )}
                    >
                      {s.fatto ? "fatto" : ritardo ? "in ritardo" : "in programma"}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {nuovo && (
        <NuovoStep
          iniziale={nuovo}
          personaId={nuovo.opp?.personaId ?? personaId}
          aziendaId={nuovo.opp?.aziendaId ?? aziendaId}
          persone={personeOpzioni}
          aziende={aziendeVisibili}
          onChiudi={() => setNuovo(null)}
          onSalvato={(s) => {
            setNuovo(null);
            // ci si sposta sul periodo dello step appena messo in programma
            setAncora(new Date(s.data));
          }}
        />
      )}

      {aperto && (
        <DettaglioStep
          s={aperto}
          persona={nomePersona(aperto.personaId)}
          azienda={nomeAzienda(aperto.aziendaId)}
          area={areaDi(aperto.opportunitaId)}
          onChiudi={() => setApertoId(null)}
        />
      )}

      {prodAperto && (
        <DettaglioProduzione p={prodAperto} onChiudi={() => setProdAperto(null)} />
      )}
    </div>
  );
}

// ── L'ALTRO CALENDARIO, dentro a un giorno (18/09/2026) ──────────────────
// Le voci di produzione di quel giorno, grigie e senza trascinamento. Nel
// mese se ne vedono poche (le prime tre) con il conto di quelle che
// restano; nella settimana tutte.
function ProduzioneDelGiorno({
  voci,
  tutte,
  onApri,
}: {
  voci: ImpegnoProduzione[];
  tutte: boolean;
  onApri: (p: ImpegnoProduzione) => void;
}) {
  if (voci.length === 0) return null;
  const mostrate = tutte ? voci : voci.slice(0, NEL_GIORNO);
  return (
    <ul className="mt-0.5 space-y-0.5">
      {mostrate.map((p) => {
        const Icona = ICONA_PRODUZIONE[p.tipo];
        return (
          <li key={p.id}>
            <button
              type="button"
              onClick={() => onApri(p)}
              title={`${TIPO_IMPEGNO_LABELS[p.tipo]} · ${p.tuttoIlGiorno ? "tutto il giorno" : fmtOra(p.data.toISOString())} · ${p.titolo} — dal calendario di produzione`}
              className={cn(
                "flex w-full items-center gap-1 rounded border border-dashed border-slate-300 bg-slate-50 px-1 py-0.5 text-left text-[10px] font-medium leading-4 text-slate-500 hover:bg-slate-100",
                p.fatto && "line-through opacity-60",
              )}
            >
              <Icona className="h-3 w-3 shrink-0 text-slate-400" />
              {!p.tuttoIlGiorno && (
                <span className="shrink-0 tabular-nums">
                  {fmtOra(p.data.toISOString())}
                </span>
              )}
              <span className="min-w-0 truncate">{p.titolo}</span>
            </button>
          </li>
        );
      })}
      {!tutte && voci.length > NEL_GIORNO && (
        <li className="px-1 text-[10px] text-slate-400">
          +{voci.length - NEL_GIORNO} di produzione
        </li>
      )}
    </ul>
  );
}

// La finestrella di una voce di produzione: cos'è, quando, di chi. Niente
// da toccare qui: il pulsante porta nel calendario di produzione, sulla
// sua settimana, con la scheda già aperta.
function DettaglioProduzione({
  p,
  onChiudi,
}: {
  p: ImpegnoProduzione;
  onChiudi: () => void;
}) {
  const Icona = ICONA_PRODUZIONE[p.tipo];
  return (
    <Finestra titolo="Dal calendario di produzione" onChiudi={onChiudi}>
      <div className="space-y-3">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="inline-flex items-center gap-1 rounded-full border border-dashed border-slate-300 bg-slate-50 px-2 py-0.5 text-[11px] font-medium text-slate-600">
            <Icona className="h-3 w-3" /> {TIPO_IMPEGNO_LABELS[p.tipo]}
          </span>
          <span className="text-xs font-medium text-slate-500">
            {p.data.toLocaleDateString("it-IT", {
              weekday: "long",
              day: "numeric",
              month: "long",
            })}
            {!p.tuttoIlGiorno && ` · ${fmtOra(p.data.toISOString())}`}
            {p.durataMin ? ` · ${p.durataMin} min` : ""}
          </span>
          {p.fatto && (
            <span className="rounded-full bg-emerald-100 px-1.5 py-0.5 text-[11px] font-medium text-emerald-700">
              fatto
            </span>
          )}
        </div>
        <div>
          <h3 className={cn("text-base font-semibold text-slate-900", p.fatto && "text-slate-400 line-through")}>
            {p.titolo}
          </h3>
          {p.sottotitolo && (
            <p className="text-xs text-slate-500">{p.sottotitolo}</p>
          )}
        </div>
        <p className="rounded-lg bg-slate-50 p-2 text-xs text-slate-500">
          È un impegno dell&apos;altro calendario: da qui si vede soltanto,
          per sapere che quell&apos;ora è occupata. Per cambiarlo si va di là.
        </p>
        <div className="flex justify-end">
          <Link
            href={p.href}
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-2 text-sm font-medium text-white hover:bg-slate-800"
          >
            Apri nel calendario di produzione <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </div>
    </Finestra>
  );
}

// La card di uno step nella colonna del giorno: fitta, col colore che
// dice se è fatto (verde), in programma (blu) o in ritardo (rosso).
// Si trascina col puntatore da un giorno all'altro; senza movimento è un
// clic (gestito da chi la usa, alla fine del trascinamento).
function CardStep({
  s,
  persona,
  azienda,
  area,
  ritardo,
  onPointerDown,
  onPointerMove,
  onPointerUp,
  onPointerCancel,
}: {
  s: Interazione;
  persona: string;
  azienda: string;
  area?: string;
  ritardo: boolean;
  onPointerDown: (ev: React.PointerEvent) => void;
  onPointerMove: (ev: React.PointerEvent) => void;
  onPointerUp: () => void;
  onPointerCancel: () => void;
}) {
  const Icona = ICONA_INTERAZIONE[s.tipo];
  return (
    <button
      type="button"
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerCancel}
      title={`${TIPO_INTERAZIONE_LABELS[s.tipo]} · ${fmtOra(s.data)}${s.testo ? ` · ${s.testo}` : ""} · trascina per cambiare giorno`}
      className={cn(
        "block w-full cursor-grab touch-none select-none rounded-md border-l-2 px-1.5 py-1 text-left leading-tight hover:brightness-95 active:cursor-grabbing",
        s.fatto
          ? "border-emerald-500 bg-emerald-50"
          : ritardo
            ? "border-red-500 bg-red-50"
            : "border-blue-500 bg-blue-50",
      )}
    >
      <span className="flex items-center gap-1 text-[10px] text-slate-500">
        <span className="tabular-nums">{fmtOra(s.data)}</span>
        <Icona className="h-3 w-3" />
        {s.fatto && <Check className="h-3 w-3 text-emerald-600" />}
      </span>
      <span className="block truncate text-[11px] font-medium text-slate-800">
        {persona || azienda || TIPO_INTERAZIONE_LABELS[s.tipo]}
      </span>
      {persona && azienda && (
        <span className="block truncate text-[10px] text-slate-500">{azienda}</span>
      )}
      {area && (
        <span className="mt-0.5 inline-block rounded-full bg-white/80 px-1 text-[9px] font-medium text-blue-700">
          {area}
        </span>
      )}
      {s.testo && (
        <span className="block truncate text-[10px] text-slate-500">{s.testo}</span>
      )}
    </button>
  );
}

// La finestra «Nuovo step»: contatto, azienda, opportunità, tipo, quando,
// durata, due parole. Solo la data è già compilata; il resto è facoltativo.
function NuovoStep({
  iniziale,
  personaId: personaIniziale,
  aziendaId: aziendaIniziale,
  persone,
  aziende,
  onChiudi,
  onSalvato,
}: {
  iniziale: { quando?: string; opp?: Opportunita };
  personaId: string;
  aziendaId: string;
  persone: { id: string; label: string }[];
  aziende: { id: string; label: string }[];
  onChiudi: () => void;
  onSalvato: (s: Interazione) => void;
}) {
  const tuttePersone = usePersone();
  const [personaId, setPersonaId] = useState(personaIniziale ?? "");
  const [aziendaId, setAziendaId] = useState(
    aziendaIniziale ||
      (personaIniziale
        ? (tuttePersone.find((p) => p.id === personaIniziale)?.aziendaId ?? "")
        : ""),
  );
  const [oppId, setOppId] = useState(iniziale.opp?.id ?? "");
  const [tipo, setTipo] = useState<TipoInterazione>("chiamata");
  const [quando, setQuando] = useState(perCampo(iniziale.quando ?? domaniAlleNove()));
  const [durata, setDurata] = useState(30);
  const [testo, setTesto] = useState("");

  const scegliPersona = (id: string) => {
    setPersonaId(id);
    setOppId("");
    const p = tuttePersone.find((x) => x.id === id);
    if (p?.aziendaId) setAziendaId(p.aziendaId);
  };

  const salva = () => {
    if (!quando) return;
    const s = pianificaStep({
      personaId: personaId || undefined,
      aziendaId: aziendaId || undefined,
      opportunitaId: oppId || undefined,
      tipo,
      quando: daCampo(quando),
      durataMin: durata,
      testo,
    });
    onSalvato(s);
  };

  return (
    <Finestra titolo="Nuovo step" onChiudi={onChiudi}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          salva();
        }}
        className="grid gap-3"
      >
        <div className="grid gap-2 sm:grid-cols-2">
          <div>
            <span className="mb-1 block text-xs font-medium text-slate-500">
              Contatto
            </span>
            <ComboRicerca
              ariaLabel="Contatto"
              valore={personaId}
              opzioni={persone}
              onChange={scegliPersona}
              etichettaVuoto="— Nessuno —"
              placeholder="Scrivi per cercare…"
            />
          </div>
          <div>
            <span className="mb-1 block text-xs font-medium text-slate-500">
              Azienda
            </span>
            {/* se l'azienda non c'è, si crea qui (27/10/2026) */}
            <ComboAzienda
              ariaLabel="Azienda"
              valore={aziendaId}
              opzioni={aziende}
              onChange={(id) => {
                setAziendaId(id);
                setOppId("");
              }}
              etichettaVuoto="— Nessuna —"
              dove="nell'attività"
            />
          </div>
        </div>
        <SceltaOpportunita
          personaId={personaId || undefined}
          aziendaId={aziendaId || undefined}
          valore={oppId}
          onChange={setOppId}
        />
        <div className="flex flex-wrap items-center gap-1">
          {TIPI_INTERAZIONE.map((t) => {
            const Icona = ICONA_INTERAZIONE[t];
            return (
              <button
                key={t}
                type="button"
                onClick={() => setTipo(t)}
                className={cn(
                  "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-medium",
                  t === tipo
                    ? "border-slate-900 bg-slate-900 text-white"
                    : "border-slate-200 bg-white text-slate-600 hover:border-slate-400",
                )}
              >
                <Icona className="h-3 w-3" /> {TIPO_INTERAZIONE_LABELS[t]}
              </button>
            );
          })}
        </div>
        <div className="grid gap-2 sm:grid-cols-[1fr_auto]">
          <label className="block">
            <span className="mb-1 block text-xs font-medium text-slate-500">
              Quando
            </span>
            <input
              type="datetime-local"
              value={quando}
              onChange={(e) => setQuando(e.target.value)}
              className="input"
            />
          </label>
          <label className="block">
            <span className="mb-1 block text-xs font-medium text-slate-500">
              Durata
            </span>
            <select
              value={durata}
              onChange={(e) => setDurata(Number(e.target.value))}
              className="input"
            >
              {DURATE.map((d) => (
                <option key={d} value={d}>
                  {d} min
                </option>
              ))}
            </select>
          </label>
        </div>
        <label className="block">
          <span className="mb-1 block text-xs font-medium text-slate-500">
            Due parole (facoltativo)
          </span>
          <input
            value={testo}
            onChange={(e) => setTesto(e.target.value)}
            placeholder="Es. presentare l'offerta sito"
            className="input"
          />
        </label>
        <div className="flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onChiudi}
            className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50"
          >
            Annulla
          </button>
          <button
            type="submit"
            className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800"
          >
            Metti in programma
          </button>
        </div>
      </form>
    </Finestra>
  );
}

// La finestra di uno step: fatto (con l'esito), sposta, cambia tipo o
// testo, elimina. Niente finestre di conferma del browser.
function DettaglioStep({
  s,
  persona,
  azienda,
  area,
  onChiudi,
}: {
  s: Interazione;
  persona: string;
  azienda: string;
  area?: string;
  onChiudi: () => void;
}) {
  const [esito, setEsito] = useState("");
  const [testo, setTesto] = useState(s.testo ?? "");
  const [elimino, setElimino] = useState(false);
  const ritardo = !s.fatto && s.data < new Date().toISOString();

  return (
    <Finestra
      titolo={`${TIPO_INTERAZIONE_LABELS[s.tipo]} · ${persona || azienda || "step"}`}
      onChiudi={onChiudi}
    >
      <div className="grid gap-3">
        <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
          {persona && azienda && <span>{azienda}</span>}
          {area && (
            <span className="rounded-full bg-blue-100 px-1.5 text-[10px] font-medium text-blue-700">
              {area}
            </span>
          )}
          <span
            className={cn(
              "rounded-full px-1.5 py-0.5 text-[11px] font-medium",
              s.fatto
                ? "bg-emerald-100 text-emerald-700"
                : ritardo
                  ? "bg-red-100 text-red-700"
                  : "bg-blue-100 text-blue-700",
            )}
          >
            {s.fatto ? "fatto" : ritardo ? "in ritardo" : "in programma"}
          </span>
          {s.creatoDaNome && <span>· {s.creatoDaNome}</span>}
          {s.personaId && (
            <Link
              href={`/contatti?apri=${s.personaId}`}
              className="ml-auto text-blue-700 hover:underline"
            >
              Apri la scheda
            </Link>
          )}
        </div>

        <div className="grid gap-2 sm:grid-cols-2">
          <label className="block">
            <span className="mb-1 block text-xs font-medium text-slate-500">
              Quando
            </span>
            <input
              type="datetime-local"
              value={perCampo(s.data)}
              onChange={(e) =>
                e.target.value && modificaStep(s.id, { data: daCampo(e.target.value) })
              }
              className="input"
            />
          </label>
          <label className="block">
            <span className="mb-1 block text-xs font-medium text-slate-500">
              Tipo
            </span>
            <select
              value={s.tipo}
              onChange={(e) =>
                modificaStep(s.id, { tipo: e.target.value as TipoInterazione })
              }
              className="input"
            >
              {TIPI_INTERAZIONE.map((t) => (
                <option key={t} value={t}>
                  {TIPO_INTERAZIONE_LABELS[t]}
                </option>
              ))}
            </select>
          </label>
        </div>
        <label className="block">
          <span className="mb-1 block text-xs font-medium text-slate-500">
            Testo
          </span>
          <input
            value={testo}
            onChange={(e) => setTesto(e.target.value)}
            onBlur={() =>
              testo.trim() !== (s.testo ?? "") &&
              modificaStep(s.id, { testo: testo.trim() || undefined })
            }
            className="input"
          />
        </label>

        {!s.fatto && (
          <div className="rounded-lg border border-dashed border-slate-200 p-2">
            <label className="block">
              <span className="mb-1 block text-xs font-medium text-slate-500">
                Com&apos;è andata? (facoltativo)
              </span>
              <input
                value={esito}
                onChange={(e) => setEsito(e.target.value)}
                placeholder="Es. interessato, vuole il preventivo"
                className="input"
              />
            </label>
            <button
              type="button"
              onClick={() => {
                segnaStepFatto(s.id, esito);
                onChiudi();
              }}
              className="mt-2 inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-emerald-700"
            >
              <Check className="h-4 w-4" /> Fatto
            </button>
          </div>
        )}

        <div className="flex items-center justify-between gap-2">
          {s.fatto ? (
            <button
              type="button"
              onClick={() => riapriStep(s.id)}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50"
            >
              <RotateCcw className="h-3.5 w-3.5" /> Rimetti in programma
            </button>
          ) : (
            <span />
          )}
          {elimino ? (
            <span className="flex items-center gap-1 text-xs">
              <button
                type="button"
                onClick={() => {
                  eliminaStep(s.id);
                  onChiudi();
                }}
                className="rounded-md bg-red-600 px-2 py-1 font-medium text-white"
              >
                Elimina davvero
              </button>
              <button
                type="button"
                onClick={() => setElimino(false)}
                className="text-slate-400 hover:text-slate-700"
              >
                no
              </button>
            </span>
          ) : (
            <button
              type="button"
              onClick={() => setElimino(true)}
              className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs text-slate-400 hover:bg-slate-100 hover:text-red-600"
            >
              <Trash2 className="h-3.5 w-3.5" /> Elimina
            </button>
          )}
        </div>
      </div>
    </Finestra>
  );
}

function Finestra({
  titolo,
  onChiudi,
  children,
}: {
  titolo: string;
  onChiudi: () => void;
  children: React.ReactNode;
}) {
  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/30 p-4 pt-16">
      <button
        type="button"
        aria-label="Chiudi"
        onClick={onChiudi}
        className="absolute inset-0 cursor-default"
      />
      <div className="relative w-full max-w-xl rounded-xl border border-slate-200 bg-white p-4 shadow-xl">
        <div className="mb-3 flex items-center justify-between gap-2">
          <span className="text-sm font-semibold text-slate-800">{titolo}</span>
          <button
            type="button"
            onClick={onChiudi}
            aria-label="Chiudi"
            className="grid h-8 w-8 place-items-center rounded-lg text-slate-400 hover:bg-slate-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}
