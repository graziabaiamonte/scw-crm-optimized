"use client";

// 💸 I COSTI DELLA COMMESSA (25/10/2026, fase 4 del checkup): dentro il
// preventivo accettato, solo per la Proprietà.
//  · gli ACQUISTI arrivano da soli dal «prezzo d'acquisto» del catalogo
//    (es. licenze PrivacyLab), negli stessi periodi del ricavo della voce
//  · i COSTI EXTRA si scrivono qui: fornitori, stampe, budget pubblicitario
// Entrano nel report Redditività (margine per contratto, cliente, mese…).
import { useState } from "react";
import Link from "next/link";
import { Receipt, Trash2 } from "lucide-react";
import type { PreventivoInviato } from "@/lib/archivio-preventivi-store";
import {
  TIPI_COSTO,
  TIPO_COSTO_LABELS,
  addCosto,
  removeCosto,
  useCosti,
  type TipoCosto,
} from "@/lib/costi-store";
import { useServizi } from "@/lib/servizi-store";
import { useContatti } from "@/lib/contatti-store";
import { costiEsterni, filtraOre, filtraVoci, kpiDi, margine } from "@/lib/redditivita";
import { useEconomiaCompleta } from "@/lib/use-economia";

const euro = (n: number) =>
  n.toLocaleString("it-IT", { style: "currency", currency: "EUR", maximumFractionDigits: 2 });
const oggi = () => new Date().toISOString().slice(0, 10);

export function CostiCommessa({ p }: { p: PreventivoInviato }) {
  const servizi = useServizi();
  const aziende = useContatti();
  const tutti = useCosti();
  const [aperto, setAperto] = useState(false);
  const [data, setData] = useState(oggi());
  const [importo, setImporto] = useState("");
  const [tipo, setTipo] = useState<TipoCosto>("fornitore");
  const [rigaId, setRigaId] = useState("");
  const [descrizione, setDescrizione] = useState("");
  const [errore, setErrore] = useState("");
  const [ogniMese, setOgniMese] = useState(false);
  // IL MARGINE IN TEMPO REALE (25/10/2026, richiesta dell'utente): fino al
  // mese di oggi, il venduto maturato meno ore lavorate, acquisti ed extra
  const { tutteVoci, tutteOre } = useEconomiaCompleta();
  const meseOggi = new Date().toISOString().slice(0, 7);
  const finoAOggi = { preventivoId: p.id, al: meseOggi };
  const kpi = kpiDi(filtraVoci(tutteVoci, finoAOggi), filtraOre(tutteOre, finoAOggi));
  const marg = margine(kpi);
  const pct = kpi.venduto > 0 ? Math.round((marg / kpi.venduto) * 100) : null;
  const costoOre = kpi.costo - (kpi.costoEsterno ?? 0);

  const extra = tutti.filter((c) => c.preventivoId === p.id).sort((a, b) => b.data.localeCompare(a.data));
  // gli acquisti della sola commessa, mese per mese
  const acquisti = costiEsterni({ preventivi: [p], servizi, costi: [], aziende });
  const totAcquisti = acquisti.reduce((n, o) => n + o.costo, 0);
  const totExtra = extra.reduce((n, c) => n + (Number(c.importo) || 0), 0);
  const perVoce = new Map<string, { nome: string; volte: number; totale: number }>();
  for (const a of acquisti) {
    const v = perVoce.get(a.rigaId ?? a.servizio) ?? { nome: a.servizio, volte: 0, totale: 0 };
    v.volte += 1;
    v.totale += a.costo;
    perVoce.set(a.rigaId ?? a.servizio, v);
  }

  const aggiungi = () => {
    const n = Number(importo.replace(",", "."));
    if (!p.contattoId) return setErrore("Il preventivo non è collegato a un'azienda: collegalo prima.");
    if (!Number.isFinite(n) || n <= 0) return setErrore("Scrivi un importo.");
    addCosto({
      aziendaId: p.contattoId,
      aziendaNome: p.cliente,
      data,
      importo: Math.round(n * 100) / 100,
      tipo,
      descrizione: descrizione.trim() || undefined,
      preventivoId: p.id,
      rigaId: rigaId || undefined,
      ...(ogniMese ? { ogniMese: true } : {}),
    });
    setOgniMese(false);
    setImporto("");
    setDescrizione("");
    setErrore("");
  };

  return (
    <div className="rounded-lg border border-slate-200 bg-white text-xs">
      <button
        type="button"
        onClick={() => setAperto((x) => !x)}
        className="flex w-full flex-wrap items-center gap-2 px-3 py-2 text-left font-medium text-slate-700 hover:bg-slate-50"
      >
        <Receipt className="h-4 w-4 text-slate-400" />
        Costi e margine della commessa
        <span className={marg < 0 ? "font-semibold text-red-700" : "text-slate-500"}>
          · margine a oggi {euro(marg)}
          {pct != null ? ` (${pct}%)` : ""}
        </span>
        <span className="ml-auto text-slate-400">{aperto ? "chiudi" : "apri"}</span>
      </button>
      {aperto && (
        <div className="space-y-3 border-t border-slate-100 px-3 py-2">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
            {[
              ["Venduto a oggi", euro(kpi.venduto), ""],
              ["Ore lavorate", euro(costoOre), `${Math.floor(kpi.minuti / 60)} h ${String(Math.round(kpi.minuti % 60)).padStart(2, "0")}`],
              ["Acquisti ed extra", euro(kpi.costoEsterno ?? 0), ""],
              ["Margine a oggi", euro(marg), pct != null ? `${pct}%` : ""],
              ["Incassato", euro(kpi.incassato), kpi.daIncassare > 0 ? `da incassare ${euro(kpi.daIncassare)}` : ""],
            ].map(([t, v, s]) => (
              <div key={t} className="rounded-lg bg-slate-50 px-2 py-1.5">
                <p className="text-[10px] uppercase tracking-wide text-slate-500">{t}</p>
                <p className={`text-sm font-semibold tabular-nums ${t === "Margine a oggi" && marg < 0 ? "text-red-700" : "text-slate-800"}`}>{v}</p>
                {s && <p className="text-[10px] text-slate-400">{s}</p>}
              </div>
            ))}
          </div>
          <div>
            <p className="font-medium text-slate-700">Acquisti (dal prezzo d&apos;acquisto del catalogo)</p>
            {perVoce.size === 0 ? (
              <p className="text-slate-400">Nessuna voce ha un prezzo d&apos;acquisto in catalogo.</p>
            ) : (
              <ul className="mt-0.5 space-y-0.5">
                {[...perVoce.values()].map((v) => (
                  <li key={v.nome}>
                    {v.nome} · {v.volte > 1 ? `${v.volte} volte · ` : ""}
                    <span className="font-medium">{euro(v.totale)}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div>
            <p className="font-medium text-slate-700">Costi extra</p>
            {extra.length === 0 ? (
              <p className="text-slate-400">Nessun costo extra.</p>
            ) : (
              <ul className="mt-0.5 space-y-0.5">
                {extra.map((c) => (
                  <li key={c.id} className="flex flex-wrap items-center gap-2">
                    <span className="tabular-nums text-slate-500">{new Date(c.data).toLocaleDateString("it-IT")}</span>
                    <span className="font-medium">{euro(Number(c.importo) || 0)}</span>
                    <span className="text-slate-500">
                      {TIPO_COSTO_LABELS[c.tipo]}
                      {c.ogniMese ? " · ogni mese" : ""}
                      {c.rigaId ? ` · ${p.righe.find((r) => r.id === c.rigaId)?.nome ?? ""}` : ""}
                      {c.descrizione ? ` · ${c.descrizione}` : ""}
                    </span>
                    {c.ordineId ? (
                      // il costo di un ordine al fornitore si cambia dall'ordine
                      <Link
                        href={`/ordini?apri=${c.ordineId}`}
                        className="text-blue-700 hover:underline"
                        title="Questo costo arriva da un ordine al fornitore: si cambia dall'ordine"
                      >
                        apri l&apos;ordine
                      </Link>
                    ) : (
                      <button
                        type="button"
                        onClick={() => removeCosto(c.id)}
                        className="text-slate-300 hover:text-red-600"
                        aria-label="Togli il costo"
                        title="Togli il costo"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            )}
            <div className="mt-2 flex flex-wrap items-end gap-1.5 rounded-lg bg-slate-50 p-2">
              <input type="date" value={data} onChange={(e) => setData(e.target.value)} className="rounded border border-slate-200 bg-white px-1.5 py-1" aria-label="Data" />
              <input value={importo} onChange={(e) => setImporto(e.target.value)} placeholder="€" className="w-20 rounded border border-slate-200 bg-white px-1.5 py-1 text-right" aria-label="Importo" />
              <select value={tipo} onChange={(e) => setTipo(e.target.value as TipoCosto)} className="rounded border border-slate-200 bg-white px-1.5 py-1" aria-label="Tipo">
                {TIPI_COSTO.map((t) => (
                  <option key={t} value={t}>{TIPO_COSTO_LABELS[t]}</option>
                ))}
              </select>
              <select value={rigaId} onChange={(e) => setRigaId(e.target.value)} className="max-w-48 rounded border border-slate-200 bg-white px-1.5 py-1" aria-label="Voce">
                <option value="">tutta la commessa</option>
                {p.righe.filter((r) => r.id).map((r) => (
                  <option key={r.id} value={r.id}>{r.nome}</option>
                ))}
              </select>
              <input value={descrizione} onChange={(e) => setDescrizione(e.target.value)} placeholder="Es. stampa brochure, fattura n. 12" className="min-w-40 flex-1 rounded border border-slate-200 bg-white px-1.5 py-1" aria-label="Descrizione" />
              <label className="inline-flex items-center gap-1 text-slate-600" title="Un abbonamento: si ripete ogni mese fino alla fine del contratto">
                <input type="checkbox" checked={ogniMese} onChange={(e) => setOgniMese(e.target.checked)} />
                ogni mese
              </label>
              <button type="button" onClick={aggiungi} className="rounded bg-slate-900 px-2.5 py-1 font-medium text-white hover:bg-slate-800">
                Aggiungi
              </button>
            </div>
            {errore && <p className="mt-1 font-medium text-red-600">{errore}</p>}
          </div>
          <p className="text-[11px] text-slate-400">
            Il margine si aggiorna da solo a ogni ora segnata e a ogni costo: venduto maturato fino a
            questo mese, meno ore × costo orario, acquisti e costi extra. Gli stessi numeri sono nel
            report Redditività (vista «Per contratto»); il «tempo usato» conta solo le ore.
          </p>
        </div>
      )}
    </div>
  );
}
