"use client";

// LE AREE OPERATIVE DA SCEGLIERE (25/11/2026, richiesta dell'utente: «un
// blocco ogni volta che si registra un contatto o un'azienda in modo tale da
// legarlo almeno a un'area»). Un pezzo solo per tutti i moduli: le aree come
// pulsanti da accendere, «Tutte» con un clic, e la scritta rossa finché non
// ce n'è almeno una.
import { cn } from "@/lib/utils";
import { areeTutte, useAreeOperative } from "@/lib/aree-operative-store";

/** Il messaggio da mostrare se manca l'area (null se va bene). Se in
 *  Super Admin non c'è ancora nessuna area, non si blocca niente. */
export function erroreAree(aree: string[] | undefined): string | null {
  if (areeTutte().length === 0) return null;
  return (aree ?? []).length === 0
    ? "Scegli almeno un'area operativa (o «Tutte»)."
    : null;
}

export function SceltaAree({
  value,
  onChange,
  mostraErrore,
  compatta,
}: {
  value: string[];
  onChange: (aree: string[]) => void;
  /** dopo un tentativo di salvare senza aree: il riquadro diventa rosso */
  mostraErrore?: boolean;
  /** nei moduli piccoli (contatto al volo): senza la spiegazione */
  compatta?: boolean;
}) {
  const elenco = useAreeOperative();
  const tutte = elenco.length > 0 && elenco.every((a) => value.includes(a.id));
  const manca = mostraErrore && value.length === 0;
  return (
    <div
      className={cn(
        "rounded-md",
        manca && "bg-red-50 p-1.5 ring-1 ring-red-300",
      )}
    >
      <span className="mb-1 block text-xs font-medium text-slate-500">
        Aree operative <span className="text-red-600">*</span>
        {!compatta && (
          <span className="text-slate-400"> (almeno una: per le newsletter mirate)</span>
        )}
      </span>
      <div className="flex flex-wrap items-center gap-1">
        <button
          type="button"
          onClick={() => onChange(tutte ? [] : elenco.map((a) => a.id))}
          className={cn(
            "rounded-full border px-2.5 py-0.5 text-xs font-semibold",
            tutte
              ? "border-slate-900 bg-slate-900 text-white"
              : "border-slate-300 bg-white text-slate-700 hover:border-slate-500",
          )}
        >
          {tutte ? "✓ Tutte" : "Tutte"}
        </button>
        {elenco.map((a) => {
          const attiva = value.includes(a.id);
          return (
            <button
              key={a.id}
              type="button"
              onClick={() =>
                onChange(attiva ? value.filter((x) => x !== a.id) : [...value, a.id])
              }
              className={cn(
                "rounded-full border px-2.5 py-0.5 text-xs font-medium",
                attiva
                  ? "border-blue-700 bg-blue-700 text-white"
                  : "border-slate-200 bg-white text-slate-600 hover:border-slate-400",
              )}
            >
              {a.nome}
            </button>
          );
        })}
        {elenco.length === 0 && (
          <span className="text-[11px] text-slate-400">
            Nessuna area ancora: si creano in Super Admin → Aree operative.
          </span>
        )}
      </div>
      {manca && (
        <p className="mt-1 text-[11px] font-medium text-red-700">
          Scegli almeno un&apos;area operativa (o «Tutte»).
        </p>
      )}
    </div>
  );
}
