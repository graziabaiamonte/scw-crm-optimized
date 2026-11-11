"use client";

// 🧰 SUPER ADMIN › STEP DEI PREVENTIVI (10/11/2026): le sistemazioni del
// 10/11 (una volta sola) e l'aggiornamento degli step di TUTTI i preventivi
// in produzione, dopo aver visto cosa cambia. Vedi sistemazione-step.ts.
import { useState } from "react";
import { cn } from "@/lib/utils";
import { useArchivioPreventivi, getInviato } from "@/lib/archivio-preventivi-store";
import { useLavori } from "@/lib/lavori-store";
import { useServizi } from "@/lib/servizi-store";
import {
  ID_ALGRANAIO,
  aggiornaPreventivo,
  algranaioDaFare,
  applicaAlgranaio,
  applicaSpostamento,
  preventiviDaAggiornare,
  spostamentiDaFare,
  type DaAggiornare,
} from "@/lib/sistemazione-step";

const bottone =
  "rounded-md bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 ring-1 ring-slate-300 hover:bg-slate-50";
const verde =
  "rounded-md bg-emerald-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-emerald-700";

export function PannelloStepPreventivi() {
  const preventivi = useArchivioPreventivi();
  useLavori();
  useServizi();
  const [esito, setEsito] = useState("");
  const [elenco, setElenco] = useState<DaAggiornare[] | null>(null);
  const [esclusi, setEsclusi] = useState<Set<string>>(new Set());
  const [aperto, setAperto] = useState("");

  const spostamenti = spostamentiDaFare(preventivi);
  const algranaio = algranaioDaFare(preventivi.find((p) => p.id === ID_ALGRANAIO));
  const sistemazioni = spostamenti.length + algranaio.tolti + (algranaio.gadget ? 1 : 0);

  const sistema = () => {
    let voci = 0;
    for (const s of spostamenti) if (applicaSpostamento(s)) voci += 1;
    const a = applicaAlgranaio();
    setElenco(null);
    setEsito(
      `✓ ${voci} voci spostate sul prodotto giusto · AlGranaio: ${a.tolti} step non previsti${a.gadget ? " · voce «Materiali e gadget» aggiunta" : ""}${a.ostacolo ? ` (attenzione: ${a.ostacolo})` : ""}. Ora guarda gli step qui sotto.`,
    );
  };

  const guarda = () => {
    setEsito("");
    const e = preventiviDaAggiornare(preventivi);
    setElenco(e);
    setEsclusi(new Set());
  };

  const aggiorna = () => {
    if (!elenco) return;
    let progetti = 0;
    let quanti = 0;
    for (const d of elenco) {
      if (esclusi.has(d.p.id) || !getInviato(d.p.id)) continue;
      progetti += aggiornaPreventivo(d.p.id);
      quanti += 1;
    }
    setElenco(null);
    setEsito(`✓ Step aggiornati in ${quanti} preventivi (${progetti} progetti).`);
  };

  const scelti = elenco ? elenco.filter((d) => !esclusi.has(d.p.id)) : [];

  return (
    <div className="max-w-4xl space-y-4 text-sm">
      <p className="text-slate-600">
        Quando cambiano gli step di un prodotto, i progetti già nati non cambiano da soli. Da qui si
        aggiornano tutti i preventivi in produzione in una volta, dopo aver visto cosa cambia. Valgono le
        stesse regole di «Aggiorna gli step dai prodotti»: gli step già fatti, con tempo, data o note
        restano; vanno via solo quelli che nessuno ha toccato; gli step tolti per un cliente restano
        «non previsti».
      </p>

      {/* LE SISTEMAZIONI DEL 10/11 (una volta sola) */}
      {sistemazioni > 0 && (
        <section className="space-y-2 rounded-xl border border-violet-200 bg-violet-50 p-3 text-xs text-violet-950">
          <p className="text-sm font-semibold">1 · Prima le sistemazioni del 10/11</p>
          {spostamenti.length > 0 && (
            <div>
              <p className="font-medium">
                {spostamenti.length} voci da spostare sul prodotto giusto (cambia solo l&apos;aggancio:
                prezzo, incassi, step fatti e tempi restano):
              </p>
              <ul className="ml-4 list-disc">
                {spostamenti.map((s) => (
                  <li key={`${s.preventivoId}-${s.rigaIndex}`}>
                    <strong>{s.cliente}</strong>
                    {s.stato !== "accettato" && <span className="text-violet-600"> (non ancora accettato)</span>}: «
                    {s.nomeVoce}» → <strong>{s.nomeNuovo}</strong>
                    {s.nota && <span className="text-violet-700"> · {s.nota}</span>}
                  </li>
                ))}
              </ul>
            </div>
          )}
          {(algranaio.tolti > 0 || algranaio.gadget) && (
            <div>
              <p className="font-medium">AlGranaio:</p>
              <ul className="ml-4 list-disc">
                {algranaio.tolti > 0 && (
                  <li>
                    {algranaio.tolti} step di prima di Sito, E-commerce e Brand identity diventano «non
                    previsti» per lui (nel prodotto restano per gli altri clienti)
                  </li>
                )}
                {algranaio.gadget && <li>entra nel preventivo la voce «Materiali e gadget» (senza prezzo)</li>}
              </ul>
            </div>
          )}
          <button type="button" onClick={sistema} className={verde}>
            Fai le sistemazioni
          </button>
        </section>
      )}

      {/* TUTTI I PREVENTIVI */}
      <section className="space-y-2 rounded-xl border border-slate-200 bg-white p-3 text-xs text-slate-700">
        <p className="text-sm font-semibold text-slate-900">
          {sistemazioni > 0 ? "2 · " : ""}Aggiorna gli step dei preventivi accettati
        </p>
        {esito && <p className="font-medium text-emerald-700">{esito}</p>}
        {elenco == null ? (
          <button type="button" onClick={guarda} className={bottone}>
            Guarda cosa cambierebbe
          </button>
        ) : elenco.length === 0 ? (
          <p className="font-medium text-emerald-700">
            ✓ Tutti i preventivi in produzione hanno già gli step dei prodotti: niente da aggiornare.
          </p>
        ) : (
          <>
            <p className="font-medium">
              {elenco.length} preventivi da aggiornare. Togli la spunta a quelli da lasciare come sono;
              apri una riga per vedere gli step.
            </p>
            <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200">
              {elenco.map((d) => {
                const si = !esclusi.has(d.p.id);
                return (
                  <li key={d.p.id} className={cn("px-2.5 py-1.5", !si && "opacity-50")}>
                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        type="checkbox"
                        checked={si}
                        onChange={(e) =>
                          setEsclusi((x) => {
                            const n = new Set(x);
                            if (e.target.checked) n.delete(d.p.id);
                            else n.add(d.p.id);
                            return n;
                          })
                        }
                        aria-label={`Aggiorna ${d.p.cliente}`}
                      />
                      <button
                        type="button"
                        onClick={() => setAperto(aperto === d.p.id ? "" : d.p.id)}
                        className="font-semibold text-slate-900 hover:underline"
                      >
                        {d.p.cliente}
                      </button>
                      <span className="text-slate-500">
                        {d.cambi.length} progetti
                        {d.aggiunti > 0 && <span className="text-emerald-700"> · +{d.aggiunti} nuovi</span>}
                        {d.tolti > 0 && <span className="text-red-700"> · −{d.tolti} tolti</span>}
                        {d.rinominati > 0 && <span className="text-sky-700"> · {d.rinominati} col nome nuovo</span>}
                        {d.spostati > 0 && <span className="text-sky-700"> · {d.spostati} spostati di sezione</span>}
                        {d.tenuti > 0 && <span className="text-amber-700"> · {d.tenuti} restano (già lavorati)</span>}
                        {d.nonPrevisti > 0 && <span> · {d.nonPrevisti} non previsti</span>}
                        {d.riattivati > 0 && <span> · {d.riattivati} rimessi</span>}
                      </span>
                    </div>
                    {aperto === d.p.id && (
                      <div className="mt-1 max-h-64 space-y-1 overflow-y-auto">
                        {d.cambi.map((c) => (
                          <div key={c.lavoroId} className="rounded bg-slate-50 px-2 py-1">
                            <div className="font-medium text-slate-800">
                              {c.titolo}
                              {c.giro && <span className="font-normal text-slate-500"> · {c.giro}</span>}
                            </div>
                            {c.aggiunti.map((t, i) => (
                              <div key={`a${i}`} className="text-emerald-700">+ {t}</div>
                            ))}
                            {(c.rinominati ?? []).map((t, i) => (
                              <div key={`r${i}`} className="text-sky-700">~ {t} <span className="text-[10px]">(stesso step, nome nuovo)</span></div>
                            ))}
                            {c.tolti.map((t, i) => (
                              <div key={`t${i}`} className="text-red-700 line-through">− {t}</div>
                            ))}
                            {c.tenuti.map((t, i) => (
                              <div key={`k${i}`} className="text-amber-700">
                                = {t} <span className="text-[10px]">(resta: già lavorato)</span>
                              </div>
                            ))}
                          </div>
                        ))}
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
            <div className="flex flex-wrap gap-1.5">
              <button type="button" onClick={aggiorna} disabled={scelti.length === 0} className={cn(verde, "disabled:opacity-40")}>
                Sì, aggiorna {scelti.length === elenco.length ? "tutti" : `i ${scelti.length} scelti`}
              </button>
              <button type="button" onClick={() => setElenco(null)} className={bottone}>
                Annulla
              </button>
            </div>
          </>
        )}
      </section>
    </div>
  );
}
