"use client";

// 📅 IL MESE PER CLIENTE (07/11/2026, richiesta dell'utente): «il mese di
// novembre guardo i mesi precedenti… cliente, quante ore abbiamo lavorato,
// se siamo in positivo o negativo (totali ore, totali €, dati importanti)».
// Deciso con l'utente:
//  · si apre sul MESE SCORSO, un clic per cambiare mese;
//  · il venduto si vede in DUE modi: prima «acconto e saldo» (come si
//    fattura), accanto, più chiaro, «per lavoro fatto» (le una tantum
//    divise sui mesi in cui si sono spuntati gli step);
//  · le ore delle partite IVA restano SEPARATE da quelle del team, con il
//    totale accanto.
// Clic su un cliente: chi ci ha lavorato, cosa abbiamo venduto, i costi.
import { Fragment, useMemo, useState } from "react";
import { ChevronRight, FileDown, TriangleAlert } from "lucide-react";
import { cn } from "@/lib/utils";
import { useEconomiaCompleta } from "@/lib/use-economia";
import {
  etichettaMeseIt,
  filtraOre,
  filtraVoci,
  kpiDi,
  lavoriAZero,
  riepiloga,
  vendutoPerLavoroFatto,
  STATO_PAGAMENTO_LABELS,
  type OraLavoro,
  type StatoPagamento,
  type VoceRicavo,
} from "@/lib/redditivita";

const euro = (n: number) =>
  n.toLocaleString("it-IT", { style: "currency", currency: "EUR", maximumFractionDigits: 0 });
const conSegno = (n: number) => `${n > 0.5 ? "+" : ""}${euro(n)}`;
const ore = (min: number) => {
  if (!min) return "—";
  const h = Math.floor(min / 60);
  const m = Math.round(min % 60);
  return m ? `${h} h ${String(m).padStart(2, "0")}` : `${h} h`;
};
const meseDiOggi = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
};
const meseMeno = (m: string, n: number) => {
  const [a, mm] = m.split("-").map(Number);
  const d = new Date(a, mm - 1 - n, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
};
const STILE_STATO: Record<StatoPagamento, string> = {
  pagato: "bg-emerald-100 text-emerald-800",
  parziale: "bg-amber-100 text-amber-800",
  da_pagare: "bg-red-100 text-red-700",
  zero: "bg-slate-100 text-slate-500",
};

type Riga = {
  chiave: string;
  cliente: string;
  minuti: number;
  minutiEsterni: number;
  costo: number;
  venduto: number;
  incassato: number;
  daIncassare: number;
  lavoroFatto: number;
};

export function IlMese() {
  const { tutteVoci, tutteOre, lavori, tempi } = useEconomiaCompleta();
  const oggi = meseDiOggi();
  const [mese, setMese] = useState(meseMeno(oggi, 1));
  const [aperto, setAperto] = useState<string | null>(null);

  const f = useMemo(() => ({ dal: mese, al: mese }), [mese]);
  const oreF = useMemo(() => filtraOre(tutteOre, f), [tutteOre, f]);
  const vociF = useMemo(() => filtraVoci(tutteVoci, f), [tutteVoci, f]);
  const lavoro = useMemo(
    () => vendutoPerLavoroFatto(tutteVoci, lavori).filter((q) => q.mese === mese),
    [tutteVoci, lavori, mese],
  );

  const righe: Riga[] = useMemo(() => {
    const base = riepiloga("cliente", oreF, vociF, () => "");
    const m = new Map<string, Riga>();
    for (const r of base)
      m.set(r.chiave, {
        chiave: r.chiave,
        cliente: r.etichetta,
        minuti: r.minuti,
        minutiEsterni: r.minutiEsterni ?? 0,
        costo: r.costo,
        venduto: r.venduto,
        incassato: r.incassato,
        daIncassare: r.daIncassare,
        lavoroFatto: 0,
      });
    for (const q of lavoro) {
      const k = q.aziendaId || q.cliente;
      const r =
        m.get(k) ??
        { chiave: k, cliente: q.cliente, minuti: 0, minutiEsterni: 0, costo: 0, venduto: 0, incassato: 0, daIncassare: 0, lavoroFatto: 0 };
      r.lavoroFatto += q.importo;
      m.set(k, r);
    }
    return [...m.values()].sort(
      (a, b) => b.venduto - b.costo - (a.venduto - a.costo) || a.cliente.localeCompare(b.cliente, "it"),
    );
  }, [oreF, vociF, lavoro]);

  const kpi = useMemo(() => kpiDi(vociF, oreF), [vociF, oreF]);
  const totLavoro = lavoro.reduce((s, q) => s + q.importo, 0);
  const marg = kpi.venduto - kpi.costo;
  const margLavoro = totLavoro - kpi.costo;
  const zero = useMemo(() => lavoriAZero(lavori, tempi, mese, mese), [lavori, tempi, mese]);
  const totZero = zero.reduce((n, z) => n + z.quanti, 0);
  const senzaPersona = oreF.filter((o) => !o.esterno && (!o.persona || o.persona === "—")).reduce((s, o) => s + o.minuti, 0);

  const positivi = righe.filter((r) => r.venduto - r.costo >= 0);
  const negativi = righe.filter((r) => r.venduto - r.costo < 0);
  const scelte = [meseMeno(oggi, 3), meseMeno(oggi, 2), meseMeno(oggi, 1), oggi];

  const esporta = async () => {
    const XLSX = await import("xlsx");
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet(
        righe.map((r) => ({
          Cliente: r.cliente,
          "Ore team": Math.round((r.minuti / 60) * 100) / 100,
          "Ore esterne": Math.round((r.minutiEsterni / 60) * 100) / 100,
          "Ore totali": Math.round(((r.minuti + r.minutiEsterni) / 60) * 100) / 100,
          "Costo (€)": r.costo,
          "Venduto acconto e saldo (€)": r.venduto,
          "Margine (€)": Math.round((r.venduto - r.costo) * 100) / 100,
          "Venduto per lavoro fatto (€)": Math.round(r.lavoroFatto * 100) / 100,
          "Margine per lavoro fatto (€)": Math.round((r.lavoroFatto - r.costo) * 100) / 100,
          "Incassato (€)": r.incassato,
          "Da incassare (€)": r.daIncassare,
        })),
      ),
      "Per cliente",
    );
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet(
        oreF.map((o) => ({
          Giorno: o.giorno.slice(0, 10),
          Cliente: o.cliente,
          Chi: o.persona,
          Lavoro: o.lavoro,
          Tipo: o.tipo,
          "Ore team": Math.round((o.minuti / 60) * 100) / 100,
          "Ore esterne": Math.round(((o.minutiEsterni ?? 0) / 60) * 100) / 100,
          "Costo (€)": o.costo,
        })),
      ),
      "Ore e costi",
    );
    XLSX.writeFile(wb, `Il mese per cliente - ${etichettaMeseIt(mese)}.xlsx`);
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        {scelte.map((m) => (
          <button
            key={m}
            type="button"
            onClick={() => setMese(m)}
            className={cn(
              "rounded-lg border px-2.5 py-1 text-xs font-medium capitalize",
              mese === m ? "border-slate-900 bg-slate-900 text-white" : "border-slate-200 bg-white text-slate-600 hover:border-slate-400",
            )}
          >
            {etichettaMeseIt(m)}
            {m === meseMeno(oggi, 1) && <span className="ml-1 font-normal opacity-70">(mese scorso)</span>}
            {m === oggi && <span className="ml-1 font-normal opacity-70">(in corso)</span>}
          </button>
        ))}
        <input
          type="month"
          value={mese}
          onChange={(e) => e.target.value && setMese(e.target.value)}
          className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs"
          aria-label="Un altro mese"
        />
        <button
          type="button"
          onClick={esporta}
          className="ml-auto inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-600 hover:border-slate-400"
        >
          <FileDown className="h-3.5 w-3.5" /> Excel
        </button>
      </div>

      {(totZero > 0 || senzaPersona > 0) && (
        <p className="flex items-start gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-900">
          <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" />
          <span>
            <b>Le ore sono più basse del vero.</b>
            {totZero > 0 && (
              <> In questo mese {totZero} lavori sono stati chiusi senza tempo ({zero.map((z) => `${z.persona} ${z.quanti}`).join(", ")}): per il CRM non sono costati niente.</>
            )}
            {senzaPersona > 0 && <> {ore(senzaPersona)} sono segnate senza una persona e valgono il costo orario di base.</>}
          </span>
        </p>
      )}

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
        <Numero titolo="Ore lavorate" valore={ore(kpi.minuti + kpi.minutiEsterni)} sotto={kpi.minutiEsterni ? `team ${ore(kpi.minuti)} · esterne ${ore(kpi.minutiEsterni)}` : `${righe.length} clienti`} />
        <Numero titolo="Costo" valore={euro(kpi.costo)} sotto={kpi.costoEsterno ? `ore ${euro(kpi.costo - kpi.costoEsterno)} · esterni ${euro(kpi.costoEsterno)}` : "ore × costo orario"} />
        <Numero titolo="Venduto" valore={euro(kpi.venduto)} sotto="acconto e saldo, IVA esclusa" />
        <Numero
          titolo="Margine"
          valore={conSegno(marg)}
          sotto={kpi.venduto > 0 ? `${Math.round((marg / kpi.venduto) * 100)}% del venduto` : undefined}
          colore={marg >= 0 ? "verde" : "rosso"}
        />
        <Numero titolo="Per lavoro fatto" valore={conSegno(margLavoro)} sotto={`venduto ${euro(totLavoro)}`} colore="tenue" />
        <Numero titolo="Da incassare" valore={euro(kpi.daIncassare)} sotto={`incassato ${euro(kpi.incassato)}`} colore={kpi.daIncassare > 0 ? "rosso" : undefined} />
      </div>

      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
        <table className="w-full min-w-[980px] border-collapse text-xs">
          <thead>
            <tr className="text-[10px] uppercase tracking-wide text-slate-400">
              <th rowSpan={2} className="border-b border-slate-200 px-2 py-1.5 text-left">Cliente</th>
              <th colSpan={3} className="border-b border-l border-slate-100 px-2 pt-1.5 text-center">Ore</th>
              <th rowSpan={2} className="border-b border-l border-slate-200 px-2 py-1.5 text-right">Costo</th>
              <th colSpan={3} className="border-b border-l border-slate-100 px-2 pt-1.5 text-center text-slate-600">Acconto e saldo</th>
              <th colSpan={2} className="border-b border-l border-slate-100 bg-slate-50 px-2 pt-1.5 text-center">Per lavoro fatto</th>
              <th rowSpan={2} className="border-b border-l border-slate-200 px-2 py-1.5 text-right">Incassato</th>
              <th rowSpan={2} className="border-b border-slate-200 px-2 py-1.5 text-right">Da incassare</th>
            </tr>
            <tr className="text-[10px] uppercase tracking-wide text-slate-400">
              <th className="border-b border-l border-slate-200 px-2 py-1 text-right">Team</th>
              <th className="border-b border-slate-200 px-2 py-1 text-right">Esterne</th>
              <th className="border-b border-slate-200 px-2 py-1 text-right">Totale</th>
              <th className="border-b border-l border-slate-200 px-2 py-1 text-right text-slate-600">Venduto</th>
              <th className="border-b border-slate-200 px-2 py-1 text-right text-slate-600">Margine</th>
              <th className="border-b border-slate-200 px-2 py-1 text-right">%</th>
              <th className="border-b border-l border-slate-200 bg-slate-50 px-2 py-1 text-right">Venduto</th>
              <th className="border-b border-slate-200 bg-slate-50 px-2 py-1 text-right">Margine</th>
            </tr>
          </thead>
          {righe.length === 0 && (
            <tbody>
              <tr>
                <td colSpan={12} className="px-3 py-6 text-center text-sm text-slate-400">
                  Niente in {etichettaMeseIt(mese)}.
                </td>
              </tr>
            </tbody>
          )}
          {[
            ["In positivo", positivi, "bg-slate-800"],
            ["In negativo", negativi, "bg-red-700"],
          ].map(([titolo, rr, colore]) =>
            (rr as Riga[]).length === 0 ? null : (
              <tbody key={titolo as string}>
                <tr>
                  <td colSpan={12} className={cn("px-2 py-1 text-[13px] font-bold text-white", colore as string)}>
                    {titolo as string}
                    <span className="ml-2 font-normal opacity-80">
                      {(rr as Riga[]).length} clienti · {ore((rr as Riga[]).reduce((s, r) => s + r.minuti + r.minutiEsterni, 0))} · margine{" "}
                      {conSegno((rr as Riga[]).reduce((s, r) => s + r.venduto - r.costo, 0))}
                    </span>
                  </td>
                </tr>
                {(rr as Riga[]).map((r) => (
                  <Fragment key={r.chiave}>
                    <RigaCliente r={r} aperto={aperto === r.chiave} onClick={() => setAperto(aperto === r.chiave ? null : r.chiave)} />
                    {aperto === r.chiave && (
                      <tr>
                        <td colSpan={12} className="border-b border-slate-200 bg-slate-50 px-3 py-2">
                          <Dettaglio
                            ore={oreF.filter((o) => (o.aziendaId || o.cliente) === r.chiave)}
                            voci={vociF.filter((v) => (v.aziendaId || v.cliente) === r.chiave)}
                            lavoro={lavoro.filter((q) => (q.aziendaId || q.cliente) === r.chiave)}
                          />
                        </td>
                      </tr>
                    )}
                  </Fragment>
                ))}
              </tbody>
            ),
          )}
          {righe.length > 0 && (
            <tfoot>
              <tr className="border-t-2 border-slate-800 font-bold">
                <td className="px-2 py-1.5">Totale {etichettaMeseIt(mese)}</td>
                <td className="px-2 py-1.5 text-right tabular-nums">{ore(kpi.minuti)}</td>
                <td className="px-2 py-1.5 text-right tabular-nums">{ore(kpi.minutiEsterni)}</td>
                <td className="px-2 py-1.5 text-right tabular-nums">{ore(kpi.minuti + kpi.minutiEsterni)}</td>
                <td className="px-2 py-1.5 text-right tabular-nums">{euro(kpi.costo)}</td>
                <td className="px-2 py-1.5 text-right tabular-nums">{euro(kpi.venduto)}</td>
                <td className={cn("px-2 py-1.5 text-right tabular-nums", marg >= 0 ? "text-emerald-700" : "text-red-700")}>{conSegno(marg)}</td>
                <td className="px-2 py-1.5 text-right tabular-nums">{kpi.venduto > 0 ? `${Math.round((marg / kpi.venduto) * 100)}%` : "—"}</td>
                <td className="bg-slate-50 px-2 py-1.5 text-right font-semibold tabular-nums text-slate-500">{euro(totLavoro)}</td>
                <td className="bg-slate-50 px-2 py-1.5 text-right font-semibold tabular-nums text-slate-500">{conSegno(margLavoro)}</td>
                <td className="px-2 py-1.5 text-right tabular-nums">{euro(kpi.incassato)}</td>
                <td className="px-2 py-1.5 text-right tabular-nums text-red-700">{euro(kpi.daIncassare)}</td>
              </tr>
            </tfoot>
          )}
        </table>
      </div>
      <p className="max-w-4xl text-[11px] leading-relaxed text-slate-500">
        <b>Come leggerlo.</b> Ore del team = step, appuntamenti e compiti fatti nel mese; ore esterne = quelle delle
        partite IVA scritte nei loro costi. Costo = ore × costo orario della persona, più acquisti e costi dei
        fornitori. <b>Acconto e saldo</b>: le voci che cadono nel mese come si fatturano (canoni del mese, acconto nel
        mese dell&apos;accettazione, saldo nel mese in cui il lavoro finisce). <b>Per lavoro fatto</b>: i canoni uguali,
        le una tantum divise sui mesi in cui sono stati spuntati i loro step (se nel mese si è fatto il 30% degli
        step, vale il 30% del prezzo) — dice se il lavoro del mese rende, indipendentemente da quando si fattura.
      </p>
    </div>
  );
}

function RigaCliente({ r, aperto, onClick }: { r: Riga; aperto: boolean; onClick: () => void }) {
  const m = r.venduto - r.costo;
  const ml = r.lavoroFatto - r.costo;
  return (
    <tr
      onClick={onClick}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onClick();
        }
      }}
      tabIndex={0}
      className="cursor-pointer border-b border-slate-100 hover:bg-indigo-50/50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-indigo-400"
    >
      <td className="px-2 py-1 font-semibold text-slate-800">
        <ChevronRight className={cn("mr-1 inline h-3.5 w-3.5 text-slate-400 transition-transform", aperto && "rotate-90")} />
        {r.cliente}
      </td>
      <td className="border-l border-slate-100 px-2 py-1 text-right tabular-nums">{ore(r.minuti)}</td>
      <td className="px-2 py-1 text-right tabular-nums text-slate-500">{ore(r.minutiEsterni)}</td>
      <td className="px-2 py-1 text-right font-medium tabular-nums">{ore(r.minuti + r.minutiEsterni)}</td>
      <td className="border-l border-slate-100 px-2 py-1 text-right tabular-nums">{euro(r.costo)}</td>
      <td className="border-l border-slate-100 px-2 py-1 text-right tabular-nums">{r.venduto ? euro(r.venduto) : <span className="text-slate-300">—</span>}</td>
      <td className={cn("px-2 py-1 text-right font-bold tabular-nums", m >= 0 ? "text-emerald-700" : "text-red-700")}>{conSegno(m)}</td>
      <td className="px-2 py-1 text-right tabular-nums text-slate-400">{r.venduto > 0 ? `${Math.round((m / r.venduto) * 100)}%` : "—"}</td>
      <td className="border-l border-slate-100 bg-slate-50/70 px-2 py-1 text-right tabular-nums text-slate-500">{r.lavoroFatto ? euro(r.lavoroFatto) : <span className="text-slate-300">—</span>}</td>
      <td className={cn("bg-slate-50/70 px-2 py-1 text-right tabular-nums", ml >= 0 ? "text-emerald-600/80" : "text-red-600/80")}>{conSegno(ml)}</td>
      <td className="border-l border-slate-100 px-2 py-1 text-right tabular-nums">{r.incassato ? euro(r.incassato) : <span className="text-slate-300">—</span>}</td>
      <td className={cn("px-2 py-1 text-right tabular-nums", r.daIncassare > 0 && "text-red-700")}>{r.daIncassare ? euro(r.daIncassare) : <span className="text-slate-300">—</span>}</td>
    </tr>
  );
}

function Dettaglio({ ore: oo, voci, lavoro }: { ore: OraLavoro[]; voci: VoceRicavo[]; lavoro: { servizio: string; importo: number }[] }) {
  const persone = new Map<string, { minuti: number; esterni: number; costo: number }>();
  for (const o of oo) {
    const k = !o.persona || o.persona === "—" ? "senza persona" : o.persona;
    const p = persone.get(k) ?? { minuti: 0, esterni: 0, costo: 0 };
    p.minuti += o.minuti;
    p.esterni += o.minutiEsterni ?? 0;
    p.costo += o.costo;
    persone.set(k, p);
  }
  const lav = new Map<string, number>();
  for (const q of lavoro) lav.set(q.servizio, (lav.get(q.servizio) ?? 0) + q.importo);
  return (
    <div className="grid gap-4 md:grid-cols-3">
      <div>
        <p className="mb-1 text-[10px] font-semibold uppercase tracking-wide text-slate-400">Chi ci ha lavorato</p>
        {persone.size === 0 ? (
          <p className="italic text-slate-400">Nessuna ora nel mese.</p>
        ) : (
          <table className="w-full">
            <tbody>
              {[...persone].sort((a, b) => b[1].minuti + b[1].esterni - (a[1].minuti + a[1].esterni)).map(([n, p]) => (
                <tr key={n} className="border-b border-dashed border-slate-200">
                  <td className="py-0.5">{n}</td>
                  <td className="py-0.5 text-right tabular-nums">{ore(p.minuti + p.esterni)}</td>
                  <td className="py-0.5 text-right tabular-nums text-slate-500">{euro(p.costo)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
      <div>
        <p className="mb-1 text-[10px] font-semibold uppercase tracking-wide text-slate-400">Acconto e saldo del mese</p>
        {voci.length === 0 ? (
          <p className="italic text-slate-400">Nessuna voce cade in questo mese.</p>
        ) : (
          <table className="w-full">
            <tbody>
              {voci.map((v) => (
                <tr key={v.id} className="border-b border-dashed border-slate-200">
                  <td className="py-0.5">
                    {v.servizio} <span className="text-slate-400">· {v.etichetta}</span>
                  </td>
                  <td className="py-0.5 text-right tabular-nums">{euro(v.dovuto)}</td>
                  <td className="py-0.5 pl-2 text-right">
                    <span className={cn("rounded-full px-1.5 text-[10px] font-semibold", STILE_STATO[v.stato])}>{STATO_PAGAMENTO_LABELS[v.stato]}</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
      <div>
        <p className="mb-1 text-[10px] font-semibold uppercase tracking-wide text-slate-400">Per lavoro fatto</p>
        {lav.size === 0 ? (
          <p className="italic text-slate-400">Nessun lavoro fatto nel mese.</p>
        ) : (
          <table className="w-full">
            <tbody>
              {[...lav].map(([s, n]) => (
                <tr key={s} className="border-b border-dashed border-slate-200">
                  <td className="py-0.5">{s}</td>
                  <td className="py-0.5 text-right tabular-nums">{euro(n)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}

function Numero({ titolo, valore, sotto, colore }: { titolo: string; valore: string; sotto?: string; colore?: "verde" | "rosso" | "tenue" }) {
  return (
    <div
      className={cn(
        "min-w-0 rounded-xl border px-3 py-2",
        colore === "verde" ? "border-emerald-300 bg-emerald-50" : colore === "tenue" ? "border-slate-200 bg-slate-50" : "border-slate-200 bg-white",
      )}
    >
      <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">{titolo}</p>
      <p
        className={cn(
          "truncate text-xl font-semibold tabular-nums",
          colore === "verde" ? "text-emerald-700" : colore === "rosso" ? "text-red-700" : colore === "tenue" ? "text-slate-500" : "text-slate-900",
        )}
      >
        {valore}
      </p>
      {sotto && <p className="truncate text-[11px] text-slate-500">{sotto}</p>}
    </div>
  );
}
