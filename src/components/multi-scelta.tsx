"use client";

// Campo a scelta MULTIPLA con ricerca: si scrive per filtrare l'elenco, si
// clicca per aggiungere, e si può creare una voce nuova al volo.
// Usato per i Settori dell'azienda (una azienda può averne più d'uno).
import { useMemo, useRef, useState } from "react";
import { Plus, X } from "lucide-react";
import { cn } from "@/lib/utils";

export function MultiScelta({
  valori,
  opzioni,
  onChange,
  placeholder = "Scrivi per cercare o aggiungere…",
  vuoto = "Nessuno selezionato",
  ariaLabel,
}: {
  valori: string[];
  opzioni: string[];
  onChange: (v: string[]) => void;
  placeholder?: string;
  vuoto?: string;
  ariaLabel?: string;
}) {
  const [cerca, setCerca] = useState("");
  const [aperto, setAperto] = useState(false);
  const [pos, setPos] = useState<{ left: number; top: number; width: number }>();
  const boxRef = useRef<HTMLDivElement>(null);

  const disponibili = useMemo(() => {
    const q = cerca.trim().toLowerCase();
    return opzioni
      .filter((o) => !valori.includes(o))
      .filter((o) => !q || o.toLowerCase().includes(q));
  }, [opzioni, valori, cerca]);

  const nuovo = cerca.trim();
  const puoCreare =
    nuovo.length > 1 &&
    !opzioni.some((o) => o.toLowerCase() === nuovo.toLowerCase());

  const apri = () => {
    const r = boxRef.current?.getBoundingClientRect();
    if (r) setPos({ left: r.left, top: r.bottom + 2, width: Math.max(r.width, 240) });
    setAperto(true);
  };

  const aggiungi = (v: string) => {
    onChange([...valori, v]);
    setCerca("");
  };

  return (
    <div ref={boxRef} className="relative">
      <div className="flex flex-wrap items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2 py-1.5">
        {valori.map((v) => (
          <span
            key={v}
            className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700"
          >
            {v}
            <button
              type="button"
              onClick={() => onChange(valori.filter((x) => x !== v))}
              aria-label={`Togli ${v}`}
              className="rounded-full p-0.5 text-slate-400 hover:bg-slate-200 hover:text-slate-700"
            >
              <X className="h-3 w-3" />
            </button>
          </span>
        ))}
        <input
          value={cerca}
          onChange={(e) => {
            setCerca(e.target.value);
            if (!aperto) apri();
          }}
          onFocus={apri}
          onBlur={() => setTimeout(() => setAperto(false), 150)}
          onKeyDown={(e) => {
            if (e.key === "Escape") setAperto(false);
            if (e.key === "Enter") {
              e.preventDefault();
              if (disponibili[0]) aggiungi(disponibili[0]);
              else if (puoCreare) aggiungi(nuovo);
            }
            if (e.key === "Backspace" && !cerca && valori.length > 0) {
              onChange(valori.slice(0, -1));
            }
          }}
          aria-label={ariaLabel}
          placeholder={valori.length === 0 ? placeholder : ""}
          className="min-w-[8rem] flex-1 border-0 bg-transparent py-0.5 text-sm outline-none"
        />
      </div>

      {aperto && pos && (
        <div
          style={{ left: pos.left, top: pos.top, width: pos.width }}
          className="fixed z-50 max-h-64 overflow-y-auto rounded-lg border border-slate-200 bg-white py-1 shadow-lg"
        >
          {puoCreare && (
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => aggiungi(nuovo)}
              className="flex w-full items-center gap-1.5 px-3 py-1.5 text-left text-xs font-medium text-emerald-700 hover:bg-emerald-50"
            >
              <Plus className="h-3.5 w-3.5" /> Aggiungi «{nuovo}»
            </button>
          )}
          {disponibili.length === 0 && !puoCreare ? (
            <p className="px-3 py-2 text-xs text-slate-400">
              {valori.length > 0 ? "Nient'altro da scegliere." : vuoto}
            </p>
          ) : (
            disponibili.map((o) => (
              <button
                key={o}
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => aggiungi(o)}
                className={cn(
                  "block w-full px-3 py-1.5 text-left text-xs text-slate-700 hover:bg-slate-50",
                )}
              >
                {o}
              </button>
            ))
          )}
        </div>
      )}
    </div>
  );
}
