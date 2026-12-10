"use client";

// I pezzetti comuni alle schede del cliente (09/12/2026, task B2–B5 del
// piano «stile Jira»): il riquadro con titolo, la riga vuota, la barra
// degli step e il segno «collegato per nome». Piccoli e senza logica: le
// regole stanno in lib/collegati-cliente.ts e lib/bacheca.ts.
import { Link2Off } from "lucide-react";
import { cn } from "@/lib/utils";

/** «05/12/2026» (o «—»). */
export function dataLunga(iso?: string): string {
  if (!iso) return "—";
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "—" : d.toLocaleDateString("it-IT");
}

export function Riquadro({
  titolo,
  azione,
  children,
  className,
}: {
  titolo: string;
  azione?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section className={cn("rounded-xl border border-slate-200 bg-white p-4", className)}>
      <div className="mb-2 flex items-center justify-between gap-2">
        <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
          {titolo}
        </h3>
        {azione}
      </div>
      {children}
    </section>
  );
}

export function Vuoto({ children }: { children: React.ReactNode }) {
  return (
    <p className="rounded-xl border border-dashed border-slate-200 px-4 py-8 text-center text-sm text-slate-400">
      {children}
    </p>
  );
}

/** La barra «fatti su totali» degli step. */
export function BarraStep({ fatti, totali }: { fatti: number; totali: number }) {
  const pct = totali ? Math.round((fatti / totali) * 100) : 0;
  return (
    <span className="inline-flex items-center gap-2" title={`${fatti} step fatti su ${totali}`}>
      <span className="h-1.5 w-20 overflow-hidden rounded-full bg-slate-100">
        <span
          className="block h-full rounded-full bg-emerald-500"
          style={{ width: `${pct}%` }}
        />
      </span>
      <span className="text-xs tabular-nums text-slate-500">
        {fatti}/{totali}
      </span>
    </span>
  );
}

/** Il record è legato all'azienda solo per il NOME (niente codice): se
 *  l'azienda cambia nome, il legame si perde. */
export function SegnoPerNome({ perNome }: { perNome?: boolean }) {
  if (!perNome) return null;
  return (
    <span
      title="Collegato solo per nome: se l'azienda cambia nome il legame si perde"
      className="ml-1 inline-flex items-center gap-0.5 rounded-full bg-amber-50 px-1.5 py-0.5 text-[10px] font-medium text-amber-700"
    >
      <Link2Off className="h-3 w-3" /> per nome
    </span>
  );
}
