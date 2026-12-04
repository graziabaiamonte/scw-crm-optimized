"use client";

// ⏳ L'AVVISO DELL'ATTESA DEL CLIENTE (24/10/2026, fase 2, deciso
// dall'utente): un progetto «In attesa del cliente» da 7 giorni o più
// manda un avviso a chi lo segue (alla Proprietà se non lo segue nessuno).
// Una volta sola per ogni attesa: l'id fisso fa sì che due browser scrivano
// la stessa notifica, non due.
import { useEffect } from "react";
import { GIORNI_ATTESA_CLIENTE, statoDi } from "@/lib/lavori-store";
import { useLavoriAttivi } from "@/lib/sospensioni";
import { addNotificaSeNuova } from "@/lib/notifiche-store";
import { elencoTeam } from "@/lib/team-store";
import { useSincronizzazione } from "@/lib/sincronizzazione";

export function AvvisoAttesaCliente() {
  // senza i progetti sospesi (04/12/2026)
  const lavori = useLavoriAttivi();
  const fase = useSincronizzazione().fase;
  // con una copia ancora in arrivo dal database non si avvisa nessuno
  const pronto = process.env.NEXT_PUBLIC_AUTH_ATTIVA === "true" ? fase === "attiva" : true;
  useEffect(() => {
    if (!pronto) return;
    const t = setTimeout(() => {
      const limite = Date.now() - GIORNI_ATTESA_CLIENTE * 86_400_000;
      for (const l of lavori) {
        if (statoDi(l) !== "attesa_cliente" || !l.attesaDal) continue;
        if (new Date(l.attesaDal).getTime() > limite) continue;
        const per = l.assegnatiA?.length
          ? l.assegnatiA
          : elencoTeam().filter((x) => x.ruolo === "admin").map((x) => x.id);
        const chiave = `attesa-cliente:${l.id}:${l.attesaDal.slice(0, 10)}`;
        const giorni = Math.floor((Date.now() - new Date(l.attesaDal).getTime()) / 86_400_000);
        addNotificaSeNuova(
          chiave,
          {
            tipo: "task",
            testo: `«${l.titolo}»${l.cliente ? ` di ${l.cliente}` : ""} è in attesa del cliente da ${giorni} giorni: va sollecitato`,
            perIds: per,
            href: `/calendario?apri=l-${l.id}`,
          },
          chiave,
        );
      }
    }, 5000);
    return () => clearTimeout(t);
  }, [lavori, pronto]);
  return null;
}
