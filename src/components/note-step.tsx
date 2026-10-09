"use client";

// 📝 LE NOTE DI UNO STEP (09/10/2026, richiesta dell'utente): gli operatori
// scrivono due righe sul lavoro — un'informazione del cliente, un intoppo,
// cosa manca — dalla sveglia e dal riquadro dello step in calendario. Un
// piccolo diario: ogni nota con chi l'ha scritta e quando, la più vecchia
// in alto. La toglie solo chi l'ha scritta (o la Proprietà).
// COMPATTE (09/10/2026, seconda richiesta): una riga per nota, una riga per
// scrivere, e in calendario a tendina — chiusa occupa una riga sola.
// Lo step si rilegge fresco dallo store: il riquadro del calendario tiene
// una fotografia dell'impegno, e una nota appena scritta deve vedersi subito.
import { useState } from "react";
import { ChevronDown, ChevronRight, SendHorizontal, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { useChiSei } from "@/lib/team-store";
import { useRole } from "@/components/role-context";
import {
  useLavori,
  aggiungiNotaStep,
  togliNotaStep,
} from "@/lib/lavori-store";

const quandoBreve = (iso: string) =>
  new Date(iso).toLocaleString("it-IT", {
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });

export function NoteStep({
  lavoroId,
  stepId,
  aTendina = false,
}: {
  lavoroId: string;
  stepId: string;
  /** chiusa di partenza, con la riga «Note (n)» che la apre (calendario) */
  aTendina?: boolean;
}) {
  const chiSei = useChiSei();
  const { role } = useRole();
  const lavori = useLavori();
  const [aperta, setAperta] = useState(!aTendina);
  const [testo, setTesto] = useState("");
  const [daTogliere, setDaTogliere] = useState<string | null>(null);
  const step = lavori
    .find((l) => l.id === lavoroId)
    ?.sezioni?.flatMap((s) => s.step)
    .find((s) => s.id === stepId);
  if (!step) return null;
  const note = step.note ?? [];
  const ultima = note[note.length - 1];

  const salva = () => {
    if (!testo.trim()) return;
    aggiungiNotaStep(lavoroId, stepId, testo, chiSei);
    setTesto("");
  };

  return (
    <div className="text-[11px] text-slate-700">
      {aTendina && (
        <button
          type="button"
          onClick={() => setAperta((v) => !v)}
          className="flex w-full min-w-0 items-center gap-1 rounded px-1 py-0.5 text-left hover:bg-slate-100"
        >
          {aperta ? (
            <ChevronDown className="h-3 w-3 shrink-0 text-slate-400" />
          ) : (
            <ChevronRight className="h-3 w-3 shrink-0 text-slate-400" />
          )}
          <span className="shrink-0 font-semibold text-slate-600">
            📝 Note{note.length > 0 ? ` (${note.length})` : ""}
          </span>
          {!aperta && ultima && (
            <span className="min-w-0 truncate text-slate-400">
              — {ultima.testo}
            </span>
          )}
        </button>
      )}

      {aperta && (
        <div className={cn("space-y-0.5", aTendina && "mt-0.5 pl-4")}>
          {note.map((n) => {
            const puoTogliere =
              (!!chiSei && n.daId === chiSei.id) || role === "admin";
            return (
              <div key={n.id} className="group flex items-start gap-1.5 leading-snug">
                <span className="shrink-0 whitespace-nowrap text-[10px] text-slate-400">
                  <span className="font-medium text-slate-500">
                    {n.daNome?.split(" ")[0] ?? "—"}
                  </span>{" "}
                  {quandoBreve(n.at)}
                </span>
                <span className="min-w-0 flex-1 whitespace-pre-wrap break-words">
                  {n.testo}
                </span>
                {puoTogliere &&
                  (daTogliere === n.id ? (
                    <span className="flex shrink-0 items-center gap-1 text-[10px]">
                      <button
                        type="button"
                        onClick={() => {
                          togliNotaStep(lavoroId, stepId, n.id);
                          setDaTogliere(null);
                        }}
                        className="rounded bg-red-600 px-1 font-medium text-white"
                      >
                        togli
                      </button>
                      <button
                        type="button"
                        onClick={() => setDaTogliere(null)}
                        className="text-slate-400 hover:text-slate-600"
                      >
                        no
                      </button>
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setDaTogliere(n.id)}
                      title="Togli la nota"
                      className="shrink-0 text-slate-300 opacity-0 hover:text-red-600 group-hover:opacity-100"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  ))}
              </div>
            );
          })}
          <div className="flex items-center gap-1 pt-0.5">
            <input
              value={testo}
              onChange={(e) => setTesto(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  salva();
                }
              }}
              placeholder={note.length ? "Aggiungi una nota…" : "Scrivi una nota…"}
              className="h-6 min-w-0 flex-1 rounded border border-slate-200 bg-white px-1.5 text-[11px] focus:border-slate-400 focus:outline-none"
            />
            <button
              type="button"
              onClick={salva}
              disabled={!testo.trim()}
              title="Salva la nota (Invio)"
              className="grid h-6 w-6 shrink-0 place-items-center rounded bg-slate-900 text-white hover:bg-slate-700 disabled:opacity-30"
            >
              <SendHorizontal className="h-3 w-3" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
