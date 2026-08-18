"use client";

// Salvataggio LOCALE a prova di browser.
// Alcuni browser (impostazioni privacy, "blocca dati dei siti", spazio pieno,
// navigazione protetta) rifiutano la scrittura: prima l'errore interrompeva
// l'operazione e il pulsante Salva sembrava non funzionare. Qui l'errore viene
// intercettato, i dati restano validi per la sessione e l'app può avvisare.

let bloccato = false;
const listeners = new Set<() => void>();

/** true se il browser sta rifiutando di salvare i dati. */
export function storageBloccato(): boolean {
  return bloccato;
}

export function onStorageBloccato(l: () => void): () => void {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
}

function segnalaBlocco() {
  if (bloccato) return;
  bloccato = true;
  listeners.forEach((l) => l());
}

// ── L'ORECCHIO DELLA SINCRONIZZAZIONE ───────────────────────────────────
// Tutti gli store salvano passando da qui: chi si registra viene avvisato
// di OGNI scrittura locale (chiave + contenuto) e può spingerla al database.
// Un punto solo di aggancio: gli store non sanno niente di Supabase.
type AscoltatoreSalvataggio = (chiave: string, valore: string) => void;
const orecchie = new Set<AscoltatoreSalvataggio>();

export function onSalvaLocale(l: AscoltatoreSalvataggio): () => void {
  orecchie.add(l);
  return () => {
    orecchie.delete(l);
  };
}

/** Scrive senza mai lanciare: se il browser rifiuta, lo segnala e prosegue. */
export function salvaLocale(chiave: string, valore: string): boolean {
  if (typeof window === "undefined") return false;
  try {
    window.localStorage.setItem(chiave, valore);
    orecchie.forEach((l) => l(chiave, valore));
    return true;
  } catch {
    segnalaBlocco();
    return false;
  }
}

/** Legge senza mai lanciare. */
export function leggiLocale(chiave: string): string | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage.getItem(chiave);
  } catch {
    segnalaBlocco();
    return null;
  }
}

export function rimuoviLocale(chiave: string) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(chiave);
  } catch {
    segnalaBlocco();
  }
}

/** Prova di scrittura all'avvio: serve ad avvisare subito l'utente. */
export function verificaStorage(): boolean {
  if (typeof window === "undefined") return true;
  try {
    const k = "__crm_test__";
    window.localStorage.setItem(k, "1");
    window.localStorage.removeItem(k);
    return true;
  } catch {
    segnalaBlocco();
    return false;
  }
}
