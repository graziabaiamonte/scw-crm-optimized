"use client";

// 🎯 SUPER ADMIN › OBIETTIVI (18/10/2026): la libreria degli obiettivi dei
// clienti. La Proprietà cambia i prodotti legati a ogni obiettivo, crea
// obiettivi nuovi e li collega. È da qui che, nel preventivo, il CRM sa
// quali prodotti proporre per ogni obiettivo.
import { useState } from "react";
import { ChevronDown, ChevronRight, Link2, Plus, Target, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { useServizi } from "@/lib/servizi-store";
import { ScegliServizio } from "@/components/scegli-servizio";
import {
  ID_PARTENZA,
  aggiornaObiettivo,
  aggiungiObiettivo,
  collegaProdotto,
  useLibreriaObiettivi,
  type ObiettivoLibreria,
} from "@/lib/obiettivi-store";

export function PannelloObiettivi() {
  const libreria = useLibreriaObiettivi();
  const [nuovo, setNuovo] = useState("");
  const crea = () => {
    if (!nuovo.trim()) return;
    aggiungiObiettivo(nuovo);
    setNuovo("");
  };
  return (
    <div className="max-w-3xl space-y-3">
      <p className="text-sm text-slate-500">
        Gli obiettivi che si concordano col cliente e i prodotti che servono a raggiungerli: nel preventivo il CRM propone questi prodotti allo Stage giusto per il budget. Partita dal modulo «Doc SW01» e dal PDF del 16/10: qui la correggete con un clic.
      </p>
      <div className="flex gap-2">
        <input
          value={nuovo}
          onChange={(e) => setNuovo(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && crea()}
          placeholder="Nuovo obiettivo (es. Trovare personale)"
          className="input flex-1 py-1.5 text-sm"
        />
        <button
          type="button"
          onClick={crea}
          disabled={!nuovo.trim()}
          className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-3 py-1.5 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-40"
        >
          <Plus className="h-4 w-4" /> Aggiungi
        </button>
      </div>
      {libreria.length === 0 && (
        <p className="rounded-lg border border-dashed border-slate-300 px-4 py-6 text-center text-sm text-slate-400">
          La libreria è vuota: va lanciato il blocco 97, che la riempie con gli obiettivi del PDF.
        </p>
      )}
      <div className="space-y-2">
        {libreria.map((o) => (
          <SchedaObiettivo key={o.id} o={o} />
        ))}
      </div>
    </div>
  );
}

function SchedaObiettivo({ o }: { o: ObiettivoLibreria }) {
  const servizi = useServizi();
  const [aperto, setAperto] = useState(false);
  const [scegli, setScegli] = useState(false);
  const [bozza, setBozza] = useState({ nome: o.nome, indicatore: o.indicatore ?? "", fonte: o.fonte ?? "" });
  const cambiato =
    bozza.nome.trim() !== o.nome || bozza.indicatore.trim() !== (o.indicatore ?? "") || bozza.fonte.trim() !== (o.fonte ?? "");
  const collegati = o.servizi
    .map((c) => ({ ...c, servizio: servizi.find((s) => s.codice === c.codice) }))
    .sort((a, b) => (a.servizio?.nome ?? a.codice).localeCompare(b.servizio?.nome ?? b.codice, "it"));
  const partenza = o.id === ID_PARTENZA;

  return (
    <div className={cn("overflow-hidden rounded-xl border bg-white", o.ritirato ? "border-slate-200 opacity-60" : "border-slate-200")}>
      <button type="button" onClick={() => setAperto(!aperto)} className="flex w-full items-center gap-2 px-3 py-2 text-left hover:bg-slate-50">
        {aperto ? <ChevronDown className="h-4 w-4 text-slate-500" /> : <ChevronRight className="h-4 w-4 text-slate-400" />}
        <Target className="h-4 w-4 text-violet-500" />
        <span className="flex-1 truncate text-sm font-semibold text-slate-800">{o.nome}</span>
        {o.daModulo && <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-500">modulo SW01</span>}
        {partenza && <span className="rounded-full bg-violet-50 px-2 py-0.5 text-[10px] font-medium text-violet-700">proposti con tutti</span>}
        {o.ritirato && <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-500">ritirato</span>}
        <span className="text-xs text-slate-400">{o.servizi.length} prodotti</span>
      </button>

      {aperto && (
        <div className="space-y-3 border-t border-slate-100 px-3 py-3">
          <div className="grid gap-2 sm:grid-cols-3">
            <label className="block">
              <span className="mb-0.5 block text-[11px] font-medium text-slate-500">Nome</span>
              <input value={bozza.nome} onChange={(e) => setBozza({ ...bozza, nome: e.target.value })} className="input py-1 text-sm" />
            </label>
            <label className="block">
              <span className="mb-0.5 block text-[11px] font-medium text-slate-500">Cosa si misura</span>
              <input value={bozza.indicatore} onChange={(e) => setBozza({ ...bozza, indicatore: e.target.value })} placeholder="es. Lead al mese" className="input py-1 text-sm" />
            </label>
            <label className="block">
              <span className="mb-0.5 block text-[11px] font-medium text-slate-500">Da dove si prende</span>
              <input value={bozza.fonte} onChange={(e) => setBozza({ ...bozza, fonte: e.target.value })} placeholder="es. Search Console, a mano" className="input py-1 text-sm" />
            </label>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={!cambiato || !bozza.nome.trim()}
              onClick={() =>
                aggiornaObiettivo(o.id, {
                  nome: bozza.nome.trim(),
                  indicatore: bozza.indicatore.trim() || undefined,
                  fonte: bozza.fonte.trim() || undefined,
                })
              }
              className="rounded-lg bg-slate-900 px-3 py-1 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-30"
            >
              Salva
            </button>
            <button
              type="button"
              onClick={() => aggiornaObiettivo(o.id, { ritirato: !o.ritirato })}
              className="text-xs text-slate-500 underline hover:text-slate-800"
            >
              {o.ritirato ? "Rimetti in uso" : "Ritira (non si propone più nei preventivi)"}
            </button>
          </div>

          <div>
            <div className="mb-1 flex items-center gap-2">
              <span className="text-xs font-semibold text-slate-700">Prodotti collegati</span>
              <button
                type="button"
                onClick={() => setScegli(true)}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2 py-0.5 text-xs font-medium text-slate-600 hover:bg-slate-50"
              >
                <Link2 className="h-3 w-3" /> Collega un prodotto
              </button>
            </div>
            {scegli && (
              <div className="mb-2">
                <ScegliServizio
                  vedePrezzi
                  giaInseriti={o.servizi.map((s) => s.codice)}
                  onScelto={(s) => collegaProdotto(o.id, s.codice, true)}
                  onChiudi={() => setScegli(false)}
                />
              </div>
            )}
            {collegati.length === 0 ? (
              <p className="text-xs text-slate-400">Nessun prodotto: collegane uno.</p>
            ) : (
              <ul className="grid gap-1 sm:grid-cols-2">
                {collegati.map((c) => (
                  <li key={c.codice} className="flex items-center gap-2 rounded-lg bg-slate-50 px-2 py-1 text-xs">
                    <span className="min-w-0 flex-1">
                      <span className={cn("block truncate font-medium", c.servizio?.ritirato || !c.servizio ? "text-slate-400 line-through" : "text-slate-800")}>
                        {c.servizio?.nome ?? c.codice}
                      </span>
                      <span className="text-[10px] text-slate-400">
                        {c.codice} · {c.tipo === "modulo" ? "dal modulo SW01" : "aggiunto"}
                        {!c.servizio && " · non più nel catalogo"}
                      </span>
                    </span>
                    <button
                      type="button"
                      onClick={() => collegaProdotto(o.id, c.codice, false)}
                      aria-label="Scollega"
                      title="Scollega dall'obiettivo"
                      className="rounded p-0.5 text-slate-300 hover:bg-red-50 hover:text-red-600"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
