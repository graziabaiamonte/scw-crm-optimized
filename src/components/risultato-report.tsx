"use client";

// 📊 IL RISULTATO DI UN REPORT, nelle sue forme: Grafico, Tabella, Lista,
// Totale. Componente condiviso tra la pagina Report (anteprima) e i widget
// della dashboard. I numeri arrivano già pronti da eseguiReport: qui si
// disegna e basta.
import { useState } from "react";
import { cn } from "@/lib/utils";
import {
  formattaValore,
  type RisultatoReport,
  type TipoCampo,
} from "@/lib/fonti-report";

const MAX_FETTE = 12; // oltre, le fette piccole si sommano in «Altre»
const RIGHE_ANTEPRIMA = 30;

// ── GRAFICO: barre orizzontali, una tinta, etichette in inchiostro testo.
// Se i valori possono essere negativi (profitto), la polarità è il colore:
// verde sopra lo zero, rosso sotto, come da regole dataviz (diverging).
export function GraficoReport({
  risultato,
  tipoValore = "numero",
  compatto,
}: {
  risultato: RisultatoReport;
  tipoValore?: TipoCampo;
  compatto?: boolean;
}) {
  const gruppi = risultato.gruppi;
  if (!gruppi)
    return (
      <p className="px-1 py-2 text-xs text-slate-400">
        Il grafico ha bisogno di un <strong>raggruppamento</strong>: scegli
        «Raggruppa per» nel report.
      </p>
    );
  if (gruppi.length === 0)
    return (
      <p className="px-1 py-2 text-xs text-slate-400">
        Nessuna riga passa i filtri: il grafico è vuoto.
      </p>
    );
  const visibili = gruppi.slice(0, MAX_FETTE);
  const resto = gruppi.slice(MAX_FETTE);
  const fette =
    resto.length > 0
      ? [
          ...visibili,
          {
            nome: `Altre (${resto.length})`,
            valore:
              Math.round(resto.reduce((s, g) => s + g.valore, 0) * 100) / 100,
          },
        ]
      : visibili;
  const massimo = Math.max(...fette.map((g) => Math.abs(g.valore)), 1);

  return (
    <div className={cn("space-y-1", compatto ? "" : "py-1")}>
      {fette.map((g) => (
        <div
          key={g.nome}
          title={`${g.nome}: ${formattaValore(g.valore, tipoValore)}`}
          className="grid grid-cols-[minmax(0,10rem)_1fr_auto] items-center gap-2"
        >
          <span className="truncate text-[11px] text-slate-600">{g.nome}</span>
          <div className="h-3.5 rounded-r-[4px] bg-slate-100">
            <div
              className={cn(
                "h-full rounded-r-[4px]",
                g.valore < 0 ? "bg-red-500" : "bg-emerald-600",
              )}
              style={{ width: `${(Math.abs(g.valore) / massimo) * 100}%` }}
            />
          </div>
          <span className="text-[11px] font-medium tabular-nums text-slate-700">
            {formattaValore(g.valore, tipoValore)}
          </span>
        </div>
      ))}
    </div>
  );
}

// ── TABELLA: colonne scelte, riga dei totali in fondo ───────────────────
export function TabellaReport({
  risultato,
  compatta,
}: {
  risultato: RisultatoReport;
  compatta?: boolean;
}) {
  const [tutte, setTutte] = useState(false);
  const { campi, righe, totali, gruppi } = risultato;

  // Raggruppato: la tabella sono le fette (gruppo | valore).
  if (gruppi) {
    return (
      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead>
            <tr className="border-b border-slate-200 text-[10px] uppercase tracking-wide text-slate-400">
              <th className="px-1.5 py-1 font-medium">Gruppo</th>
              <th className="px-1.5 py-1 text-right font-medium">Valore</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {gruppi.map((g) => (
              <tr key={g.nome}>
                <td className="px-1.5 py-1 text-slate-700">{g.nome}</td>
                <td className="px-1.5 py-1 text-right tabular-nums text-slate-700">
                  {g.valore.toLocaleString("it-IT")}
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="border-t border-slate-200 font-semibold text-slate-800">
              <td className="px-1.5 py-1">Totale</td>
              <td className="px-1.5 py-1 text-right tabular-nums">
                {gruppi
                  .reduce((s, g) => s + g.valore, 0)
                  .toLocaleString("it-IT")}
              </td>
            </tr>
          </tfoot>
        </table>
      </div>
    );
  }

  const daMostrare =
    tutte || compatta ? righe : righe.slice(0, RIGHE_ANTEPRIMA);
  const compresse = compatta ? righe.slice(0, 8) : daMostrare;

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-xs">
        <thead>
          <tr className="border-b border-slate-200 text-[10px] uppercase tracking-wide text-slate-400">
            {campi.map((c) => (
              <th
                key={c.id}
                className={cn(
                  "px-1.5 py-1 font-medium",
                  (c.tipo === "numero" || c.tipo === "euro" || c.tipo === "percento") &&
                    "text-right",
                )}
              >
                {c.nome}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {compresse.map((r, i) => (
            <tr key={String(r.id ?? i)}>
              {campi.map((c) => (
                <td
                  key={c.id}
                  className={cn(
                    "max-w-[16rem] truncate px-1.5 py-1 text-slate-700",
                    (c.tipo === "numero" || c.tipo === "euro" || c.tipo === "percento") &&
                      "text-right tabular-nums",
                  )}
                  title={String(r[c.id] ?? "")}
                >
                  {formattaValore(r[c.id], c.tipo)}
                </td>
              ))}
            </tr>
          ))}
          {compresse.length === 0 && (
            <tr>
              <td
                colSpan={campi.length}
                className="px-1.5 py-3 text-center text-slate-400"
              >
                Nessuna riga passa i filtri.
              </td>
            </tr>
          )}
        </tbody>
        {Object.keys(totali).length > 0 && compresse.length > 0 && (
          <tfoot>
            <tr className="border-t border-slate-200 font-semibold text-slate-800">
              {campi.map((c, i) => (
                <td
                  key={c.id}
                  className={cn(
                    "px-1.5 py-1",
                    (c.tipo === "numero" || c.tipo === "euro") &&
                      "text-right tabular-nums",
                  )}
                >
                  {c.id in totali
                    ? formattaValore(totali[c.id], c.tipo)
                    : i === 0
                      ? "Totale"
                      : ""}
                </td>
              ))}
            </tr>
          </tfoot>
        )}
      </table>
      {!compatta && righe.length > RIGHE_ANTEPRIMA && (
        <button
          type="button"
          onClick={() => setTutte(!tutte)}
          className="mt-1 text-[11px] font-medium text-blue-700 hover:underline"
        >
          {tutte
            ? "Mostra solo le prime righe"
            : `Mostra tutte le ${righe.length} righe`}
        </button>
      )}
      {compatta && righe.length > 8 && (
        <p className="mt-1 text-[10px] text-slate-400">
          Prime 8 di {righe.length} righe — il resto nel menù Report.
        </p>
      )}
    </div>
  );
}

// ── LISTA: righe compatte, prima colonna in evidenza ────────────────────
export function ListaReport({
  risultato,
  compatta,
}: {
  risultato: RisultatoReport;
  compatta?: boolean;
}) {
  const { campi, righe, gruppi } = risultato;
  if (gruppi) {
    return (
      <ul className="divide-y divide-slate-100">
        {gruppi.slice(0, compatta ? 8 : undefined).map((g) => (
          <li key={g.nome} className="flex items-center justify-between gap-2 px-1 py-1">
            <span className="min-w-0 truncate text-xs text-slate-700">
              {g.nome}
            </span>
            <span className="text-xs font-semibold tabular-nums text-slate-800">
              {g.valore.toLocaleString("it-IT")}
            </span>
          </li>
        ))}
      </ul>
    );
  }
  const [primo, ...altri] = campi;
  const daMostrare = compatta ? righe.slice(0, 8) : righe.slice(0, 100);
  if (!primo)
    return <p className="px-1 py-2 text-xs text-slate-400">Scegli almeno un campo.</p>;
  return (
    <ul className="divide-y divide-slate-100">
      {daMostrare.map((r, i) => (
        <li key={String(r.id ?? i)} className="px-1 py-1">
          <span className="block truncate text-xs font-medium text-slate-800">
            {formattaValore(r[primo.id], primo.tipo)}
          </span>
          {altri.length > 0 && (
            <span className="block truncate text-[11px] text-slate-400">
              {altri
                .map((c) => `${c.nome}: ${formattaValore(r[c.id], c.tipo)}`)
                .join(" · ")}
            </span>
          )}
        </li>
      ))}
      {daMostrare.length === 0 && (
        <li className="px-1 py-2 text-xs text-slate-400">
          Nessuna riga passa i filtri.
        </li>
      )}
      {compatta && righe.length > 8 && (
        <li className="px-1 py-1 text-[10px] text-slate-400">
          Prime 8 di {righe.length} — il resto nel menù Report.
        </li>
      )}
    </ul>
  );
}

// ── TOTALE: il numerone dei widget ──────────────────────────────────────
export function TotaleReport({ risultato }: { risultato: RisultatoReport }) {
  // raggruppato → somma delle fette; piatto → il primo totale, o il conteggio
  let valore: number;
  let tipo: TipoCampo = "numero";
  let sotto: string;
  if (risultato.gruppi) {
    valore =
      Math.round(risultato.gruppi.reduce((s, g) => s + g.valore, 0) * 100) /
      100;
    sotto = `${risultato.gruppi.length} gruppi · ${risultato.conteggio} righe`;
  } else {
    const primoTotale = risultato.campi.find((c) => c.id in risultato.totali);
    if (primoTotale) {
      valore = risultato.totali[primoTotale.id];
      tipo = primoTotale.tipo;
      sotto = `${primoTotale.nome} · ${risultato.conteggio} righe`;
    } else {
      valore = risultato.conteggio;
      sotto = "righe trovate";
    }
  }
  return (
    <div className="py-1">
      <span className="block text-2xl font-semibold tabular-nums text-slate-900">
        {formattaValore(valore, tipo)}
      </span>
      <span className="block text-[11px] text-slate-400">{sotto}</span>
    </div>
  );
}
