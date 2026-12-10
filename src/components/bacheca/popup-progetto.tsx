"use client";

// 🗂️ IL POPUP DEL PROGETTO (10/12/2026, richiesta dell'utente). Cliccando
// una card progetto della Bacheca si apre qui, al centro, tutto il progetto:
// le «macrotask» (le sezioni, per esempio 1. Check-list di avvio,
// 2. Rilievo IT e sicurezza…) e dentro ognuna i «sottotask» (gli step).
// Prima lo stesso clic apriva la Sveglia in alto.
// LAVORABILE (10/12/2026): la sveglia non c'è più, quindi qui dentro ci
// sono gli stessi pezzi della linguetta Progetti del cliente
// (`AzioniProgetto` e `DettaglioProgetto`): si cambia lo stato e la
// consegna, si spuntano gli step, si accende il timer e si segnano le ore.
//
// Il progetto si legge dall'archivio dei lavori a ogni disegno (lo passa la
// Bacheca): se un collega spunta uno step, il popup si aggiorna da solo.
import { useEffect } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { X } from "lucide-react";
import type { CardBacheca } from "@/lib/bacheca";
import type { Lavoro } from "@/lib/lavori-store";
import { AzioniProgetto, DettaglioProgetto } from "@/components/progetto-lavoro";
import { hrefProgetto } from "@/lib/apri-progetto";
import { useContatti } from "@/lib/contatti-store";
import { NoteDelProgetto } from "@/components/note-avanzamento";
import { cn } from "@/lib/utils";

const SEGNALE: Record<NonNullable<CardBacheca["segnale"]>, string> = {
  bloccato: "Bloccato",
  attesa_cliente: "In attesa del cliente",
};

export function PopupProgetto({
  lavoro,
  card,
  onChiudi,
}: {
  lavoro: Lavoro;
  /** la card della Bacheca: avanzamento, scadenza e segnale già calcolati */
  card: CardBacheca;
  onChiudi: () => void;
}) {
  const contatti = useContatti();
  const scheda = hrefProgetto(lavoro, contatti);
  // Esc = chiudi, ma non se sopra c'è un'altra finestra (la nota di uno
  // step si apre marcata data-sopra-tendine: il suo Esc chiude solo lei)
  useEffect(() => {
    const tasto = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !document.querySelector("[data-sopra-tendine]")) onChiudi();
    };
    window.addEventListener("keydown", tasto);
    return () => window.removeEventListener("keydown", tasto);
  }, [onChiudi]);

  if (typeof document === "undefined") return null;

  const av = card.avanzamento ?? { fatti: 0, totali: 0 };
  const pct = av.totali ? Math.round((av.fatti / av.totali) * 100) : 0;
  const scadenza = card.scadenza ? new Date(card.scadenza).toLocaleDateString("it-IT") : "—";
  const bottone = "rounded-md px-3 py-1.5 text-sm font-medium";

  return createPortal(
    <div
      className="fixed inset-0 z-[70] grid place-items-center bg-slate-900/40 p-2 sm:p-4"
      onClick={onChiudi}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={card.titolo}
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[92vh] w-full max-w-2xl flex-col rounded-xl border border-slate-200 bg-white text-sm shadow-xl"
      >
        <header className="flex items-start justify-between gap-3 border-b border-slate-200 px-4 py-3">
          <div className="min-w-0 space-y-1">
            {card.clienteNome && (
              <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
                {card.clienteNome}
              </p>
            )}
            <h2 className="text-base font-semibold text-slate-900">{card.titolo}</h2>
            {card.segnale && (
              <span className="inline-block rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-medium text-amber-900">
                {SEGNALE[card.segnale]}
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={onChiudi}
            aria-label="Chiudi"
            className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-5 w-5" />
          </button>
        </header>

        <div className="flex-1 space-y-3 overflow-y-auto px-4 py-3">
          <div className="grid grid-cols-3 gap-2">
            {[
              ["Avanzamento", `${pct}%`],
              ["Step fatti", `${av.fatti} di ${av.totali}`],
              ["Scadenza", scadenza],
            ].map(([t, v]) => (
              <div key={t} className="rounded-lg bg-slate-50 px-2 py-1.5">
                <p className="text-[10px] uppercase tracking-wide text-slate-500">{t}</p>
                <p className="text-sm font-semibold tabular-nums text-slate-800">{v}</p>
              </div>
            ))}
          </div>
          <NoteDelProgetto lavoro={lavoro} />
          <AzioniProgetto l={lavoro} />
          <DettaglioProgetto l={lavoro} />
        </div>

        <footer className="flex flex-wrap justify-end gap-2 border-t border-slate-200 px-4 py-3">
          {scheda.startsWith("/vendita/") && (
            <Link
              href={scheda}
              onClick={onChiudi}
              className={cn(bottone, "border border-slate-200 text-slate-700 hover:bg-slate-50")}
            >
              Apri nella scheda cliente
            </Link>
          )}
          {lavoro.preventivoId && (
            <Link
              href={`/preventivi?apri=${lavoro.preventivoId}`}
              onClick={onChiudi}
              className={cn(bottone, "border border-slate-200 text-slate-700 hover:bg-slate-50")}
            >
              Apri il preventivo
            </Link>
          )}
          <button
            type="button"
            autoFocus
            onClick={onChiudi}
            className={cn(bottone, "bg-slate-900 text-white hover:bg-slate-700")}
          >
            Chiudi
          </button>
        </footer>
      </div>
    </div>,
    document.body,
  );
}
