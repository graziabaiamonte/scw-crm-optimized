"use client";

// ⏱ IL TIMER DEGLI STEP E I TEMPI DI LAVORO (12/10/2026, richiesta
// dell'utente).
//
// «Gli operativi hanno bisogno di un timer che segni il tempo che ci
// stanno mettendo, da fermare e far ripartire n volte, che sommi sempre il
// totale e lo memorizzi». Deciso con l'utente, punto per punto:
//  · il timer sta su ogni STEP, uno per persona (Kristal e Diletta sullo
//    stesso step contano ognuna il suo); somma e non si perde, anche a CRM
//    chiuso o giorni dopo (conta dall'ora di avvio);
//  · «Salva il tempo» chiede di chi è, lo registra sullo step (giorno,
//    persona, minuti) e il timer torna a zero; c'è anche il Reset;
//  · si può aggiungere un tempo a mano (chi ha dimenticato il timer);
//  · uno step con dei tempi e non ancora fatto è «IN CORSO»;
//  · le ore contano nei report DA SUBITO, ognuna nel suo giorno e alla sua
//    persona, coi minuti esatti;
//  · al «Fatto» lo step va in calendario con il totale arrotondato per
//    eccesso alla mezz'ora (solo per il calendario).
// Nel database: `step_timer` e `step_tempi` (blocco 85).
import { useSyncExternalStore } from "react";
import { salvaLocale, leggiLocale, onScrittaAltrove } from "@/lib/storage-sicuro";
import { timbra } from "@/lib/timbro";

export type TimerStep = {
  /** `<persona>:<step>` — un timer per persona e step */
  id: string;
  stepId: string;
  lavoroId?: string;
  personaId: string;
  personaNome?: string;
  /** secondi già contati nelle partenze precedenti */
  accumulatoSec: number;
  /** acceso da quando (vuoto = in pausa) */
  avviatoAt?: string;
  createdAt: string;
  aggiornatoAt?: string;
};

export type TempoStep = {
  id: string;
  stepId: string;
  lavoroId?: string;
  personaId?: string;
  personaNome?: string;
  minuti: number;
  /** il giorno in cui è stato fatto, "YYYY-MM-DD" */
  giorno: string;
  origine: "timer" | "mano";
  creatoDaId?: string;
  creatoDaNome?: string;
  createdAt: string;
};

function creaStore<T extends { id: string }>(KEY: string, conTimbro: boolean) {
  const EMPTY: T[] = [];
  let cache: T[] | null = null;
  const orecchie = new Set<() => void>();
  onScrittaAltrove(KEY, () => {
    cache = null;
    orecchie.forEach((l) => l());
  });
  const read = (): T[] => {
    if (cache) return cache;
    if (typeof window === "undefined") return EMPTY;
    try {
      cache = JSON.parse(leggiLocale(KEY) || "[]") as T[];
    } catch {
      cache = [];
    }
    return cache;
  };
  const write = (next: T[]) => {
    const prima = read();
    cache = conTimbro ? (timbra(prima, next) as T[]) : next;
    if (typeof window !== "undefined") salvaLocale(KEY, JSON.stringify(cache));
    orecchie.forEach((l) => l());
  };
  const subscribe = (l: () => void) => {
    orecchie.add(l);
    return () => orecchie.delete(l);
  };
  const use = () => useSyncExternalStore(subscribe, read, () => EMPTY);
  return { read, write, use };
}

const timer = creaStore<TimerStep>("crm-step-timer", true);
const tempi = creaStore<TempoStep>("crm-step-tempi", false);

export const useTimerStep = timer.use;
export const useTempiStep = tempi.use;
export const elencoTempiStep = () => tempi.read();
export const elencoTimerStep = () => timer.read();

type Persona = { id: string; nome: string };

const idTimer = (personaId: string, stepId: string) => `${personaId}:${stepId}`;
const oggi = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

/** I secondi contati finora da un timer (acceso o in pausa). */
export function secondiTimer(t: TimerStep | undefined, adesso = Date.now()): number {
  if (!t) return 0;
  const corsa = t.avviatoAt ? Math.max(0, (adesso - Date.parse(t.avviatoAt)) / 1000) : 0;
  return Math.floor(t.accumulatoSec + corsa);
}

/** Da secondi a minuti per il registro (almeno 1 se ha contato qualcosa). */
export const minutiDaSecondi = (sec: number) =>
  sec <= 0 ? 0 : Math.max(1, Math.round(sec / 60));

/** Il totale arrotondato per eccesso alla mezz'ora: 1–30 → 30, 31–60 → 60… */
export const allaMezzOraInEccesso = (min: number) =>
  min <= 0 ? 0 : Math.ceil(min / 30) * 30;

export function timerDi(personaId: string, stepId: string): TimerStep | undefined {
  return timer.read().find((t) => t.id === idTimer(personaId, stepId));
}

export function avviaTimer(stepId: string, lavoroId: string, chi: Persona) {
  const id = idTimer(chi.id, stepId);
  const ora = new Date().toISOString();
  const c = timer.read().find((t) => t.id === id);
  if (c?.avviatoAt) return;
  timer.write(
    c
      ? timer.read().map((t) => (t.id === id ? { ...t, avviatoAt: ora } : t))
      : [
          {
            id,
            stepId,
            lavoroId,
            personaId: chi.id,
            personaNome: chi.nome,
            accumulatoSec: 0,
            avviatoAt: ora,
            createdAt: ora,
          },
          ...timer.read(),
        ],
  );
}

export function pausaTimer(personaId: string, stepId: string) {
  const id = idTimer(personaId, stepId);
  const adesso = Date.now();
  timer.write(
    timer.read().map((t) =>
      t.id === id && t.avviatoAt
        ? { ...t, accumulatoSec: secondiTimer(t, adesso), avviatoAt: undefined }
        : t,
    ),
  );
}

/** Il timer torna a zero (resta spento). */
export function azzeraTimer(personaId: string, stepId: string) {
  const id = idTimer(personaId, stepId);
  timer.write(timer.read().filter((t) => t.id !== id));
}

/** Registra un tempo sullo step. */
export function aggiungiTempo(t: Omit<TempoStep, "id" | "createdAt">) {
  if (!(t.minuti > 0)) return;
  tempi.write([
    { ...t, id: crypto.randomUUID(), createdAt: new Date().toISOString() },
    ...tempi.read(),
  ]);
}

/**
 * «Salva il tempo»: quello che il timer di `dalTimerDi` ha contato va sullo
 * step a nome di `perChi`, e quel timer torna a zero.
 */
export function salvaTimer(
  stepId: string,
  lavoroId: string,
  dalTimerDi: string,
  perChi: Persona,
  chiSalva?: Persona | null,
): number {
  const t = timerDi(dalTimerDi, stepId);
  const minuti = minutiDaSecondi(secondiTimer(t));
  if (minuti > 0)
    aggiungiTempo({
      stepId,
      lavoroId,
      personaId: perChi.id,
      personaNome: perChi.nome,
      minuti,
      giorno: oggi(),
      origine: "timer",
      creatoDaId: chiSalva?.id,
      creatoDaNome: chiSalva?.nome,
    });
  azzeraTimer(dalTimerDi, stepId);
  return minuti;
}

export function togliTempo(id: string) {
  tempi.write(tempi.read().filter((t) => t.id !== id));
}

export const tempiDello = (elenco: TempoStep[], stepId: string) =>
  elenco
    .filter((t) => t.stepId === stepId)
    .sort((a, b) => a.giorno.localeCompare(b.giorno) || a.createdAt.localeCompare(b.createdAt));

export const totaleMinuti = (elenco: TempoStep[], stepId: string) =>
  elenco.filter((t) => t.stepId === stepId).reduce((s, t) => s + t.minuti, 0);

/** Lo step ha dei tempi registrati: le sue ore le contano quelli. */
export const haTempi = (stepId: string) => tempi.read().some((t) => t.stepId === stepId);

/** I timer accesi di una persona (per la spia in alto). */
export const timerAccesi = (elenco: TimerStep[], personaId?: string) =>
  elenco.filter((t) => t.avviatoAt && (!personaId || t.personaId === personaId));

/** Per l'ora a video: 1:05:09 / 12:40 */
export function orologio(sec: number): string {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  const due = (n: number) => String(n).padStart(2, "0");
  return h > 0 ? `${h}:${due(m)}:${due(s)}` : `${m}:${due(s)}`;
}
