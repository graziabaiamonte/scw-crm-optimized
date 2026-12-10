// ▶ LO STEP «IN CORSO» CHE SI VEDE (10/12/2026, task F1 del piano «stile
// Jira», proposta ⑥).
//
// Chi ha il timer ACCESO su uno step ci sta lavorando adesso: è un fatto
// che il CRM conosce già (tabella `step_timer`, blocco 85, sincronizzata),
// ma finora lo vedeva solo chi aveva acceso il timer. Qui lo si trasforma
// in un elenco di persone per step e per progetto, così Sveglia, Calendario
// e Bacheca possono mostrare «▶ K» (l'iniziale di chi lavora).
//
// Nessun campo nuovo e nessun SQL: si legge solo `step_timer`. Funzioni
// pure, senza React: chi le usa le mette in un `useMemo` sugli array degli
// store (cambiano identità solo quando cambia lo store), una volta per
// render e non per riga.
import { timerAccesi, type TimerStep } from "@/lib/tempi-step-store";

/** Una persona che sta lavorando adesso a uno step. */
export type InCorsoDi = { personaId: string; iniziale: string; nome: string };

/** L'iniziale da mostrare nel pallino: dal nome della squadra, poi da
 *  quello salvato sul timer, poi «?». */
function inizialeDi(nome: string): string {
  return (nome.trim()[0] ?? "?").toUpperCase();
}

/** Raccoglie i timer accesi per una chiave (step o progetto): ogni persona
 *  una volta sola, in ordine di avvio. */
function raccogli(
  timers: TimerStep[],
  persone: { id: string; nome: string }[],
  chiave: (t: TimerStep) => string | undefined,
): Map<string, InCorsoDi[]> {
  const nomi = new Map(persone.map((p) => [p.id, p.nome]));
  const mappa = new Map<string, InCorsoDi[]>();
  const accesi = [...timerAccesi(timers)].sort((a, b) =>
    (a.avviatoAt ?? "").localeCompare(b.avviatoAt ?? ""),
  );
  for (const t of accesi) {
    const k = chiave(t);
    if (!k) continue;
    const nome = nomi.get(t.personaId) ?? t.personaNome ?? "";
    const elenco = mappa.get(k) ?? [];
    if (elenco.some((x) => x.personaId === t.personaId)) continue;
    elenco.push({ personaId: t.personaId, iniziale: inizialeDi(nome), nome });
    mappa.set(k, elenco);
  }
  return mappa;
}

/**
 * Chi sta lavorando a ogni step adesso: stepId → persone. `persone` serve
 * solo per il nome aggiornato; chi non c'è più nella squadra usa il nome
 * salvato sul timer.
 */
export const stepInCorso = (
  timers: TimerStep[],
  persone: { id: string; nome: string }[],
) => raccogli(timers, persone, (t) => t.stepId);

/**
 * Lo stesso, raccolto per PROGETTO: lavoroId → persone (ognuna una volta,
 * anche con timer accesi su più step dello stesso progetto). Il timer porta
 * già il suo `lavoroId` (lo scrive `avviaTimer`).
 */
export const progettiInCorso = (
  timers: TimerStep[],
  persone: { id: string; nome: string }[],
) => raccogli(timers, persone, (t) => t.lavoroId);

/** Il testo del suggerimento: «Kristal e Diletta ci stanno lavorando». */
export function chiStaLavorando(elenco: InCorsoDi[]): string {
  const nomi = elenco.map((x) => x.nome || "Qualcuno");
  if (nomi.length === 0) return "";
  const lista =
    nomi.length === 1
      ? nomi[0]
      : `${nomi.slice(0, -1).join(", ")} e ${nomi[nomi.length - 1]}`;
  return `${lista} ${nomi.length === 1 ? "ci sta" : "ci stanno"} lavorando adesso (timer acceso)`;
}
