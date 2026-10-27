"use client";

// Campo a tendina CON RICERCA: si può scorrere l'elenco oppure scrivere per
// filtrarlo al volo (indispensabile quando le voci diventano tante).
// L'elenco è in posizione fissa sullo schermo, così non viene tagliato quando
// il campo sta dentro una tabella che scorre.
import { useEffect, useMemo, useRef, useState } from "react";
import { ChevronDown, X } from "lucide-react";
import { cn } from "@/lib/utils";

export type OpzioneCombo = { id: string; label: string };

export function ComboRicerca({
  valore,
  opzioni,
  onChange,
  placeholder = "Cerca…",
  etichettaVuoto = "— nessuna —",
  className,
  ariaLabel,
  onCrea,
  etichettaCrea = (t: string) => `➕ Aggiungi «${t}»`,
}: {
  /** id selezionato ("" = nessuno) */
  valore: string;
  opzioni: OpzioneCombo[];
  onChange: (id: string) => void;
  placeholder?: string;
  etichettaVuoto?: string;
  className?: string;
  ariaLabel?: string;
  /** CREARE AL VOLO (27/10/2026): se quello che si scrive non c'è, in fondo
   *  all'elenco compare «➕ Aggiungi …» e si riceve il testo scritto */
  onCrea?: (testo: string) => void;
  etichettaCrea?: (testo: string) => string;
}) {
  const [aperto, setAperto] = useState(false);
  const [cerca, setCerca] = useState("");
  const [evidenziata, setEvidenziata] = useState(0);
  const [pos, setPos] = useState<{ left: number; top: number; width: number }>();
  const campoRef = useRef<HTMLDivElement>(null);
  const elencoRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const selezionata = opzioni.find((o) => o.id === valore);

  const filtrate = useMemo(() => {
    const q = cerca.trim().toLowerCase();
    if (!q) return opzioni;
    return opzioni.filter((o) => o.label.toLowerCase().includes(q));
  }, [opzioni, cerca]);

  // Posizione dell'elenco: calcolata dal campo, aggiornata se si scorre.
  const aggiornaPos = () => {
    const r = campoRef.current?.getBoundingClientRect();
    if (!r) return;
    setPos({ left: r.left, top: r.bottom + 2, width: Math.max(r.width, 220) });
  };

  useEffect(() => {
    if (!aperto) return;
    aggiornaPos();
    const chiudi = () => setAperto(false);
    // ⚠️ SCORRERE L'ELENCO NON DEVE CHIUDERLO (01/09/2026). L'ascoltatore
    // stava «in cattura», quindi vedeva OGNI scorrimento del documento —
    // compreso quello dentro alla tendina: bastava girare la rotellina
    // sull'elenco delle aziende e si richiudeva in faccia.
    // Adesso: se a scorrere è la tendina, non succede niente; se scorre la
    // pagina, l'elenco SEGUE il campo invece di sparire.
    const suScroll = (e: Event) => {
      const dove = e.target as Node | null;
      if (dove && elencoRef.current?.contains(dove)) return;
      aggiornaPos();
    };
    window.addEventListener("resize", chiudi);
    window.addEventListener("scroll", suScroll, true);
    return () => {
      window.removeEventListener("resize", chiudi);
      window.removeEventListener("scroll", suScroll, true);
    };
  }, [aperto]);

  const apri = () => {
    setCerca("");
    setEvidenziata(0);
    setAperto(true);
    aggiornaPos();
    setTimeout(() => inputRef.current?.focus(), 0);
  };

  // si può creare se c'è del testo e nessuna voce si chiama esattamente così
  const testoNuovo = cerca.trim();
  const puoCreare =
    !!onCrea &&
    testoNuovo.length >= 2 &&
    !opzioni.some((o) => o.label.trim().toLowerCase() === testoNuovo.toLowerCase());
  const crea = () => {
    setAperto(false);
    setCerca("");
    onCrea?.(testoNuovo);
  };

  const scegli = (id: string) => {
    onChange(id);
    setAperto(false);
    setCerca("");
  };

  return (
    <div ref={campoRef} className={cn("relative", className)}>
      {/* Chiuso: mostra la voce scelta. Aperto: diventa campo di ricerca. */}
      {!aperto ? (
        <button
          type="button"
          onClick={apri}
          aria-label={ariaLabel}
          className="flex w-full items-center gap-1 rounded-md border border-slate-200 bg-white px-1.5 py-1 text-left text-xs text-slate-700 hover:bg-slate-50"
        >
          <span
            className={cn(
              "min-w-0 flex-1 truncate",
              !selezionata && "text-slate-400",
            )}
          >
            {selezionata ? selezionata.label : etichettaVuoto}
          </span>
          {selezionata && (
            <span
              role="button"
              tabIndex={-1}
              aria-label="Rimuovi"
              onClick={(e) => {
                e.stopPropagation();
                onChange("");
              }}
              className="shrink-0 rounded p-0.5 text-slate-300 hover:bg-slate-100 hover:text-slate-600"
            >
              <X className="h-3 w-3" />
            </span>
          )}
          <ChevronDown className="h-3.5 w-3.5 shrink-0 text-slate-400" />
        </button>
      ) : (
        <input
          ref={inputRef}
          value={cerca}
          onChange={(e) => {
            setCerca(e.target.value);
            setEvidenziata(0);
          }}
          onBlur={() => setTimeout(() => setAperto(false), 150)}
          onKeyDown={(e) => {
            if (e.key === "Escape") setAperto(false);
            if (e.key === "ArrowDown") {
              e.preventDefault();
              setEvidenziata((i) => Math.min(i + 1, filtrate.length - 1));
            }
            if (e.key === "ArrowUp") {
              e.preventDefault();
              setEvidenziata((i) => Math.max(i - 1, 0));
            }
            if (e.key === "Enter") {
              e.preventDefault();
              const scelta = filtrate[evidenziata];
              if (scelta) scegli(scelta.id);
              else if (puoCreare) crea();
            }
          }}
          placeholder={placeholder}
          className="w-full rounded-md border border-slate-900 bg-white px-1.5 py-1 text-xs text-slate-800 outline-none"
        />
      )}

      {aperto && pos && (
        <div
          ref={elencoRef}
          style={{ left: pos.left, top: pos.top, width: pos.width }}
          // TRASCINANDO LA BARRA DI SCORRIMENTO il campo perdeva il fuoco e
          // l'elenco si chiudeva a metà gesto: qui si impedisce.
          onMouseDown={(e) => e.preventDefault()}
          className="fixed z-50 max-h-64 overflow-y-auto rounded-lg border border-slate-200 bg-white py-1 shadow-lg"
        >
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => scegli("")}
            className="block w-full px-3 py-1.5 text-left text-xs text-slate-500 hover:bg-slate-50"
          >
            {etichettaVuoto}
          </button>
          {filtrate.length === 0 && !puoCreare ? (
            <p className="px-3 py-2 text-xs text-slate-400">
              Nessun risultato per «{cerca}»
            </p>
          ) : (
            filtrate.map((o, i) => (
              <button
                key={o.id}
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onMouseEnter={() => setEvidenziata(i)}
                onClick={() => scegli(o.id)}
                className={cn(
                  "block w-full px-3 py-1.5 text-left text-xs",
                  i === evidenziata ? "bg-slate-100" : "hover:bg-slate-50",
                  o.id === valore
                    ? "font-semibold text-slate-900"
                    : "text-slate-700",
                )}
              >
                {o.label}
              </button>
            ))
          )}
          {puoCreare && (
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={crea}
              className="block w-full border-t border-slate-100 px-3 py-1.5 text-left text-xs font-medium text-emerald-700 hover:bg-emerald-50"
            >
              {etichettaCrea(testoNuovo)}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
