"use client";

// ⏰ GLI AVVISI DELLE SCADENZE DEI PROGETTI (06/11/2026, richiesta
// dell'utente). Un progetto non ancora finito, con la sua data in sveglia,
// manda un avviso nella campanella a chi ci lavora e agli amministratori:
// una volta 7 giorni prima (o appena entra nei 7 giorni) e una volta il
// giorno stesso. Senza data niente avviso: il report dice che manca.
// Gira in ogni CRM aperto; l'id fisso della notifica fa sì che due browser
// scrivano la stessa riga, non due.
import { useEffect, useRef } from "react";
import { progettoChiuso, eProgettoReport } from "@/lib/lavori-store";
import { useLavoriAttivi } from "@/lib/sospensioni";
import { addNotificaSeNuova } from "@/lib/notifiche-store";
import { elencoTeam } from "@/lib/team-store";
import { useSincronizzazione } from "@/lib/sincronizzazione";

const GIORNO = 86_400_000;

export function AvvisiScadenzaProgetti() {
  // senza i progetti sospesi (04/12/2026)
  const lavori = useLavoriAttivi();
  const fase = useSincronizzazione().fase;
  const pronto = process.env.NEXT_PUBLIC_AUTH_ATTIVA === "true" ? fase === "attiva" : true;
  const fatti = useRef(new Set<string>());
  useEffect(() => {
    if (!pronto) return;
    const t = setTimeout(() => {
      const oggi = new Date();
      oggi.setHours(0, 0, 0, 0);
      const admin = elencoTeam()
        .filter((p) => p.ruolo === "admin")
        .map((p) => p.id);
      for (const l of lavori) {
        // i «Report mensile» hanno già la loro data automatica e il loro
        // promemoria: qui solo i progetti veri
        if (!l.scadenza || progettoChiuso(l) || eProgettoReport(l)) continue;
        const fine = new Date(l.scadenza);
        fine.setHours(0, 0, 0, 0);
        const giorni = Math.round((fine.getTime() - oggi.getTime()) / GIORNO);
        // fuori dai 7 giorni, o già passata: niente (il report la segna)
        if (giorni < 0 || giorni > 7) continue;
        const soglia = giorni === 0 ? "oggi" : "7gg";
        const chiave = `scadenza-progetto:${l.id}:${l.scadenza.slice(0, 10)}:${soglia}`;
        if (fatti.current.has(chiave)) continue;
        fatti.current.add(chiave);
        const per = [...new Set([...(l.assegnatiA ?? []), ...admin])];
        const quando =
          giorni === 0
            ? "scade OGGI"
            : `scade il ${fine.toLocaleDateString("it-IT")} (tra ${giorni} ${giorni === 1 ? "giorno" : "giorni"})`;
        addNotificaSeNuova(
          chiave,
          {
            tipo: "task",
            testo: `⏰ ${l.cliente ? `${l.cliente} · ` : ""}${l.titolo}: ${quando} e non è ancora finito`,
            perIds: per,
            href: `/calendario?apri=l-${l.id}`,
          },
          chiave,
        );
      }
    }, 4000);
    return () => clearTimeout(t);
  }, [pronto, lavori]);
  return null;
}
