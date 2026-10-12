"use client";

// ⏱ IL TIMER DELLO STEP (12/10/2026, richiesta dell'utente) — vedi
// lib/tempi-step-store.ts per le regole decise. Qui: il pannello dentro lo
// step (sveglia e calendario) e la spia «timer acceso» in alto.
import { useEffect, useState } from "react";
import { Pause, Play, Plus, RotateCcw, Save, Timer, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { useChiSei, useTeam } from "@/lib/team-store";
import { useLavori, oreMinuti, type Lavoro, type StepProgetto } from "@/lib/lavori-store";
import {
  useTimerStep,
  useTempiStep,
  avviaTimer,
  pausaTimer,
  azzeraTimer,
  salvaTimer,
  aggiungiTempo,
  togliTempo,
  secondiTimer,
  minutiDaSecondi,
  tempiDello,
  totaleMinuti,
  timerAccesi,
  orologio,
} from "@/lib/tempi-step-store";
import { chiediConferma } from "@/components/domanda-ore";

/** Fa ridisegnare ogni secondo finché qualcosa corre. */
function useBattito(acceso: boolean) {
  const [, setT] = useState(0);
  useEffect(() => {
    if (!acceso) return;
    const id = window.setInterval(() => setT((n) => n + 1), 1000);
    return () => window.clearInterval(id);
  }, [acceso]);
}

const DURATE_A_MANO = [5, 10, 15, 20, 30, 45, 60, 90, 120, 150, 180, 240, 300, 360, 420, 480];
const oggiInput = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
const fmtGiorno = (g: string) => {
  const [a, m, d] = g.split("-").map(Number);
  return new Date(a, m - 1, d).toLocaleDateString("it-IT", { day: "2-digit", month: "2-digit" });
};

/** Il pulsantino nella riga dello step: il mio timer, a colpo d'occhio. */
export function PulsanteTimer({
  s,
  aperto,
  onApri,
}: {
  s: StepProgetto;
  aperto: boolean;
  onApri: () => void;
}) {
  const chiSei = useChiSei();
  const timer = useTimerStep();
  const tempi = useTempiStep();
  const mio = chiSei ? timer.find((t) => t.id === `${chiSei.id}:${s.id}`) : undefined;
  const acceso = !!mio?.avviatoAt;
  useBattito(acceso);
  const sec = secondiTimer(mio);
  const totale = totaleMinuti(tempi, s.id);
  return (
    <button
      type="button"
      onClick={onApri}
      title={
        acceso
          ? "Il tuo timer è acceso: apri per metterlo in pausa o salvarlo"
          : "Timer e tempi di lavoro di questo step"
      }
      className={cn(
        "inline-flex h-5 shrink-0 items-center gap-0.5 rounded px-1 text-[10px] font-semibold tabular-nums",
        acceso
          ? "animate-pulse bg-rose-600 text-white"
          : sec > 0
            ? "bg-amber-200/80 text-amber-900"
            : "bg-white/70 text-slate-500 hover:bg-white",
        aperto && "ring-1 ring-slate-400",
      )}
    >
      <Timer className="h-3 w-3" />
      {sec > 0 ? orologio(sec) : totale > 0 ? oreMinuti(totale) : null}
    </button>
  );
}

/** Il pannello: il mio timer, i timer degli altri, i tempi salvati. */
export function PannelloTimer({
  lavoro,
  s,
}: {
  lavoro: Lavoro;
  s: StepProgetto;
}) {
  const chiSei = useChiSei();
  const team = useTeam();
  const timer = useTimerStep();
  const tempi = useTempiStep();
  const mio = chiSei ? timer.find((t) => t.id === `${chiSei.id}:${s.id}`) : undefined;
  const altri = timer.filter((t) => t.stepId === s.id && t.personaId !== chiSei?.id);
  const acceso = !!mio?.avviatoAt || altri.some((t) => t.avviatoAt);
  useBattito(acceso);
  const sec = secondiTimer(mio);
  const lista = tempiDello(tempi, s.id);
  const totale = totaleMinuti(tempi, s.id);
  // «Salva il tempo»: di chi è (di base chi ha usato il timer)
  const [salvando, setSalvando] = useState(false);
  const [perChi, setPerChi] = useState(chiSei?.id ?? "");
  // il tempo a mano
  const [aMano, setAMano] = useState(false);
  const [manoMin, setManoMin] = useState(30);
  const [manoGiorno, setManoGiorno] = useState(oggiInput());
  const [manoChi, setManoChi] = useState(chiSei?.id ?? "");

  if (!chiSei)
    return (
      <p className="text-[11px] text-slate-500">
        Scegli chi sei (in basso a sinistra) per usare il timer.
      </p>
    );

  const persona = (id: string) => team.find((p) => p.id === id);

  return (
    <div className="space-y-1.5 rounded-md bg-white/80 p-2 text-[11px]">
      {/* IL MIO TIMER */}
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="font-semibold text-slate-700">Il mio timer</span>
        <span
          className={cn(
            "rounded px-1.5 py-0.5 font-mono text-xs tabular-nums",
            mio?.avviatoAt ? "bg-rose-100 text-rose-800" : "bg-slate-100 text-slate-700",
          )}
        >
          {orologio(sec)}
        </span>
        {mio?.avviatoAt ? (
          <button
            type="button"
            onClick={() => pausaTimer(chiSei.id, s.id)}
            className="inline-flex items-center gap-1 rounded-md bg-slate-900 px-2 py-0.5 font-semibold text-white"
          >
            <Pause className="h-3 w-3" /> Pausa
          </button>
        ) : (
          <button
            type="button"
            onClick={() => avviaTimer(s.id, lavoro.id, chiSei)}
            className="inline-flex items-center gap-1 rounded-md bg-rose-600 px-2 py-0.5 font-semibold text-white"
          >
            <Play className="h-3 w-3" /> {sec > 0 ? "Riprendi" : "Avvia"}
          </button>
        )}
        {sec > 0 && (
          <>
            <button
              type="button"
              onClick={() => {
                setPerChi(chiSei.id);
                setSalvando((v) => !v);
              }}
              className="inline-flex items-center gap-1 rounded-md bg-emerald-600 px-2 py-0.5 font-semibold text-white"
            >
              <Save className="h-3 w-3" /> Salva il tempo
            </button>
            <button
              type="button"
              onClick={() =>
                void chiediConferma(
                  "Azzerare il timer?",
                  `Azzerare ${oreMinuti(minutiDaSecondi(sec))} senza salvarle sullo step?`,
                  "Sì, azzera",
                ).then((ok) => ok && azzeraTimer(chiSei.id, s.id))
              }
              className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 font-medium text-slate-500 hover:bg-slate-100"
            >
              <RotateCcw className="h-3 w-3" /> Reset
            </button>
          </>
        )}
      </div>
      {salvando && sec > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 rounded border border-emerald-200 bg-emerald-50 p-1.5">
          <span className="font-medium text-emerald-900">
            {oreMinuti(minutiDaSecondi(sec))} — di chi è questo tempo?
          </span>
          <select
            value={perChi}
            onChange={(e) => setPerChi(e.target.value)}
            aria-label="Di chi è questo tempo"
            className="rounded border border-slate-300 bg-white px-1 py-0.5"
          >
            {team.map((p) => (
              <option key={p.id} value={p.id}>
                {p.nome}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => {
              const p = persona(perChi) ?? chiSei;
              if (mio?.avviatoAt) pausaTimer(chiSei.id, s.id);
              salvaTimer(s.id, lavoro.id, chiSei.id, { id: p.id, nome: p.nome }, chiSei);
              setSalvando(false);
            }}
            className="rounded-md bg-emerald-600 px-2 py-0.5 font-semibold text-white"
          >
            Salva
          </button>
          <button
            type="button"
            onClick={() => setSalvando(false)}
            className="rounded-md px-1.5 py-0.5 text-slate-500 hover:bg-white"
          >
            Annulla
          </button>
        </div>
      )}

      {/* I TIMER DEGLI ALTRI su questo step (si leggono soltanto) */}
      {altri.filter((t) => secondiTimer(t) > 0).map((t) => (
        <p key={t.id} className="text-slate-500">
          ⏱ {t.personaNome ?? "un collega"}: {orologio(secondiTimer(t))}
          {t.avviatoAt ? " (acceso)" : " (in pausa)"}
        </p>
      ))}

      {/* I TEMPI SALVATI */}
      <div>
        <div className="flex items-center gap-2">
          <span className="font-semibold text-slate-700">Tempi di lavoro</span>
          {totale > 0 && (
            <span className="text-slate-500">
              totale {oreMinuti(totale)}
            </span>
          )}
          <button
            type="button"
            onClick={() => {
              setManoChi(chiSei.id);
              setAMano((v) => !v);
            }}
            className="ml-auto inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 font-medium text-slate-500 hover:bg-slate-100"
          >
            <Plus className="h-3 w-3" /> tempo a mano
          </button>
        </div>
        {lista.length === 0 && (
          <p className="text-slate-400">Nessun tempo ancora.</p>
        )}
        {lista.map((t) => (
          <div key={t.id} className="flex items-center gap-1.5 text-slate-600">
            <span className="tabular-nums">{fmtGiorno(t.giorno)}</span>
            <span>·</span>
            <span className="min-w-0 flex-1 truncate">
              {t.personaNome ?? "—"}
              {t.origine === "mano" && <span className="text-slate-400"> (a mano)</span>}
            </span>
            <span className="tabular-nums font-medium">{oreMinuti(t.minuti)}</span>
            <button
              type="button"
              onClick={() =>
                void chiediConferma(
                  "Togliere questo tempo?",
                  `${fmtGiorno(t.giorno)} · ${t.personaNome ?? ""} · ${oreMinuti(t.minuti)}`,
                  "Sì, togli",
                ).then((ok) => ok && togliTempo(t.id))
              }
              aria-label="Togli questo tempo"
              className="rounded p-0.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
            >
              <X className="h-3 w-3" />
            </button>
          </div>
        ))}
        {aMano && (
          <div className="mt-1 flex flex-wrap items-center gap-1.5 rounded border border-slate-200 bg-slate-50 p-1.5">
            <select
              value={manoMin}
              onChange={(e) => setManoMin(Number(e.target.value))}
              aria-label="Quanto tempo"
              className="rounded border border-slate-300 bg-white px-1 py-0.5"
            >
              {DURATE_A_MANO.map((m) => (
                <option key={m} value={m}>
                  {oreMinuti(m)}
                </option>
              ))}
            </select>
            <input
              type="date"
              value={manoGiorno}
              max={oggiInput()}
              onChange={(e) => setManoGiorno(e.target.value)}
              aria-label="Che giorno"
              className="rounded border border-slate-300 bg-white px-1 py-0.5"
            />
            <select
              value={manoChi}
              onChange={(e) => setManoChi(e.target.value)}
              aria-label="Chi l'ha fatto"
              className="rounded border border-slate-300 bg-white px-1 py-0.5"
            >
              {team.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.nome}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => {
                const p = persona(manoChi) ?? chiSei;
                aggiungiTempo({
                  stepId: s.id,
                  lavoroId: lavoro.id,
                  personaId: p.id,
                  personaNome: p.nome,
                  minuti: manoMin,
                  giorno: manoGiorno || oggiInput(),
                  origine: "mano",
                  creatoDaId: chiSei.id,
                  creatoDaNome: chiSei.nome,
                });
                setAMano(false);
              }}
              className="rounded-md bg-slate-900 px-2 py-0.5 font-semibold text-white"
            >
              Aggiungi
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

/** La spia in alto: i miei timer accesi, per non dimenticarli. */
export function SpiaTimer() {
  const chiSei = useChiSei();
  const timer = useTimerStep();
  const lavori = useLavori();
  const accesi = timerAccesi(timer, chiSei?.id);
  useBattito(accesi.length > 0);
  const [aperta, setAperta] = useState(false);
  if (!chiSei || accesi.length === 0) return null;
  const nomeStep = (stepId: string, lavoroId?: string) => {
    const l = lavori.find((x) => x.id === lavoroId);
    for (const sez of l?.sezioni ?? [])
      for (const st of sez.step)
        if (st.id === stepId) return `${st.testo} · ${l?.cliente ?? ""}`;
    return "uno step";
  };
  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setAperta((v) => !v)}
        title="Timer acceso"
        className="inline-flex items-center gap-1 rounded-full bg-rose-600 px-2 py-1 text-[11px] font-semibold text-white tabular-nums"
      >
        <Timer className="h-3.5 w-3.5 animate-pulse" />
        {orologio(secondiTimer(accesi[0]))}
        {accesi.length > 1 && <span className="opacity-80">+{accesi.length - 1}</span>}
      </button>
      {aperta && (
        <div className="absolute right-0 z-50 mt-1 w-72 space-y-1 rounded-lg border border-slate-200 bg-white p-2 text-xs shadow-lg">
          <p className="font-semibold text-slate-700">I tuoi timer accesi</p>
          {accesi.map((t) => (
            <div key={t.id} className="flex items-center gap-1.5">
              <span className="min-w-0 flex-1 truncate text-slate-600">
                {nomeStep(t.stepId, t.lavoroId)}
              </span>
              <span className="font-mono tabular-nums">{orologio(secondiTimer(t))}</span>
              <button
                type="button"
                onClick={() => pausaTimer(t.personaId, t.stepId)}
                className="inline-flex items-center gap-0.5 rounded bg-slate-900 px-1.5 py-0.5 font-semibold text-white"
              >
                <Pause className="h-3 w-3" /> Pausa
              </button>
            </div>
          ))}
          <p className="text-[10px] text-slate-400">
            Per salvare il tempo apri lo step nella sveglia o nel calendario.
          </p>
        </div>
      )}
    </div>
  );
}
