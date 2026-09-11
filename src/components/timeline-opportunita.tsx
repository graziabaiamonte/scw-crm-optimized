"use client";

// LA TIMELINE DI UN'OPPORTUNITÀ (09/09/2026) — la striscia orizzontale
// degli step: quelli fatti (pieni), quelli in programma (vuoti, rossi se
// in ritardo), in ordine di data, con in fondo il «+» per metterne uno
// nuovo. Sta sopra il calendario vendite, una per ogni opportunità del
// contatto (o dell'azienda) filtrato: così si vede a colpo d'occhio dove
// si è arrivati su ogni area operativa.
import { useState } from "react";
import { Check, Plus, Trophy, XCircle, RotateCcw } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  type Opportunita,
  type FaseOpportunita,
  STATO_OPPORTUNITA_LABELS,
  STATO_OPPORTUNITA_BADGE,
  FASI_OPPORTUNITA,
  FASI_A_MANO,
  FASE_LABELS,
  FASE_BADGE,
  faseDi,
} from "@/lib/opportunita-store";
import {
  type Interazione,
  TIPO_INTERAZIONE_LABELS,
} from "@/lib/interazioni-store";
import { chiudiOpportunita, cambiaFase } from "@/lib/vendite";
import { MOTIVI_PERSO } from "@/lib/contatti-store";
import {
  useArchivioPreventivi,
  statoPreventivo,
  STATO_PREV_LABELS,
} from "@/lib/archivio-preventivi-store";
import { ICONA_INTERAZIONE } from "@/components/diario-contatto";

const fmtGiorno = (iso: string) =>
  new Date(iso).toLocaleDateString("it-IT", { day: "2-digit", month: "2-digit" });
const fmtOra = (iso: string) =>
  new Date(iso).toLocaleTimeString("it-IT", { hour: "2-digit", minute: "2-digit" });

export function TimelineOpportunita({
  opp,
  step,
  evidenziata,
  onNuovoStep,
  onApriStep,
}: {
  opp: Opportunita;
  /** gli step di QUESTA opportunità (in qualunque ordine) */
  step: Interazione[];
  /** arrivando da un link (?opportunita=) la striscia si mette in evidenza */
  evidenziata?: boolean;
  /** Dove non c'è un calendario a cui saltare (la scheda del contatto)
   *  questi due non si passano: i pallini restano da leggere e il «+
   *  prossimo step» non compare — lì si aggiunge dal diario (11/09/2026). */
  onNuovoStep?: (opp: Opportunita) => void;
  onApriStep?: (s: Interazione) => void;
}) {
  const [chiudo, setChiudo] = useState<"" | "persa">("");
  const [motivo, setMotivo] = useState<string>(MOTIVI_PERSO[0]);
  const preventivi = useArchivioPreventivi();
  const ordinati = [...step].sort((a, b) => a.data.localeCompare(b.data));
  const fatti = ordinati.filter((s) => s.fatto).length;
  const adesso = new Date().toISOString();
  const aperta = opp.stato === "aperta";
  const fase = faseDi(opp);
  // nella fase «Preventivo» il sottotitolo legge lo stato dell'ULTIMO
  // preventivo dell'azienda (quello legato, se c'è): niente doppioni
  const preventivo =
    opp.aziendaId
      ? (preventivi.find((p) => p.id === opp.preventivoId) ??
        preventivi
          .filter((p) => p.contattoId === opp.aziendaId)
          .sort((a, b) => b.data.localeCompare(a.data))[0])
      : undefined;

  return (
    <div
      className={cn(
        "rounded-xl border bg-white px-3 py-2",
        evidenziata ? "border-blue-500 ring-2 ring-blue-100" : "border-slate-200",
        !aperta && "opacity-80",
      )}
    >
      {/* intestazione: area, stato, per chi, da quando */}
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <span className="rounded-full bg-slate-900 px-2 py-0.5 text-xs font-semibold text-white">
          {opp.areaNome}
        </span>
        {aperta ? (
          // LA FASE: pastiglia-tendina. Le voci a mano sono Qualificato e
          // In negoziazione; le altre le mette il CRM, ma si può correggere.
          <select
            value={fase}
            onChange={(e) => cambiaFase(opp.id, e.target.value as FaseOpportunita)}
            aria-label="Fase dell'opportunità"
            title="A che punto è: Qualificato e In negoziazione li metti tu, il resto si muove da solo"
            className={cn(
              "rounded-full border-0 py-0.5 pl-1.5 pr-5 text-[11px] font-medium",
              FASE_BADGE[fase],
            )}
          >
            {FASI_OPPORTUNITA.map((f) => (
              <option key={f} value={f}>
                {FASE_LABELS[f]}
                {FASI_A_MANO.includes(f) ? "" : " (da sé)"}
              </option>
            ))}
          </select>
        ) : (
          <span
            className={cn(
              "rounded-full px-1.5 py-0.5 text-[11px] font-medium",
              STATO_OPPORTUNITA_BADGE[opp.stato],
            )}
          >
            {STATO_OPPORTUNITA_LABELS[opp.stato]}
            {opp.stato === "persa" && opp.motivoPerdita
              ? ` · ${opp.motivoPerdita}`
              : ""}
          </span>
        )}
        {aperta && fase === "preventivo" && preventivo && (
          <span className="text-[11px] text-slate-500">
            preventivo: {STATO_PREV_LABELS[statoPreventivo(preventivo)].toLowerCase()}
          </span>
        )}
        <span className="min-w-0 truncate text-xs text-slate-600">
          {[opp.personaNome, opp.aziendaNome].filter(Boolean).join(" · ")}
        </span>
        <span className="text-[11px] text-slate-400">
          dal {fmtGiorno(opp.apertaIl)} · {fatti}/{ordinati.length} step
        </span>
        <span className="ml-auto flex items-center gap-1">
          {aperta ? (
            <>
              <button
                type="button"
                onClick={() => chiudiOpportunita(opp.id, "vinta")}
                title="Chiudi come vinta"
                className="inline-flex items-center gap-1 rounded-md border border-emerald-200 px-1.5 py-0.5 text-[11px] font-medium text-emerald-700 hover:bg-emerald-50"
              >
                <Trophy className="h-3 w-3" /> Vinta
              </button>
              {chiudo === "persa" ? (
                <span className="inline-flex items-center gap-1">
                  <select
                    value={motivo}
                    onChange={(e) => setMotivo(e.target.value)}
                    aria-label="Motivo della perdita"
                    className="input !w-auto !py-0.5 text-[11px]"
                  >
                    {MOTIVI_PERSO.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => {
                      chiudiOpportunita(opp.id, "persa", { motivoPerdita: motivo });
                      setChiudo("");
                    }}
                    className="rounded-md bg-red-600 px-1.5 py-0.5 text-[11px] font-medium text-white"
                  >
                    Conferma persa
                  </button>
                  <button
                    type="button"
                    onClick={() => setChiudo("")}
                    className="text-[11px] text-slate-400 hover:text-slate-700"
                  >
                    no
                  </button>
                </span>
              ) : (
                <button
                  type="button"
                  onClick={() => setChiudo("persa")}
                  title="Chiudi come persa (con il motivo)"
                  className="inline-flex items-center gap-1 rounded-md border border-red-200 px-1.5 py-0.5 text-[11px] font-medium text-red-700 hover:bg-red-50"
                >
                  <XCircle className="h-3 w-3" /> Persa
                </button>
              )}
            </>
          ) : (
            <button
              type="button"
              onClick={() => chiudiOpportunita(opp.id, "aperta")}
              title="Riapri l'opportunità"
              className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-1.5 py-0.5 text-[11px] font-medium text-slate-600 hover:bg-slate-50"
            >
              <RotateCcw className="h-3 w-3" /> Riapri
            </button>
          )}
        </span>
      </div>

      {/* la striscia degli step */}
      <div className="overflow-x-auto pb-0.5">
        <ol className="flex min-w-max items-start">
          {ordinati.map((s, i) => {
            const Icona = ICONA_INTERAZIONE[s.tipo];
            const ritardo = !s.fatto && s.data < adesso;
            return (
              <li key={s.id} className="flex items-start">
                <button
                  type="button"
                  onClick={() => onApriStep?.(s)}
                  title={`${TIPO_INTERAZIONE_LABELS[s.tipo]} · ${fmtGiorno(s.data)} ${fmtOra(s.data)}${s.testo ? ` · ${s.testo}` : ""}`}
                  className="group flex w-[4.5rem] flex-col items-center text-center"
                >
                  <span
                    className={cn(
                      "grid h-6 w-6 place-items-center rounded-full border-2",
                      s.fatto
                        ? "border-slate-900 bg-slate-900 text-white"
                        : ritardo
                          ? "border-red-500 bg-white text-red-600"
                          : "border-blue-500 bg-white text-blue-600",
                    )}
                  >
                    {s.fatto ? (
                      <Check className="h-3 w-3" />
                    ) : (
                      <Icona className="h-3 w-3" />
                    )}
                  </span>
                  <span className="mt-0.5 text-[10px] font-medium leading-tight tabular-nums text-slate-700">
                    {fmtGiorno(s.data)}
                    {!s.fatto && (
                      <span className="text-slate-400"> {fmtOra(s.data)}</span>
                    )}
                  </span>
                  <span className="text-[10px] leading-tight text-slate-500">
                    {TIPO_INTERAZIONE_LABELS[s.tipo]}
                  </span>
                  {s.testo && (
                    <span className="line-clamp-1 w-full px-0.5 text-[10px] leading-tight text-slate-400 group-hover:text-slate-600">
                      {s.testo}
                    </span>
                  )}
                </button>
                {/* il filo verso il prossimo */}
                <span
                  className={cn(
                    "mt-3 h-0.5 w-4 shrink-0 -ml-1.5 -mr-1.5",
                    i < ordinati.length - 1 || aperta
                      ? s.fatto && (ordinati[i + 1]?.fatto ?? false)
                        ? "bg-slate-900"
                        : "bg-slate-300"
                      : "bg-transparent",
                  )}
                />
              </li>
            );
          })}
          {aperta && onNuovoStep && (
            <li>
              <button
                type="button"
                onClick={() => onNuovoStep(opp)}
                title="Metti in programma il prossimo step"
                className="flex w-[4.5rem] flex-col items-center text-center"
              >
                <span className="grid h-6 w-6 place-items-center rounded-full border-2 border-dashed border-slate-300 text-slate-400 hover:border-slate-900 hover:text-slate-900">
                  <Plus className="h-3 w-3" />
                </span>
                <span className="mt-0.5 text-[10px] leading-tight text-slate-400">
                  prossimo
                </span>
              </button>
            </li>
          )}
          {ordinati.length === 0 && !aperta && (
            <li className="text-xs text-slate-400">Nessuno step registrato.</li>
          )}
        </ol>
      </div>
    </div>
  );
}
