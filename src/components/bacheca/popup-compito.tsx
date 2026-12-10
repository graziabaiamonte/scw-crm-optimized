"use client";

// 📋 IL POPUP DEL COMPITO (10/12/2026, richiesta dell'utente). Cliccando un
// compito sulla Bacheca prima si saltava alla pagina Calendario
// (`/calendario?apri=cp-…`) e lì si apriva la sua scheda: un cambio di
// pagina inatteso. Ora il compito si apre qui, sopra la Bacheca, come già il
// progetto (popup-progetto.tsx), con gli stessi pannelli della scheda del
// calendario (compito-pannelli.tsx): check-list di avvio e chiusura, data
// «entro», ore effettive e conclusione, correzione del testo, note e diario.
// Il calendario resta a un clic, in fondo.
//
// Il compito si rilegge dall'archivio a ogni disegno (lo passa la Bacheca):
// se un collega spunta una voce, il popup si aggiorna da solo.
import { useEffect } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { X } from "lucide-react";
import { toggleCompito, type Compito } from "@/lib/compiti-store";
import { registraModifica } from "@/lib/modifiche-store";
import { useChiSei } from "@/lib/team-store";
import { NoteDiario } from "@/components/note-step";
import {
  PannelloCompito,
  CorreggiCompito,
  DiarioModifiche,
} from "@/components/compito-pannelli";
import { cn } from "@/lib/utils";

export function PopupCompito({
  compito: c,
  onChiudi,
}: {
  compito: Compito;
  onChiudi: () => void;
}) {
  const io = useChiSei();
  // Esc = chiudi, ma non se sopra c'è un'altra finestra (come nel popup
  // del progetto: chi si apre sopra è marcato data-sopra-tendine)
  useEffect(() => {
    const tasto = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !document.querySelector("[data-sopra-tendine]")) onChiudi();
    };
    window.addEventListener("keydown", tasto);
    return () => window.removeEventListener("keydown", tasto);
  }, [onChiudi]);

  if (typeof document === "undefined") return null;

  const cliente = c.cliente ?? c.aziendaNome;
  const entro = new Date(c.entroData).toLocaleDateString("it-IT", {
    weekday: "long",
    day: "numeric",
    month: "long",
  });
  const bottone = "rounded-md px-3 py-1.5 text-sm font-medium";

  return createPortal(
    <div
      className="fixed inset-0 z-[70] grid place-items-center bg-slate-900/40 p-2 sm:p-4"
      onClick={onChiudi}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={c.titolo}
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[92vh] w-full max-w-xl flex-col rounded-xl border border-slate-200 bg-white text-sm shadow-xl"
      >
        <header className="flex items-start justify-between gap-3 border-b border-slate-200 px-4 py-3">
          <div className="min-w-0 space-y-1">
            {cliente && (
              <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
                {cliente}
              </p>
            )}
            <h2
              className={cn(
                "text-base font-semibold text-slate-900",
                c.fatto && "text-slate-400 line-through",
              )}
            >
              {c.titolo}
            </h2>
            <p className="text-xs text-slate-500">
              Compito · entro {entro}
              {c.assegnatoNome ? ` · ${c.assegnatoNome}` : ""}
              {c.inCorsoDal && !c.fatto ? " · in corso" : ""}
            </p>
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

        <div className="flex-1 space-y-2 overflow-y-auto px-4 py-3">
          {/* concluso: qui solo la riapertura, come nella scheda del calendario */}
          {c.fatto && (
            <button
              type="button"
              onClick={() => toggleCompito(c.id)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-600 bg-emerald-50 px-3 py-1.5 text-xs font-medium text-emerald-700"
            >
              Fatto ✓ (tocca per riaprire)
            </button>
          )}
          {c.note && (
            <p className="whitespace-pre-wrap rounded-md bg-slate-50 p-2 text-xs text-slate-600">
              📋 {c.note}
            </p>
          )}
          <div className="rounded-md bg-slate-50 p-1.5">
            <NoteDiario tipo="compito" riferimentoId={c.id} aTendina />
          </div>
          <PannelloCompito c={c} />
          <CorreggiCompito
            c={c}
            onModifica={(cosa, da, a) =>
              registraModifica({
                tipo: "compito",
                riferimentoId: c.id,
                titolo: c.titolo,
                cliente,
                cosa,
                da,
                a,
                chiId: io?.id,
                chiNome: io?.nome,
              })
            }
          />
          <DiarioModifiche riferimentoId={c.id} />
        </div>

        <footer className="flex flex-wrap justify-end gap-2 border-t border-slate-200 px-4 py-3">
          <Link
            href={`/calendario?apri=cp-${c.id}`}
            onClick={onChiudi}
            className={cn(bottone, "border border-slate-200 text-slate-700 hover:bg-slate-50")}
          >
            Apri nel calendario
          </Link>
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
