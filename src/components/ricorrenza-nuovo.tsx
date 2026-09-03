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
// Il prezzo da pagare, detto chiaro: cambiare tutta la serie dopo vuol dire
// aprire le copie una per una. Se un domani darà fastidio, si aggiunge un
// legame fra le copie nate insieme.
import { Repeat } from "lucide-react";

export type Cadenza = "" | "settimana" | "due-settimane" | "mese" | "trimestre";

export const CADENZE: { id: Cadenza; label: string }[] = [
  { id: "", label: "Una volta sola" },
  { id: "settimana", label: "Ogni settimana" },
  { id: "due-settimane", label: "Ogni due settimane" },
  { id: "mese", label: "Ogni mese" },
  { id: "trimestre", label: "Ogni tre mesi" },
];

/** Quante copie al massimo: due anni di roba settimanale è già tanto. */
export const RIPETIZIONI_MAX = 52;

/**
 * Le date della serie, partendo da quella scelta (compresa).
 *
 * Il mese si sposta col calendario, non a 30 giorni: chi mette «ogni mese»
 * il 31 gennaio intende il 28 febbraio, non il 2 marzo. Se il giorno non
 * esiste nel mese d'arrivo si scala all'ultimo disponibile.
 */
export function dateRicorrenti(
  inizio: Date,
  cadenza: Cadenza,
  quante: number,
): Date[] {
  if (!cadenza || quante <= 1) return [inizio];
  const totale = Math.min(Math.max(1, Math.round(quante)), RIPETIZIONI_MAX);
  const giorno = inizio.getDate();
  const out: Date[] = [];
  for (let i = 0; i < totale; i++) {
    const d = new Date(inizio);
    if (cadenza === "settimana") d.setDate(giorno + i * 7);
    else if (cadenza === "due-settimane") d.setDate(giorno + i * 14);
    else {
      const passo = cadenza === "mese" ? 1 : 3;
      d.setDate(1); // prima il mese, poi il giorno: evita il salto di mese
      d.setMonth(inizio.getMonth() + i * passo);
      const ultimo = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
      d.setDate(Math.min(giorno, ultimo));
      d.setHours(
        inizio.getHours(),
        inizio.getMinutes(),
        inizio.getSeconds(),
        0,
      );
    }
    out.push(d);
  }
  return out;
}

/** Il riassunto in italiano, così si sa cosa si sta per creare. */
export function riassuntoSerie(
  inizio: Date,
  cadenza: Cadenza,
  quante: number,
): string {
  const date = dateRicorrenti(inizio, cadenza, quante);
  if (date.length <= 1) return "";
  const ultima = date[date.length - 1].toLocaleDateString("it-IT");
  return `Se ne creano ${date.length}, l'ultima il ${ultima}.`;
}

export function SceltaRicorrenza({
  cadenza,
  setCadenza,
  quante,
  setQuante,
  inizio,
}: {
  cadenza: Cadenza;
  setCadenza: (c: Cadenza) => void;
  quante: number;
  setQuante: (n: number) => void;
  /** la data scelta nel modulo: serve solo a scrivere il riassunto */
  inizio?: Date;
}) {
  const riassunto =
    inizio && !Number.isNaN(inizio.getTime())
      ? riassuntoSerie(inizio, cadenza, quante)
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
          <label className="flex items-center gap-1.5 text-sm text-slate-600">
            per
            <input
              type="number"
              min={2}
              max={RIPETIZIONI_MAX}
              value={quante}
              onChange={(e) => setQuante(Number(e.target.value))}
              aria-label="Quante volte"
              className="w-16 rounded-lg border border-slate-200 px-2 py-1.5 text-sm"
            />
            volte
          </label>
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
