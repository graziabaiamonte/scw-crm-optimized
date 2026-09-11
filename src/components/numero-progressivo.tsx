"use client";

// La colonna "Codice" degli elenchi anagrafici: uguale in Aziende, Contatti e
// Prodotti/Servizi. Il codice lo assegna il CRM da solo (progressivi-store):
// sigla dell'anagrafica + numero progressivo, es. AZ-0014.
import type { Colonna } from "@/components/lista-tabella";
import { formattaCodice, type Registro } from "@/lib/progressivi-store";

export function colonnaNumero<T extends { id: string }>(
  registro: Registro,
  numeri: Record<string, number>,
  /** dove esiste già un codice (es. il listino servizi) serve distinguerli */
  label = "Codice",
): Colonna<T> {
  return {
    key: "numero",
    label,
    larghezza: "w-24",
    filtro: (r) => formattaCodice(registro, numeri[r.id]),
    // si ordina per NUMERO, non per come è scritto: così l'elenco va
    // 1, 2, 3 … e non 1, 10, 100
    ordina: (r) => numeri[r.id] ?? null,
    render: (r) => (
      <span
        className="font-mono text-xs text-slate-400"
        title="Codice progressivo assegnato dal CRM"
      >
        {formattaCodice(registro, numeri[r.id])}
      </span>
    ),
  };
}

/** Il codice mostrato dentro una scheda, accanto al titolo. */
export function BadgeNumero({
  registro,
  n,
}: {
  registro: Registro;
  n?: number;
}) {
  if (!n) return null;
  return (
    <span
      className="rounded-md bg-slate-100 px-1.5 py-0.5 font-mono text-xs font-medium text-slate-500"
      title="Codice progressivo assegnato dal CRM"
    >
      {formattaCodice(registro, n)}
    </span>
  );
}
