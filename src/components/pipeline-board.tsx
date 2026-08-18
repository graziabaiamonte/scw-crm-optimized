"use client";

import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  useContatti,
  updateContatto,
  STAGES,
  STAGE_LABELS,
  type PipelineStage,
} from "@/lib/contatti-store";

// Colore intestazione colonna per stadio.
const COL: Record<PipelineStage, string> = {
  nuovo: "text-slate-600",
  contattato: "text-blue-600",
  appuntamento: "text-violet-600",
  proposta: "text-amber-600",
  vinto: "text-emerald-600",
  perso: "text-red-500",
};

export function PipelineBoard() {
  const contatti = useContatti();
  const leads = contatti.filter((c) => c.tipo === "lead" && !c.fatto);

  const move = (id: string, from: PipelineStage, dir: -1 | 1) => {
    const i = STAGES.indexOf(from);
    const next = STAGES[i + dir];
    if (next) updateContatto(id, { stage: next });
  };

  return (
    <div className="-mx-4 overflow-x-auto px-4 pb-2 md:mx-0 md:px-0">
      <div className="flex gap-3" style={{ minWidth: "min-content" }}>
        {STAGES.map((st) => {
          const cards = leads.filter((c) => (c.stage ?? "nuovo") === st);
          return (
            <div key={st} className="w-60 shrink-0">
              <div className="mb-2 flex items-center justify-between">
                <span className={cn("text-sm font-semibold", COL[st])}>
                  {STAGE_LABELS[st]}
                </span>
                <span className="rounded-full bg-slate-100 px-2 text-xs font-medium text-slate-500">
                  {cards.length}
                </span>
              </div>
              <div className="space-y-2">
                {cards.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-slate-200 px-3 py-6 text-center text-xs text-slate-300">
                    —
                  </div>
                ) : (
                  cards.map((c) => {
                    const i = STAGES.indexOf(st);
                    return (
                      <div
                        key={c.id}
                        className="rounded-xl border border-slate-200 bg-white p-3"
                      >
                        <Link
                          href={`/vendita/${c.id}`}
                          className="block truncate text-sm font-medium text-slate-900 hover:underline"
                        >
                          {c.azienda || c.nome}
                        </Link>
                        <div className="mt-0.5 truncate text-xs text-slate-400">
                          {[c.nome !== (c.azienda || c.nome) ? c.nome : null, c.venditore]
                            .filter(Boolean)
                            .join(" · ") || "—"}
                        </div>
                        <div className="mt-2 flex items-center justify-between">
                          <button
                            type="button"
                            disabled={i === 0}
                            onClick={() => move(c.id, st, -1)}
                            aria-label="Stadio precedente"
                            className="grid h-7 w-7 place-items-center rounded-md border border-slate-200 text-slate-500 disabled:opacity-30 enabled:hover:bg-slate-50"
                          >
                            <ChevronLeft className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            disabled={i === STAGES.length - 1}
                            onClick={() => move(c.id, st, 1)}
                            aria-label="Stadio successivo"
                            className="grid h-7 w-7 place-items-center rounded-md border border-slate-200 text-slate-500 disabled:opacity-30 enabled:hover:bg-slate-50"
                          >
                            <ChevronRight className="h-4 w-4" />
                          </button>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
