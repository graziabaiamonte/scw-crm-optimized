"use client";

// ✋ LA DISDETTA CON LA SCELTA DEI LAVORI (05/11/2026, richiesta
// dell'utente): cliccando «Disdetta ricevuta» si decide cosa resta nella
// sveglia. Se la disdetta arriva nei tempi si lavora fino alla scadenza; se
// il cliente non vuole più niente, i giri e gli step si tolgono. Ogni
// scelta ha la sua spiegazione, per decidere bene al momento.
// 07/11/2026: si apre in una finestra al centro dello schermo (prima era un
// riquadro in fondo alla fascia, facile da non vedere), da qualunque punto
// si dia la disdetta: preventivo, fascia degli avvisi, «Da decidere».
import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { cn } from "@/lib/utils";
import type { PreventivoInviato } from "@/lib/archivio-preventivi-store";
import {
  anteprimaDisdetta,
  ultimoMeseDi,
  etichettaMeseLungo,
  fmtGiorno,
  type SceltaDisdetta as Scelta,
} from "@/lib/scadenze-contratti";

type Tipo = Scelta["scelta"];

export function SceltaDisdetta({
  p,
  fine,
  onConferma,
  onAnnulla,
}: {
  p: PreventivoInviato;
  /** la scadenza del contratto */
  fine: Date | null;
  onConferma: (scelta: Scelta) => void;
  onAnnulla: () => void;
}) {
  const [tipo, setTipo] = useState<Tipo>("scadenza");
  const [mesi, setMesi] = useState(1);
  const scelta: Scelta =
    tipo === "mesi" ? { scelta: "mesi", mesi } : { scelta: tipo };
  const ultimo = etichettaMeseLungo(ultimoMeseDi(mesi));
  const scade = fine ? `il ${fmtGiorno(fine)}` : "alla sua scadenza";
  // cosa succede nella sveglia, prima di confermare
  const anteprima = useMemo(
    () => anteprimaDisdetta(p, scelta),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [p, tipo, mesi],
  );

  // Esc = Annulla
  useEffect(() => {
    const tasto = (e: KeyboardEvent) => {
      if (e.key === "Escape") onAnnulla();
    };
    window.addEventListener("keydown", tasto);
    return () => window.removeEventListener("keydown", tasto);
  }, [onAnnulla]);

  const voce = (
    t: Tipo,
    titolo: React.ReactNode,
    spiegazione: React.ReactNode,
  ) => (
    <label
      className={cn(
        "flex cursor-pointer gap-2 rounded-md border px-2.5 py-2",
        tipo === t
          ? "border-red-400 bg-red-50"
          : "border-slate-200 hover:bg-slate-50",
      )}
    >
      <input
        type="radio"
        name={`disdetta-${p.id}`}
        checked={tipo === t}
        onChange={() => setTipo(t)}
        className="mt-0.5"
      />
      <span className="min-w-0">
        <span className="block font-semibold">{titolo}</span>
        <span className="block text-[11px] leading-snug text-slate-600">
          {spiegazione}
        </span>
      </span>
    </label>
  );

  const finestra = (
    <div
      className="fixed inset-0 z-[80] grid place-items-center bg-slate-900/40 p-4"
      onClick={onAnnulla}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`Disdetta di ${p.cliente}`}
        onClick={(e) => e.stopPropagation()}
        className="max-h-[90vh] w-full max-w-lg space-y-2 overflow-y-auto rounded-xl border border-slate-200 bg-white p-4 text-xs text-slate-800 shadow-xl"
      >
        <div className="text-sm font-semibold">
          ✋ {p.cliente} ha dato disdetta: il contratto finisce {scade} e non si
          rinnova. E i lavori?
        </div>
        {voce(
          "scadenza",
          "Lavoriamo fino alla scadenza",
          <>
            È la disdetta data nei tempi: il cliente paga fino alla fine e noi
            lavoriamo fino alla fine. Tutti i giri restano nella sveglia fino
            all&apos;ultimo mese del contratto, poi tutto si chiude.
          </>,
        )}
        {voce(
          "mesi",
          <span className="inline-flex flex-wrap items-center gap-1">
            Lasciamo ancora
            <input
              type="number"
              min={1}
              max={36}
              value={mesi}
              onClick={() => setTipo("mesi")}
              onChange={(e) => {
                setTipo("mesi");
                setMesi(
                  Math.min(
                    36,
                    Math.max(1, Math.round(Number(e.target.value) || 1)),
                  ),
                );
              }}
              className="w-12 rounded border border-slate-300 px-1 py-0.5 text-xs"
              aria-label="Quanti mesi ancora"
            />
            {mesi === 1 ? "mese" : "mesi"}
            <span className="font-normal text-slate-600">
              (fino a {ultimo})
            </span>
          </span>,
          <>
            Il contratto resta com&apos;è (finisce {scade}), ma si lavora solo
            fino a <strong>{ultimo}</strong> compreso: questo mese conta come il
            primo. I giri dei mesi dopo vanno via dalla sveglia con i loro step.
            I lavori una tantum restano.
          </>,
        )}
        {voce(
          "subito",
          "Fermiamo tutto da subito",
          <>
            Il cliente non vuole più niente: vanno via dalla sveglia tutti i
            giri e tutti i lavori non ancora cominciati, anche quelli di questo
            mese e quelli una tantum. Il contratto resta segnato come disdetto.
          </>,
        )}
        <div className="rounded-md bg-slate-50 px-2.5 py-2 text-[11px] leading-snug text-slate-700">
          {tipo === "scadenza" ? (
            "Nella sveglia non cambia niente."
          ) : anteprima.tolti === 0 && anteprima.tenuti === 0 ? (
            "Nella sveglia non c'è niente da togliere."
          ) : (
            <>
              Nella sveglia:{" "}
              {anteprima.tolti > 0 && (
                <strong>
                  vanno via {anteprima.tolti}{" "}
                  {anteprima.tolti === 1 ? "giro o lavoro" : "giri o lavori"}{" "}
                  mai cominciati
                </strong>
              )}
              {anteprima.tolti > 0 && anteprima.tenuti > 0 && " · "}
              {anteprima.tenuti > 0 && (
                <strong className="text-amber-700">
                  {anteprima.tenuti}{" "}
                  {anteprima.tenuti === 1 ? "resta" : "restano"} perché già{" "}
                  {anteprima.tenuti === 1 ? "cominciato" : "cominciati"}: si
                  chiude a mano
                </strong>
              )}
              .
            </>
          )}{" "}
          Si tolgono solo giri e lavori che nessuno ha toccato (nessuno step
          spuntato, nessun tempo, nessuna nota). Se è un errore, «Togli la
          disdetta» rimette tutto.
        </div>
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => onConferma(scelta)}
            className="rounded-md bg-red-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-red-700"
          >
            Sì, confermo la disdetta
          </button>
          <button
            type="button"
            onClick={onAnnulla}
            className="rounded-md bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 ring-1 ring-slate-300 hover:bg-slate-50"
          >
            Annulla
          </button>
        </div>
      </div>
    </div>
  );
  return typeof document === "undefined"
    ? null
    : createPortal(finestra, document.body);
}
