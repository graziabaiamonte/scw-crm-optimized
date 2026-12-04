"use client";

// IL PULSANTE «ESCI» (03/10/2026, uscita sicura — punto S7): prima di
// uscire controlla che tutto sia sul database e svuota la copia nel
// browser. Se qualcosa non è salito lo dice e lascia scegliere.
import { useState } from "react";
import { esciInSicurezza, type EsitoUscita } from "@/lib/uscita-sicura";
import { primaDiUscire } from "@/lib/uscita-protetta";

export function PulsanteEsci() {
  const [inCorso, setInCorso] = useState(false);
  const [problema, setProblema] = useState<Exclude<EsitoUscita, { ok: true }> | null>(
    null,
  );

  const esci = async (tieniCopia = false) => {
    setInCorso(true);
    setProblema(null);
    const esito = await esciInSicurezza({ tieniCopia });
    // se è andata, la pagina sta già cambiando
    if (!esito.ok) {
      setProblema(esito);
      setInCorso(false);
    }
  };

  return (
    <div className="space-y-1">
      {problema && (
        <div className="rounded-md bg-white/95 p-1.5 text-[10px] leading-snug text-slate-800">
          <p className="font-semibold text-red-700">
            {problema.motivo === "da-salvare"
              ? "Alcune modifiche non sono ancora sul database."
              : "Non riesco a controllare che sia tutto sul database."}
          </p>
          <p className="mt-0.5">
            Riprova tra un attimo. Se esci lo stesso, le modifiche restano in
            questo browser e partono al prossimo accesso.
          </p>
          <div className="mt-1 flex gap-1">
            <button
              type="button"
              onClick={() => esci(false)}
              className="rounded bg-slate-900 px-1.5 py-0.5 font-medium text-white hover:bg-slate-800"
            >
              Riprova
            </button>
            <button
              type="button"
              onClick={() => esci(true)}
              className="rounded border border-slate-300 px-1.5 py-0.5 font-medium text-slate-700 hover:bg-slate-100"
            >
              Esci lo stesso
            </button>
          </div>
        </div>
      )}
      <button
        type="button"
        disabled={inCorso}
        // se una pagina ha modifiche non salvate (report mensile), chiede prima
        onClick={() => primaDiUscire(() => esci(false))}
        className="w-full rounded-lg border border-white/40 px-2 py-1.5 text-[11px] font-medium text-white hover:bg-white/10 disabled:opacity-60"
      >
        {inCorso ? "Salvo ed esco…" : "Esci"}
      </button>
    </div>
  );
}
