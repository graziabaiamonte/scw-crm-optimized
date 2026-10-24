"use client";

// 📈 L'AVANZAMENTO DELLA COMMESSA (24/10/2026, fase 2): nel preventivo
// accettato, voce per voce, step fatti sul totale, giri, stato. Le ore vere
// contro le ore previste (il «tempo massimo che possiamo fare») le vede
// solo la Proprietà: nascono dai prezzi e dai costi orari.
import { useState } from "react";
import { TrendingUp } from "lucide-react";
import { avanzamentoCommessa, type AvanzamentoVoce } from "@/lib/avanzamento";
import { STATO_LAVORO_LABELS, useLavori, type StatoLavoro } from "@/lib/lavori-store";
import { useTempiStep } from "@/lib/tempi-step-store";
import { useCostiOrari } from "@/lib/economia-store";
import { getServizioByCodice, useServizi } from "@/lib/servizi-store";
import type { PreventivoInviato } from "@/lib/archivio-preventivi-store";
import { cn } from "@/lib/utils";

const ore = (min: number) => {
  const h = Math.floor(min / 60);
  const m = Math.round(min % 60);
  return h ? `${h}h${m ? String(m).padStart(2, "0") : ""}` : `${m} min`;
};
const oreNum = (h: number) => `${h.toLocaleString("it-IT", { maximumFractionDigits: 1 })} h`;

const COLORE_STATO: Record<StatoLavoro, string> = {
  da_fare: "bg-slate-100 text-slate-600",
  in_corso: "bg-blue-50 text-blue-700",
  bloccato: "bg-red-50 text-red-700",
  attesa_cliente: "bg-amber-50 text-amber-800",
  completato: "bg-emerald-50 text-emerald-700",
};

function Barra({ pct }: { pct: number }) {
  return (
    <span className="inline-block h-1.5 w-20 overflow-hidden rounded-full bg-slate-100 align-middle">
      <span
        className={cn("block h-full rounded-full", pct >= 100 ? "bg-emerald-500" : "bg-blue-500")}
        style={{ width: `${Math.min(100, pct)}%` }}
      />
    </span>
  );
}

function Ore({ v, prezzi }: { v: Pick<AvanzamentoVoce, "minutiVeri" | "orePreviste" | "uso">; prezzi: boolean }) {
  if (!prezzi) return null;
  const oltre = v.uso != null && v.uso > 100;
  return (
    <span className={cn("tabular-nums", oltre ? "font-medium text-red-700" : "text-slate-500")}>
      {ore(v.minutiVeri)}
      {v.orePreviste != null ? ` su ${oreNum(v.orePreviste)} previste` : " (previste: —)"}
      {v.uso != null && ` · ${v.uso}%`}
      {oltre && " ⚠️ oltre il tempo massimo"}
    </span>
  );
}

export function AvanzamentoCommessa({
  p,
  prezzi,
}: {
  p: PreventivoInviato;
  /** la Proprietà: vede anche le ore previste */
  prezzi: boolean;
}) {
  const lavori = useLavori();
  const tempi = useTempiStep();
  const costi = useCostiOrari();
  useServizi(); // si aggiorna quando cambia il catalogo (override delle ore)
  const [aperto, setAperto] = useState(false);
  const { voci, totale } = avanzamentoCommessa({
    p,
    lavori,
    tempi,
    costi,
    servizioDi: getServizioByCodice,
  });
  if (totale.progetti === 0) return null;
  return (
    <div className="rounded-lg border border-slate-200 bg-white text-xs">
      <button
        type="button"
        onClick={() => setAperto((x) => !x)}
        className="flex w-full flex-wrap items-center gap-2 px-3 py-2 text-left font-medium text-slate-700 hover:bg-slate-50"
      >
        <TrendingUp className="h-4 w-4 text-slate-400" />
        Avanzamento della commessa
        <Barra pct={totale.pct} />
        <span className="text-slate-500">
          {totale.pct}% · {totale.stepFatti}/{totale.stepTotali} step
        </span>
        <span className={cn("rounded-full px-2 py-0.5", COLORE_STATO[totale.stato])}>
          {STATO_LAVORO_LABELS[totale.stato]}
        </span>
        {prezzi && voci.some((v) => (v.uso ?? 0) > 100) && (
          <span className="font-medium text-red-700">⚠️ ore oltre il tempo massimo</span>
        )}
        <span className="ml-auto text-slate-400">{aperto ? "chiudi" : "apri"}</span>
      </button>
      {aperto && (
        <div className="space-y-2 border-t border-slate-100 px-3 py-2">
          <ul className="divide-y divide-slate-100">
            {voci.map((v, i) => (
              <li key={v.voce.id ?? i} className="flex flex-wrap items-center gap-x-3 gap-y-0.5 py-1.5">
                <span className="min-w-40 flex-1 font-medium text-slate-800">{v.voce.nome}</span>
                {v.progetti === 0 ? (
                  <span className="text-slate-400">nessun progetto</span>
                ) : (
                  <>
                    <span className="inline-flex items-center gap-1.5 text-slate-500">
                      <Barra pct={v.pct} /> {v.pct}% · {v.stepFatti}/{v.stepTotali} step
                    </span>
                    {v.giri && (
                      <span className="text-slate-500">
                        giri chiusi {v.giri.chiusi} di {v.giri.totali}
                      </span>
                    )}
                    <span className={cn("rounded-full px-2 py-0.5", COLORE_STATO[v.stato])}>
                      {STATO_LAVORO_LABELS[v.stato]}
                    </span>
                    <Ore v={v} prezzi={prezzi} />
                    {prezzi && v.come === "prodotto" && (
                      <span className="text-violet-700">ore dal prodotto (eccezione)</span>
                    )}
                  </>
                )}
              </li>
            ))}
          </ul>
          {prezzi && (
            <p className="border-t border-slate-100 pt-2">
              <span className="font-medium text-slate-700">In tutto: </span>
              <Ore v={totale} prezzi={prezzi} />
            </p>
          )}
          {prezzi && (
            <p className="text-[11px] text-slate-400">
              Ore previste = (prezzo della voce nel preventivo, sconti compresi, −40%) ÷
              costo orario di chi ci lavora; nei canoni per ogni giro. Se nel prodotto
              c&apos;è l&apos;«Override manuale» delle ore, vale quello. Ore vere: timer o
              tempo alla spunta, come nel report Redditività.
            </p>
          )}
        </div>
      )}
    </div>
  );
}
