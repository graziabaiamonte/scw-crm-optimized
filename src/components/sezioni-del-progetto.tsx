"use client";

// 📋 LE SEZIONI DI UN PROGETTO CON I LORO STEP (10/12/2026, richiesta
// dell'utente: «cliccando su una macrotask si apre a mo' di popup tutta la
// macro con i sottotask»). Le «macrotask» sono le SEZIONI del progetto (per
// il Checkup Aziendale 360°: Check-list di avvio, Rilievo IT e sicurezza…),
// i «sottotask» sono gli STEP di ogni sezione.
//
// Prima questo elenco stava solo nel pannello a destra della Roadmap
// (`PannelloDettaglio` in roadmap-progetti.tsx). Ora sta qui, e lo usano sia
// la Roadmap sia il popup del progetto della Bacheca: una copia sola.
//
// Solo lettura: gli step si spuntano nella Sveglia, che conosce le regole
// (check-list di avvio bloccante, ore da segnare, timer, notifiche).
//
// `apribili`: ogni sezione è un'intestazione che si apre e si chiude, con
// una barretta di avanzamento; all'inizio sono aperte quelle non finite.
// Senza (la Roadmap) è tutto aperto come prima.
import { useState } from "react";
import { ChevronRight } from "lucide-react";
import type { Lavoro, SezioneProgetto } from "@/lib/lavori-store";
import { NoteDelloStep } from "@/components/note-avanzamento";
import { cn } from "@/lib/utils";

const giornoIt = (iso?: string) => (iso ? new Date(iso).toLocaleDateString("it-IT") : "");

/** Gli step che contano per il «fatti di totali» (non i «non previsti»). */
function conteggio(sez: SezioneProgetto) {
  const conta = sez.step.filter((s) => !s.nonPrevisto);
  return { fatti: conta.filter((s) => s.fatto).length, totali: conta.length };
}

export function SezioniDelProgetto({
  lavoro,
  apribili,
}: {
  lavoro: Lavoro;
  apribili?: boolean;
}) {
  const sezioni = lavoro.sezioni ?? [];
  // le chiavi delle sezioni aperte: all'inizio quelle ancora da finire
  const [aperte, setAperte] = useState<Set<string>>(
    () =>
      new Set(
        sezioni
          .filter((s) => {
            const c = conteggio(s);
            return c.totali === 0 || c.fatti < c.totali;
          })
          .map((s) => s.id ?? s.nome),
      ),
  );
  const cambia = (k: string) =>
    setAperte((prima) => {
      const dopo = new Set(prima);
      if (dopo.has(k)) dopo.delete(k);
      else dopo.add(k);
      return dopo;
    });

  if (sezioni.length === 0)
    return <p className="text-xs text-slate-400">Questo progetto non ha sezioni.</p>;

  return (
    <div className="space-y-2">
      {sezioni.map((sez, i) => {
        const k = sez.id ?? sez.nome;
        const { fatti, totali } = conteggio(sez);
        const finita = totali > 0 && fatti === totali;
        const aperta = !apribili || aperte.has(k);
        const pct = totali ? Math.round((fatti / totali) * 100) : 0;
        const conto = (
          <span
            className={cn(
              "shrink-0 text-xs font-normal tabular-nums",
              finita ? "text-emerald-700" : "text-slate-500",
            )}
          >
            {fatti} di {totali}
          </span>
        );
        return (
          <div
            key={k}
            className={cn(apribili ? "rounded-lg border border-slate-200" : "space-y-0.5")}
          >
            {apribili ? (
              <button
                type="button"
                onClick={() => cambia(k)}
                aria-expanded={aperta}
                className="flex w-full flex-col gap-1 rounded-lg px-3 py-2 text-left hover:bg-slate-50"
              >
                <span className="flex items-center gap-2 text-sm font-semibold text-slate-800">
                  <ChevronRight
                    className={cn(
                      "h-4 w-4 shrink-0 text-slate-400 transition-transform",
                      aperta && "rotate-90",
                    )}
                  />
                  <span className="min-w-0 flex-1">
                    {i + 1}. {sez.nome}
                    {sez.bloccante && (
                      <span className="ml-1.5 rounded bg-amber-100 px-1 text-[10px] font-medium text-amber-800">
                        bloccante
                      </span>
                    )}
                  </span>
                  {conto}
                </span>
                <span className="ml-6 h-1 overflow-hidden rounded-full bg-slate-100">
                  <span
                    className={cn("block h-full", finita ? "bg-emerald-500" : "bg-blue-500")}
                    style={{ width: `${pct}%` }}
                  />
                </span>
              </button>
            ) : (
              <h4 className="flex justify-between text-sm font-semibold text-slate-800">
                {sez.nome}
                {conto}
              </h4>
            )}
            {aperta && (
              <div className={cn(apribili && "border-t border-slate-100 px-3 pb-2 pt-1")}>
                {sez.step.length === 0 && <p className="text-xs text-slate-400">Nessuno step.</p>}
                {sez.step.map((s) => (
                  <div
                    key={s.id}
                    className={cn(
                      "grid grid-cols-[1.1rem_1fr_auto] items-baseline gap-2 border-b border-dashed border-slate-200 py-1 text-[13px] last:border-b-0",
                      s.nonPrevisto && "opacity-50",
                    )}
                  >
                    <span
                      className={cn(
                        "text-center font-bold",
                        s.fatto ? "text-emerald-600" : "text-slate-400",
                      )}
                    >
                      {s.fatto ? "✓" : "○"}
                    </span>
                    <span className="text-slate-700">
                      {s.testo}
                      {s.nonPrevisto && (
                        <span className="text-[11px] text-slate-400"> (non previsto)</span>
                      )}
                      {/* tutte le note dello step (07/12/2026): viola, diario 📝 e comunicazioni */}
                      <NoteDelloStep lavoro={lavoro} sezione={sez.nome} step={s} />
                    </span>
                    <span className="text-right text-[11px] text-slate-500">
                      {s.fatto
                        ? `${giornoIt(s.fattoAt)}${s.fattoDaNome ? ` · ${s.fattoDaNome}` : ""}`
                        : s.assegnatoNome
                          ? `a ${s.assegnatoNome}`
                          : "da fare"}
                      {s.minuti
                        ? ` · ${Math.floor(s.minuti / 60)}h${String(s.minuti % 60).padStart(2, "0")}`
                        : ""}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
