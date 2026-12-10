"use client";

// ▶ K — CHI STA LAVORANDO ADESSO A QUESTO STEP (10/12/2026, task F2 del
// piano «stile Jira»). Un pallino con l'iniziale di chi ha il timer acceso
// sullo step: lo mostrano la riga dello step nella Sveglia e il riquadro
// dello step nel calendario. La regola sta in lib/step-in-corso.ts; qui
// solo il disegno. I timer accesi sono pochi (uno per persona e step), quindi
// filtrarli per riga costa niente.
import { useMemo } from "react";
import { useTimerStep } from "@/lib/tempi-step-store";
import { useTeam } from "@/lib/team-store";
import { stepInCorso, chiStaLavorando } from "@/lib/step-in-corso";
import { cn } from "@/lib/utils";

export function BadgeStepInCorso({
  stepId,
  grande,
}: {
  stepId: string;
  /** il riquadro del calendario ha caratteri più grandi della Sveglia */
  grande?: boolean;
}) {
  const timers = useTimerStep();
  const team = useTeam();
  const chi = useMemo(
    () =>
      stepInCorso(
        timers.filter((t) => t.stepId === stepId),
        team,
      ).get(stepId) ?? [],
    [timers, team, stepId],
  );
  if (chi.length === 0) return null;
  return (
    <span
      title={chiStaLavorando(chi)}
      className={cn(
        "inline-flex shrink-0 items-center gap-0.5 rounded-full bg-emerald-600 px-1.5 font-bold text-white",
        grande ? "py-0.5 text-[11px]" : "text-[10px]",
      )}
    >
      <span aria-hidden>▶</span>
      {chi.map((x) => x.iniziale).join(" ")}
    </span>
  );
}
