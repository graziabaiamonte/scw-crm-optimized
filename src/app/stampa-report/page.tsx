"use client";

// STAMPA DI UN REPORT — la copia da conservare o girare (20/08/2026).
// Fuori dal menù e senza cornice: si apre da «Scarica PDF» nella scheda del
// report (/stampa-report?id=<idDelReport>) e si salva col dialogo di stampa,
// come preventivi e piani. Dentro c'è il risultato COMPLETO: grafico (se il
// report lo prevede), tabella con tutte le righe e riga dei totali.
import { Suspense, useMemo } from "react";
import { useSearchParams } from "next/navigation";
import { useRole } from "@/components/role-context";
import { vedeEconomia } from "@/lib/roles";
import { useChiSei } from "@/lib/team-store";
import { useReport, visibiliA, FORMA_LABELS } from "@/lib/report-store";
import {
  useDatiFonti,
  eseguiReport,
  fonteDi,
  OPERATORE_LABELS,
} from "@/lib/fonti-report";
import {
  GraficoReport,
  TabellaReport,
} from "@/components/risultato-report";

export default function PaginaStampaReport() {
  return (
    <Suspense fallback={null}>
      <StampaReport />
    </Suspense>
  );
}

function StampaReport() {
  const params = useSearchParams();
  const { role } = useRole();
  const chiSei = useChiSei();
  const tutti = useReport();
  const dati = useDatiFonti();

  const isAdmin = role === "admin";
  // (10/12/2026, task I3) la regola dei soldi sta in roles.ts
  const vedeSoldi = vedeEconomia(role);
  const report = visibiliA(tutti, chiSei?.id ?? null, isAdmin).find(
    (r) => r.id === params.get("id"),
  );

  const risultato = useMemo(
    () => (report ? eseguiReport(report, dati, vedeSoldi) : null),
    [report, dati, vedeSoldi],
  );

  if (!report)
    return (
      <main className="p-10 text-sm text-slate-500">
        Report non trovato. Aprilo dal menù Report e premi «Scarica PDF».
      </main>
    );

  const fonte = fonteDi(report.fonte);
  const oggi = new Date().toLocaleString("it-IT", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });

  return (
    <main className="mx-auto max-w-[1000px] bg-white p-8 text-[11px] text-slate-900">
      {/* il pulsante non finisce nella stampa */}
      <button
        type="button"
        onClick={() => window.print()}
        className="mb-6 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white print:hidden"
      >
        Stampa / Salva come PDF
      </button>

      <header className="mb-4 border-b border-slate-300 pb-3">
        <h1 className="text-xl font-semibold">{report.nome}</h1>
        <p className="mt-0.5 text-xs text-slate-500">
          {[report.tipologia, fonte?.nome].filter(Boolean).join(" · ")}
          {" · "}stampato il {oggi}
          {" · "}
          {risultato
            ? `${risultato.conteggio} ${risultato.fonte.unita}`
            : "fonte riservata"}
        </p>
        {report.filtri.length > 0 && fonte && (
          <p className="mt-1 text-[10px] text-slate-400">
            Filtri:{" "}
            {report.filtri
              .map((f) => {
                const campo = fonte.campi.find((c) => c.id === f.campo);
                return `${campo?.nome ?? f.campo} ${OPERATORE_LABELS[f.operatore]}${
                  f.operatore === "vuoto" || f.operatore === "non_vuoto"
                    ? ""
                    : ` «${f.valore ?? ""}»`
                }`;
              })
              .join(" · ")}
          </p>
        )}
      </header>

      {!risultato ? (
        <p className="py-8 text-center text-sm text-slate-400">
          Questa fonte è riservata alla Proprietà/Amministrazione.
        </p>
      ) : (
        <div className="space-y-5">
          {report.forme.includes("grafico") && risultato.gruppi && (
            <section>
              <h2 className="mb-1.5 text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                {FORMA_LABELS.grafico}
              </h2>
              <GraficoReport
                risultato={risultato}
                tipoGrafico={report.tipoGrafico ?? "barre"}
              />
            </section>
          )}
          <section>
            <h2 className="mb-1.5 text-[10px] font-semibold uppercase tracking-wide text-slate-400">
              {FORMA_LABELS.tabella}
            </h2>
            <TabellaReport risultato={risultato} completa />
          </section>
        </div>
      )}

      <footer className="mt-6 border-t border-slate-200 pt-2 text-[9px] text-slate-400">
        CRM Scalaweb — i numeri escono dai dati vivi del CRM al momento della
        stampa.
      </footer>
    </main>
  );
}
