"use client";

// 💸 I COSTI DELLA COMMESSA (25/10/2026, fase 4 del checkup): dentro il
// preventivo accettato, solo per la Proprietà.
//  · gli ACQUISTI arrivano da soli dal «prezzo d'acquisto» del catalogo
//    (es. licenze PrivacyLab), negli stessi periodi del ricavo della voce
//  · i COSTI EXTRA si scrivono qui: fornitori, stampe, budget pubblicitario
// Entrano nel report Redditività (margine per contratto, cliente, mese…).
import { useState } from "react";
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
import { costiEsterni } from "@/lib/redditivita";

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
    });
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
        Costi della commessa
        <span className="text-slate-500">
          · acquisti {euro(totAcquisti)} · extra {euro(totExtra)}
        </span>
        <span className="ml-auto text-slate-400">{aperto ? "chiudi" : "apri"}</span>
      </button>
      {aperto && (
        <div className="space-y-3 border-t border-slate-100 px-3 py-2">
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
                      {c.rigaId ? ` · ${p.righe.find((r) => r.id === c.rigaId)?.nome ?? ""}` : ""}
                      {c.descrizione ? ` · ${c.descrizione}` : ""}
                    </span>
                    <button
                      type="button"
                      onClick={() => removeCosto(c.id)}
                      className="text-slate-300 hover:text-red-600"
                      aria-label="Togli il costo"
                      title="Togli il costo"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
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
              <button type="button" onClick={aggiungi} className="rounded bg-slate-900 px-2.5 py-1 font-medium text-white hover:bg-slate-800">
                Aggiungi
              </button>
            </div>
            {errore && <p className="mt-1 font-medium text-red-600">{errore}</p>}
          </div>
          <p className="text-[11px] text-slate-400">
            Acquisti e costi extra entrano nel margine del report Redditività (vista «Per contratto»),
            non nel «tempo usato», che conta solo le ore.
          </p>
        </div>
      )}
    </div>
  );
}
