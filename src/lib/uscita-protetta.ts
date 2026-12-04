"use client";

// 🚪 L'USCITA PROTETTA (04/12/2026, richiesta di Simone dopo i numeri Brevo
// persi): una pagina con modifiche non salvate (oggi il report mensile) si
// registra qui; chi vuole uscire dal CRM («Esci») passa prima di qui, e la
// pagina può chiedere «Salva ed esci / Esci senza salvare / Resta».
// I link del menu li intercetta la pagina stessa; questo serve per i
// pulsanti che non sono link.

/** Ritorna true se ha preso in mano l'uscita (e chiamerà `procedi` dopo). */
type Guardia = (procedi: () => void) => boolean;

let guardia: Guardia | null = null;

export function impostaGuardiaUscita(g: Guardia | null) {
  guardia = g;
}

/** Esegue `procedi`, ma prima lascia decidere la pagina con modifiche aperte. */
export function primaDiUscire(procedi: () => void) {
  if (guardia && guardia(procedi)) return;
  procedi();
}

// ── LE BOZZE DEL REPORT, TENUTE NEL BROWSER ─────────────────────────────
// Chiave fuori dal prefisso «crm-»: «Esci» svuota le copie del CRM, ma una
// bozza non salvata non deve sparire con lei.
type BozzaSalvata<T> = { dati: T; quando: string; base?: string };
const chiave = (id: string) => `bozza-report:${id}`;

export function leggiBozza<T>(id: string): BozzaSalvata<T> | null {
  try {
    const v = localStorage.getItem(chiave(id));
    return v ? (JSON.parse(v) as BozzaSalvata<T>) : null;
  } catch {
    return null;
  }
}

export function scriviBozza<T>(id: string, dati: T, base?: string) {
  try {
    localStorage.setItem(chiave(id), JSON.stringify({ dati, quando: new Date().toISOString(), base }));
  } catch {
    // memoria del browser piena o bloccata: resta la bozza nella pagina
  }
}

export function cancellaBozza(id: string) {
  try {
    localStorage.removeItem(chiave(id));
  } catch {
    // niente da fare
  }
}
