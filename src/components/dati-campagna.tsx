"use client";

// 📣 DATI CAMPAGNA — il riquadro che compare sui progetti/giri dei servizi
// marcati «È una campagna» a catalogo. Qui si scrivono i numeri del mese
// (oggi a mano, domani dall'API): il CRM calcola i KPI e dà la diagnosi col
// semaforo, con le soglie regolabili dalle Impostazioni.
import { useState } from "react";
import { Megaphone } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  kpiCampagna,
  diagnosiCampagna,
  campagnaCompilata,
  STATO_CAMPAGNA_BADGE,
  pct,
  eur2,
  volte,
  type DatiCampagna,
} from "@/lib/campagne";
import { useImpostazioni, soglieCampagneDa } from "@/lib/impostazioni-store";
import { aggiornaCampagna, type Lavoro } from "@/lib/lavori-store";
import { getServizioByCodice, eCampagna } from "@/lib/servizi-store";

/** Il progetto è una campagna? Si legge il contrassegno VERO sul catalogo. */
export function progettoECampagna(l: Lavoro): boolean {
  if (!l.servizioCodice) return false;
  const s = getServizioByCodice(l.servizioCodice);
  return s ? eCampagna(s) : false;
}

const num = (v: string): number | null => {
  if (v.trim() === "") return null;
  const n = Number(v.replace(/\./g, "").replace(",", "."));
  return Number.isFinite(n) ? n : null;
};

// Un campo numerico compatto del riquadro: etichetta sopra, valore sotto.
function Campo({
  etichetta,
  valore,
  onChange,
  placeholder,
}: {
  etichetta: string;
  valore: number | null | undefined;
  onChange: (v: number | null) => void;
  placeholder?: string;
}) {
  // bozza locale: si scrive liberamente, si salva quando si esce dal campo
  const [bozza, setBozza] = useState<string | null>(null);
  return (
    <label className="block min-w-0">
      <span className="block truncate text-[10px] font-medium text-slate-500">
        {etichetta}
      </span>
      <input
        inputMode="decimal"
        value={bozza ?? (valore != null ? String(valore).replace(".", ",") : "")}
        placeholder={placeholder}
        onChange={(e) => setBozza(e.target.value)}
        onBlur={() => {
          if (bozza !== null) onChange(num(bozza));
          setBozza(null);
        }}
        className="w-full rounded-md border border-slate-300 bg-white px-1.5 py-0.5 text-xs tabular-nums"
      />
    </label>
  );
}

function Kpi({ nome, valore }: { nome: string; valore: string }) {
  return (
    <span className="rounded-md bg-white/80 px-1.5 py-0.5 text-[11px] tabular-nums text-slate-700">
      <span className="font-medium text-slate-400">{nome}</span> {valore}
    </span>
  );
}

export function DatiCampagnaBox({ l }: { l: Lavoro }) {
  const imp = useImpostazioni();
  const c: DatiCampagna = l.campagna ?? {};
  const servizio = l.servizioCodice
    ? getServizioByCodice(l.servizioCodice)
    : undefined;
  const k = kpiCampagna(c);
  const diagnosi = diagnosiCampagna(c, soglieCampagneDa(imp));
  const set = (patch: Partial<DatiCampagna>) => aggiornaCampagna(l.id, patch);

  return (
    <div className="rounded-lg border border-sky-200 bg-sky-50/70 p-2">
      <div className="flex flex-wrap items-center gap-1.5">
        <Megaphone className="h-3.5 w-3.5 shrink-0 text-sky-700" />
        <span className="text-[11px] font-semibold uppercase tracking-wide text-sky-800">
          Dati campagna{servizio?.piattaforma ? ` · ${servizio.piattaforma}` : ""}
        </span>
        {diagnosi && (
          <span
            title={`${diagnosi.problema}. ${diagnosi.azione}`}
            className={cn(
              "rounded-full border px-1.5 py-0.5 text-[10px] font-semibold",
              STATO_CAMPAGNA_BADGE[diagnosi.stato],
            )}
          >
            {diagnosi.stato.toUpperCase()}
          </span>
        )}
      </div>

      {/* obiettivo e periodo: il contesto della campagna del mese */}
      <div className="mt-1.5 grid grid-cols-2 gap-1.5 sm:grid-cols-4">
        <label className="col-span-2 block min-w-0">
          <span className="block text-[10px] font-medium text-slate-500">
            Obiettivo
          </span>
          <input
            value={c.obiettivo ?? ""}
            onChange={(e) => set({ obiettivo: e.target.value || undefined })}
            placeholder="lead generation, visibilità…"
            className="w-full rounded-md border border-slate-300 bg-white px-1.5 py-0.5 text-xs"
          />
        </label>
        <label className="block min-w-0">
          <span className="block text-[10px] font-medium text-slate-500">Dal</span>
          <input
            type="date"
            value={c.dal?.slice(0, 10) ?? ""}
            onChange={(e) => set({ dal: e.target.value || undefined })}
            className="w-full rounded-md border border-slate-300 bg-white px-1.5 py-0.5 text-xs"
          />
        </label>
        <label className="block min-w-0">
          <span className="block text-[10px] font-medium text-slate-500">Al</span>
          <input
            type="date"
            value={c.al?.slice(0, 10) ?? ""}
            onChange={(e) => set({ al: e.target.value || undefined })}
            className="w-full rounded-md border border-slate-300 bg-white px-1.5 py-0.5 text-xs"
          />
        </label>
      </div>

      {/* i numeri: oggi si copiano dal pannello della piattaforma, domani
          arriveranno da soli con l'API — il contenitore è lo stesso */}
      <div className="mt-1.5 grid grid-cols-3 gap-1.5 sm:grid-cols-7">
        <Campo etichetta="Budget €" valore={c.budget} onChange={(v) => set({ budget: v })} />
        <Campo etichetta="Spesa €" valore={c.spesa} onChange={(v) => set({ spesa: v })} />
        <Campo etichetta="Impression" valore={c.impression} onChange={(v) => set({ impression: v })} />
        <Campo etichetta="Click" valore={c.click} onChange={(v) => set({ click: v })} />
        <Campo etichetta="Conversioni" valore={c.conversioni} onChange={(v) => set({ conversioni: v })} />
        <Campo etichetta="Valore conv. €" valore={c.valoreConv} onChange={(v) => set({ valoreConv: v })} />
        <Campo etichetta="CPL target €" valore={c.cplTarget} onChange={(v) => set({ cplTarget: v })} />
      </div>

      {/* KPI: sempre calcolati, mai scritti */}
      {campagnaCompilata(c) && (
        <div className="mt-1.5 flex flex-wrap gap-1">
          <Kpi nome="CTR" valore={pct(k.ctr)} />
          <Kpi nome="CPM" valore={eur2(k.cpm)} />
          <Kpi nome="CPC" valore={eur2(k.cpc)} />
          <Kpi nome="CPL/CPA" valore={eur2(k.cpl)} />
          <Kpi nome="Conv." valore={pct(k.convRate)} />
          <Kpi nome="ROAS" valore={volte(k.roas)} />
        </div>
      )}

      {diagnosi && diagnosi.stato !== "verde" && (
        <p className="mt-1.5 text-[11px] leading-snug text-slate-600">
          <span className="font-semibold">{diagnosi.problema}.</span>{" "}
          {diagnosi.azione}
        </p>
      )}
    </div>
  );
}
