"use client";

// 📝 LE NOTE DI UNO STEP (09/10/2026, richiesta dell'utente): gli operatori
// scrivono due righe sul lavoro — un'informazione del cliente, un intoppo,
// cosa manca — dalla sveglia e dal riquadro dello step in calendario. Un
// piccolo diario: ogni nota con chi l'ha scritta e quando, la più vecchia
// in alto. La toglie solo chi l'ha scritta (o la Proprietà).
// Lo step si rilegge fresco dallo store: il riquadro del calendario tiene
// una fotografia dell'impegno, e una nota appena scritta deve vedersi subito.
import { useState } from "react";
import { Trash2 } from "lucide-react";
import { useChiSei } from "@/lib/team-store";
import { useRole } from "@/components/role-context";
import {
  useLavori,
  aggiungiNotaStep,
  togliNotaStep,
} from "@/lib/lavori-store";

export function NoteStep({
  lavoroId,
  stepId,
}: {
  lavoroId: string;
  stepId: string;
}) {
  const chiSei = useChiSei();
  const { role } = useRole();
  const lavori = useLavori();
  const [testo, setTesto] = useState("");
  const [daTogliere, setDaTogliere] = useState<string | null>(null);
  const step = lavori
    .find((l) => l.id === lavoroId)
    ?.sezioni?.flatMap((s) => s.step)
    .find((s) => s.id === stepId);
  if (!step) return null;
  const note = step.note ?? [];

  const salva = () => {
    if (!testo.trim()) return;
    aggiungiNotaStep(lavoroId, stepId, testo, chiSei);
    setTesto("");
  };

  return (
    <div className="space-y-1.5 rounded-md border border-slate-200 bg-white p-2 text-xs text-slate-700">
      {note.length === 0 && (
        <p className="text-[11px] text-slate-400">Nessuna nota su questo step.</p>
      )}
      {note.map((n) => {
        const mia = !!chiSei && n.daId === chiSei.id;
        return (
          <div key={n.id} className="rounded bg-slate-50 px-2 py-1">
            <div className="flex items-center gap-1.5 text-[10px] text-slate-400">
              <span className="font-medium text-slate-500">
                {n.daNome ?? "—"}
              </span>
              <span>
                {new Date(n.at).toLocaleString("it-IT", {
                  day: "2-digit",
                  month: "2-digit",
                  year: "2-digit",
                  hour: "2-digit",
                  minute: "2-digit",
                })}
              </span>
              {(mia || role === "admin") &&
                (daTogliere === n.id ? (
                  <span className="ml-auto flex items-center gap-1">
                    <span className="text-red-600">Tolgo la nota?</span>
                    <button
                      type="button"
                      onClick={() => {
                        togliNotaStep(lavoroId, stepId, n.id);
                        setDaTogliere(null);
                      }}
                      className="rounded bg-red-600 px-1.5 py-0.5 font-medium text-white hover:bg-red-700"
                    >
                      Sì
                    </button>
                    <button
                      type="button"
                      onClick={() => setDaTogliere(null)}
                      className="rounded px-1.5 py-0.5 font-medium text-slate-500 hover:bg-slate-200"
                    >
                      No
                    </button>
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={() => setDaTogliere(n.id)}
                    title="Togli la nota"
                    className="ml-auto grid h-4 w-4 place-items-center rounded text-slate-300 hover:bg-red-50 hover:text-red-600"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                ))}
            </div>
            <p className="whitespace-pre-wrap text-xs text-slate-700">{n.testo}</p>
          </div>
        );
      })}
      <div className="flex items-end gap-1.5">
        <textarea
          value={testo}
          onChange={(e) => setTesto(e.target.value)}
          onKeyDown={(e) => {
            // Ctrl/Cmd + Invio salva, Invio da solo va a capo
            if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
              e.preventDefault();
              salva();
            }
          }}
          rows={2}
          placeholder="Scrivi una nota…"
          className="min-w-0 flex-1 resize-y rounded-md border border-slate-300 px-2 py-1 text-xs"
        />
        <button
          type="button"
          onClick={salva}
          disabled={!testo.trim()}
          className="rounded-md bg-slate-900 px-2 py-1 text-xs font-medium text-white hover:bg-slate-700 disabled:opacity-40"
        >
          Aggiungi
        </button>
      </div>
    </div>
  );
}
