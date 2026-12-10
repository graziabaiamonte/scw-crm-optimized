"use client";

// 🗂️ I FILTRI DELLA BACHECA (09/12/2026, task A5 del piano, mock 1):
// «Solo i miei», persona, cliente, tipo, priorità, testo e l'interruttore
// «Raggruppa per cliente». Non tengono niente per conto loro: ricevono i
// filtri e restituiscono le modifiche, così la pagina li può scrivere
// nell'indirizzo (e una vista si manda a un collega col link).
import { cn } from "@/lib/utils";
import {
  FILTRI_VUOTI,
  TIPO_CARD_LABELS,
  type FiltriBacheca,
  type TipoCard,
} from "@/lib/bacheca";
import { PRIORITA, PRIORITA_TESTO, type Priorita } from "@/lib/lavori-store";
import { ComboRicerca, type OpzioneCombo } from "@/components/combo-ricerca";

const TIPI: TipoCard[] = ["progetto", "compito", "comunicazione"];
const TIPI_PLURALE: Record<TipoCard, string> = {
  progetto: "Progetti",
  compito: "Compiti",
  comunicazione: "Comunicazioni",
};

const chip = (acceso: boolean) =>
  cn(
    "rounded-full border px-3 py-1 text-xs font-medium",
    acceso
      ? "border-slate-900 bg-slate-900 text-white"
      : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50",
  );

/** Ci sono filtri diversi da quelli di partenza? (la vista non conta) */
export function filtriAttivi(f: FiltriBacheca): boolean {
  return (
    f.soloMiei ||
    !!f.persona ||
    (Array.isArray(f.cliente) ? f.cliente.length > 0 : !!f.cliente) ||
    f.tipi.length !== FILTRI_VUOTI.tipi.length ||
    !!f.priorita ||
    !!f.testo.trim() ||
    f.tuttiIFatti
  );
}

export function FiltriDellaBacheca({
  filtri,
  onFiltri,
  persone,
  clienti,
  nascondiCliente,
}: {
  filtri: FiltriBacheca;
  onFiltri: (patch: Partial<FiltriBacheca>) => void;
  /** chi si può scegliere in «Persona» */
  persone: OpzioneCombo[];
  /** i clienti che compaiono nelle card (non tutta l'anagrafica) */
  clienti: OpzioneCombo[];
  /** nella scheda di un cliente il cliente è fisso */
  nascondiCliente?: boolean;
}) {
  const cambiaTipo = (t: TipoCard) => {
    const ha = filtri.tipi.includes(t);
    // almeno un tipo resta sempre acceso, se no la bacheca è vuota
    if (ha && filtri.tipi.length === 1) return;
    onFiltri({
      tipi: ha ? filtri.tipi.filter((x) => x !== t) : TIPI.filter((x) => x === t || filtri.tipi.includes(x)),
    });
  };

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <button
        type="button"
        onClick={() => onFiltri({ soloMiei: !filtri.soloMiei })}
        className={chip(filtri.soloMiei)}
      >
        Solo i miei
      </button>

      <select
        aria-label="Persona"
        value={filtri.soloMiei ? "" : filtri.persona}
        disabled={filtri.soloMiei}
        onChange={(e) => onFiltri({ persona: e.target.value })}
        className="rounded-md border border-slate-200 bg-white px-2 py-1 text-xs text-slate-700 disabled:opacity-50"
      >
        <option value="">Persona: tutti</option>
        {persone.map((p) => (
          <option key={p.id} value={p.id}>
            {p.label}
          </option>
        ))}
      </select>

      {!nascondiCliente && (
        <div className="w-52">
          <ComboRicerca
            ariaLabel="Cliente"
            valore={Array.isArray(filtri.cliente) ? (filtri.cliente[0] ?? "") : filtri.cliente}
            opzioni={clienti}
            onChange={(id) => onFiltri({ cliente: id })}
            placeholder="Cliente…"
            etichettaVuoto="Cliente: tutti"
            className="text-xs"
          />
        </div>
      )}

      {TIPI.map((t) => (
        <button
          key={t}
          type="button"
          onClick={() => cambiaTipo(t)}
          title={`Mostra ${TIPO_CARD_LABELS[t].toLowerCase()}`}
          className={chip(filtri.tipi.includes(t))}
        >
          {TIPI_PLURALE[t]}
        </button>
      ))}

      <select
        aria-label="Priorità"
        value={filtri.priorita}
        onChange={(e) => onFiltri({ priorita: e.target.value as Priorita | "" })}
        className="rounded-md border border-slate-200 bg-white px-2 py-1 text-xs text-slate-700"
      >
        <option value="">Priorità: tutte</option>
        {PRIORITA.map((p) => (
          <option key={p} value={p}>
            {PRIORITA_TESTO[p]}
          </option>
        ))}
      </select>

      <input
        type="search"
        aria-label="Cerca nelle card"
        placeholder="Cerca…"
        value={filtri.testo}
        onChange={(e) => onFiltri({ testo: e.target.value })}
        className="w-40 rounded-md border border-slate-200 bg-white px-2 py-1 text-xs"
      />

      {/* COME SI GUARDA (10/12/2026, task D3): era la sola casella
          «Raggruppa per cliente»; ora tre modi, uno alla volta. «Per mese»
          è la roadmap dei progetti del Report con gli stessi filtri.
          (10/12/2026) In più «Calendario»: tutte le card sui giorni della
          loro data, a mese o a settimana. */}
      <div
        role="group"
        aria-label="Vista"
        className="ml-1 flex overflow-hidden rounded-md border border-slate-200 text-xs"
      >
        {(
          [
            [
              "colonne",
              "Colonne",
              !filtri.corsie && !filtri.mesi && !filtri.calendario,
              { corsie: false, mesi: false, calendario: false },
            ],
            [
              "corsie",
              "Per cliente",
              filtri.corsie && !filtri.mesi && !filtri.calendario,
              { corsie: true, mesi: false, calendario: false },
            ],
            ["mesi", "Per mese", filtri.mesi, { corsie: false, mesi: true, calendario: false }],
            [
              "calendario",
              "Calendario",
              filtri.calendario && !filtri.mesi,
              { corsie: false, mesi: false, calendario: true },
            ],
          ] as const
        ).map(([chiave, nome, attiva, patch]) => (
          <button
            key={chiave}
            type="button"
            aria-pressed={attiva}
            onClick={() => onFiltri(patch)}
            className={
              attiva
                ? "bg-slate-900 px-2 py-1 font-medium text-white"
                : "bg-white px-2 py-1 text-slate-600 hover:bg-slate-50"
            }
          >
            {nome}
          </button>
        ))}
      </div>

      {filtriAttivi(filtri) && (
        <button
          type="button"
          onClick={() =>
            onFiltri({
              ...FILTRI_VUOTI,
              corsie: filtri.corsie,
              mesi: filtri.mesi,
              calendario: filtri.calendario,
              // il cliente fisso della scheda non si azzera
              cliente: nascondiCliente ? filtri.cliente : "",
            })
          }
          className="text-xs text-slate-500 underline-offset-2 hover:text-slate-800 hover:underline"
        >
          Azzera i filtri
        </button>
      )}
    </div>
  );
}
