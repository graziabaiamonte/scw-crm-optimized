"use client";

// 🎂 PROMEMORIA RICORRENZE — il pezzo "a calendario in automatico" della
// richiesta del 19/08/2026: quando la data di ricordo di un contatto
// (compleanno, onomastico…) è a meno di una settimana, in campana compare
// una notifica. Una all'anno per contatto e per utente: la chiave
// anti-doppione è contatto+anno+utente, così non rispunta a ogni apertura.
import {
  giorniAllaRicorrenza,
  TIPO_RICORRENZA_LABELS,
  type PersonaContatto,
} from "@/lib/persone-store";
import { addNotificaSeNuova } from "@/lib/notifiche-store";

/** Quanti giorni prima ricordarsi di fare gli auguri. */
export const GIORNI_RICORDO = 7;

/**
 * Genera (se mancano) le notifiche per le ricorrenze vicine. La chiama la
 * campana a ogni apertura del CRM: costa poco e non crea mai doppioni.
 */
export function generaNotificheRicorrenze(
  persone: PersonaContatto[],
  utenteId: string,
) {
  const oggi = new Date();
  persone.forEach((p) => {
    const gg = giorniAllaRicorrenza(p);
    if (gg == null || gg > GIORNI_RICORDO) return;
    // l'anno della PROSSIMA occorrenza: se cade l'anno prossimo, è +1
    const base = new Date(p.ricorrenzaData!);
    const quest = new Date(oggi.getFullYear(), base.getMonth(), base.getDate());
    quest.setHours(0, 0, 0, 0);
    const inizioOggi = new Date(oggi);
    inizioOggi.setHours(0, 0, 0, 0);
    const anno =
      quest < inizioOggi ? oggi.getFullYear() + 1 : oggi.getFullYear();
    const tipo = TIPO_RICORRENZA_LABELS[p.ricorrenzaTipo ?? "altro"];
    addNotificaSeNuova(`ricorrenza-${p.id}-${anno}-${utenteId}`, {
      tipo: "contatto",
      testo:
        gg === 0
          ? `Oggi è ${tipo.toLowerCase()} di ${p.nome}${p.aziendaNome ? ` (${p.aziendaNome})` : ""}: un augurio tiene vivo il rapporto`
          : `${tipo} di ${p.nome}${p.aziendaNome ? ` (${p.aziendaNome})` : ""} tra ${gg} giorn${gg === 1 ? "o" : "i"}`,
      perIds: [utenteId],
      href: `/contatti?apri=${p.id}`,
    });
  });
}
