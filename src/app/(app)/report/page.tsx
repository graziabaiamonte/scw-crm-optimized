"use client";

// 📊 REPORT — costruito il 19/08/2026 sulla specifica dell'utente:
//   · si creano N report pescando dai contenitori del CRM (le FONTI);
//   · costruttore visivo: fonte → campi da vedere → filtri → raggruppamento;
//   · ogni report ha nome/etichetta e una TIPOLOGIA libera: l'elenco è una
//     lista a cascata raggruppata per tipologia;
//   · ognuno vede i suoi, può CONDIVIDERLI con colleghi; l'amministratore
//     li vede tutti e può crearne per un utente specifico;
//   · il risultato si guarda come GRAFICO, TABELLA o LISTA, e ogni report
//     si aggancia alla dashboard «Oggi» come widget.
// I campi coi soldi restano nascosti a chi non è Proprietà/Amministrazione.
import { Suspense, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams, useRouter } from "next/navigation";
import {
  BarChart3,
  Plus,
  ArrowLeft,
  ChevronDown,
  ChevronRight,
  Megaphone,
  TrendingUp,
  Euro,
  Search,
  Trash2,
  X,
  Check,
  LayoutDashboard,
  Sparkles,
  FileDown,
  Copy,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useRole } from "@/components/role-context";
import { vedeEconomia } from "@/lib/roles";
import { useChiSei, useTeam } from "@/lib/team-store";
import { BottoneSalva } from "@/components/bottone-salva";
import { type ModoNote,
  useReport,
  addReport,
  updateReport,
  removeReport,
  visibiliA,
  tipologieDi,
  FORME_REPORT,
  FORMA_LABELS,
  TIPI_GRAFICO,
  TIPO_GRAFICO_LABELS,
  type Report,
  type FormaReport,
} from "@/lib/report-store";
import {
  FONTI,
  fonteDi,
  useDatiFonti,
  eseguiReport,
  OPERATORI,
  OPERATORE_LABELS,
  type FiltroReport,
  type OperatoreFiltro,
} from "@/lib/fonti-report";
import {
  GraficoReport,
  TabellaReport,
  ListaReport,
} from "@/components/risultato-report";
import { addWidget, FORME_WIDGET, FORMA_WIDGET_LABELS, type FormaWidget } from "@/lib/widget-store";
import { MODELLI_REPORT, type ModelloReport } from "@/lib/modelli-report";
import { RoadmapProgetti, type VistaRoadmap } from "@/components/roadmap-progetti";

/** la vista scelta per ogni report «Progetti e step» (in questo browser) */
const CHIAVE_VISTE = "crm-report-viste";

export default function PaginaReport() {
  return (
    <Suspense fallback={null}>
      <Pagina />
    </Suspense>
  );
}

const SENZA_TIPOLOGIA = "Senza tipologia";

// LE VOCI FISSE DI MARKETING (23/08/2026): i Risultati Meta come report
// standard — stanno sempre nel gruppo «Marketing» della cascata, si apre
// la voce, si cambia cliente e mese e il report esce (con PDF).
type VoceFissa = { href: string; nome: string; sotto: string; google?: boolean; soldi?: boolean; situazione?: boolean };
const VOCI_META: VoceFissa[] = [
  {
    href: "/report/meta?vista=campagne",
    nome: "Campagne Meta (sponsorizzate)",
    sotto: "Risultati Meta · dal vivo: scegli cliente e mese",
  },
  {
    href: "/report/meta?vista=organico",
    nome: "Pagina Facebook (organico)",
    sotto: "Risultati Meta · dal vivo: scegli cliente e mese",
  },
  {
    href: "/report/meta?vista=instagram",
    nome: "Instagram",
    sotto: "Risultati Meta · dal vivo: scegli cliente e mese",
  },
  // la voce che unifica le tre: il report totale del cliente
  {
    href: "/report/meta",
    nome: "Report Meta completo",
    sotto: "Campagne + Facebook + Instagram in un colpo solo",
  },
  // GOOGLE (26/09/2026): dall account Google centrale, stessa logica
  {
    href: "/report/google?vista=search-console",
    nome: "Google Search Console",
    sotto: "Risultati Google · ricerche, click, posizione: scegli cliente e mese",
    google: true,
  },
  {
    href: "/report/google?vista=ads",
    nome: "Google Ads (campagne)",
    sotto: "Risultati Google · dal vivo: scegli cliente e mese",
    google: true,
  },
];

// LA SITUAZIONE DEL CLIENTE (16/11/2026): analisi dai numeri dei canali,
// in cima al gruppo Marketing, solo per Proprietà e Marketing
const VOCE_SITUAZIONE: VoceFissa = {
  href: "/report/situazione",
  nome: "Situazione del cliente",
  sotto: "Com'è andata, cosa proporre e cosa dire · con i controlli dei numeri",
  situazione: true,
};

// IL REPORT MENSILE DEL CLIENTE (28/11/2026): lo preparano gli operativi,
// lo approva la Proprietà — in cima al gruppo Marketing, per tutti.
const VOCE_REPORT_MENSILE: VoceFissa = {
  href: "/report/mensile",
  nome: "Report mensile del cliente",
  sotto: "Il report da mandare al cliente ogni mese, con la grafica di sempre · attività, numeri, consigli",
};

// L'ECONOMIA (17/10/2026): redditività dei lavori e incassi, SOLO per la
// Proprietà — il gruppo «Economia» compare solo a lei.
const VOCI_ECONOMIA: VoceFissa[] = [
  {
    href: "/report/redditivita",
    nome: "Redditività e incassi",
    sotto: "Costo dei lavori (ore × costo orario) contro venduto e incassato · spunta dei pagamenti",
    soldi: true,
  },
];

function Pagina() {
  const { role, capabilities } = useRole();
  const vedeSituazione = role === "admin" || capabilities.includes("marketing");
  const chiSei = useChiSei();
  const tutti = useReport();
  const router = useRouter();
  const searchParams = useSearchParams();
  const apri = searchParams.get("apri");
  const [nuovo, setNuovo] = useState(false);
  // MODELLO APERTO IN LETTURA (27/08/2026, richiesta utente): il modello
  // pronto si apre e mostra i risultati SENZA salvarsi tra i report di
  // sopra — diventa un report custom solo se si preme Salva (tipicamente
  // dopo aver ritoccato i filtri).
  const [modello, setModello] = useState<ModelloReport | null>(null);

  const isAdmin = role === "admin";
  // (10/12/2026, task I3) la regola dei soldi sta in roles.ts
  const vedeSoldi = vedeEconomia(role);
  const visibili = visibiliA(tutti, chiSei?.id ?? null, isAdmin);
  const aperto = apri ? visibili.find((r) => r.id === apri) : undefined;

  // elenco a cascata: tipologia → report (le tipologie in ordine alfabetico,
  // maiuscole e minuscole non fanno tipologie diverse)
  const gruppi = useMemo(() => {
    const m = new Map<string, { titolo: string; report: Report[] }>();
    visibili.forEach((r) => {
      const titolo = r.tipologia?.trim() || SENZA_TIPOLOGIA;
      const chiave = titolo.toLowerCase();
      const g = m.get(chiave) ?? { titolo, report: [] };
      g.report.push(r);
      m.set(chiave, g);
    });
    // «Marketing» c'è sempre: ospita le voci fisse dei Risultati Meta
    if (!m.has("marketing"))
      m.set("marketing", { titolo: "Marketing", report: [] });
    // «Economia» solo per la Proprietà: ospita Redditività e incassi
    if (isAdmin && !m.has("economia"))
      m.set("economia", { titolo: "Economia", report: [] });
    return [...m.values()]
      .sort((a, b) =>
        a.titolo === SENZA_TIPOLOGIA
          ? 1
          : b.titolo === SENZA_TIPOLOGIA
            ? -1
            : a.titolo.localeCompare(b.titolo),
      )
      .map((g) => [g.titolo, g.report] as const);
  }, [visibili, isAdmin]);

  const vai = (id: string | null) => {
    setNuovo(false);
    setModello(null);
    router.push(id ? `/report?apri=${id}` : "/report");
  };

  // scheda aperta o maschera nuova ⇒ l'elenco sparisce (convenzione CRM)
  const schedaAperta = !!aperto || nuovo || !!modello;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-semibold text-slate-900">
            <BarChart3 className="h-6 w-6" /> Report
          </h1>
          <p className="text-sm text-slate-500">
            {schedaAperta
              ? aperto
                ? `Report — ${aperto.nome}`
                : modello
                  ? `Modello «${modello.nome}» — i risultati sono questi; con Salva diventa un tuo report`
                  : "Nuovo report"
              : "I tuoi report e quelli condivisi con te, raggruppati per tipologia."}
          </p>
        </div>
        {!schedaAperta && chiSei && (
          <button
            type="button"
            onClick={() => setNuovo(true)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-2 text-sm font-medium text-white hover:bg-slate-800"
          >
            <Plus className="h-4 w-4" /> Nuovo report
          </button>
        )}
      </div>

      {!chiSei && (
        <p className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          Per creare report serve sapere chi sei: entra col tuo account.
        </p>
      )}

      {schedaAperta ? (
        <SchedaReport
          report={aperto ?? null}
          modello={aperto ? undefined : (modello ?? undefined)}
          onChiudi={() => vai(null)}
          vedeSoldi={vedeSoldi}
          isAdmin={isAdmin}
        />
      ) : (
        <>
          {/* LA LISTA A CASCATA per tipologia (Marketing c'è sempre, con
              dentro le voci fisse dei Risultati Meta) */}
          {visibili.length === 0 && (
            <div className="rounded-xl border border-dashed border-slate-300 bg-white px-6 py-10 text-center">
              <p className="text-sm font-medium text-slate-600">
                Ancora nessun report.
              </p>
              <p className="mx-auto mt-1 max-w-xl text-sm text-slate-400">
                Parti da un modello pronto qui sotto, oppure crea il tuo con
                «Nuovo report».
              </p>
            </div>
          )}
          <div className="space-y-2">
            {gruppi.map(([tipologia, report]) => (
              <GruppoTipologia
                key={tipologia}
                tipologia={tipologia}
                report={report}
                vociMeta={
                  tipologia.trim().toLowerCase() === "marketing"
                    ? [VOCE_REPORT_MENSILE, ...(vedeSituazione ? [VOCE_SITUAZIONE] : []), ...VOCI_META]
                    : tipologia.trim().toLowerCase() === "economia" && isAdmin
                      ? VOCI_ECONOMIA
                      : undefined
                }
                chiSeiId={chiSei?.id}
                onApri={(id) => vai(id)}
              />
            ))}
          </div>

          {/* MODELLI PRONTI: i report degli Excel aziendali, già configurati */}
          {chiSei && (
            <ModelliPronti
              vedeSoldi={vedeSoldi}
              onApri={(m) => {
                setNuovo(false);
                setModello(m);
              }}
            />
          )}
        </>
      )}
    </div>
  );
}

// ── Un gruppo della cascata ─────────────────────────────────────────────
function GruppoTipologia({
  tipologia,
  report,
  vociMeta,
  chiSeiId,
  onApri,
}: {
  tipologia: string;
  report: Report[];
  vociMeta?: VoceFissa[];
  chiSeiId?: string;
  onApri: (id: string) => void;
}) {
  // chiusi di fabbrica (25/08/2026, richiesta utente): l'elenco si
  // presenta compatto, il gruppo si apre col click
  const [aperto, setAperto] = useState(false);
  return (
    <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
      <button
        type="button"
        onClick={() => setAperto(!aperto)}
        className="flex w-full items-center gap-2 px-3 py-2 text-left hover:bg-slate-50"
      >
        {aperto ? (
          <ChevronDown className="h-4 w-4 shrink-0 text-slate-500" />
        ) : (
          <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" />
        )}
        <span className="min-w-0 flex-1 truncate text-sm font-semibold text-slate-800">
          {tipologia}
        </span>
        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-500">
          {report.length + (vociMeta?.length ?? 0)}
        </span>
      </button>
      {aperto && (
        <ul className="divide-y divide-slate-100 border-t border-slate-100">
          {/* le voci fisse dei Risultati Meta: sempre in cima al gruppo */}
          {(vociMeta ?? []).map((v) => (
            <li key={v.nome}>
              <Link
                href={v.href}
                className="flex w-full items-center gap-2 px-3 py-1.5 text-left hover:bg-slate-50"
              >
                {v.situazione ? (
                  <TrendingUp className="h-3.5 w-3.5 shrink-0 text-teal-700" />
                ) : v.soldi ? (
                  <Euro className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                ) : v.google ? (
                  <Search className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                ) : (
                  <Megaphone className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                )}
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium text-blue-700">
                    {v.nome}
                  </span>
                  <span className="block truncate text-[11px] text-slate-400">
                    {v.sotto}
                  </span>
                </span>
                <ChevronRight className="h-3.5 w-3.5 shrink-0 text-slate-300" />
              </Link>
            </li>
          ))}
          {report.map((r) => {
            const fonte = fonteDi(r.fonte);
            return (
              <li key={r.id}>
                <button
                  type="button"
                  onClick={() => onApri(r.id)}
                  className="flex w-full items-center gap-2 px-3 py-1.5 text-left hover:bg-slate-50"
                >
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium text-blue-700">
                      {r.nome}
                    </span>
                    <span className="block truncate text-[11px] text-slate-400">
                      {fonte?.nome ?? r.fonte}
                      {r.raggruppa ? " · raggruppato" : ""}
                      {r.proprietario !== chiSeiId
                        ? " · condiviso con te"
                        : r.condivisoCon.length > 0
                          ? ` · condiviso con ${r.condivisoCon.length}`
                          : ""}
                    </span>
                  </span>
                  <ChevronRight className="h-3.5 w-3.5 shrink-0 text-slate-300" />
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

// ── I MODELLI PRONTI (dagli Excel aziendali) ────────────────────────────
// Il click APRE il modello coi risultati, non lo salva (27/08/2026): tra i
// report di sopra finisce solo se dalla scheda si preme Salva.
function ModelliPronti({
  vedeSoldi,
  onApri,
}: {
  vedeSoldi: boolean;
  onApri: (m: ModelloReport) => void;
}) {
  const chiSei = useChiSei();
  const disponibili = MODELLI_REPORT.filter(
    (m) => vedeSoldi || !fonteDi(m.fonte)?.gated,
  );
  if (!chiSei || disponibili.length === 0) return null;
  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-3">
      <p className="flex items-center gap-1.5 text-sm font-semibold text-slate-800">
        <Sparkles className="h-4 w-4 text-amber-500" /> Modelli pronti
      </p>
      <p className="mb-2 text-xs text-slate-500">
        I report dei vecchi Excel, già configurati: un click e vedi i
        risultati. Se lo ritocchi (o lo vuoi tenere), con Salva finisce tra i
        tuoi report qui sopra.
      </p>
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {disponibili.map((m) => (
          <button
            key={m.nome}
            type="button"
            onClick={() => onApri(m)}
            className="rounded-lg border border-slate-200 bg-white p-2.5 text-left hover:border-slate-300 hover:bg-slate-50"
          >
            <span className="block text-sm font-medium text-slate-800">
              {m.nome}
            </span>
            <span className="mt-0.5 block text-[11px] leading-snug text-slate-400">
              {m.descrizione}
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}

// ── LA SCHEDA DEL REPORT: costruttore + anteprima ───────────────────────
function SchedaReport({
  report,
  modello,
  onChiudi,
  vedeSoldi,
  isAdmin,
}: {
  report: Report | null; // null = nuovo
  /** modello pronto aperto in lettura: la bozza parte già configurata, ma
   *  NON è salvata — diventa un report solo col pulsante Salva */
  modello?: ModelloReport;
  onChiudi: () => void;
  vedeSoldi: boolean;
  isAdmin: boolean;
}) {
  const chiSei = useChiSei();
  const team = useTeam();
  const tutti = useReport();
  const dati = useDatiFonti();

  // la bozza: si salva col pulsante, come in tutte le anagrafiche
  const [bozza, setBozza] = useState<Omit<Report, "id" | "createdAt">>(() =>
    report
      ? { ...report }
      : modello
        ? { ...modello, condivisoCon: [], proprietario: chiSei?.id ?? "" }
        : {
            nome: "",
            tipologia: "",
            fonte: FONTI.find((f) => vedeSoldi || !f.gated)?.id ?? "aziende",
            filtri: [],
            colonne: [],
            forme: ["tabella"],
            condivisoCon: [],
            proprietario: chiSei?.id ?? "",
          },
  );
  const [salvatoOra, setSalvatoOra] = useState(false);
  const [daSalvare, setDaSalvare] = useState(!report);
  // il report NATO QUI col primo Salva (da "nuovo" o da un modello): i
  // salvataggi successivi lo AGGIORNANO invece di crearne un doppione
  const [creatoId, setCreatoId] = useState<string | null>(null);
  // se cambia il report aperto (navigazione), la bozza si riallinea
  useEffect(() => {
    if (report) {
      setBozza({ ...report });
      setDaSalvare(false);
      setCreatoId(null);
    }
  }, [report]);

  const set = (patch: Partial<Omit<Report, "id" | "createdAt">>) => {
    setBozza((b) => ({ ...b, ...patch }));
    setDaSalvare(true);
    setSalvatoOra(false);
  };

  const fonte = fonteDi(bozza.fonte);
  // le note (05/11/2026) si filtrano solo se si vedono
  const campiVisibili = (fonte?.campi ?? []).filter(
    (c) => (vedeSoldi || !c.gated) && (!c.nota || (bozza.note ?? "no") !== "no"),
  );
  const conNote = (fonte?.campi ?? []).some((c) => c.nota);
  const campiNumerici = campiVisibili.filter(
    (c) => c.tipo === "numero" || c.tipo === "euro",
  );

  const proprietario = report?.proprietario ?? chiSei?.id;
  const mio = proprietario === chiSei?.id;
  const puoModificare = mio || isAdmin;

  const risultato = useMemo(
    () => eseguiReport(bozza, dati, vedeSoldi),
    [bozza, dati, vedeSoldi],
  );

  // LA VISTA DEL REPORT «Progetti e step» (16/11/2026, richiesta di Simone):
  // l'elenco di sempre o la roadmap orizzontale in tre forme. Si ricorda per
  // ogni report, in questo browser (è una comodità di chi guarda).
  const chiaveVista = report?.id ?? "nuovo";
  // (16/11/2026 pomeriggio, Simone: «Elenco» toglierlo dai pulsanti, si
  // parte dalla roadmap; l'elenco resta raggiungibile da un link in fondo)
  const [vista, setVista] = useState<"elenco" | VistaRoadmap>("mesi");
  useEffect(() => {
    const t = setTimeout(() => {
      try {
        const v = JSON.parse(localStorage.getItem(CHIAVE_VISTE) || "{}")[chiaveVista];
        setVista(v === "elenco" || v === "prodotti" || v === "clienti" ? v : "mesi");
      } catch {
        setVista("mesi");
      }
    }, 0);
    return () => clearTimeout(t);
  }, [chiaveVista]);
  const cambiaVista = (v: "elenco" | VistaRoadmap) => {
    setVista(v);
    try {
      const tutte = JSON.parse(localStorage.getItem(CHIAVE_VISTE) || "{}");
      localStorage.setItem(CHIAVE_VISTE, JSON.stringify({ ...tutte, [chiaveVista]: v }));
    } catch {
      // senza memoria del browser la vista vale solo adesso
    }
  };
  const conRoadmap = bozza.fonte === "progetti_step";

  const salva = () => {
    if (!bozza.nome.trim() || !chiSei) return;
    const pulita = {
      ...bozza,
      nome: bozza.nome.trim(),
      tipologia: bozza.tipologia?.trim() || undefined,
      proprietario: bozza.proprietario || chiSei.id,
    };
    if (report) updateReport(report.id, pulita);
    else if (creatoId) updateReport(creatoId, pulita);
    else {
      const creato = addReport(pulita);
      setCreatoId(creato.id);
      // si resta sulla scheda appena creata
      window.history.replaceState(null, "", `/report?apri=${creato.id}`);
    }
    setDaSalvare(false);
    setSalvatoOra(true);
    window.setTimeout(() => setSalvatoOra(false), 2500);
  };

  /**
   * 📋 SALVA COME NUOVO (11/09/2026, richiesta dell'utente).
   *
   * Un report è una domanda sola: fonte, filtri, raggruppamento. Girando i
   * filtri si vedono statistiche diverse — le opportunità per area, quelle
   * vinte e perse nel mese, i motivi per cui si perde — ma finora per
   * TENERNE una bisognava rifare tutto da capo: aprendo un report e
   * cambiandolo lo si sovrascrive, e con lui il widget che ci punta.
   *
   * Così invece si esplora su un report solo e, quando si trova la vista
   * che serve, la si mette da parte con un nome suo. L'originale resta
   * com'era, e la copia è pronta da appuntare in Dashboard.
   */
  const salvaComeNuovo = () => {
    if (!chiSei) return;
    const base = bozza.nome.trim() || "Report";
    // se il nome non è stato cambiato, la copia si distingue da sola
    const nome =
      report && base === report.nome.trim() ? `${base} (copia)` : base;
    const creato = addReport({
      ...bozza,
      nome,
      tipologia: bozza.tipologia?.trim() || undefined,
      proprietario: chiSei.id,
      // la condivisione non si porta dietro: la copia nasce mia
      condivisoCon: [],
    });
    setBozza({ ...creato });
    setCreatoId(creato.id);
    setDaSalvare(false);
    setSalvatoOra(true);
    window.setTimeout(() => setSalvatoOra(false), 2500);
    // si continua a lavorare sulla copia appena nata
    window.history.replaceState(null, "", `/report?apri=${creato.id}`);
  };

  // aggancio rapido alla dashboard
  const [formaWidget, setFormaWidget] = useState<FormaWidget>("tabella");
  const [widgetFatto, setWidgetFatto] = useState(false);

  return (
    <div className="space-y-3">
      <button
        type="button"
        onClick={onChiudi}
        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-sm font-medium text-slate-600 hover:bg-slate-50"
      >
        <ArrowLeft className="h-4 w-4" /> Torna all&apos;elenco
      </button>

      {/* la colonna dei filtri resta larga anche se il risultato è più largo
          dello schermo (la roadmap scorre dentro il suo riquadro, 16/11/2026) */}
      <div className="grid gap-3 xl:grid-cols-[26rem_minmax(0,1fr)]">
        {/* ── IL COSTRUTTORE ── */}
        <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-3">
          <div className="grid gap-2.5 sm:grid-cols-2">
            <label className="block sm:col-span-2">
              <span className="mb-1 block text-xs font-medium text-slate-500">
                Nome / etichetta *
              </span>
              <input
                value={bozza.nome}
                onChange={(e) => set({ nome: e.target.value })}
                placeholder="Es. Margine clienti 2026"
                disabled={!puoModificare}
                className="input"
              />
            </label>
            <label className="block">
              <span className="mb-1 block text-xs font-medium text-slate-500">
                Tipologia <span className="text-slate-400">(raggruppa l&apos;elenco)</span>
              </span>
              <input
                value={bozza.tipologia ?? ""}
                onChange={(e) => set({ tipologia: e.target.value })}
                placeholder="Es. Statistiche economiche"
                list="tipologie-report"
                disabled={!puoModificare}
                className="input"
              />
              <datalist id="tipologie-report">
                {tipologieDi(tutti).map((t) => (
                  <option key={t} value={t} />
                ))}
              </datalist>
            </label>
            <label className="block">
              <span className="mb-1 block text-xs font-medium text-slate-500">
                Fonte dei dati
              </span>
              <select
                value={bozza.fonte}
                onChange={(e) => {
                  // fonte nuova ⇒ campi e filtri ripartono puliti, o con
                  // l'impostazione di fabbrica della fonte (06/11/2026)
                  const pre = fonteDi(e.target.value)?.predefinito;
                  set({
                    fonte: e.target.value,
                    colonne: pre?.colonne ?? [],
                    filtri: [],
                    raggruppa: pre?.raggruppa,
                    raggruppa2: pre?.raggruppa2,
                    note: pre?.note,
                    metrica: undefined,
                    campoSomma: undefined,
                  });
                }}
                disabled={!puoModificare}
                className="input"
              >
                {FONTI.filter((f) => vedeSoldi || !f.gated).map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.nome}
                  </option>
                ))}
              </select>
            </label>
          </div>
          {fonte && (
            <p className="rounded-md bg-slate-50 px-2 py-1.5 text-[11px] text-slate-500">
              {fonte.descrizione}
            </p>
          )}

          {/* CAMPI da vedere come colonne */}
          <div>
            <span className="mb-1 block text-xs font-medium text-slate-500">
              Campi da vedere{" "}
              <span className="text-slate-400">
                (vuoto = i primi di fabbrica)
              </span>
            </span>
            <div className="flex flex-wrap gap-1">
              {campiVisibili.filter((c) => !c.nota).map((c) => {
                const attivo = bozza.colonne.includes(c.id);
                return (
                  <button
                    key={c.id}
                    type="button"
                    disabled={!puoModificare}
                    onClick={() =>
                      set({
                        colonne: attivo
                          ? bozza.colonne.filter((x) => x !== c.id)
                          : [...bozza.colonne, c.id],
                      })
                    }
                    className={cn(
                      "rounded-full border px-2 py-0.5 text-[11px] font-medium",
                      attivo
                        ? "border-slate-900 bg-slate-900 text-white"
                        : "border-slate-200 bg-white text-slate-600 hover:border-slate-400",
                    )}
                  >
                    {c.nome}
                  </button>
                );
              })}
            </div>
          </div>

          {/* FILTRI */}
          <div>
            <span className="mb-1 block text-xs font-medium text-slate-500">
              Filtri
            </span>
            <div className="space-y-1.5">
              {bozza.filtri.map((f, i) => (
                <div key={i} className="flex flex-wrap items-center gap-1.5">
                  <select
                    value={f.campo}
                    onChange={(e) =>
                      set({
                        filtri: bozza.filtri.map((x, j) =>
                          j === i ? { ...x, campo: e.target.value } : x,
                        ),
                      })
                    }
                    disabled={!puoModificare}
                    className="input max-w-[11rem] py-1 text-xs"
                    aria-label="Campo del filtro"
                  >
                    {campiVisibili.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.nome}
                      </option>
                    ))}
                  </select>
                  <select
                    value={f.operatore}
                    onChange={(e) =>
                      set({
                        filtri: bozza.filtri.map((x, j) =>
                          j === i
                            ? { ...x, operatore: e.target.value as OperatoreFiltro }
                            : x,
                        ),
                      })
                    }
                    disabled={!puoModificare}
                    className="input max-w-[9rem] py-1 text-xs"
                    aria-label="Operatore del filtro"
                  >
                    {OPERATORI.map((o) => (
                      <option key={o} value={o}>
                        {OPERATORE_LABELS[o]}
                      </option>
                    ))}
                  </select>
                  {f.operatore !== "vuoto" && f.operatore !== "non_vuoto" && (
                    <input
                      value={f.valore ?? ""}
                      onChange={(e) =>
                        set({
                          filtri: bozza.filtri.map((x, j) =>
                            j === i ? { ...x, valore: e.target.value } : x,
                          ),
                        })
                      }
                      disabled={!puoModificare}
                      // nei campi data si scrive come siamo abituati (24/11/2026)
                      placeholder={
                        campiVisibili.find((c) => c.id === f.campo)?.tipo === "data"
                          ? "gg/mm/aaaa"
                          : "valore"
                      }
                      title={
                        campiVisibili.find((c) => c.id === f.campo)?.tipo === "data"
                          ? "Un giorno (20/11/2026), un mese (11/2026) o un anno (2026)"
                          : undefined
                      }
                      className="input max-w-[9rem] py-1 text-xs"
                    />
                  )}
                  {puoModificare && (
                    <button
                      type="button"
                      onClick={() =>
                        set({ filtri: bozza.filtri.filter((_, j) => j !== i) })
                      }
                      aria-label="Togli il filtro"
                      className="grid h-6 w-6 place-items-center rounded text-slate-400 hover:bg-red-50 hover:text-red-600"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              ))}
              {puoModificare && (
                <button
                  type="button"
                  onClick={() =>
                    set({
                      filtri: [
                        ...bozza.filtri,
                        {
                          campo: campiVisibili[0]?.id ?? "",
                          operatore: "contiene",
                          valore: "",
                        } satisfies FiltroReport,
                      ],
                    })
                  }
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-blue-700 hover:underline"
                >
                  <Plus className="h-3 w-3" /> Aggiungi filtro
                </button>
              )}
            </div>
            {/* LE NOTE di progetti e step (05/11/2026, richiesta dell'utente) */}
            {conNote && (
              <label className="mt-2 flex flex-wrap items-center gap-1.5 rounded-md bg-amber-50 px-2 py-1.5">
                <span className="text-xs font-medium text-amber-900">
                  Note di progetti e step
                </span>
                <select
                  value={bozza.note ?? "no"}
                  onChange={(e) => set({ note: e.target.value as ModoNote })}
                  disabled={!puoModificare}
                  className="input w-auto py-1 text-xs"
                  aria-label="Note di progetti e step"
                >
                  <option value="no">Non mostrarle</option>
                  <option value="ultima">Solo l&apos;ultima</option>
                  <option value="tutte">Tutta la storia</option>
                </select>
                <span className="text-[11px] text-amber-800">
                  ognuna con la data e chi l&apos;ha scritta
                </span>
              </label>
            )}
            {/* APPUNTAMENTI E COMPITI (05/11/2026): di fabbrica no */}
            {fonte?.conAgenda && (
              <label className="mt-1.5 flex items-center gap-1.5 rounded-md bg-slate-50 px-2 py-1.5 text-xs text-slate-700">
                <input
                  type="checkbox"
                  checked={!!bozza.agenda}
                  onChange={(e) => set({ agenda: e.target.checked })}
                  disabled={!puoModificare}
                />
                Includi appuntamenti e compiti
                <span className="text-[11px] text-slate-500">
                  (con le loro note; quelli di un progetto vanno sotto il progetto)
                </span>
              </label>
            )}
          </div>

          {/* RAGGRUPPAMENTO */}
          <div className="grid gap-2.5 sm:grid-cols-2">
            <label className="block">
              <span className="mb-1 block text-xs font-medium text-slate-500">
                Raggruppa per{" "}
                <span className="text-slate-400">(per grafico e totali)</span>
              </span>
              <select
                value={bozza.raggruppa ?? ""}
                onChange={(e) =>
                  set({ raggruppa: e.target.value || undefined })
                }
                disabled={!puoModificare}
                className="input"
              >
                <option value="">— nessuno: elenco completo —</option>
                {campiVisibili.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.nome}
                  </option>
                ))}
              </select>
            </label>
            {/* IL SECONDO RAGGRUPPAMENTO (06/11/2026): es. Preventivo, poi Progetto */}
            {bozza.raggruppa && (
              <label className="block">
                <span className="mb-1 block text-xs font-medium text-slate-500">
                  Poi, dentro, per
                </span>
                <select
                  value={bozza.raggruppa2 ?? ""}
                  onChange={(e) => set({ raggruppa2: e.target.value || undefined })}
                  disabled={!puoModificare}
                  className="input"
                  aria-label="Secondo raggruppamento"
                >
                  <option value="">— nessuno —</option>
                  {campiVisibili
                    .filter((c) => c.id !== bozza.raggruppa)
                    .map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.nome}
                      </option>
                    ))}
                </select>
              </label>
            )}
            {bozza.raggruppa && (
              <label className="block">
                <span className="mb-1 block text-xs font-medium text-slate-500">
                  Cosa contare
                </span>
                <select
                  value={
                    bozza.metrica === "somma" && bozza.campoSomma
                      ? `somma:${bozza.campoSomma}`
                      : "conteggio"
                  }
                  onChange={(e) => {
                    const v = e.target.value;
                    if (v === "conteggio")
                      set({ metrica: "conteggio", campoSomma: undefined });
                    else
                      set({
                        metrica: "somma",
                        campoSomma: v.slice("somma:".length),
                      });
                  }}
                  disabled={!puoModificare}
                  className="input"
                >
                  <option value="conteggio">
                    Conteggio (numero di {fonte?.unita ?? "righe"})
                  </option>
                  {campiNumerici.map((c) => (
                    <option key={c.id} value={`somma:${c.id}`}>
                      Somma di {c.nome}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </div>

          {/* FORME */}
          <div>
            <span className="mb-1 block text-xs font-medium text-slate-500">
              Come si vede il risultato
            </span>
            <div className="flex flex-wrap items-center gap-1.5">
              {FORME_REPORT.map((f) => {
                const attiva = bozza.forme.includes(f);
                return (
                  <button
                    key={f}
                    type="button"
                    disabled={!puoModificare}
                    onClick={() =>
                      set({
                        forme: attiva
                          ? bozza.forme.filter((x) => x !== f)
                          : [...bozza.forme, f],
                      })
                    }
                    className={cn(
                      "rounded-lg border px-2.5 py-1 text-xs font-medium",
                      attiva
                        ? "border-slate-900 bg-slate-900 text-white"
                        : "border-slate-200 bg-white text-slate-600 hover:border-slate-400",
                    )}
                  >
                    {FORMA_LABELS[f]}
                  </button>
                );
              })}
              {/* il MODELLO del grafico: barre oppure torta */}
              {bozza.forme.includes("grafico") && (
                <select
                  value={bozza.tipoGrafico ?? "barre"}
                  onChange={(e) =>
                    set({
                      tipoGrafico:
                        e.target.value === "barre"
                          ? undefined
                          : (e.target.value as Report["tipoGrafico"]),
                    })
                  }
                  disabled={!puoModificare}
                  aria-label="Modello del grafico"
                  className="input max-w-[8rem] py-1 text-xs"
                >
                  {TIPI_GRAFICO.map((t) => (
                    <option key={t} value={t}>
                      {TIPO_GRAFICO_LABELS[t]}
                    </option>
                  ))}
                </select>
              )}
            </div>
          </div>

          {/* CONDIVISIONE + PROPRIETARIO */}
          {puoModificare && (
            <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-2.5">
              <span className="block text-xs font-medium text-slate-600">
                Chi lo vede
              </span>
              <span className="mb-1.5 block text-[11px] text-slate-400">
                Di fabbrica solo tu{isAdmin ? " (e gli amministratori)" : ""}.
                Spunta i colleghi con cui condividerlo.
              </span>
              <div className="flex flex-wrap gap-1">
                {team
                  .filter((p) => p.id !== (bozza.proprietario || chiSei?.id))
                  .map((p) => {
                    const attivo = bozza.condivisoCon.includes(p.id);
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() =>
                          set({
                            condivisoCon: attivo
                              ? bozza.condivisoCon.filter((x) => x !== p.id)
                              : [...bozza.condivisoCon, p.id],
                          })
                        }
                        className={cn(
                          "rounded-full border px-2 py-0.5 text-[11px] font-medium",
                          attivo
                            ? "border-emerald-600 bg-emerald-600 text-white"
                            : "border-slate-200 bg-white text-slate-600 hover:border-slate-400",
                        )}
                      >
                        {p.nome}
                      </button>
                    );
                  })}
              </div>
              {isAdmin && (
                <label className="mt-2 block">
                  <span className="mb-1 block text-[11px] font-medium text-slate-500">
                    Di chi è questo report (solo amministratore)
                  </span>
                  <select
                    value={bozza.proprietario || chiSei?.id || ""}
                    onChange={(e) => set({ proprietario: e.target.value })}
                    className="input max-w-xs py-1 text-xs"
                  >
                    {team.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.nome}
                      </option>
                    ))}
                  </select>
                </label>
              )}
            </div>
          )}

          {/* SALVA / ELIMINA */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2">
            <p className="text-[11px] text-slate-400">
              {daSalvare
                ? "Ci sono modifiche da salvare."
                : "Nessuna modifica in sospeso."}
            </p>
            <div className="flex items-center gap-2">
              {report && puoModificare && (
                <button
                  type="button"
                  onClick={() => {
                    removeReport(report.id);
                    onChiudi();
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium text-slate-500 hover:bg-red-50 hover:text-red-600"
                >
                  <Trash2 className="h-4 w-4" /> Elimina
                </button>
              )}
              {salvatoOra && (
                <span className="text-xs font-medium text-emerald-700">
                  Salvato.
                </span>
              )}
              {/* la vista che hai appena trovato, messa da parte con un nome
                  suo: l'originale resta com'era (11/09/2026) */}
              {(report || creatoId) && chiSei && (
                <button
                  type="button"
                  onClick={salvaComeNuovo}
                  title="Tiene questa vista in un report a parte, senza toccare quello aperto"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50"
                >
                  <Copy className="h-4 w-4" /> Salva come nuovo
                </button>
              )}
              {puoModificare && (
                <BottoneSalva onSalva={salva} disabled={!daSalvare || !bozza.nome.trim()}>
                  <span className="inline-flex items-center gap-1.5">
                    <Check className="h-4 w-4" /> Salva report
                  </span>
                </BottoneSalva>
              )}
            </div>
          </div>
        </div>

        {/* ── L'ANTEPRIMA: il risultato vero, sui dati vivi ── */}
        <div className="min-w-0 space-y-3">
          {report && chiSei && (
            <div className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-white p-2.5">
              <LayoutDashboard className="h-4 w-4 shrink-0 text-slate-400" />
              <span className="text-xs font-medium text-slate-600">
                Sulla tua dashboard «Oggi»:
              </span>
              <select
                value={formaWidget}
                onChange={(e) => setFormaWidget(e.target.value as FormaWidget)}
                aria-label="Forma del widget"
                className="input max-w-[11rem] py-1 text-xs"
              >
                {FORME_WIDGET.map((f) => (
                  <option key={f} value={f}>
                    {FORMA_WIDGET_LABELS[f]}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => {
                  addWidget({
                    nome: report.nome,
                    reportId: report.id,
                    forma: formaWidget,
                    proprietario: chiSei.id,
                  });
                  setWidgetFatto(true);
                  window.setTimeout(() => setWidgetFatto(false), 2500);
                }}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-emerald-700"
              >
                <Plus className="h-3.5 w-3.5" /> Aggiungi widget
              </button>
              {widgetFatto && (
                <span className="text-xs font-medium text-emerald-700">
                  Aggiunto: lo trovi in «Dashboard».
                </span>
              )}
              {/* la copia da conservare o girare: si salva col dialogo di
                  stampa (Salva come PDF), come preventivi e piani */}
              <a
                href={`/stampa-report?id=${report.id}`}
                target="_blank"
                rel="noopener noreferrer"
                className="ml-auto inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-50"
              >
                <FileDown className="h-3.5 w-3.5" /> Scarica PDF
              </a>
            </div>
          )}

          {!risultato ? (
            <p className="rounded-xl border border-slate-200 bg-white px-4 py-6 text-center text-sm text-slate-400">
              Questa fonte è riservata alla Proprietà/Amministrazione.
            </p>
          ) : (
            <>
              {conRoadmap && (
                <div className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-white p-2">
                  <span className="text-xs font-medium text-slate-600">Come vederlo:</span>
                  <div className="inline-flex flex-wrap gap-0.5 rounded-lg bg-slate-100 p-0.5" role="group" aria-label="Come vedere il report">
                    {([
                      ["mesi", "Colonne per mese", "i progetti di ogni mese"],
                      ["prodotti", "Per prodotto", "un servizio nel tempo"],
                      ["clienti", "Per cliente", "il quadro di tutti"],
                    ] as const).map(([v, t, s]) => (
                      <button
                        key={v}
                        type="button"
                        onClick={() => cambiaVista(v)}
                        aria-pressed={vista === v}
                        className={cn(
                          "rounded-md px-3 py-1 text-left text-xs font-medium",
                          vista === v ? "bg-teal-800 text-white" : "text-slate-600 hover:bg-white",
                        )}
                      >
                        {t}
                        <span className={cn("block text-[10px] font-normal", vista === v ? "text-teal-100" : "text-slate-400")}>{s}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
              {conRoadmap && vista !== "elenco" ? (
                <Riquadro titolo="Roadmap — i progetti mese per mese">
                  <RoadmapProgetti
                    // raggruppando, le righe filtrate stanno dentro i gruppi
                    righe={risultato.righe.length ? risultato.righe : (risultato.gruppi ?? []).flatMap((g) => g.righe ?? [])}
                    dati={dati}
                    vista={vista}
                  />
                  <p className="mt-3 border-t border-slate-100 pt-2 text-right text-[11px] text-slate-400">
                    Serve la tabella completa (tutte le note e le colonne scelte a sinistra)?{" "}
                    <button type="button" onClick={() => cambiaVista("elenco")} className="font-medium text-teal-700 hover:underline">
                      Vedi come elenco
                    </button>
                    {/* (10/12/2026, task D3) la stessa roadmap, coi filtri
                        della Bacheca invece di quelli del report */}
                    {" · "}
                    <Link href="/bacheca?tipi=progetto&vista=mesi" className="font-medium text-teal-700 hover:underline">
                      Apri nella Bacheca
                    </Link>
                  </p>
                </Riquadro>
              ) : (
              <>
              {conRoadmap && (
                <p className="text-xs text-slate-500">
                  Stai guardando l&apos;elenco completo (è anche quello del PDF e del widget).{" "}
                  <button type="button" onClick={() => cambiaVista("mesi")} className="font-medium text-teal-700 hover:underline">
                    ← Torna alla roadmap
                  </button>
                </p>
              )}
              {bozza.forme.includes("grafico") && (
                <Riquadro titolo={`Grafico — ${risultato.conteggio} ${risultato.fonte.unita}`}>
                  <GraficoReport
                    risultato={risultato}
                    tipoGrafico={bozza.tipoGrafico ?? "barre"}
                  />
                </Riquadro>
              )}
              {bozza.forme.includes("tabella") && (
                <Riquadro titolo={`Tabella — ${risultato.conteggio} ${risultato.fonte.unita}`}>
                  <TabellaReport risultato={risultato} />
                </Riquadro>
              )}
              {bozza.forme.includes("lista") && (
                <Riquadro titolo="Lista">
                  <ListaReport risultato={risultato} />
                </Riquadro>
              )}
              {bozza.forme.length === 0 && (
                <p className="rounded-xl border border-slate-200 bg-white px-4 py-6 text-center text-sm text-slate-400">
                  Scegli almeno una forma (grafico, tabella o lista).
                </p>
              )}
              </>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}

function Riquadro({
  titolo,
  children,
}: {
  titolo: string;
  children: React.ReactNode;
}) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-3">
      <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-400">
        {titolo}
      </p>
      {children}
    </div>
  );
}
