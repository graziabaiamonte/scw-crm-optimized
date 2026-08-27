"use client";

// Lista tabellare stile vtenext, riusabile da tutte le voci di menu:
// filtro per colonna, azioni per riga (apri/modifica, elimina), paginazione.
import { useMemo, useState } from "react";
import { Pencil, X, ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";

export type Colonna<T> = {
  key: string;
  label: string;
  render: (r: T) => React.ReactNode;
  filtro?: (r: T) => string; // se presente, la colonna ha la casella di filtro
  larghezza?: string; // classe tailwind opzionale (es. "w-40")
};

export function ListaTabella<T extends { id: string }>({
  righe,
  colonne,
  onApri,
  azioni,
  onElimina,
  perPagina = 15,
  vuoto = "Nessun elemento.",
}: {
  righe: T[];
  colonne: Colonna<T>[];
  onApri?: (r: T) => void;
  /** Azioni IN PIÙ nella colonna Azione, tra la matita e la X (es. Duplica). */
  azioni?: (r: T) => React.ReactNode;
  onElimina?: (r: T) => void;
  perPagina?: number;
  vuoto?: string;
}) {
  const [filtri, setFiltri] = useState<Record<string, string>>({});
  const [pagina, setPagina] = useState(1);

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

  const pagine = Math.max(1, Math.ceil(filtrate.length / perPagina));
  const pag = Math.min(pagina, pagine);
  const visibili = filtrate.slice((pag - 1) * perPagina, pag * perPagina);
  const da = filtrate.length === 0 ? 0 : (pag - 1) * perPagina + 1;
  const a = Math.min(pag * perPagina, filtrate.length);

  const setFiltro = (key: string, v: string) => {
    setFiltri((f) => ({ ...f, [key]: v }));
    setPagina(1);
  };

  return (
    <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
      {/* Barra info + paginazione */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-3 py-2 text-xs text-slate-500">
        <span>
          Visualizzando da {da} a {a} di {filtrate.length}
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
              {colonne.map((c) => (
                <th
                  key={c.key}
                  className={cn("px-2 py-2 font-medium", c.larghezza)}
                >
                  {c.label}
                </th>
              ))}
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
              visibili.map((r) => (
                <tr
                  key={r.id}
                  className="border-b border-slate-50 hover:bg-slate-50/60"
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
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
