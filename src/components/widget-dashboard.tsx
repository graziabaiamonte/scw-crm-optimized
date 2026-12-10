"use client";

// 🧩 I WIDGET DELLA DASHBOARD «OGGI» — la vetrina personale: ogni utente
// aggancia qui i report che vuole vedere appena entra, col nome che
// preferisce e nella forma che preferisce (numerone, grafico, tabella,
// lista). Si gestiscono da qui (rinomina, ordina, togli) e si creano dal
// menù Report («Aggiungi widget» sulla scheda del report).
import { useMemo, useState } from "react";
import Link from "next/link";
import {
  LayoutDashboard,
  ChevronUp,
  ChevronDown,
  X,
  Pencil,
  BarChart3,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useRole } from "@/components/role-context";
import { vedeEconomia } from "@/lib/roles";
import { useChiSei } from "@/lib/team-store";
import {
  useWidget,
  updateWidget,
  removeWidget,
  spostaWidget,
  type Widget,
} from "@/lib/widget-store";
import { useReport, visibiliA, type Report } from "@/lib/report-store";
import {
  useDatiFonti,
  eseguiReport,
  type DatiFonti,
} from "@/lib/fonti-report";
import {
  GraficoReport,
  TabellaReport,
  ListaReport,
  TotaleReport,
} from "@/components/risultato-report";

// Le tinte delle fasce, una per tipologia (ordine fisso: la stessa sezione
// tiene il suo colore finché non cambiano le tipologie).
const TINTE_SEZIONI = [
  { sfondo: "border-emerald-200 bg-emerald-50/60", testo: "text-emerald-800" },
  { sfondo: "border-sky-200 bg-sky-50/60", testo: "text-sky-800" },
  { sfondo: "border-amber-200 bg-amber-50/60", testo: "text-amber-800" },
  { sfondo: "border-violet-200 bg-violet-50/60", testo: "text-violet-800" },
  { sfondo: "border-rose-200 bg-rose-50/60", testo: "text-rose-800" },
  { sfondo: "border-teal-200 bg-teal-50/60", testo: "text-teal-800" },
];
const TINTA_NEUTRA = {
  sfondo: "border-slate-200 bg-slate-50/60",
  testo: "text-slate-500",
};

export function WidgetDashboard() {
  const chiSei = useChiSei();
  const { role } = useRole();
  const widget = useWidget(chiSei?.id ?? null);
  const report = useReport();
  const dati = useDatiFonti();

  const isAdmin = role === "admin";
  // (10/12/2026, task I3) la regola dei soldi sta in roles.ts
  const vedeSoldi = vedeEconomia(role);
  const visibili = visibiliA(report, chiSei?.id ?? null, isAdmin);

  if (!chiSei) return null;

  return (
    <section className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <h2 className="flex items-center gap-1.5 text-sm font-semibold text-slate-800">
          <LayoutDashboard className="h-4 w-4" /> I tuoi widget
        </h2>
        <Link
          href="/report"
          className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:underline"
        >
          <BarChart3 className="h-3.5 w-3.5" />
          {widget.length > 0 ? "Gestisci i report" : "Vai ai Report"}
        </Link>
      </div>

      {widget.length === 0 ? (
        <p className="rounded-xl border border-dashed border-slate-300 bg-white px-4 py-5 text-center text-xs text-slate-400">
          Ancora nessun widget: aprine uno dal menù{" "}
          <Link href="/report" className="font-medium text-blue-700 hover:underline">
            Report
          </Link>{" "}
          e premi «Aggiungi widget» — qui comparirà quello che vuoi vedere
          appena entri.
        </p>
      ) : (
        // I widget stanno insieme per TIPOLOGIA del loro report (20/08/2026,
        // richiesta dell'utente): «Statistiche economiche» fa da intestazione
        // ai suoi widget, come nell'elenco del menù Report. Con una sola
        // sezione senza nome, l'intestazione non serve e non si vede.
        (() => {
          const sezioni = new Map<
            string,
            { titolo: string; voci: typeof widget }
          >();
          widget.forEach((w) => {
            const r = visibili.find((x) => x.id === w.reportId);
            const titolo = r?.tipologia?.trim() || "Senza tipologia";
            const chiave = titolo.toLowerCase();
            const s = sezioni.get(chiave) ?? { titolo, voci: [] };
            s.voci.push(w);
            sezioni.set(chiave, s);
          });
          const elenco = [...sezioni.values()].sort((a, b) =>
            a.titolo === "Senza tipologia"
              ? 1
              : b.titolo === "Senza tipologia"
                ? -1
                : a.titolo.localeCompare(b.titolo),
          );
          // l'intestazione si vede SEMPRE quando la tipologia ha un nome
          // (sennò il raggruppamento non si nota); sparisce solo per i
          // widget senza tipologia, quando sono gli unici
          const senzaNomeUnica =
            elenco.length === 1 && elenco[0].titolo === "Senza tipologia";
          return (
            <div className="space-y-2.5">
              {elenco.map((sez, n) => {
                // ogni tipologia ha la sua tinta: fascia colorata tenue,
                // widget bianchi dentro (20/08/2026, richiesta dell'utente)
                const tinta =
                  sez.titolo === "Senza tipologia"
                    ? TINTA_NEUTRA
                    : TINTE_SEZIONI[n % TINTE_SEZIONI.length];
                return (
                  <div
                    key={sez.titolo}
                    className={cn("rounded-xl border p-2", tinta.sfondo)}
                  >
                    {!senzaNomeUnica && (
                      <p
                        className={cn(
                          "mb-1.5 px-0.5 text-[11px] font-semibold uppercase tracking-wide",
                          tinta.testo,
                        )}
                      >
                        {sez.titolo}
                        <span className="ml-1.5 rounded-full bg-white/70 px-1.5 font-medium normal-case">
                          {sez.voci.length}
                        </span>
                      </p>
                    )}
                    <div className="grid gap-1.5 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5">
                      {sez.voci.map((w) => {
                        const i = widget.findIndex((x) => x.id === w.id);
                        return (
                          <CardWidget
                            key={w.id}
                            w={w}
                            report={visibili.find((r) => r.id === w.reportId)}
                            dati={dati}
                            vedeSoldi={vedeSoldi}
                            primo={i === 0}
                            ultimo={i === widget.length - 1}
                          />
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          );
        })()
      )}
    </section>
  );
}

function CardWidget({
  w,
  report,
  dati,
  vedeSoldi,
  primo,
  ultimo,
}: {
  w: Widget;
  report: Report | undefined;
  dati: DatiFonti;
  vedeSoldi: boolean;
  primo: boolean;
  ultimo: boolean;
}) {
  const [rinomina, setRinomina] = useState(false);
  const risultato = useMemo(
    () => (report ? eseguiReport(report, dati, vedeSoldi) : null),
    [report, dati, vedeSoldi],
  );

  return (
    <div className="flex min-w-0 flex-col rounded-lg border border-slate-200 bg-white p-1.5">
      <div className="mb-1 flex items-center gap-0.5">
        {rinomina ? (
          <input
            defaultValue={w.nome}
            autoFocus
            onBlur={(e) => {
              const v = e.target.value.trim();
              if (v) updateWidget(w.id, { nome: v });
              setRinomina(false);
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter") (e.target as HTMLInputElement).blur();
              if (e.key === "Escape") setRinomina(false);
            }}
            className="min-w-0 flex-1 rounded-md border border-slate-300 px-1.5 py-0.5 text-xs font-semibold text-slate-800"
          />
        ) : (
          <span className="min-w-0 flex-1 truncate text-xs font-semibold text-slate-800">
            {w.nome}
          </span>
        )}
        <button
          type="button"
          onClick={() => setRinomina(true)}
          aria-label={`Rinomina ${w.nome}`}
          title="Rinomina"
          className="grid h-5 w-5 shrink-0 place-items-center rounded text-slate-300 hover:bg-slate-100 hover:text-slate-600"
        >
          <Pencil className="h-3 w-3" />
        </button>
        <button
          type="button"
          onClick={() => spostaWidget(w.id, -1)}
          disabled={primo}
          aria-label="Sposta su"
          className="grid h-5 w-5 shrink-0 place-items-center rounded text-slate-300 hover:bg-slate-100 hover:text-slate-600 disabled:opacity-30"
        >
          <ChevronUp className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={() => spostaWidget(w.id, 1)}
          disabled={ultimo}
          aria-label="Sposta giù"
          className="grid h-5 w-5 shrink-0 place-items-center rounded text-slate-300 hover:bg-slate-100 hover:text-slate-600 disabled:opacity-30"
        >
          <ChevronDown className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={() => removeWidget(w.id)}
          aria-label={`Togli ${w.nome}`}
          title="Togli dalla dashboard (il report resta nel menù Report)"
          className="grid h-5 w-5 shrink-0 place-items-center rounded text-slate-300 hover:bg-red-50 hover:text-red-600"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      {!report ? (
        <p className="py-3 text-xs text-slate-400">
          Il report di questo widget non c&apos;è più (eliminato o non più
          condiviso con te).
        </p>
      ) : !risultato ? (
        <p className="py-3 text-xs text-slate-400">
          Questo report è riservato alla Proprietà/Amministrazione.
        </p>
      ) : (
        <div className={cn("min-w-0", w.forma === "tabella" && "overflow-x-auto")}>
          {w.forma === "totale" && <TotaleReport risultato={risultato} />}
          {w.forma === "grafico" && (
            <GraficoReport
              risultato={risultato}
              compatto
              tipoGrafico={report.tipoGrafico ?? "barre"}
            />
          )}
          {w.forma === "tabella" && (
            <TabellaReport risultato={risultato} compatta />
          )}
          {w.forma === "lista" && <ListaReport risultato={risultato} compatta />}
        </div>
      )}

      {report && (
        <Link
          href={`/report?apri=${report.id}`}
          className="mt-auto pt-1 text-[10px] font-medium text-blue-700 hover:underline"
        >
          Apri il report →
        </Link>
      )}
    </div>
  );
}
