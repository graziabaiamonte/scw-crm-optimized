"use client";

// 📊 REDDITIVITÀ E INCASSI (17/10/2026, richiesta dell'utente): quanto ci
// costa un lavoro (tempi dei ragazzi × costo orario) contro quanto lo
// vendiamo, filtrabile ed esportabile, con la spunta dei pagamenti.
// Solo la Proprietà. I calcoli stanno in src/lib/redditivita.ts.
import { useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Check,
  ChevronDown,
  ChevronRight,
  Euro,
  FileDown,
  Printer,
  TriangleAlert,
} from "lucide-react";
import { cn } from "@/lib/utils";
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
  oreDiLavoro,
  riepiloga,
  vociDiRicavo,
  type Filtri,
  type RigaRiepilogo,
  type StatoPagamento,
  type VoceRicavo,
  type Vista,
} from "@/lib/redditivita";

const euro = (n: number) =>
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
const giornoIt = (iso?: string) =>
  iso ? new Date(iso).toLocaleDateString("it-IT", { day: "2-digit", month: "2-digit", year: "numeric" }) : "";

const STILE_STATO: Record<StatoPagamento, string> = {
  pagato: "bg-emerald-100 text-emerald-800",
  parziale: "bg-amber-100 text-amber-800",
  da_pagare: "bg-red-100 text-red-700",
  zero: "bg-slate-100 text-slate-500",
};

type Scheda = "report" | "incassi" | "costi";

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
      <div className="flex flex-wrap items-center justify-between gap-2 print:hidden">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-semibold text-slate-900">
            <Euro className="h-6 w-6" /> Redditività e incassi
          </h1>
          <p className="text-sm text-slate-500">
            Quanto ci costano i lavori (tempi × costo orario) contro quanto li vendiamo, e cosa è già stato pagato. Solo la Proprietà.
          </p>
        </div>
        <Link
          href="/report"
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50"
        >
          <ArrowLeft className="h-4 w-4" /> Torna ai report
        </Link>
      </div>

      <div className="flex gap-1 border-b border-slate-200 print:hidden">
        {(
          [
            ["report", "Report"],
            ["incassi", "Incassi"],
            ["costi", "Costo orario"],
          ] as [Scheda, string][]
        ).map(([id, nome]) => (
          <button
            key={id}
            type="button"
            onClick={() => setScheda(id)}
            className={cn(
              "-mb-px border-b-2 px-3 py-2 text-sm font-medium",
              scheda === id
                ? "border-slate-900 text-slate-900"
                : "border-transparent text-slate-500 hover:text-slate-800",
            )}
          >
            {nome}
          </button>
        ))}
      </div>

      {scheda === "report" && <SchedaReport />}
      {scheda === "incassi" && <SchedaIncassi />}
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
  const tutteOre = useMemo(
    () => oreDiLavoro({ lavori, tempi, eventi, compiti, aziende, costiOrari, team }),
    [lavori, tempi, eventi, compiti, aziende, costiOrari, team],
  );
  const tutteVoci = useMemo(
    () => vociDiRicavo({ preventivi, lavori, incassi, aziende, servizi }),
    [preventivi, lavori, incassi, aziende, servizi],
  );
  const accettati = useMemo(
    () => preventivi.filter((p) => statoPreventivo(p) === "accettato"),
    [preventivi],
  );
  const etichettaContratto = (id: string) => {
    const p = preventivi.find((x) => x.id === id);
    if (!p) return "Contratto";
    const voce = tutteVoci.find((v) => v.preventivoId === id);
    return `${voce?.cliente ?? p.cliente} · accettato il ${giornoIt(p.accettatoAt ?? p.data)}`;
  };
  return { team, lavori, tempi, aziende, tutteOre, tutteVoci, accettati, etichettaContratto };
}

// ── IL REPORT ────────────────────────────────────────────────────────────
function SchedaReport() {
  const { team, lavori, tempi, tutteOre, tutteVoci, accettati, etichettaContratto } = useEconomia();
  const [vista, setVista] = useState<Vista>("cliente");
  // di base fino a questo mese: senza, venduto e «da incassare» conterebbero
  // anche i mesi futuri dei contratti
  const [f, setF] = useState<Filtri>(() => ({ al: oggiIso().slice(0, 7) }));
  const set = (patch: Partial<Filtri>) => setF((x) => ({ ...x, ...patch }));

  const oreF = useMemo(() => filtraOre(tutteOre, f), [tutteOre, f]);
  const vociF = useMemo(() => filtraVoci(tutteVoci, f), [tutteVoci, f]);
  const righe = useMemo(
    () => riepiloga(vista, oreF, vociF, etichettaContratto),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [vista, oreF, vociF],
  );
  const zero = useMemo(() => lavoriAZero(lavori, tempi, f.dal, f.al), [lavori, tempi, f.dal, f.al]);

  // le scelte delle tendine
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
  const contratti = accettati.filter((p) => !f.aziendaId || p.contattoId === f.aziendaId);

  const conRicavi = vista !== "persona";
  const riferimento = vista === "persona_servizio";
  const tot = righe.reduce(
    (t, r) => ({
      minuti: t.minuti + r.minuti,
      costo: t.costo + r.costo,
      venduto: t.venduto + r.venduto,
      incassato: t.incassato + r.incassato,
      daIncassare: t.daIncassare + r.daIncassare,
    }),
    { minuti: 0, costo: 0, venduto: 0, incassato: 0, daIncassare: 0 },
  );
  const totZero = zero.reduce((n, z) => n + z.quanti, 0);

  const esporta = async () => {
    const XLSX = await import("xlsx");
    const wb = XLSX.utils.book_new();
    const nomeVista = VISTE.find((v) => v.id === vista)?.nome ?? vista;
    const riepilogo = righe.map((r) => ({
      [nomeVista]: r.etichetta,
      Dettaglio: r.sotto ?? "",
      Ore: Math.round((r.minuti / 60) * 100) / 100,
      "Costo ore (€)": r.costo,
      ...(conRicavi && !riferimento
        ? {
            "Venduto (€)": r.venduto,
            "Incassato (€)": r.incassato,
            "Da incassare (€)": r.daIncassare,
            "Margine (€)": margine(r),
            "Margine %": marginePct(r) ?? "",
          }
        : {}),
      ...(riferimento ? { "Venduto del servizio, intero (€)": r.vendutoServizio ?? 0 } : {}),
    }));
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(riepilogo), "Riepilogo");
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
        })),
      ),
      "Ore (dettaglio)",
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
      "Voci e incassi",
    );
    const periodo = [f.dal, f.al].filter(Boolean).join("_") || "tutto";
    XLSX.writeFile(wb, `Redditività - ${nomeVista} - ${periodo}.xlsx`);
  };

  return (
    <div className="space-y-3">
      {/* i filtri */}
      <div className="grid gap-2 rounded-xl border border-slate-200 bg-white p-3 sm:grid-cols-3 lg:grid-cols-7 print:hidden">
        <Campo nome="Dal mese">
          <input type="month" value={f.dal ?? ""} onChange={(e) => set({ dal: e.target.value || undefined })} className="input py-1.5 text-sm" />
        </Campo>
        <Campo nome="Al mese">
          <input type="month" value={f.al ?? ""} onChange={(e) => set({ al: e.target.value || undefined })} className="input py-1.5 text-sm" />
        </Campo>
        <Campo nome="Cliente">
          <select value={f.aziendaId ?? ""} onChange={(e) => set({ aziendaId: e.target.value || undefined, preventivoId: undefined })} className="input py-1.5 text-sm">
            <option value="">Tutti</option>
            {clienti.map(([id, nome]) => (
              <option key={id} value={id}>{nome}</option>
            ))}
          </select>
        </Campo>
        <Campo nome="Contratto">
          <select value={f.preventivoId ?? ""} onChange={(e) => set({ preventivoId: e.target.value || undefined })} className="input py-1.5 text-sm">
            <option value="">Tutti</option>
            {contratti.map((p) => (
              <option key={p.id} value={p.id}>{etichettaContratto(p.id)}</option>
            ))}
          </select>
        </Campo>
        <Campo nome="Persona">
          <select value={f.personaId ?? ""} onChange={(e) => set({ personaId: e.target.value || undefined })} className="input py-1.5 text-sm">
            <option value="">Tutte</option>
            {team.map((p) => (
              <option key={p.id} value={p.id}>{p.nome}</option>
            ))}
          </select>
        </Campo>
        <Campo nome="Servizio">
          <select value={f.servizioCodice ?? ""} onChange={(e) => set({ servizioCodice: e.target.value || undefined })} className="input py-1.5 text-sm">
            <option value="">Tutti</option>
            {servizi.map(([c, nome]) => (
              <option key={c} value={c}>{nome}</option>
            ))}
          </select>
        </Campo>
        <Campo nome="Pagamento">
          <select value={f.stato ?? ""} onChange={(e) => set({ stato: (e.target.value || undefined) as Filtri["stato"] })} className="input py-1.5 text-sm">
            <option value="">Tutti</option>
            <option value="pagato">Pagato</option>
            <option value="parziale">Pagato in parte</option>
            <option value="da_pagare">Da pagare</option>
            <option value="non_pagato">Non ancora saldato</option>
          </select>
        </Campo>
      </div>

      {/* la vista */}
      <div className="flex flex-wrap items-center gap-1.5 print:hidden">
        {VISTE.map((v) => (
          <button
            key={v.id}
            type="button"
            onClick={() => setVista(v.id)}
            title={v.spiega}
            className={cn(
              "rounded-full border px-3 py-1 text-xs font-medium",
              vista === v.id ? "border-slate-900 bg-slate-900 text-white" : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50",
            )}
          >
            {v.nome}
          </button>
        ))}
        <div className="ml-auto flex gap-1.5">
          <button type="button" onClick={esporta} className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50">
            <FileDown className="h-3.5 w-3.5" /> Esporta Excel
          </button>
          <button type="button" onClick={() => window.print()} className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50">
            <Printer className="h-3.5 w-3.5" /> Stampa / PDF
          </button>
        </div>
      </div>

      {/* il controllo dei tempi */}
      {totZero > 0 && (
        <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
          <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" />
          <span>
            <b>{totZero} {totZero === 1 ? "lavoro" : "lavori"}</b> {f.dal || f.al ? "nel periodo " : ""}{totZero === 1 ? "è stato chiuso" : "sono stati chiusi"} a <b>0 minuti</b> ({zero.map((z) => `${z.persona} ${z.quanti}`).join(", ")}): il loro tempo non entra nel costo, che quindi è più basso del reale. Da qui in avanti conviene chiudere ogni lavoro col suo tempo (timer o a mano).
          </span>
        </div>
      )}

      <p className="hidden text-sm font-semibold print:block">
        Redditività — {VISTE.find((v) => v.id === vista)?.nome} {f.dal || f.al ? `· ${f.dal ?? "…"} → ${f.al ?? "…"}` : ""}
      </p>

      {/* la tabella */}
      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
            <tr>
              <th className="px-3 py-2">{VISTE.find((v) => v.id === vista)?.nome.replace("Per ", "")}</th>
              <th className="px-3 py-2 text-right">Ore</th>
              <th className="px-3 py-2 text-right">Costo ore</th>
              {conRicavi && !riferimento && (
                <>
                  <th className="px-3 py-2 text-right">Venduto</th>
                  <th className="px-3 py-2 text-right">Incassato</th>
                  <th className="px-3 py-2 text-right">Da incassare</th>
                  <th className="px-3 py-2 text-right">Margine</th>
                </>
              )}
              {riferimento && <th className="px-3 py-2 text-right" title="Il venduto del servizio intero, non diviso tra le persone">Venduto del servizio (intero)</th>}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {righe.length === 0 && (
              <tr>
                <td colSpan={8} className="px-3 py-6 text-center text-slate-400">Niente con questi filtri.</td>
              </tr>
            )}
            {righe.map((r) => (
              <RigaTabella key={r.chiave} r={r} conRicavi={conRicavi && !riferimento} riferimento={riferimento} />
            ))}
          </tbody>
          {righe.length > 0 && (
            <tfoot className="border-t-2 border-slate-200 bg-slate-50 font-semibold">
              <RigaTabella
                r={{ chiave: "tot", etichetta: "Totale", ...tot, vendutoServizio: undefined }}
                conRicavi={conRicavi && !riferimento}
                riferimento={false}
              />
            </tfoot>
          )}
        </table>
      </div>
      <p className="text-xs text-slate-400">
        Ore: step dei progetti (timer o tempo alla spunta), appuntamenti e compiti fatti con il cliente. Costo: ore × costo orario della persona (scheda «Costo orario», {COSTO_ORARIO_BASE} €/h se non scritto). Venduto: le voci dei preventivi accettati che cadono nel periodo, al netto degli sconti e IVA esclusa — canoni mese per mese, una tantum in acconto (mese dell&apos;accettazione) e saldo (mese in cui il lavoro è finito). Licenze e costi esterni non sono ancora compresi.
      </p>
    </div>
  );
}

function RigaTabella({ r, conRicavi, riferimento }: { r: RigaRiepilogo; conRicavi: boolean; riferimento: boolean }) {
  const m = margine(r);
  const pct = marginePct(r);
  return (
    <tr>
      <td className="px-3 py-1.5">
        <span className="font-medium text-slate-800">{r.etichetta}</span>
        {r.sotto && <span className="block text-xs text-slate-400">{r.sotto}</span>}
      </td>
      <td className="px-3 py-1.5 text-right tabular-nums">{ore(r.minuti)}</td>
      <td className="px-3 py-1.5 text-right tabular-nums">{euro(r.costo)}</td>
      {conRicavi && (
        <>
          <td className="px-3 py-1.5 text-right tabular-nums">{euro(r.venduto)}</td>
          <td className="px-3 py-1.5 text-right tabular-nums text-emerald-700">{euro(r.incassato)}</td>
          <td className={cn("px-3 py-1.5 text-right tabular-nums", r.daIncassare > 0 && "text-red-700")}>{euro(r.daIncassare)}</td>
          <td className={cn("px-3 py-1.5 text-right tabular-nums", m < 0 ? "text-red-700" : "text-slate-800")}>
            {euro(m)}
            {pct != null && <span className="ml-1 text-xs text-slate-400">({pct}%)</span>}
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
  const [soloAperti, setSoloAperti] = useState(false);

  const clienti = useMemo(() => {
    const m = new Map<string, string>();
    for (const v of tutteVoci) if (v.aziendaId) m.set(v.aziendaId, v.cliente);
    return [...m].sort((a, b) => a[1].localeCompare(b[1], "it"));
  }, [tutteVoci]);

  const perContratto = useMemo(() => {
    const m = new Map<string, VoceRicavo[]>();
    for (const v of tutteVoci) m.set(v.preventivoId, [...(m.get(v.preventivoId) ?? []), v]);
    return m;
  }, [tutteVoci]);

  const contratti = accettati
    .filter((p) => !aziendaId || p.contattoId === aziendaId)
    .map((p) => ({ p, voci: perContratto.get(p.id) ?? [] }))
    .filter((c) => c.voci.length > 0)
    .filter((c) => !soloAperti || c.voci.some((v) => v.stato === "da_pagare" || v.stato === "parziale"))
    .sort((a, b) => (a.voci[0]?.cliente ?? "").localeCompare(b.voci[0]?.cliente ?? "", "it"));

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-end gap-3 rounded-xl border border-slate-200 bg-white p-3">
        <Campo nome="Cliente">
          <select value={aziendaId} onChange={(e) => setAziendaId(e.target.value)} className="input py-1.5 text-sm">
            <option value="">Tutti</option>
            {clienti.map(([id, nome]) => (
              <option key={id} value={id}>{nome}</option>
            ))}
          </select>
        </Campo>
        <label className="flex items-center gap-2 pb-1.5 text-sm text-slate-600">
          <input type="checkbox" checked={soloAperti} onChange={(e) => setSoloAperti(e.target.checked)} className="h-4 w-4" />
          Solo contratti con qualcosa da incassare
        </label>
        <p className="ml-auto max-w-md pb-1 text-xs text-slate-400">
          Spunta una voce quando è pagata per intero, oppure scrivi quanto è arrivato davvero: se è meno del dovuto risulta «pagato in parte».
        </p>
      </div>
      {contratti.length === 0 && <p className="text-sm text-slate-400">Nessun contratto con questi filtri.</p>}
      {contratti.map(({ p, voci }) => (
        <Contratto key={p.id} titolo={etichettaContratto(p.id)} voci={voci} />
      ))}
    </div>
  );
}

function Contratto({ titolo, voci }: { titolo: string; voci: VoceRicavo[] }) {
  const [aperto, setAperto] = useState(false);
  const [chiedi, setChiedi] = useState<null | "oggi" | "tutto">(null);
  const meseOggi = oggiIso().slice(0, 7);
  const maturate = voci.filter((v) => v.mese && v.mese <= meseOggi);
  const totDovuto = maturate.reduce((s, v) => s + v.dovuto, 0);
  const totPagato = voci.reduce((s, v) => s + Math.min(v.pagato, v.dovuto), 0);
  const daIncassare = maturate.reduce((s, v) => s + Math.max(0, v.dovuto - v.pagato), 0);
  const daSegnare = (insieme: VoceRicavo[]) => insieme.filter((v) => v.stato === "da_pagare" || v.stato === "parziale");
  const scelte = chiedi === "oggi" ? daSegnare(maturate) : chiedi === "tutto" ? daSegnare(voci) : [];

  // per voce venduta, nell'ordine del preventivo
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
        <span className="text-xs text-slate-500">
          maturato {euro(totDovuto)} · incassato <b className="text-emerald-700">{euro(totPagato)}</b> · da incassare{" "}
          <b className={daIncassare > 0 ? "text-red-700" : "text-slate-600"}>{euro(daIncassare)}</b>
        </span>
        <button type="button" onClick={() => setChiedi("oggi")} className="rounded-lg border border-emerald-200 bg-emerald-50 px-2 py-1 text-xs font-medium text-emerald-800 hover:bg-emerald-100">
          Tutto pagato fino a oggi
        </button>
        <button type="button" onClick={() => setChiedi("tutto")} className="rounded-lg border border-slate-200 px-2 py-1 text-xs font-medium text-slate-600 hover:bg-slate-50">
          Tutto il contratto
        </button>
      </div>
      {chiedi && (
        <div className="flex flex-wrap items-center gap-2 border-t border-emerald-100 bg-emerald-50 px-3 py-2 text-xs text-emerald-900">
          {scelte.length === 0 ? (
            <span>Non c&apos;è niente da segnare: è già tutto pagato.</span>
          ) : (
            <span>
              Segno come pagate per intero <b>{scelte.length} {scelte.length === 1 ? "voce" : "voci"}</b> (mancano {euro(scelte.reduce((s, v) => s + Math.max(0, v.dovuto - v.pagato), 0))})
              {chiedi === "oggi" ? ", quelle fino a questo mese" : ", tutte quelle del contratto, anche i mesi futuri"}, con la data di oggi?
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
              Sì, segna pagato
            </button>
          )}
          <button type="button" onClick={() => setChiedi(null)} className="rounded-lg border border-emerald-300 px-2.5 py-1 font-medium">
            Annulla
          </button>
        </div>
      )}
      {aperto && (
        <div className="space-y-3 border-t border-slate-100 px-3 py-2">
          {[...perRiga.values()].map((vv) => (
            <div key={vv[0].rigaId}>
              <p className="text-xs font-semibold text-slate-700">
                {vv[0].servizio}
                <span className="ml-1 font-normal text-slate-400">
                  {vv[0].ricorrenza === "una_tantum" ? "una tantum" : vv[0].ricorrenza} · {euro(vv[0].dovutoCalcolato)}
                  {vv[0].ricorrenza === "una_tantum" ? " a metà" : " a periodo"}
                </span>
              </p>
              {vv[0].descrizione && <p className="line-clamp-1 text-[11px] text-slate-400">{vv[0].descrizione}</p>}
              <div className="mt-1 divide-y divide-slate-50">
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
  const voce = { id: v.id, preventivoId: v.preventivoId, rigaId: v.rigaId, periodo: v.periodo };
  const pagato = v.stato === "pagato";
  const numero = (s: string) => {
    const n = Number(s.replace(",", "."));
    return s.trim() === "" || !Number.isFinite(n) ? undefined : Math.max(0, Math.round(n * 100) / 100);
  };
  return (
    <div className="flex flex-wrap items-center gap-2 py-1 text-xs">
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
        title={pagato ? "Togli la spunta" : "Segna pagato per intero"}
        className={cn(
          "grid h-5 w-5 shrink-0 place-items-center rounded border",
          pagato ? "border-emerald-600 bg-emerald-600 text-white" : "border-slate-300 bg-white hover:border-emerald-500",
        )}
      >
        {pagato && <Check className="h-3.5 w-3.5" />}
      </button>
      <span className="w-40 shrink-0 font-medium text-slate-700">
        {v.etichetta}
        {!v.mese && <span className="block text-[10px] font-normal text-slate-400">matura alla fine del lavoro</span>}
      </span>
      <label className="flex items-center gap-1 text-slate-500">
        dovuto
        <input
          key={`d-${v.dovuto}`}
          defaultValue={v.dovuto}
          onBlur={(e) => {
            const n = numero(e.target.value);
            if (n === v.dovuto) return;
            aggiornaIncasso(voce, { importoDovuto: n === undefined || n === v.dovutoCalcolato ? undefined : n });
          }}
          className="w-24 rounded border border-slate-200 px-1.5 py-0.5 text-right tabular-nums"
        />
      </label>
      <label className="flex items-center gap-1 text-slate-500">
        pagato
        <input
          key={`p-${v.pagato}`}
          defaultValue={v.pagato || ""}
          placeholder="0"
          onBlur={(e) => {
            const n = numero(e.target.value);
            if ((n ?? 0) === v.pagato) return;
            aggiornaIncasso(voce, { importoPagato: n, pagatoIl: n ? (v.pagatoIl ?? oggiIso()) : undefined });
          }}
          className="w-24 rounded border border-slate-200 px-1.5 py-0.5 text-right tabular-nums"
        />
      </label>
      <input
        type="date"
        value={v.pagatoIl ?? ""}
        onChange={(e) => aggiornaIncasso(voce, { pagatoIl: e.target.value || undefined })}
        title="Pagato il"
        className="rounded border border-slate-200 px-1 py-0.5 text-slate-600"
      />
      <span className={cn("rounded-full px-2 py-0.5 text-[10px] font-semibold", STILE_STATO[v.stato])}>
        {STATO_PAGAMENTO_LABELS[v.stato]}
        {v.stato === "parziale" && ` · mancano ${euro(v.dovuto - v.pagato)}`}
      </span>
      <input
        key={`n-${v.nota ?? ""}`}
        defaultValue={v.nota ?? ""}
        placeholder="nota"
        onBlur={(e) => {
          const t = e.target.value.trim();
          if (t === (v.nota ?? "")) return;
          aggiornaIncasso(voce, { nota: t || undefined });
        }}
        className="min-w-[8rem] flex-1 rounded border border-slate-200 px-1.5 py-0.5"
      />
    </div>
  );
}

// ── IL COSTO ORARIO ──────────────────────────────────────────────────────
function SchedaCosti() {
  const team = useTeam();
  const costi = useCostiOrari();
  return (
    <div className="max-w-xl space-y-3">
      <p className="text-sm text-slate-500">
        Il costo di un&apos;ora di lavoro di ciascuno: entra nel costo dei lavori nel report. Se non lo scrivi vale {COSTO_ORARIO_BASE} €/h. Cambiandolo, il report si ricalcola subito, anche per i mesi passati.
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
                className="w-24 rounded border border-slate-200 px-2 py-1 text-right text-sm tabular-nums"
              />
              <span className="text-sm text-slate-500">€/h</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
