// L'ULTIMA ATTIVITÀ nel CRM (03/10/2026): la legge l'uscita per
// inattività. È una preferenza di questo computer, non un dato: non va al
// database e l'uscita sicura non la cancella.
export const CHIAVE_ULTIMA_ATTIVITA = "crm-ultima-attivita";

/** Segna «adesso» come ultima attività (anche appena entrati). */
export function segnaAttivita() {
  try {
    localStorage.setItem(CHIAVE_ULTIMA_ATTIVITA, String(Date.now()));
  } catch {
    // memoria bloccata: l'uscita per inattività resta senza riferimento
  }
}
