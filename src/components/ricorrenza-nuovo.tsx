"use client";

// 🔁 «SI RIPETE» — per i compiti e le comunicazioni personali (02/09/2026,
// richiesta dell'utente: «potrei creare n cose da ricordarmi a cadenza
// mensile e ad oggi ne devo creare una per una»).
//
// COME FUNZIONA, E PERCHÉ COSÌ. Non si salva una «regola» che il calendario
// srotola al volo: si creano davvero le copie, una per data. Sembra meno
// elegante ed è invece la scelta giusta qui, perché un compito NON è solo
// una riga sul calendario — si spunta, porta le ore fatte, ha le sue
// check-list e le sue note. Ogni ripetizione dev'essere una cosa a sé, che
// si sposta, si conclude o si cancella senza toccare le altre.
//
// Qui c'è solo la schermata: i conti sulle date stanno in
// src/lib/ricorrenze.ts, perché li usa anche la manutenzione che allunga
// da sola le serie senza fine.
import { Repeat } from "lucide-react";
import {
  CADENZE,
  RIPETIZIONI_MAX,
  riassuntoSerie,
  type Cadenza,
} from "@/lib/ricorrenze";

export {
  CADENZE,
  RIPETIZIONI_MAX,
  MESI_AVANTI_SENZA_FINE,
  quanteSenzaFine,
  dateRicorrenti,
  riassuntoSerie,
  idCopiaSerie,
} from "@/lib/ricorrenze";
export type { Cadenza } from "@/lib/ricorrenze";

export function SceltaRicorrenza({
  cadenza,
  setCadenza,
  quante,
  setQuante,
  senzaFine,
  setSenzaFine,
  inizio,
}: {
  cadenza: Cadenza;
  setCadenza: (c: Cadenza) => void;
  quante: number;
  setQuante: (n: number) => void;
  senzaFine: boolean;
  setSenzaFine: (v: boolean) => void;
  /** la data scelta nel modulo: serve solo a scrivere il riassunto */
  inizio?: Date;
}) {
  const riassunto =
    inizio && !Number.isNaN(inizio.getTime())
      ? riassuntoSerie(inizio, cadenza, quante, senzaFine)
      : "";
  return (
    <div className="sm:col-span-2">
      <span className="mb-1 flex items-center gap-1.5 text-xs font-medium text-slate-500">
        <Repeat className="h-3.5 w-3.5" /> Si ripete
      </span>
      <div className="flex flex-wrap items-center gap-2">
        <select
          value={cadenza}
          onChange={(e) => setCadenza(e.target.value as Cadenza)}
          aria-label="Ogni quanto si ripete"
          className="rounded-lg border border-slate-200 px-2 py-1.5 text-sm"
        >
          {CADENZE.map((c) => (
            <option key={c.id} value={c.id}>
              {c.label}
            </option>
          ))}
        </select>
        {cadenza && (
          <>
            <select
              value={senzaFine ? "sempre" : "volte"}
              onChange={(e) => setSenzaFine(e.target.value === "sempre")}
              aria-label="Fino a quando"
              className="rounded-lg border border-slate-200 px-2 py-1.5 text-sm"
            >
              <option value="volte">per un numero di volte</option>
              <option value="sempre">senza fine</option>
            </select>
            {!senzaFine && (
              <label className="flex items-center gap-1.5 text-sm text-slate-600">
                <input
                  type="number"
                  min={2}
                  max={RIPETIZIONI_MAX}
                  value={quante}
                  onChange={(e) =>
                    setQuante(
                      Math.min(
                        Math.max(2, Number(e.target.value) || 2),
                        RIPETIZIONI_MAX,
                      ),
                    )
                  }
                  aria-label="Quante volte"
                  className="w-16 rounded-lg border border-slate-200 px-2 py-1.5 text-sm"
                />
                volte
              </label>
            )}
          </>
        )}
      </div>
      {riassunto && (
        <p className="mt-1 text-[11px] text-slate-500">
          {riassunto} Ognuna resta una cosa a sé: si sposta, si conclude o si
          cancella senza toccare le altre.
        </p>
      )}
    </div>
  );
}
