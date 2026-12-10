"use client";

// Lista tabellare stile vtenext, riusabile da tutte le voci di menu:
// filtro per colonna, azioni per riga (apri/modifica, elimina), paginazione.
import { Fragment, useMemo, useState } from "react";
import {
  Pencil,
  X,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  ChevronDown,
  ChevronsUpDown,
} from "lucide-react";
import { cn } from "@/lib/utils";

export type Colonna<T> = {
  key: string;
  label: string;
  render: (r: T) => React.ReactNode;
  filtro?: (r: T) => string; // se presente, la colonna ha la casella di filtro
  larghezza?: string; // classe tailwind opzionale (es. "w-40")
  /**
   * ORDINAMENTO (11/09/2026, richiesta dell'utente: «dacci la possibilità
   * nelle liste di dare anche un ordine»). Il valore con cui si mette in
   * fila questa colonna: un numero per i soldi e i conteggi, una data per
   * le scadenze, un testo per i nomi. Senza indicazione si ordina per il
   * testo del `filtro`; una colonna senza né l'uno né l'altro non si
   * ordina (le pastiglie, i pulsanti).
   */
  ordina?: (r: T) => string | number | Date | null | undefined;
  /** vero = questa colonna non si ordina, nemmeno avendo il filtro */
  nonOrdinabile?: boolean;
};

type Verso = "su" | "giu";

export function ListaTabella<T extends { id: string }>({
  righe,
  colonne,
  onApri,
  azioni,
  onElimina,
  perPagina = 15,
  vuoto = "Nessun elemento.",
  dettaglio,
}: {
  righe: T[];
  colonne: Colonna<T>[];
  onApri?: (r: T) => void;
  /** Azioni IN PIÙ nella colonna Azione, tra la matita e la X (es. Duplica). */
  azioni?: (r: T) => React.ReactNode;
  onElimina?: (r: T) => void;
  perPagina?: number;
  vuoto?: string;
  /**
   * LA RIGA CHE SI APRE (10/12/2026, per i progetti della scheda cliente):
   * se restituisce qualcosa, sotto la riga compare una cella larga quanto
   * tutta la tabella con quel contenuto (una fisarmonica). Chi non la
   * passa non vede nessuna differenza.
   */
  dettaglio?: (r: T) => React.ReactNode;
}) {
  const [filtri, setFiltri] = useState<Record<string, string>>({});
  const [pagina, setPagina] = useState(1);
  // nessun ordine scelto = l'ordine naturale dell'elenco (il più recente in
  // cima, di solito): ci si torna al terzo click sull'intestazione
  const [ordine, setOrdine] = useState<{ key: string; verso: Verso } | null>(
    null,
  );

  const filtrate = useMemo(() => {
    const attivi = colonne.filter(
      (c) => c.filtro && (filtri[c.key] ?? "").trim() !== "",
    );
    if (attivi.length === 0) return righe;
    return righe.filter((r) =>
      attivi.every((c) =>
        c
          .filtro!(r)
          .toLowerCase()
          .includes(filtri[c.key].trim().toLowerCase()),
      ),
    );
  }, [righe, colonne, filtri]);

  // Il valore ordinabile di una colonna: quello dichiarato, altrimenti il
  // testo del filtro. `null` vuol dire «vuoto» e va sempre in fondo.
  const valoreDi = (c: Colonna<T>, r: T) => {
    const v = c.ordina ? c.ordina(r) : c.filtro?.(r);
    if (v == null || v === "") return null;
    return v instanceof Date ? v.getTime() : v;
  };

  const ordinate = useMemo(() => {
    if (!ordine) return filtrate;
    const c = colonne.find((x) => x.key === ordine.key);
    if (!c) return filtrate;
    const segno = ordine.verso === "su" ? 1 : -1;
    // si ordina una COPIA: l'elenco che arriva non è nostro.
    return [...filtrate].sort((x, y) => {
      const a = valoreDi(c, x);
      const b = valoreDi(c, y);
      // i vuoti stanno in fondo in tutti e due i versi: una casella non
      // compilata non deve prendersi la cima quando si ordina al contrario
      if (a === null && b === null) return 0;
      if (a === null) return 1;
      if (b === null) return -1;
      if (typeof a === "number" && typeof b === "number")
        return (a - b) * segno;
      // «numeric» mette 10 dopo 9 anche dentro al testo (PREV-0009 →
      // PREV-0010), e le maiuscole non contano
      return (
        String(a).localeCompare(String(b), "it", {
          numeric: true,
          sensitivity: "base",
        }) * segno
      );
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filtrate, colonne, ordine]);

  const pagine = Math.max(1, Math.ceil(ordinate.length / perPagina));
  const pag = Math.min(pagina, pagine);
  const visibili = ordinate.slice((pag - 1) * perPagina, pag * perPagina);
  const da = ordinate.length === 0 ? 0 : (pag - 1) * perPagina + 1;
  const a = Math.min(pag * perPagina, ordinate.length);

  // un click ordina dal più piccolo, un altro dal più grande, il terzo
  // rimette l'elenco com'era
  const cambiaOrdine = (key: string) => {
    setOrdine((o) =>
      o?.key !== key
        ? { key, verso: "su" }
        : o.verso === "su"
          ? { key, verso: "giu" }
          : null,
    );
    setPagina(1);
  };

  const setFiltro = (key: string, v: string) => {
    setFiltri((f) => ({ ...f, [key]: v }));
    setPagina(1);
  };

  return (
    <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
      {/* Barra info + paginazione */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-3 py-2 text-xs text-slate-500">
        <span>
          Visualizzando da {da} a {a} di {ordinate.length}
        </span>
        <span className="inline-flex items-center gap-1">
          <button
            type="button"
            onClick={() => setPagina(Math.max(1, pag - 1))}
            disabled={pag <= 1}
            aria-label="Pagina precedente"
            className="grid h-6 w-6 place-items-center rounded border border-slate-200 disabled:opacity-30"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
          </button>
          Pagina {pag} di {pagine}
          <button
            type="button"
            onClick={() => setPagina(Math.min(pagine, pag + 1))}
            disabled={pag >= pagine}
            aria-label="Pagina successiva"
            className="grid h-6 w-6 place-items-center rounded border border-slate-200 disabled:opacity-30"
          >
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
        </span>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-slate-100 bg-slate-50 text-left text-xs text-slate-500">
              {(onApri || azioni || onElimina) && (
                <th className="w-16 px-2 py-2 font-medium">Azione</th>
              )}
              {colonne.map((c) => {
                // si ordina se la colonna sa dire un valore: quello
                // dichiarato o, in mancanza, il testo del filtro
                const ordinabile = !c.nonOrdinabile && !!(c.ordina || c.filtro);
                const attiva = ordine?.key === c.key;
                return (
                  <th
                    key={c.key}
                    aria-sort={
                      attiva
                        ? ordine!.verso === "su"
                          ? "ascending"
                          : "descending"
                        : "none"
                    }
                    className={cn("px-2 py-2 font-medium", c.larghezza)}
                  >
                    {ordinabile ? (
                      <button
                        type="button"
                        onClick={() => cambiaOrdine(c.key)}
                        title={
                          attiva && ordine!.verso === "giu"
                            ? "Rimetti l'elenco com'era"
                            : `Ordina per ${c.label}`
                        }
                        className={cn(
                          "group inline-flex w-full items-center gap-1 text-left font-medium hover:text-slate-800",
                          attiva && "text-slate-800",
                        )}
                      >
                        {c.label}
                        {attiva ? (
                          ordine!.verso === "su" ? (
                            <ChevronUp className="h-3 w-3 shrink-0" />
                          ) : (
                            <ChevronDown className="h-3 w-3 shrink-0" />
                          )
                        ) : (
                          // la doppia freccetta si vede solo passandoci
                          // sopra: l'intestazione resta pulita
                          <ChevronsUpDown className="h-3 w-3 shrink-0 opacity-0 transition-opacity group-hover:opacity-40" />
                        )}
                      </button>
                    ) : (
                      c.label
                    )}
                  </th>
                );
              })}
            </tr>
            {/* Riga dei filtri per colonna */}
            <tr className="border-b border-slate-100">
              {(onApri || azioni || onElimina) && <td className="px-2 py-1" />}
              {colonne.map((c) => (
                <td key={c.key} className="px-2 py-1">
                  {c.filtro && (
                    <input
                      value={filtri[c.key] ?? ""}
                      onChange={(e) => setFiltro(c.key, e.target.value)}
                      aria-label={`Filtra ${c.label}`}
                      className="w-full rounded-md border border-slate-200 px-2 py-1 text-xs"
                    />
                  )}
                </td>
              ))}
            </tr>
          </thead>
          <tbody>
            {visibili.length === 0 ? (
              <tr>
                <td
                  colSpan={colonne.length + 1}
                  className="px-3 py-8 text-center text-sm text-slate-400"
                >
                  {vuoto}
                </td>
              </tr>
            ) : (
              visibili.map((r) => {
                const sotto = dettaglio?.(r);
                const aperta = sotto != null && sotto !== false;
                return (
                <Fragment key={r.id}>
                <tr
                  className={cn(
                    "border-b border-slate-50 hover:bg-slate-50/60",
                    aperta && "border-b-0 bg-slate-50/60",
                  )}
                >
                  {(onApri || azioni || onElimina) && (
                    <td className="px-2 py-2">
                      <span className="inline-flex items-center gap-1">
                        {onApri && (
                          <button
                            type="button"
                            onClick={() => onApri(r)}
                            aria-label="Apri / modifica"
                            className="grid h-6 w-6 place-items-center rounded text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                        )}
                        {azioni?.(r)}
                        {onElimina && (
                          <button
                            type="button"
                            onClick={() => onElimina(r)}
                            aria-label="Elimina"
                            className="grid h-6 w-6 place-items-center rounded text-slate-400 hover:bg-red-50 hover:text-red-600"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </span>
                    </td>
                  )}
                  {colonne.map((c) => (
                    <td key={c.key} className="px-2 py-2 align-middle">
                      {c.render(r)}
                    </td>
                  ))}
                </tr>
                {aperta && (
                  <tr className="border-b border-slate-200">
                    <td
                      colSpan={colonne.length + (onApri || azioni || onElimina ? 1 : 0)}
                      className="bg-slate-50/60 px-3 pb-3 pt-1"
                    >
                      {sotto}
                    </td>
                  </tr>
                )}
                </Fragment>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
