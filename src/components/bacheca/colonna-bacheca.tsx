"use client";

// 🗂️ UNA COLONNA DELLA BACHECA (09/12/2026, task A5 del piano): Da fare,
// In corso o Fatto. È anche la zona dove si lascia una card trascinata,
// con lo stesso gesto della lavagna delle trattative (`zona`/`lascia` di
// components/vendite/lavagna-trattative.tsx).
//
// Le colonne possono essere lunghe (centinaia di progetti per la Proprietà):
// se ne disegnano poche alla volta, con «Mostra altre N» in fondo. Niente
// librerie di scorrimento.
// (10/12/2026, richiesta in _plan/todo.md) Da 50 a 10 card per volta: la
// pagina si apre più in fretta e il pulsante in fondo a ogni colonna
// mostra le 10 successive.
import { useState } from "react";
import { cn } from "@/lib/utils";
import {
  COLONNA_LABELS,
  GIORNI_FATTO,
  type CardBacheca,
  type ColonnaBacheca,
} from "@/lib/bacheca";
import { CardDellaBacheca, type AzioniCard } from "@/components/bacheca/card-bacheca";

/** Quante card si disegnano per volta in una colonna. */
export const PER_VOLTA = 10;

/** Il colore del titolo di ogni colonna, come nel mock. */
export const COLORE_COLONNA: Record<ColonnaBacheca, string> = {
  da_fare: "text-slate-800",
  in_corso: "text-amber-700",
  fatto: "text-emerald-700",
};

/**
 * Le proprietà per far diventare un riquadro una zona di rilascio. `sopra`
 * dice se la card trascinata ci sta passando sopra (per colorarla).
 */
//
// (10/12/2026) La card trascinata si riconosce anche da `dataTransfer`
// (la chiave che la card ci scrive partendo), non solo da `trascino`:
// `trascino` è uno stato React e arriva al ridisegno successivo, quindi con
// un gesto rapido il primo passaggio sopra la colonna lo trovava ancora
// vuoto, il browser non permetteva il rilascio e la card tornava indietro
// senza dire niente. L'hanno trovato i test con Playwright (A-V).
export function useZonaRilascio(
  trascino: string,
  onLascia: (chiave: string) => void,
): { sopra: boolean; zona: React.HTMLAttributes<HTMLElement> } {
  const [sopra, setSopra] = useState(false);
  return {
    sopra,
    zona: {
      onDragOver: (e) => {
        if (!trascino && !e.dataTransfer.types.includes("text/plain")) return;
        e.preventDefault();
        if (!sopra) setSopra(true);
      },
      onDragLeave: () => setSopra(false),
      onDrop: (e) => {
        e.preventDefault();
        setSopra(false);
        onLascia(e.dataTransfer.getData("text/plain") || trascino);
      },
    },
  };
}

export function ColonnaDellaBacheca({
  colonna,
  card,
  nomi,
  azioni,
  trascino,
  onLascia,
  tuttiIFatti,
  onTuttiIFatti,
}: {
  colonna: ColonnaBacheca;
  card: CardBacheca[];
  nomi: Map<string, string>;
  azioni: AzioniCard;
  /** la chiave della card che si sta trascinando ("" = nessuna) */
  trascino: string;
  onLascia: (verso: ColonnaBacheca, chiave: string) => void;
  tuttiIFatti: boolean;
  onTuttiIFatti: (tutti: boolean) => void;
}) {
  const [quante, setQuante] = useState(PER_VOLTA);
  const { sopra, zona } = useZonaRilascio(trascino, (chiave) => onLascia(colonna, chiave));
  const visibili = card.slice(0, quante);
  const altre = card.length - visibili.length;

  return (
    <section
      {...zona}
      aria-label={COLONNA_LABELS[colonna]}
      className={cn(
        "flex min-w-0 flex-col rounded-xl bg-slate-100 p-2 transition-colors",
        sopra && "bg-emerald-50 ring-2 ring-emerald-300",
      )}
    >
      <header className="mb-2 flex items-baseline justify-between gap-2 px-1">
        <h2 className={cn("text-sm font-semibold", COLORE_COLONNA[colonna])}>
          {COLONNA_LABELS[colonna]}
          {colonna === "fatto" && !tuttiIFatti && (
            <span className="font-normal text-slate-500">
              {" "}
              · ultime {GIORNI_FATTO / 7} settimane
            </span>
          )}
        </h2>
        <span className="text-xs tabular-nums text-slate-500">{card.length}</span>
      </header>

      <div className="space-y-1.5">
        {visibili.map((c) => (
          <CardDellaBacheca
            key={c.chiave}
            card={c}
            nomi={nomi}
            azioni={azioni}
            trascinata={trascino === c.chiave}
          />
        ))}
        {card.length === 0 && (
          <p className="rounded-lg border border-dashed border-slate-300 px-2 py-6 text-center text-xs text-slate-400">
            Niente qui
          </p>
        )}
      </div>

      {altre > 0 && (
        <button
          type="button"
          onClick={() => setQuante((q) => q + PER_VOLTA)}
          className="mt-2 rounded-md py-1 text-xs font-medium text-slate-600 hover:bg-white"
        >
          Mostra altre {Math.min(altre, PER_VOLTA)}
          {altre > PER_VOLTA && <span className="text-slate-400"> (di {altre})</span>}
        </button>
      )}

      {colonna === "fatto" && (
        <button
          type="button"
          onClick={() => onTuttiIFatti(!tuttiIFatti)}
          className="mt-2 text-xs text-slate-500 underline-offset-2 hover:text-slate-800 hover:underline"
        >
          {tuttiIFatti
            ? `Solo le ultime ${GIORNI_FATTO / 7} settimane`
            : "Mostra tutti i fatti"}
        </button>
      )}
    </section>
  );
}
