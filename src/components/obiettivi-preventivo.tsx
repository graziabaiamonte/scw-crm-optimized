"use client";

// 🎯 GLI OBIETTIVI DEL CLIENTE NEL PREVENTIVO (18/10/2026, passo 1).
// Si scelgono gli obiettivi concordati col cliente e il loro grado, si
// scrive il budget: il CRM propone i prodotti della libreria (Super Admin ›
// Obiettivi) allo Stage giusto per il budget, e un clic li mette nelle
// righe. Per ogni obiettivo, se si vuole, valore di oggi, traguardo, entro.
import { useState } from "react";
import { Check, ChevronDown, ChevronRight, Plus, Target, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { useServizi, type Servizio } from "@/lib/servizi-store";
import {
  GRADI,
  ID_PARTENZA,
  proposteDegliObiettivi,
  useLibreriaObiettivi,
  type Grado,
  type ObiettiviPreventivo,
  type ObiettivoScelto,
} from "@/lib/obiettivi-store";

export function ObiettiviDelCliente({
  obiettivi,
  codiciInPreventivo,
  onCambia,
  onAggiungi,
}: {
  obiettivi?: ObiettiviPreventivo;
  codiciInPreventivo: string[];
  onCambia: (o: ObiettiviPreventivo | undefined) => void;
  onAggiungi: (s: Servizio) => void;
}) {
  const libreria = useLibreriaObiettivi().filter((o) => !o.ritirato);
  const servizi = useServizi();
  const voci = obiettivi?.voci ?? [];
  const [aperto, setAperto] = useState(voci.length > 0);
  const inPreventivo = new Set(codiciInPreventivo);

  const scrivi = (patch: Partial<ObiettiviPreventivo>) => {
    const next: ObiettiviPreventivo = { voci, ...obiettivi, ...patch };
    onCambia(next.voci.length || next.budgetMensile || next.budgetUnaTantum || next.privacy ? next : undefined);
  };
  const cambiaVoce = (id: string, patch: Partial<ObiettivoScelto>) =>
    scrivi({ voci: voci.map((v) => (v.obiettivoId === id ? { ...v, ...patch } : v)) });
  const commuta = (id: string) => {
    const o = libreria.find((x) => x.id === id);
    if (!o) return;
    scrivi({
      voci: voci.some((v) => v.obiettivoId === id)
        ? voci.filter((v) => v.obiettivoId !== id)
        : [...voci, { obiettivoId: id, nome: o.nome, grado: 4, indicatore: o.indicatore }],
    });
  };

  // calcolo leggero (poche decine di prodotti): niente memorizzazione
  const proposte = proposteDegliObiettivi(voci, libreria, servizi, {
    unaTantum: obiettivi?.budgetUnaTantum,
    mensile: obiettivi?.budgetMensile,
  });
  const partenza = libreria.find((o) => o.id === ID_PARTENZA);
  const diPartenza = (partenza?.servizi ?? [])
    .map((c) => servizi.find((s) => s.codice === c.codice && !s.ritirato))
    .filter((s): s is Servizio => !!s);
  const daAggiungere = proposte.filter((p) => p.consigliato && !inPreventivo.has(p.servizio.codice));
  // i «Privacy A…I» hanno il loro riquadro (privacy-preventivo.tsx)
  const scelti = libreria.filter((o) => o.id !== ID_PARTENZA && !o.id.startsWith("privacy-"));
  const numero = (s: string) => {
    const n = Number(s.replace(/\./g, "").replace(",", "."));
    return s.trim() === "" || !Number.isFinite(n) ? undefined : Math.max(0, Math.round(n));
  };

  return (
    <div className="rounded-xl border border-violet-200 bg-violet-50/40">
      <button
        type="button"
        onClick={() => setAperto(!aperto)}
        className="flex w-full items-center gap-2 px-3 py-2 text-left"
      >
        {aperto ? <ChevronDown className="h-4 w-4 text-violet-500" /> : <ChevronRight className="h-4 w-4 text-violet-400" />}
        <Target className="h-4 w-4 text-violet-600" />
        <span className="text-sm font-semibold text-slate-800">Obiettivi del cliente</span>
        {voci.length > 0 ? (
          <span className="truncate text-xs text-slate-500">{voci.map((v) => v.nome).join(" · ")}</span>
        ) : (
          <span className="text-xs text-slate-400">scegli gli obiettivi: il CRM ti propone i prodotti</span>
        )}
      </button>

      {aperto && (
        <div className="space-y-3 border-t border-violet-100 px-3 py-3">
          {/* 1 · gli obiettivi */}
          <div className="flex flex-wrap gap-1.5">
            {scelti.map((o) => {
              const on = voci.some((v) => v.obiettivoId === o.id);
              return (
                <button
                  key={o.id}
                  type="button"
                  onClick={() => commuta(o.id)}
                  className={cn(
                    "rounded-full border px-2.5 py-1 text-xs font-medium",
                    on ? "border-violet-600 bg-violet-600 text-white" : "border-slate-200 bg-white text-slate-600 hover:border-violet-300",
                  )}
                >
                  {on && <Check className="mr-1 inline h-3 w-3" />}
                  {o.nome}
                </button>
              );
            })}
          </div>

          {/* 2 · il budget: decide lo Stage */}
          <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600">
            <span className="font-medium">Budget del cliente</span>
            <label className="flex items-center gap-1">
              una tantum €
              <input
                key={`ut-${obiettivi?.budgetUnaTantum ?? ""}`}
                defaultValue={obiettivi?.budgetUnaTantum ?? ""}
                onBlur={(e) => scrivi({ budgetUnaTantum: numero(e.target.value) })}
                placeholder="es. 3000"
                className="w-20 rounded border border-slate-200 bg-white px-1.5 py-0.5 text-right"
              />
            </label>
            <label className="flex items-center gap-1">
              al mese €
              <input
                key={`m-${obiettivi?.budgetMensile ?? ""}`}
                defaultValue={obiettivi?.budgetMensile ?? ""}
                onBlur={(e) => scrivi({ budgetMensile: numero(e.target.value) })}
                placeholder="es. 400"
                className="w-20 rounded border border-slate-200 bg-white px-1.5 py-0.5 text-right"
              />
            </label>
            <span className="text-slate-400">lo Stage proposto segue il budget</span>
          </div>

          {/* 3 · per ogni obiettivo: grado e (se serve) traguardo */}
          {voci.length > 0 && (
            <div className="space-y-1.5">
              {voci.map((v) => (
                <div key={v.obiettivoId} className="flex flex-wrap items-center gap-2 rounded-lg bg-white px-2 py-1.5 text-xs">
                  <span className="w-44 shrink-0 font-semibold text-slate-700">{v.nome}</span>
                  <div className="flex gap-0.5">
                    {GRADI.map((g) => (
                      <button
                        key={g.valore}
                        type="button"
                        onClick={() => cambiaVoce(v.obiettivoId, { grado: g.valore as Grado })}
                        className={cn(
                          "rounded px-1.5 py-0.5",
                          v.grado === g.valore ? "bg-violet-600 text-white" : "bg-slate-100 text-slate-500 hover:bg-slate-200",
                        )}
                      >
                        {g.nome}
                      </button>
                    ))}
                  </div>
                  <input
                    key={`o-${v.obiettivoId}-${v.oggi ?? ""}`}
                    defaultValue={v.oggi ?? ""}
                    onBlur={(e) => cambiaVoce(v.obiettivoId, { oggi: e.target.value.trim() || undefined })}
                    placeholder="oggi (es. 5 lead/mese)"
                    title={v.indicatore}
                    className="w-36 rounded border border-slate-200 px-1.5 py-0.5"
                  />
                  <input
                    key={`t-${v.obiettivoId}-${v.traguardo ?? ""}`}
                    defaultValue={v.traguardo ?? ""}
                    onBlur={(e) => cambiaVoce(v.obiettivoId, { traguardo: e.target.value.trim() || undefined })}
                    placeholder="traguardo (es. 20 lead/mese)"
                    title={v.indicatore}
                    className="w-40 rounded border border-slate-200 px-1.5 py-0.5"
                  />
                  <label className="flex items-center gap-1 text-slate-400">
                    entro
                    <input
                      type="month"
                      value={v.entro ?? ""}
                      onChange={(e) => cambiaVoce(v.obiettivoId, { entro: e.target.value || undefined })}
                      className="rounded border border-slate-200 px-1 py-0.5 text-slate-600"
                    />
                  </label>
                  <button type="button" onClick={() => commuta(v.obiettivoId)} aria-label="Togli l'obiettivo" className="ml-auto rounded p-0.5 text-slate-300 hover:bg-red-50 hover:text-red-600">
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}

          {/* 4 · i prodotti proposti */}
          {voci.length > 0 && (
            <div>
              <div className="mb-1 flex items-center gap-2">
                <span className="text-xs font-semibold text-slate-700">Prodotti proposti</span>
                {daAggiungere.length > 0 && (
                  <button
                    type="button"
                    onClick={() => daAggiungere.forEach((p) => onAggiungi(p.servizio))}
                    className="inline-flex items-center gap-1 rounded-lg bg-violet-600 px-2 py-0.5 text-xs font-medium text-white hover:bg-violet-700"
                  >
                    <Plus className="h-3 w-3" /> Aggiungi i {daAggiungere.length} consigliati
                  </button>
                )}
              </div>
              {proposte.length === 0 ? (
                <p className="text-xs text-slate-400">Con il grado «Poco» non si propone niente.</p>
              ) : (
                <ul className="grid gap-1 sm:grid-cols-2">
                  {proposte.map((p) => {
                    const gia = inPreventivo.has(p.servizio.codice);
                    return (
                      <li key={p.servizio.codice} className="flex items-center gap-2 rounded-lg bg-white px-2 py-1 text-xs">
                        <span className="min-w-0 flex-1">
                          <span className={cn("block truncate font-medium", gia ? "text-slate-400" : "text-slate-800")}>
                            {p.servizio.nome}
                            {p.consigliato && !gia && <span className="ml-1 text-[10px] font-semibold text-violet-600">consigliato</span>}
                          </span>
                          <span className="block truncate text-[10px] text-slate-400">{p.obiettivi.join(" · ")}</span>
                        </span>
                        {gia ? (
                          <span className="text-[10px] font-medium text-emerald-700">già nel preventivo</span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => onAggiungi(p.servizio)}
                            className="rounded border border-slate-200 p-0.5 text-slate-500 hover:border-violet-400 hover:text-violet-700"
                            aria-label="Aggiungi al preventivo"
                          >
                            <Plus className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
              {diPartenza.length > 0 && (
                <p className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500">
                  Per partire:
                  {diPartenza.map((s) => (
                    <button
                      key={s.codice}
                      type="button"
                      disabled={inPreventivo.has(s.codice)}
                      onClick={() => onAggiungi(s)}
                      className="rounded-full border border-slate-200 bg-white px-2 py-0.5 hover:border-violet-300 disabled:opacity-40"
                    >
                      {inPreventivo.has(s.codice) ? "✓ " : "+ "}
                      {s.nome}
                    </button>
                  ))}
                </p>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
