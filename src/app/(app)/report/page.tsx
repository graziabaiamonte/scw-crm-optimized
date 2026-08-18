"use client";

// REPORT — pagina SVUOTATA il 17/08/2026 su richiesta dell'utente.
// I due menù "Produzione" e "Report" sono diventati questa voce sola: il
// vecchio contenuto (schede avanzamento mensili, consuntivi per operatore,
// margini) è stato cancellato perché si basava su concetti superati — le ore
// stanno sugli STEP dei progetti, non sui compiti.
// Da qui nasceranno i report e le statistiche veri, e ognuno potrà scegliere
// quali tenersi sotto controllo nella propria dashboard "Oggi".
import { BarChart3 } from "lucide-react";

export default function PaginaReport() {
  return (
    <div className="space-y-4">
      <div>
        <h1 className="flex items-center gap-2 text-2xl font-semibold text-slate-900">
          <BarChart3 className="h-6 w-6" />
          Report
        </h1>
        <p className="text-sm text-slate-500">
          Report e statistiche del CRM.
        </p>
      </div>

      <div className="rounded-xl border border-dashed border-slate-300 bg-white px-6 py-12 text-center">
        <p className="text-sm font-medium text-slate-600">
          Da costruire.
        </p>
        <p className="mx-auto mt-2 max-w-xl text-sm text-slate-400">
          Qui si comporranno i report e le statistiche che servono davvero, sui
          dati veri: ore per operatore prese dagli step conclusi, preventivi e
          margini, piani mensili consegnati in tempo e risposte dei clienti.
          Ognuno potrà poi scegliere quali tenersi in vista nella propria
          pagina «Oggi».
        </p>
      </div>
    </div>
  );
}
