"use client";

// 🗂️ LA FINESTRA DOPO UNO SPOSTAMENTO (09/12/2026, task A5 del piano).
// Quando `spostamento()` (lib/bacheca) non sposta subito la card, qui si
// spiega perché e cosa fare:
//  · conferma — «ha ancora N step aperti su M»: Sì / Annulla;
//  · rifiuto  — non si sposta, e si dice dove farlo (con «Apri nella
//               scheda cliente» se è un progetto; era la Sveglia, tolta
//               il 10/12/2026);
//  · apri     — si fa da un'altra pagina (il compito si conclude dal
//               calendario, con check-list e ore effettive).
import { useEffect } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import type { CardBacheca, EsitoSpostamento } from "@/lib/bacheca";
import { useApriProgetto } from "@/lib/apri-progetto";

export function EsitoDelloSpostamento({
  esito,
  card,
  onChiudi,
}: {
  /** mai «ok»: quello si applica subito, senza finestra */
  esito: Exclude<EsitoSpostamento, { tipo: "ok" }>;
  card: CardBacheca;
  onChiudi: () => void;
}) {
  const router = useRouter();
  const apriProgetto = useApriProgetto();

  // Esc = chiudi
  useEffect(() => {
    const tasto = (e: KeyboardEvent) => {
      if (e.key === "Escape") onChiudi();
    };
    window.addEventListener("keydown", tasto);
    return () => window.removeEventListener("keydown", tasto);
  }, [onChiudi]);

  if (typeof document === "undefined") return null;

  const titolo =
    esito.tipo === "conferma"
      ? "Spostare la card?"
      : esito.tipo === "rifiuto"
        ? "Non si può spostare da qui"
        : "Si fa da un'altra pagina";
  const messaggio = "messaggio" in esito ? esito.messaggio : undefined;
  const apri = () => {
    onChiudi();
    if (esito.tipo !== "apri") return;
    if (esito.evento === "sveglia") apriProgetto(esito.id);
    else if (esito.href) router.push(esito.href);
  };

  const bottone =
    "rounded-md px-3 py-1.5 text-sm font-medium";
  const secondario = `${bottone} border border-slate-200 bg-white text-slate-700 hover:bg-slate-50`;
  const primario = `${bottone} bg-emerald-600 text-white hover:bg-emerald-700`;

  return createPortal(
    <div
      className="fixed inset-0 z-[70] grid place-items-center bg-slate-900/40 p-4"
      onClick={onChiudi}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={titolo}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md space-y-3 rounded-xl border border-slate-200 bg-white p-4 text-sm shadow-xl"
      >
        <p className="font-semibold text-slate-900">{titolo}</p>
        <p className="text-slate-500">{card.titolo}</p>
        {messaggio && <p className="text-slate-700">{messaggio}</p>}
        <div className="flex flex-wrap justify-end gap-2 pt-1">
          {esito.tipo === "conferma" && (
            <>
              <button type="button" onClick={onChiudi} className={secondario}>
                Annulla
              </button>
              <button
                type="button"
                autoFocus
                onClick={() => {
                  esito.azione();
                  onChiudi();
                }}
                className={primario}
              >
                Sì, sposta
              </button>
            </>
          )}
          {esito.tipo === "rifiuto" && (
            <>
              {card.tipo === "progetto" && (
                <button
                  type="button"
                  onClick={() => {
                    onChiudi();
                    apriProgetto(card.id);
                  }}
                  className={secondario}
                >
                  Apri nella scheda cliente
                </button>
              )}
              <button type="button" autoFocus onClick={onChiudi} className={primario}>
                Ho capito
              </button>
            </>
          )}
          {esito.tipo === "apri" && (
            <>
              <button type="button" onClick={onChiudi} className={secondario}>
                Annulla
              </button>
              <button type="button" autoFocus onClick={apri} className={primario}>
                {esito.evento === "sveglia" ? "Apri nella scheda cliente" : "Apri il calendario"}
              </button>
            </>
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}
