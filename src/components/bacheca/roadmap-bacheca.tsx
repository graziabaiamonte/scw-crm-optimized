"use client";

// 🗺️ LA BACHECA «PER MESE» (10/12/2026, piano «stile Jira», task D3).
// È la roadmap dei progetti del Report (`RoadmapProgetti`, vista «mesi»),
// montata qui con i progetti che passano i filtri della Bacheca: nessuna
// logica copiata, cambia solo chi decide quali progetti entrano.
// `RoadmapProgetti` legge dalle righe solo il codice del progetto
// (`_progetto`) e ricalcola avanzamento e semaforo su tutto il progetto,
// quindi basta passargli una riga finta per progetto.
// I dati del Report (`useDatiFonti`) si leggono solo quando questa vista è
// aperta: le altre viste della Bacheca non li pagano.
import { useMemo } from "react";
import { useDatiFonti } from "@/lib/fonti-report";
import type { CardBacheca } from "@/lib/bacheca";
import { RoadmapProgetti } from "@/components/roadmap-progetti";

export function RoadmapDellaBacheca({ card }: { card: CardBacheca[] }) {
  const dati = useDatiFonti();
  const righe = useMemo(
    () =>
      card
        .filter((c) => c.tipo === "progetto")
        .map((c) => ({ _progetto: c.id }) as Record<string, unknown>),
    [card],
  );
  if (righe.length === 0)
    return (
      <p className="rounded-lg border border-dashed border-slate-300 px-2 py-6 text-center text-xs text-slate-400">
        Nessun progetto con questi filtri: la vista per mese mostra solo i
        progetti (compiti e comunicazioni restano nelle colonne).
      </p>
    );
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-3">
      <RoadmapProgetti righe={righe} dati={dati} vista="mesi" perVolta={10} />
    </div>
  );
}
