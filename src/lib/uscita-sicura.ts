"use client";

// L'USCITA SICURA (03/10/2026, punto S7 del piano di sicurezza).
// Il CRM tiene una copia dei dati nel browser: prima di questa modifica,
// dopo «Esci» restava lì, leggibile da chiunque usasse quel computer.
// Ora, uscendo:
//   1. si spinge al database tutto quello che non c'è ancora arrivato;
//   2. se è tutto su, la copia nel browser si SVUOTA (restano solo le
//      preferenze di questo computer, che non sono dati dei clienti);
//   3. si chiude la sessione e si torna al login.
// Se qualcosa non è riuscito a salire, NON si svuota: chi esce sceglie se
// riprovare o uscire tenendo la copia (le modifiche partono al prossimo
// accesso). Mai perdere lavoro per uscire.
import { createClient } from "@/lib/supabase/client";
import { setChiSei } from "@/lib/team-store";

// Quello che resta nel browser: preferenze di questo computer e i segni
// delle riparazioni già fatte (se sparissero ripartirebbero da capo).
const DA_TENERE = new Set([
  "crm-sveglia-clienti-aperti",
  "crm-calendario-anche-vendite",
  "crm-vendite-anche-produzione",
  "crm-notizie-viste-al",
  "crm-preview-role",
  "crm-preview-caps",
  "crm-ultima-attivita",
  // LA CASSAFORTE DELLE PASSWORD (19/10/2026): è cifrata col PIN, che non
  // si salva mai. Resta qui anche uscendo: ciò che non è ancora arrivato
  // al database (e le vecchie cassaforti personali) non va perso.
  "crm-cassaforte",
  "crm-cassaforte-personale",
]);
const RIPARAZIONE_FATTA = /^crm-(bonifica|ripartenza|azzera)-.*\d{8}$/;

/** Toglie dal browser tutti i dati del CRM. Torna quante chiavi ha tolto. */
export function svuotaCopiaLocale(): number {
  const via: string[] = [];
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (!k || !k.startsWith("crm-")) continue;
      if (DA_TENERE.has(k) || RIPARAZIONE_FATTA.test(k)) continue;
      via.push(k);
    }
    // rimozione diretta: rimuoviLocale/removeItem non fanno partire spinte
    via.forEach((k) => localStorage.removeItem(k));
    sessionStorage.clear();
  } catch {
    // memoria del browser bloccata: non c'è niente da togliere
  }
  return via.length;
}

export type EsitoUscita =
  | { ok: true }
  | { ok: false; motivo: "da-salvare"; tabelle: number }
  // la sincronizzazione non è partita: non si può controllare niente
  | { ok: false; motivo: "non-verificabile" };

/**
 * Esce dal CRM. `tieniCopia` = uscire anche se qualcosa non è salito (la
 * copia resta qui e parte al prossimo accesso). `motivo` finisce nel
 * login, che lo spiega («sei uscito per inattività»).
 */
export async function esciInSicurezza(opts?: {
  tieniCopia?: boolean;
  motivo?: "inattivita";
}): Promise<EsitoUscita> {
  const { spingiTuttoOra, fermaSincronizzazione } = await import(
    "@/lib/sincronizzazione"
  );
  const esito = await spingiTuttoOra();
  if (!esito.ok && !opts?.tieniCopia)
    return esito.spenta
      ? { ok: false, motivo: "non-verificabile" }
      : { ok: false, motivo: "da-salvare", tabelle: esito.inErrore };

  fermaSincronizzazione();
  if (esito.ok) svuotaCopiaLocale();
  try {
    await createClient().auth.signOut();
  } catch {
    // anche se Supabase non risponde, da qui si esce comunque
  }
  setChiSei(null);
  window.location.replace(
    opts?.motivo === "inattivita" ? "/login?uscita=inattivita" : "/login",
  );
  return { ok: true };
}
