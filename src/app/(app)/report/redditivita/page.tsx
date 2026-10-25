"use client";

// 📊 REDDITIVITÀ E INCASSI (17/10/2026, richiesta dell'utente): quanto ci
// costa un lavoro (tempi dei ragazzi × costo orario) contro quanto lo
// vendiamo, filtrabile ed esportabile, con la spunta dei pagamenti.
// Solo la Proprietà. I calcoli stanno in src/lib/redditivita.ts.
// 18/10/2026: «voglio un'interfaccia molto semplice, veloce e funzionale,
// non ho tempo da perdere» → in cima i numeri, periodo a un clic, filtri
// avanzati chiusi, clic su una riga = dettaglio; negli incassi solo ciò
// che c'è da incassare, una riga per voce, il resto dietro la matita.
import { useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Check,
  ChevronDown,
  ChevronRight,
  Euro,
  FileDown,
  Pencil,
  Printer,
  SlidersHorizontal,
  TriangleAlert,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useModalitaPagamento } from "@/lib/modalita-pagamento-store";
import { useCosti } from "@/lib/costi-store";
import { useRole } from "@/components/role-context";
import { useTeam } from "@/lib/team-store";
import { useContatti } from "@/lib/contatti-store";
import { useLavori } from "@/lib/lavori-store";
import { useArchivioPreventivi, statoPreventivo } from "@/lib/archivio-preventivi-store";
import { useTempiStep } from "@/lib/tempi-step-store";
import { useEventi } from "@/lib/eventi-store";
import { useCompiti } from "@/lib/compiti-store";
import { useServizi } from "@/lib/servizi-store";
import {
  useCostiOrari,
  useIncassi,
  impostaCostoOrario,
  aggiornaIncasso,
  segnaPagate,
} from "@/lib/economia-store";
import {
  COSTO_ORARIO_BASE,
  STATO_PAGAMENTO_LABELS,
  VISTE,
  costoOrarioDi,
  etichettaMeseIt,
  filtraOre,
  filtraVoci,
  lavoriAZero,
  margine,
  marginePct,
  tempoUsato,
  kpiDi,
  costiMediServizi,
  oreDiLavoro,
  costiEsterni,
  conPagamento,
  PAGAMENTO_ORA_LABELS,
  riepiloga,
  vociDiRicavo,
  type Filtri,
  type RigaRiepilogo,
  type StatoPagamento,
  type VoceRicavo,
  type Vista,
} from "@/lib/redditivita";

const euro = (n: number) =>
  n.toLocaleString("it-IT", { style: "currency", currency: "EUR", maximumFractionDigits: 0 });
const euroPreciso = (n: number) =>
  n.toLocaleString("it-IT", { style: "currency", currency: "EUR", maximumFractionDigits: 2 });
const ore = (min: number) => {
  const h = Math.floor(min / 60);
  const m = Math.round(min % 60);
  return m ? `${h} h ${String(m).padStart(2, "0")}` : `${h} h`;
};
const oggiIso = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
const meseOggi = () => oggiIso().slice(0, 7);
const meseMeno = (m: string, n: number) => {
  const [a, mm] = m.split("-").map(Number);
  const d = new Date(a, mm - 1 - n, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
};
const giornoIt = (iso?: string) =>
  iso ? new Date(iso).toLocaleDateString("it-IT", { day: "2-digit", month: "2-digit", year: "numeric" }) : "";

const STILE_STATO: Record<StatoPagamento, string> = {
  pagato: "bg-emerald-100 text-emerald-800",
  parziale: "bg-amber-100 text-amber-800",
  da_pagare: "bg-red-100 text-red-700",
  zero: "bg-slate-100 text-slate-500",
};

type Scheda = "report" | "incassi" | "medi" | "costi";

export default function PaginaRedditivita() {
  const { role } = useRole();
  const [scheda, setScheda] = useState<Scheda>("report");

  if (role !== "admin")
    return (
      <div className="space-y-3">
        <h1 className="text-2xl font-semibold text-slate-900">Redditività e incassi</h1>
        <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">
          Questa pagina è riservata alla Proprietà.
        </p>
      </div>
    );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3 print:hidden">
        <h1 className="flex items-center gap-2 text-2xl font-semibold text-slate-900">
          <Euro className="h-6 w-6" /> Redditività e incassi
        </h1>
        <div className="flex gap-1 rounded-lg bg-slate-100 p-1">
          {(
            [
              ["report", "Report"],
              ["incassi", "Incassi"],
              ["medi", "Costi medi"],
              ["costi", "Costo orario"],
            ] as [Scheda, string][]
          ).map(([id, nome]) => (
            <button
              key={id}
              type="button"
              onClick={() => setScheda(id)}
              className={cn(
                "rounded-md px-3 py-1 text-sm font-medium",
                scheda === id ? "bg-white text-slate-900 shadow-sm" : "text-slate-500 hover:text-slate-800",
              )}
            >
              {nome}
            </button>
          ))}
        </div>
        <Link href="/report" className="ml-auto inline-flex items-center gap-1 text-sm text-slate-500 hover:text-slate-800">
          <ArrowLeft className="h-4 w-4" /> Report
        </Link>
      </div>

      {scheda === "report" && <SchedaReport />}
      {scheda === "incassi" && <SchedaIncassi />}
      {scheda === "medi" && <SchedaCostiMedi />}
      {scheda === "costi" && <SchedaCosti />}
    </div>
  );
}

// ── I DATI, UNA VOLTA SOLA ──────────────────────────────────────────────
function useEconomia() {
  const team = useTeam();
  const aziende = useContatti();
  const lavori = useLavori();
  const preventivi = useArchivioPreventivi();
  const tempi = useTempiStep();
  const eventi = useEventi();
  const compiti = useCompiti();
  const servizi = useServizi();
  const costiOrari = useCostiOrari();
  const incassi = useIncassi();
  const modalita = useModalitaPagamento();
  const tutteVoci = useMemo(
    () => vociDiRicavo({ preventivi, lavori, incassi, aziende, servizi, modalita }),
    [preventivi, lavori, incassi, aziende, servizi, modalita],
  );
  // ogni ora sa se il lavoro era già pagato (regola amministrativa non
  // bloccante «si lavora solo se è pagato», 18/10/2026)
  // con le ore viaggiano acquisti e costi extra delle commesse (fase 4)
  const costiExtra = useCosti();
  const tutteOre = useMemo(
    () => [
      ...conPagamento(oreDiLavoro({ lavori, tempi, eventi, compiti, aziende, costiOrari, team }), tutteVoci),
      ...costiEsterni({ preventivi, servizi, costi: costiExtra, aziende }),
    ],
    [lavori, tempi, eventi, compiti, aziende, costiOrari, team, tutteVoci, preventivi, servizi, costiExtra],
  );
  const accettati = useMemo(
    () => preventivi.filter((p) => statoPreventivo(p) === "accettato"),
    [preventivi],
  );
  const etichettaContratto = (id: string) => {
    const p = preventivi.find((x) => x.id === id);
    if (!p) return "Contratto";
    const voce = tutteVoci.find((v) => v.preventivoId === id);
    return `${voce?.cliente ?? p.cliente} · dal ${giornoIt(p.accettatoAt ?? p.data)}`;
  };
  return { team, lavori, tempi, tutteOre, tutteVoci, accettati, etichettaContratto, servizi };
}

// ── IL REPORT ────────────────────────────────────────────────────────────
type Preset = "mese" | "3mesi" | "anno" | "tutto" | "scelto";
const PRESET: [Preset, string][] = [
  ["mese", "Questo mese"],
  ["3mesi", "Ultimi 3 mesi"],
  ["anno", "Quest'anno"],
  ["tutto", "Tutto"],
];
const periodoDi = (p: Preset): Pick<Filtri, "dal" | "al"> => {
  const m = meseOggi();
  switch (p) {
    case "mese":
      return { dal: m, al: m };
    case "3mesi":
      return { dal: meseMeno(m, 2), al: m };
    case "anno":
      return { dal: `${m.slice(0, 4)}-01`, al: m };
    default:
      // «Tutto» = fino a oggi: i mesi futuri dei contratti non ancora maturati
      return { al: m };
  }
};

const VISTE_PRINCIPALI: Vista[] = ["cliente", "servizio", "persona", "mese"];
const nomeVista = (v: Vista) => VISTE.find((x) => x.id === v)?.nome ?? v;

function SchedaReport() {
  const { team, lavori, tempi, tutteOre, tutteVoci, accettati, etichettaContratto } = useEconomia();
  const [vista, setVista] = useState<Vista>("cliente");
  const [preset, setPreset] = useState<Preset>("anno");
  const [scelto, setScelto] = useState<Pick<Filtri, "dal" | "al">>({});
  const [altri, setAltri] = useState<Omit<Filtri, "dal" | "al">>({});
  const [apriFiltri, setApriFiltri] = useState(false);
  const setA = (patch: Partial<Filtri>) => setAltri((x) => ({ ...x, ...patch }));

  const f: Filtri = useMemo(
    () => ({ ...(preset === "scelto" ? scelto : periodoDi(preset)), ...altri }),
    [preset, scelto, altri],
  );
  const oreF = useMemo(() => filtraOre(tutteOre, f), [tutteOre, f]);
  const vociF = useMemo(() => filtraVoci(tutteVoci, f), [tutteVoci, f]);
  const righe = useMemo(
    () => riepiloga(vista, oreF, vociF, etichettaContratto),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [vista, oreF, vociF],
  );
  // con una persona scelta, il controllo guarda solo i suoi lavori
  const nomePersona = team.find((p) => p.id === f.personaId)?.nome;
  const zero = useMemo(
    () => lavoriAZero(lavori, tempi, f.dal, f.al).filter((z) => !nomePersona || z.persona === nomePersona),
    [lavori, tempi, f.dal, f.al, nomePersona],
  );
  const totZero = zero.reduce((n, z) => n + z.quanti, 0);

  // i numeri in cima: sempre sul totale filtrato, qualunque sia la vista
  const kpi = useMemo(() => kpiDi(vociF, oreF), [vociF, oreF]);
  const marg = margine(kpi);
  const pct = marginePct(kpi);

  const clienti = useMemo(() => {
    const m = new Map<string, string>();
    for (const v of tutteVoci) if (v.aziendaId) m.set(v.aziendaId, v.cliente);
    for (const o of tutteOre) if (o.aziendaId) m.set(o.aziendaId, o.cliente);
    return [...m].sort((a, b) => a[1].localeCompare(b[1], "it"));
  }, [tutteVoci, tutteOre]);
  const servizi = useMemo(() => {
    const m = new Map<string, string>();
    for (const v of tutteVoci) m.set(v.servizioCodice, v.servizio);
    for (const o of tutteOre) if (o.servizioCodice && !m.has(o.servizioCodice)) m.set(o.servizioCodice, o.servizio);
    return [...m].sort((a, b) => a[1].localeCompare(b[1], "it"));
  }, [tutteVoci, tutteOre]);

  // IL DETTAGLIO: clic su una riga = si filtra su quella e si scende di un livello
  const scendi = (r: RigaRiepilogo) => {
    switch (vista) {
      case "cliente":
        if (!r.chiave.startsWith("fuori")) setA({ aziendaId: clienti.some(([id]) => id === r.chiave) ? r.chiave : undefined });
        setVista("voce");
        break;
      case "contratto":
        if (!r.chiave.startsWith("fuori")) setA({ preventivoId: r.chiave });
        setVista("voce");
        break;
      case "servizio":
        setA({ servizioCodice: r.chiave });
        setVista("cliente");
        break;
      case "persona":
        setA({ personaId: team.some((p) => p.id === r.chiave) ? r.chiave : undefined });
        setVista("persona_servizio");
        break;
      case "mese":
        setPreset("scelto");
        setScelto({ dal: r.chiave, al: r.chiave });
        setVista("cliente");
        break;
    }
  };
  const siScende = ["cliente", "contratto", "servizio", "persona", "mese"].includes(vista);

  // i filtri attivi, come etichette da togliere con la X
  const attivi: { nome: string; via: () => void }[] = [];
  if (altri.aziendaId) attivi.push({ nome: clienti.find(([id]) => id === altri.aziendaId)?.[1] ?? "Cliente", via: () => setA({ aziendaId: undefined, preventivoId: undefined }) });
  if (altri.preventivoId) attivi.push({ nome: etichettaContratto(altri.preventivoId), via: () => setA({ preventivoId: undefined }) });
  if (altri.servizioCodice) attivi.push({ nome: servizi.find(([c]) => c === altri.servizioCodice)?.[1] ?? "Servizio", via: () => setA({ servizioCodice: undefined }) });
  if (altri.personaId) attivi.push({ nome: team.find((p) => p.id === altri.personaId)?.nome ?? "Persona", via: () => setA({ personaId: undefined }) });
  if (altri.stato) attivi.push({ nome: altri.stato === "non_pagato" ? "Non ancora saldato" : STATO_PAGAMENTO_LABELS[altri.stato], via: () => setA({ stato: undefined }) });

  const conRicavi = vista !== "persona";
  const riferimento = vista === "persona_servizio";

  const esporta = async () => {
    const XLSX = await import("xlsx");
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet(
        righe.map((r) => ({
          [nomeVista(vista)]: r.etichetta,
          Dettaglio: r.sotto ?? "",
          Ore: Math.round((r.minuti / 60) * 100) / 100,
          "Ore su lavori non pagati": Math.round(((r.minutiNonPagati ?? 0) / 60) * 100) / 100,
          "Ore lavorate prima del pagamento": Math.round(((r.minutiPrima ?? 0) / 60) * 100) / 100,
          "Costo ore (€)": r.costo,
          ...(conRicavi && !riferimento
            ? {
                "Venduto (€)": r.venduto,
                "Incassato (€)": r.incassato,
                "Da incassare (€)": r.daIncassare,
                "Margine (€)": margine(r),
                "Margine %": marginePct(r) ?? "",
                "Tempo massimo usato %": tempoUsato(r) ?? "",
              }
            : {}),
          ...(riferimento ? { "Venduto del servizio, intero (€)": r.vendutoServizio ?? 0 } : {}),
        })),
      ),
      "Riepilogo",
    );
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet(
        oreF.map((o) => ({
          Giorno: o.giorno.slice(0, 10),
          Persona: o.persona,
          Cliente: o.cliente,
          Servizio: o.servizio,
          Lavoro: o.lavoro,
          Tipo: o.tipo,
          Ore: Math.round((o.minuti / 60) * 100) / 100,
          "Costo orario (€)": o.costoOrario,
          "Costo (€)": o.costo,
          Pagamento: PAGAMENTO_ORA_LABELS[o.pagamento ?? "nessuno"],
        })),
      ),
      "Ore",
    );
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet(
        vociF.map((v) => ({
          Cliente: v.cliente,
          Servizio: v.servizio,
          Voce: v.etichetta,
          Mese: v.mese ? etichettaMeseIt(v.mese) : "da maturare",
          "Dovuto (€)": v.dovuto,
          "Pagato (€)": v.pagato,
          Stato: STATO_PAGAMENTO_LABELS[v.stato],
          "Pagato il": v.pagatoIl ?? "",
          Nota: v.nota ?? "",
        })),
      ),
      "Incassi",
    );
    const periodo = [f.dal, f.al].filter(Boolean).join(" - ") || "tutto";
    XLSX.writeFile(wb, `Redditività ${nomeVista(vista)} ${periodo}.xlsx`);
  };

  return (
    <div className="space-y-3">
      {/* periodo e cliente: le scelte di tutti i giorni */}
      <div className="flex flex-wrap items-center gap-2 print:hidden">
        <div className="flex gap-1 rounded-lg bg-slate-100 p-1">
          {PRESET.map(([id, nome]) => (
            <button
              key={id}
              type="button"
              onClick={() => setPreset(id)}
              className={cn(
                "rounded-md px-2.5 py-1 text-xs font-medium",
                preset === id ? "bg-white text-slate-900 shadow-sm" : "text-slate-500 hover:text-slate-800",
              )}
            >
              {nome}
            </button>
          ))}
          <button
            type="button"
            onClick={() => {
              setPreset("scelto");
              setScelto((s) => (s.dal || s.al ? s : periodoDi(preset)));
            }}
            className={cn(
              "rounded-md px-2.5 py-1 text-xs font-medium",
              preset === "scelto" ? "bg-white text-slate-900 shadow-sm" : "text-slate-500 hover:text-slate-800",
            )}
          >
            Scegli…
          </button>
        </div>
        {preset === "scelto" && (
          <span className="flex items-center gap-1 text-xs text-slate-500">
            dal
            <input type="month" value={scelto.dal ?? ""} onChange={(e) => setScelto((s) => ({ ...s, dal: e.target.value || undefined }))} className="rounded border border-slate-200 px-1.5 py-1 text-xs" />
            al
            <input type="month" value={scelto.al ?? ""} onChange={(e) => setScelto((s) => ({ ...s, al: e.target.value || undefined }))} className="rounded border border-slate-200 px-1.5 py-1 text-xs" />
          </span>
        )}
        <select
          value={altri.aziendaId ?? ""}
          onChange={(e) => setA({ aziendaId: e.target.value || undefined, preventivoId: undefined })}
          className="rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs"
        >
          <option value="">Tutti i clienti</option>
          {clienti.map(([id, nome]) => (
            <option key={id} value={id}>{nome}</option>
          ))}
        </select>
        <button
          type="button"
          onClick={() => setApriFiltri(!apriFiltri)}
          className={cn("inline-flex items-center gap-1 rounded-lg border px-2 py-1.5 text-xs font-medium", apriFiltri ? "border-slate-900 bg-slate-900 text-white" : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50")}
        >
          <SlidersHorizontal className="h-3.5 w-3.5" /> Altri filtri
        </button>
        <div className="ml-auto flex gap-1">
          <button type="button" onClick={esporta} title="Esporta in Excel" className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50">
            <FileDown className="h-3.5 w-3.5" /> Excel
          </button>
          <button type="button" onClick={() => window.print()} title="Stampa o salva in PDF" className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 hover:bg-slate-50">
            <Printer className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {apriFiltri && (
        <div className="grid gap-2 rounded-xl border border-slate-200 bg-white p-3 sm:grid-cols-2 lg:grid-cols-4 print:hidden">
          <Campo nome="Contratto">
            <select value={altri.preventivoId ?? ""} onChange={(e) => setA({ preventivoId: e.target.value || undefined })} className="input py-1.5 text-sm">
              <option value="">Tutti</option>
              {accettati.filter((p) => !altri.aziendaId || p.contattoId === altri.aziendaId).map((p) => (
                <option key={p.id} value={p.id}>{etichettaContratto(p.id)}</option>
              ))}
            </select>
          </Campo>
          <Campo nome="Servizio">
            <select value={altri.servizioCodice ?? ""} onChange={(e) => setA({ servizioCodice: e.target.value || undefined })} className="input py-1.5 text-sm">
              <option value="">Tutti</option>
              {servizi.map(([c, nome]) => (
                <option key={c} value={c}>{nome}</option>
              ))}
            </select>
          </Campo>
          <Campo nome="Persona">
            <select value={altri.personaId ?? ""} onChange={(e) => setA({ personaId: e.target.value || undefined })} className="input py-1.5 text-sm">
              <option value="">Tutte</option>
              {team.map((p) => (
                <option key={p.id} value={p.id}>{p.nome}</option>
              ))}
            </select>
          </Campo>
          <Campo nome="Pagamento">
            <select value={altri.stato ?? ""} onChange={(e) => setA({ stato: (e.target.value || undefined) as Filtri["stato"] })} className="input py-1.5 text-sm">
              <option value="">Tutti</option>
              <option value="non_pagato">Non ancora saldato</option>
              <option value="da_pagare">Da pagare</option>
              <option value="parziale">Pagato in parte</option>
              <option value="pagato">Pagato</option>
            </select>
          </Campo>
        </div>
      )}

      {/* LA RISPOSTA: quattro numeri */}
      <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
        <Numero titolo="Venduto" valore={euro(kpi.venduto)} sotto="voci maturate nel periodo" />
        <Numero titolo="Incassato" valore={euro(kpi.incassato)} colore="text-emerald-700" sotto={kpi.venduto > 0 ? `${Math.round((kpi.incassato / kpi.venduto) * 100)}% del venduto` : undefined} />
        <Numero titolo="Da incassare" valore={euro(kpi.daIncassare)} colore={kpi.daIncassare > 0 ? "text-red-700" : undefined} />
        <Numero titolo="Margine" valore={euro(marg)} colore={marg < 0 ? "text-red-700" : undefined} sotto={`costi ${euro(kpi.costo)}${kpi.costoEsterno ? ` (di cui acquisti ed extra ${euro(kpi.costoEsterno)})` : ""} · ${ore(kpi.minuti)}${pct != null ? ` · ${pct}%` : ""}${tempoUsato(kpi) != null ? ` · tempo massimo usato ${tempoUsato(kpi)}%` : ""}`} />
      </div>

      {(kpi.minutiNonPagati > 0 || kpi.minutiPrima > 0) && (
        <p className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-red-800">
          {kpi.minutiNonPagati > 0 && (
            <span className="inline-flex items-center gap-1">
              <TriangleAlert className="h-3.5 w-3.5 shrink-0" />
              <b>{ore(kpi.minutiNonPagati)}</b> ({euro(kpi.costoNonPagato)}) su lavori non ancora pagati
            </span>
          )}
          {kpi.minutiPrima > 0 && (
            <span>⚠️ <b>{ore(kpi.minutiPrima)}</b> lavorate prima che il cliente pagasse</span>
          )}
        </p>
      )}
      {totZero > 0 && (
        <p className="flex items-center gap-1.5 text-xs text-amber-800">
          <TriangleAlert className="h-3.5 w-3.5 shrink-0" />
          {totZero} {totZero === 1 ? "lavoro chiuso" : "lavori chiusi"} a 0 minuti nel periodo ({zero.map((z) => `${z.persona} ${z.quanti}`).join(", ")}): il costo reale è più alto.
        </p>
      )}

      {/* raggruppa per + filtri attivi */}
      <div className="flex flex-wrap items-center gap-1.5 print:hidden">
        <span className="text-xs text-slate-400">Raggruppa per</span>
        {VISTE_PRINCIPALI.map((v) => (
          <button
            key={v}
            type="button"
            onClick={() => setVista(v)}
            className={cn(
              "rounded-full border px-2.5 py-0.5 text-xs font-medium",
              vista === v ? "border-slate-900 bg-slate-900 text-white" : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50",
            )}
          >
            {nomeVista(v).replace("Per ", "")}
          </button>
        ))}
        <select
          value={VISTE_PRINCIPALI.includes(vista) ? "" : vista}
          onChange={(e) => e.target.value && setVista(e.target.value as Vista)}
          className={cn("w-auto rounded-full border px-2 py-0.5 text-xs", VISTE_PRINCIPALI.includes(vista) ? "border-slate-200 text-slate-500" : "border-slate-900 bg-slate-900 text-white")}
        >
          <option value="">altro…</option>
          {VISTE.filter((v) => !VISTE_PRINCIPALI.includes(v.id)).map((v) => (
            <option key={v.id} value={v.id}>{v.nome.replace("Per ", "")}</option>
          ))}
        </select>
        {attivi.map((a) => (
          <span key={a.nome} className="inline-flex items-center gap-1 rounded-full bg-blue-50 px-2 py-0.5 text-xs font-medium text-blue-800">
            {a.nome}
            <button type="button" onClick={a.via} aria-label="Togli il filtro" className="rounded-full hover:bg-blue-100">
              <X className="h-3 w-3" />
            </button>
          </span>
        ))}
      </div>

      <p className="hidden text-sm font-semibold print:block">
        Redditività — {nomeVista(vista)} {f.dal || f.al ? `· ${f.dal ?? "…"} → ${f.al ?? "…"}` : ""}
      </p>

      {/* la tabella */}
      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-left text-[11px] uppercase tracking-wide text-slate-500">
            <tr>
              <th className="px-3 py-2">{nomeVista(vista).replace("Per ", "")}</th>
              <th className="px-3 py-2 text-right">Ore</th>
              <th className="px-3 py-2 text-right" title="Ore spese su lavori il cui pagamento non è ancora arrivato (canone del mese o acconto)">Su non pagati</th>
              <th className="px-3 py-2 text-right">Costo</th>
              {conRicavi && !riferimento && (
                <>
                  <th className="px-3 py-2 text-right">Venduto</th>
                  <th className="px-3 py-2 text-right">Incassato</th>
                  <th className="px-3 py-2 text-right">Da incassare</th>
                  <th className="px-3 py-2 text-right">Margine</th>
                  <th
                    className="px-3 py-2 text-right"
                    title="Il tempo massimo che possiamo fare è (venduto −40%) ÷ costo orario: qui quanto se n'è usato. Oltre 100% si è lavorato più del previsto."
                  >
                    Tempo usato
                  </th>
                </>
              )}
              {riferimento && <th className="px-3 py-2 text-right" title="Il venduto del servizio intero, non diviso tra le persone">Il servizio vale</th>}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {righe.length === 0 && (
              <tr>
                <td colSpan={9} className="px-3 py-6 text-center text-slate-400">Niente in questo periodo.</td>
              </tr>
            )}
            {righe.map((r) => (
              <RigaTabella
                key={r.chiave}
                r={r}
                conRicavi={conRicavi && !riferimento}
                riferimento={riferimento}
                onClick={siScende ? () => scendi(r) : undefined}
              />
            ))}
          </tbody>
        </table>
      </div>
      <details className="text-xs text-slate-400 print:hidden">
        <summary className="cursor-pointer">Come si calcola</summary>
        <p className="mt-1">
          Ore: step dei progetti (timer o tempo alla spunta), appuntamenti e compiti fatti con il cliente. Costo: ore × costo orario della persona (scheda «Costo orario», {COSTO_ORARIO_BASE} €/h se non scritto). Venduto: le voci dei preventivi accettati che cadono nel periodo, al netto degli sconti e IVA esclusa — canoni mese per mese, una tantum in acconto (mese dell&apos;accettazione) e saldo (mese in cui il lavoro è finito). Nel costo ci sono anche gli acquisti dal catalogo (prezzo d&apos;acquisto) e i costi extra scritti nelle commesse.
        </p>
      </details>
    </div>
  );
}

function Numero({ titolo, valore, sotto, colore }: { titolo: string; valore: string; sotto?: string; colore?: string }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white px-3 py-2.5">
      <p className="text-[11px] font-medium uppercase tracking-wide text-slate-400">{titolo}</p>
      <p className={cn("text-2xl font-semibold tabular-nums text-slate-900", colore)}>{valore}</p>
      {sotto && <p className="truncate text-[11px] text-slate-400">{sotto}</p>}
    </div>
  );
}

function RigaTabella({
  r,
  conRicavi,
  riferimento,
  onClick,
}: {
  r: RigaRiepilogo;
  conRicavi: boolean;
  riferimento: boolean;
  onClick?: () => void;
}) {
  const m = margine(r);
  const pct = marginePct(r);
  return (
    <tr onClick={onClick} className={cn(onClick && "cursor-pointer hover:bg-blue-50/50")}>
      <td className="px-3 py-1.5">
        <span className="flex items-center gap-1 font-medium text-slate-800">
          {r.etichetta}
          {(r.minutiPrima ?? 0) > 0 && (
            <span title={`${ore(r.minutiPrima ?? 0)} lavorate prima del pagamento`} className="text-xs">⚠️</span>
          )}
          {onClick && <ChevronRight className="h-3.5 w-3.5 text-slate-300 print:hidden" />}
        </span>
        {r.sotto && <span className="block text-xs text-slate-400">{r.sotto}</span>}
      </td>
      <td className="px-3 py-1.5 text-right tabular-nums text-slate-600">{ore(r.minuti)}</td>
      <td className={cn("px-3 py-1.5 text-right tabular-nums", (r.minutiNonPagati ?? 0) > 0 ? "font-medium text-red-700" : "text-slate-300")}>
        {(r.minutiNonPagati ?? 0) > 0 ? ore(r.minutiNonPagati ?? 0) : "—"}
      </td>
      <td className="px-3 py-1.5 text-right tabular-nums text-slate-600">
        {euro(r.costo)}
        {(r.costoEsterno ?? 0) > 0 && (
          <span className="block text-[11px] text-slate-400" title="Acquisti dal catalogo e costi extra della commessa">
            di cui esterni {euro(r.costoEsterno ?? 0)}
          </span>
        )}
      </td>
      {conRicavi && (
        <>
          <td className="px-3 py-1.5 text-right tabular-nums">{euro(r.venduto)}</td>
          <td className="px-3 py-1.5 text-right tabular-nums text-emerald-700">{euro(r.incassato)}</td>
          <td className={cn("px-3 py-1.5 text-right tabular-nums", r.daIncassare > 0 ? "text-red-700" : "text-slate-400")}>{euro(r.daIncassare)}</td>
          <td className={cn("px-3 py-1.5 text-right font-medium tabular-nums", m < 0 ? "text-red-700" : "text-slate-800")}>
            {euro(m)}
            {pct != null && <span className="ml-1 text-[11px] font-normal text-slate-400">{pct}%</span>}
          </td>
          <td
            className={cn(
              "px-3 py-1.5 text-right tabular-nums",
              (tempoUsato(r) ?? 0) > 100 ? "font-medium text-red-700" : "text-slate-500",
            )}
          >
            {tempoUsato(r) == null ? "—" : `${tempoUsato(r)}%`}
            {(tempoUsato(r) ?? 0) > 100 && " ⚠️"}
          </td>
        </>
      )}
      {riferimento && <td className="px-3 py-1.5 text-right tabular-nums">{euro(r.vendutoServizio ?? 0)}</td>}
    </tr>
  );
}

function Campo({ nome, children }: { nome: string; children: React.ReactNode }) {
  return (
    <label className="block min-w-0">
      <span className="mb-0.5 block text-[11px] font-medium text-slate-500">{nome}</span>
      {children}
    </label>
  );
}

// ── GLI INCASSI ──────────────────────────────────────────────────────────
function SchedaIncassi() {
  const { tutteVoci, accettati, etichettaContratto } = useEconomia();
  const [aziendaId, setAziendaId] = useState("");
  const [anchePagati, setAnchePagati] = useState(false);
  const [futuri, setFuturi] = useState(false);
  const m = meseOggi();

  const clienti = useMemo(() => {
    const mm = new Map<string, string>();
    for (const v of tutteVoci) if (v.aziendaId) mm.set(v.aziendaId, v.cliente);
    return [...mm].sort((a, b) => a[1].localeCompare(b[1], "it"));
  }, [tutteVoci]);

  const contratti = useMemo(() => {
    const per = new Map<string, VoceRicavo[]>();
    for (const v of tutteVoci) per.set(v.preventivoId, [...(per.get(v.preventivoId) ?? []), v]);
    return accettati
      .filter((p) => !aziendaId || p.contattoId === aziendaId)
      .map((p) => {
        const voci = per.get(p.id) ?? [];
        const maturate = voci.filter((v) => v.mese && v.mese <= m);
        const daIncassare = maturate.reduce((s, v) => s + Math.max(0, v.dovuto - v.pagato), 0);
        return { p, voci, maturate, daIncassare };
      })
      .filter((c) => c.voci.length > 0 && (anchePagati || c.daIncassare > 0))
      .sort((a, b) => b.daIncassare - a.daIncassare);
  }, [tutteVoci, accettati, aziendaId, anchePagati, m]);
  const totale = contratti.reduce((s, c) => s + c.daIncassare, 0);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-3">
        <div className="rounded-xl border border-slate-200 bg-white px-3 py-2">
          <p className="text-[11px] font-medium uppercase tracking-wide text-slate-400">Da incassare a oggi</p>
          <p className={cn("text-2xl font-semibold tabular-nums", totale > 0 ? "text-red-700" : "text-slate-900")}>{euro(totale)}</p>
        </div>
        <select value={aziendaId} onChange={(e) => setAziendaId(e.target.value)} className="rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs">
          <option value="">Tutti i clienti</option>
          {clienti.map(([id, nome]) => (
            <option key={id} value={id}>{nome}</option>
          ))}
        </select>
        <label className="flex items-center gap-1.5 text-xs text-slate-600">
          <input type="checkbox" checked={anchePagati} onChange={(e) => setAnchePagati(e.target.checked)} className="h-3.5 w-3.5" />
          anche i contratti già saldati
        </label>
        <label className="flex items-center gap-1.5 text-xs text-slate-600">
          <input type="checkbox" checked={futuri} onChange={(e) => setFuturi(e.target.checked)} className="h-3.5 w-3.5" />
          anche i mesi futuri
        </label>
      </div>
      {contratti.length === 0 && (
        <p className="rounded-xl border border-dashed border-slate-300 bg-white px-4 py-6 text-center text-sm text-slate-500">
          {anchePagati ? "Nessun contratto." : "Tutto incassato. 👍"}
        </p>
      )}
      <div className="space-y-2">
        {contratti.map((c) => (
          <Contratto
            key={c.p.id}
            titolo={etichettaContratto(c.p.id)}
            voci={futuri ? c.voci : c.voci.filter((v) => !v.mese || v.mese <= m)}
            tutte={c.voci}
            maturate={c.maturate}
            daIncassare={c.daIncassare}
          />
        ))}
      </div>
    </div>
  );
}

function Contratto({
  titolo,
  voci,
  tutte,
  maturate,
  daIncassare,
}: {
  titolo: string;
  voci: VoceRicavo[];
  tutte: VoceRicavo[];
  maturate: VoceRicavo[];
  daIncassare: number;
}) {
  const [aperto, setAperto] = useState(false);
  const [chiedi, setChiedi] = useState<null | "oggi" | "tutto">(null);
  const aperte = (insieme: VoceRicavo[]) => insieme.filter((v) => v.stato === "da_pagare" || v.stato === "parziale");
  const scelte = chiedi === "oggi" ? aperte(maturate) : chiedi === "tutto" ? aperte(tutte) : [];
  const perRiga = new Map<string, VoceRicavo[]>();
  for (const v of [...voci].sort((a, b) => a.ordineRiga - b.ordineRiga || a.periodo.localeCompare(b.periodo)))
    perRiga.set(v.rigaId, [...(perRiga.get(v.rigaId) ?? []), v]);

  return (
    <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
      <div className="flex flex-wrap items-center gap-2 px-3 py-2">
        <button type="button" onClick={() => setAperto(!aperto)} className="flex min-w-0 flex-1 items-center gap-2 text-left">
          {aperto ? <ChevronDown className="h-4 w-4 shrink-0 text-slate-500" /> : <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" />}
          <span className="truncate text-sm font-semibold text-slate-800">{titolo}</span>
        </button>
        <span className={cn("text-sm font-semibold tabular-nums", daIncassare > 0 ? "text-red-700" : "text-emerald-700")}>
          {daIncassare > 0 ? euro(daIncassare) : "saldato"}
        </span>
        {daIncassare > 0 && (
          <button
            type="button"
            onClick={() => setChiedi("oggi")}
            className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-emerald-700"
          >
            <Check className="h-3.5 w-3.5" /> Pagato fino a oggi
          </button>
        )}
      </div>
      {chiedi && (
        <div className="flex flex-wrap items-center gap-2 border-t border-emerald-100 bg-emerald-50 px-3 py-2 text-xs text-emerald-900">
          {scelte.length === 0 ? (
            <span>Già tutto pagato.</span>
          ) : (
            <span>
              Segno pagate <b>{scelte.length} {scelte.length === 1 ? "voce" : "voci"}</b> (mancano {euroPreciso(scelte.reduce((s, v) => s + Math.max(0, v.dovuto - v.pagato), 0))}){chiedi === "tutto" ? ", anche i mesi futuri" : ""}, con la data di oggi?
            </span>
          )}
          {scelte.length > 0 && (
            <button
              type="button"
              onClick={() => {
                segnaPagate(scelte.map((v) => ({ id: v.id, preventivoId: v.preventivoId, rigaId: v.rigaId, periodo: v.periodo, dovuto: v.dovuto })), oggiIso());
                setChiedi(null);
              }}
              className="rounded-lg bg-emerald-700 px-2.5 py-1 font-medium text-white hover:bg-emerald-800"
            >
              Sì
            </button>
          )}
          <button type="button" onClick={() => setChiedi(null)} className="rounded-lg border border-emerald-300 px-2.5 py-1 font-medium">
            Annulla
          </button>
          {chiedi === "oggi" && (
            <button type="button" onClick={() => setChiedi("tutto")} className="ml-auto underline">
              tutto il contratto, anche i mesi futuri
            </button>
          )}
        </div>
      )}
      {aperto && (
        <div className="space-y-2 border-t border-slate-100 px-3 py-2">
          {perRiga.size === 0 && <p className="text-xs text-slate-400">Niente di maturato finora.</p>}
          {[...perRiga.values()].map((vv) => (
            <div key={vv[0].rigaId}>
              <p className="text-xs font-semibold text-slate-600">
                {vv[0].servizio}
                <span className="ml-1 font-normal text-slate-400">
                  {vv[0].ricorrenza === "una_tantum" ? "una tantum" : vv[0].ricorrenza}
                </span>
              </p>
              <div>
                {vv.map((v) => (
                  <RigaIncasso key={v.id} v={v} />
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function RigaIncasso({ v }: { v: VoceRicavo }) {
  const [modifica, setModifica] = useState(false);
  const voce = { id: v.id, preventivoId: v.preventivoId, rigaId: v.rigaId, periodo: v.periodo };
  const pagato = v.stato === "pagato";
  const numero = (s: string) => {
    const n = Number(s.replace(",", "."));
    return s.trim() === "" || !Number.isFinite(n) ? undefined : Math.max(0, Math.round(n * 100) / 100);
  };
  return (
    <div className="border-b border-slate-50 py-1 last:border-0">
      <div className="flex items-center gap-2 text-sm">
        <button
          type="button"
          onClick={() =>
            aggiornaIncasso(
              voce,
              pagato
                ? { importoPagato: undefined, pagatoIl: undefined }
                : { importoPagato: v.dovuto, pagatoIl: v.pagatoIl ?? oggiIso() },
            )
          }
          title={pagato ? "Togli la spunta" : "Pagato per intero"}
          className={cn(
            "grid h-5 w-5 shrink-0 place-items-center rounded border",
            pagato ? "border-emerald-600 bg-emerald-600 text-white" : "border-slate-300 bg-white hover:border-emerald-500",
          )}
        >
          {pagato && <Check className="h-3.5 w-3.5" />}
        </button>
        <span className={cn("w-36 shrink-0", pagato ? "text-slate-400" : "text-slate-700")}>
          {v.etichetta.replace(" (lavoro non ancora finito)", "")}
          {!v.mese && <span className="ml-1 text-[10px] text-slate-400">(a fine lavoro)</span>}
        </span>
        <span className="w-20 shrink-0 text-right tabular-nums text-slate-600">{euroPreciso(v.dovuto)}</span>
        {v.stato !== "da_pagare" && (
          <span className={cn("rounded-full px-2 py-0.5 text-[10px] font-semibold", STILE_STATO[v.stato])}>
            {v.stato === "parziale" ? `mancano ${euroPreciso(v.dovuto - v.pagato)}` : STATO_PAGAMENTO_LABELS[v.stato]}
          </span>
        )}
        {v.pagatoIl && <span className="text-[11px] text-slate-400">{giornoIt(v.pagatoIl)}</span>}
        {v.nota && !modifica && <span className="truncate text-[11px] italic text-slate-400">{v.nota}</span>}
        <button
          type="button"
          onClick={() => setModifica(!modifica)}
          title="Importo pagato, data, nota"
          className="ml-auto rounded p-1 text-slate-300 hover:bg-slate-100 hover:text-slate-600"
        >
          <Pencil className="h-3.5 w-3.5" />
        </button>
      </div>
      {modifica && (
        <div className="ml-7 mt-1 flex flex-wrap items-center gap-2 rounded-lg bg-slate-50 px-2 py-1.5 text-xs text-slate-500">
          <label className="flex items-center gap-1">
            pagato €
            <input
              key={`p-${v.pagato}`}
              defaultValue={v.pagato || ""}
              placeholder="0"
              autoFocus
              onBlur={(e) => {
                const n = numero(e.target.value);
                if ((n ?? 0) === v.pagato) return;
                aggiornaIncasso(voce, { importoPagato: n, pagatoIl: n ? (v.pagatoIl ?? oggiIso()) : undefined });
              }}
              className="w-20 rounded border border-slate-200 bg-white px-1.5 py-0.5 text-right tabular-nums"
            />
          </label>
          <label className="flex items-center gap-1">
            il
            <input
              type="date"
              value={v.pagatoIl ?? ""}
              onChange={(e) => aggiornaIncasso(voce, { pagatoIl: e.target.value || undefined })}
              className="rounded border border-slate-200 bg-white px-1 py-0.5"
            />
          </label>
          <label className="flex items-center gap-1">
            dovuto €
            <input
              key={`d-${v.dovuto}`}
              defaultValue={v.dovuto}
              onBlur={(e) => {
                const n = numero(e.target.value);
                if (n === v.dovuto) return;
                aggiornaIncasso(voce, { importoDovuto: n === undefined || n === v.dovutoCalcolato ? undefined : n });
              }}
              className="w-20 rounded border border-slate-200 bg-white px-1.5 py-0.5 text-right tabular-nums"
            />
          </label>
          <input
            key={`n-${v.nota ?? ""}`}
            defaultValue={v.nota ?? ""}
            placeholder="nota"
            onBlur={(e) => {
              const t = e.target.value.trim();
              if (t === (v.nota ?? "")) return;
              aggiornaIncasso(voce, { nota: t || undefined });
            }}
            className="min-w-[8rem] flex-1 rounded border border-slate-200 bg-white px-1.5 py-0.5"
          />
          <button type="button" onClick={() => setModifica(false)} className="rounded p-0.5 hover:bg-slate-200" aria-label="Chiudi">
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}

// ── IL COSTO ORARIO ──────────────────────────────────────────────────────
// ── I COSTI MEDI DEI SERVIZI A TEMPO (25/10/2026) ───────────────────────
function SchedaCostiMedi() {
  const { tutteOre, lavori, servizi } = useEconomia();
  const preventivi = useArchivioPreventivi();
  const righe = useMemo(
    () => costiMediServizi({ preventivi, lavori, ore: tutteOre, servizi }),
    [preventivi, lavori, tutteOre, servizi],
  );
  const conDati = righe.filter((r) => r.lavori > 0);
  const esclusi = righe.reduce((n, r) => n + r.esclusi, 0);
  return (
    <div className="space-y-3">
      <p className="text-sm text-slate-600">
        Quanto ci costa davvero, in media, un lavoro di ogni servizio a tempo (quelli senza prezzo
        d&apos;acquisto): ore × costo orario + costi extra della voce, sui lavori chiusi con del tempo
        segnato. Il <b>prezzo consigliato</b> è quello che tiene il margine di casa: costo medio ÷ 0,6.
        Più lavori si chiudono con le ore segnate, più la media diventa affidabile.
      </p>
      {esclusi > 0 && (
        <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">
          {esclusi === 1 ? "1 lavoro chiuso senza tempo segnato è rimasto fuori" : `${esclusi} lavori chiusi senza tempo segnato sono rimasti fuori`} dalla media: col tempo a zero il costo verrebbe più basso del vero.
        </p>
      )}
      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-left text-[11px] uppercase tracking-wide text-slate-500">
            <tr>
              <th className="px-3 py-2">Servizio</th>
              <th className="px-3 py-2 text-right">Lavori</th>
              <th className="px-3 py-2 text-right">Ore medie</th>
              <th className="px-3 py-2 text-right">Costo medio</th>
              <th className="px-3 py-2 text-right">Venduto in media</th>
              <th className="px-3 py-2 text-right">Margine medio</th>
              <th className="px-3 py-2 text-right">Prezzo consigliato</th>
              <th className="px-3 py-2 text-right">Listino</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {conDati.length === 0 && (
              <tr>
                <td colSpan={8} className="px-3 py-6 text-center text-slate-400">
                  Ancora nessun lavoro chiuso con le ore segnate.
                </td>
              </tr>
            )}
            {conDati.map((r) => (
              <tr key={r.codice}>
                <td className="px-3 py-1.5">
                  <span className="font-medium text-slate-800">{r.servizio}</span>
                  <span className="block text-[11px] text-slate-400">
                    {r.codice}
                    {r.lavori < 3 ? " · pochi dati: media ancora da prendere con le pinze" : ""}
                  </span>
                </td>
                <td className="px-3 py-1.5 text-right tabular-nums">{r.lavori}</td>
                <td className="px-3 py-1.5 text-right tabular-nums">{ore(r.minutiMedi)}</td>
                <td className="px-3 py-1.5 text-right tabular-nums">{euroPreciso(r.costoMedio)}</td>
                <td className="px-3 py-1.5 text-right tabular-nums">{r.prezzoMedio != null ? euroPreciso(r.prezzoMedio) : "—"}</td>
                <td className={cn("px-3 py-1.5 text-right tabular-nums", (r.marginePct ?? 100) < 40 ? "font-medium text-red-700" : "text-slate-700")}>
                  {r.marginePct != null ? `${r.marginePct}%` : "—"}
                </td>
                <td className="px-3 py-1.5 text-right font-medium tabular-nums">{euro(r.prezzoConsigliato)}</td>
                <td className={cn("px-3 py-1.5 text-right tabular-nums", r.listino != null && r.listino < r.prezzoConsigliato ? "text-red-700" : "text-slate-500")}>
                  {r.listino != null ? euro(r.listino) : "—"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-[11px] text-slate-400">
        In rosso: margine medio sotto il 40% e listino sotto il prezzo consigliato. Un «lavoro» è un pezzo
        delle voci una tantum o un giro dei canoni.
      </p>
    </div>
  );
}

function SchedaCosti() {
  const team = useTeam();
  const costi = useCostiOrari();
  return (
    <div className="max-w-md space-y-2">
      <p className="text-sm text-slate-500">
        Costo di un&apos;ora di ciascuno. Vuoto = {COSTO_ORARIO_BASE} €/h. Il report si ricalcola subito.
      </p>
      <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white">
        {team.map((p) => {
          const scritto = costi.find((c) => c.id === p.id);
          return (
            <div key={p.id} className="flex items-center gap-3 px-3 py-2">
              <span className="flex-1 text-sm font-medium text-slate-800">{p.nome}</span>
              <input
                key={`${p.id}-${scritto?.costoOrario ?? ""}`}
                defaultValue={scritto ? String(scritto.costoOrario) : ""}
                placeholder={String(COSTO_ORARIO_BASE)}
                onBlur={(e) => {
                  const n = Number(e.target.value.replace(",", "."));
                  if (e.target.value.trim() === "" || !Number.isFinite(n)) return;
                  if (n === costoOrarioDi(costi, p.id) && scritto) return;
                  impostaCostoOrario(p, n);
                }}
                className="w-20 rounded border border-slate-200 px-2 py-1 text-right text-sm tabular-nums"
              />
              <span className="text-sm text-slate-500">€/h</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
