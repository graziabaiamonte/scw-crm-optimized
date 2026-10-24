"use client";

// 🔁 IL MOTORE DEI RINNOVI ANNUALI (24/10/2026, fase 5 passo 3): quando è
// il momento (vedi lib/giro-rinnovo.ts) fa nascere il lavoro di rinnovo
// della voce annuale e avvisa chi lo lavora. Gira in ogni CRM aperto, dopo
// che i dati sono arrivati dal database: se due browser lo creano insieme,
// la sincronizzazione tiene quello arrivato prima (progetti-doppi.ts).
import { useEffect, useRef } from "react";
import { useArchivioPreventivi } from "@/lib/archivio-preventivi-store";
import { addLavoro, useLavori } from "@/lib/lavori-store";
import { getServizioByCodice } from "@/lib/servizi-store";
import { addNotificaSeNuova } from "@/lib/notifiche-store";
import { elencoTeam } from "@/lib/team-store";
import { useSincronizzazione } from "@/lib/sincronizzazione";
import { lavoroDiRinnovo, rinnoviDaCreare } from "@/lib/giro-rinnovo";

export function MotoreRinnovi() {
  const preventivi = useArchivioPreventivi();
  const lavori = useLavori();
  const fase = useSincronizzazione().fase;
  const pronto = process.env.NEXT_PUBLIC_AUTH_ATTIVA === "true" ? fase === "attiva" : true;
  // in questo browser, una volta sola anche se la pagina si ridisegna
  const fatti = useRef(new Set<string>());
  useEffect(() => {
    if (!pronto) return;
    const t = setTimeout(() => {
      for (const x of rinnoviDaCreare(preventivi, lavori)) {
        const chiave = `rinnovo-nato:${x.p.id}:${x.riga.id}:${x.rinnovoDel}`;
        if (fatti.current.has(chiave)) continue;
        fatti.current.add(chiave);
        const nuovo = addLavoro(lavoroDiRinnovo(x, lavori, getServizioByCodice(x.riga.codice)));
        const per = nuovo.assegnatiA?.length
          ? nuovo.assegnatiA
          : elencoTeam().filter((p) => p.ruolo === "admin").map((p) => p.id);
        addNotificaSeNuova(
          chiave,
          {
            tipo: "task",
            testo: `🔁 Nuovo lavoro nella sveglia: ${nuovo.titolo} di ${x.p.cliente} — scade il ${x.anniversario.toLocaleDateString("it-IT")}`,
            perIds: per,
            href: `/calendario?apri=l-${nuovo.id}`,
          },
          chiave,
        );
      }
    }, 8000);
    return () => clearTimeout(t);
  }, [preventivi, lavori, pronto]);
  return null;
}
