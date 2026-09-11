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
    // ⚠️ LA MEMORIA DEL BROWSER È PIENA (o bloccata dalle impostazioni).
    // Prima qui finiva tutto: la modifica restava solo nella memoria
    // volatile della pagina — a schermo si vedeva, ma non era salvata da
    // nessuna parte e NON veniva spinta al database. Alla prima ricarica
    // spariva senza che nessuno avesse visto un errore.
    // Ora si avvisa lo stesso la sincronizzazione: il database diventa la
    // rete di sicurezza quando il browser non ce la fa più.
    segnalaBlocco();
    orecchie.forEach((l) => l(chiave, valore));
    return false;
  }
}

/** Quanto spazio stiamo occupando (in migliaia di caratteri): serve
 *  all'avviso, per dire QUANTO è pieno e non solo che è pieno. */
export function spazioOccupato(): number {
  if (typeof window === "undefined") return 0;
  let totale = 0;
  try {
    for (let i = 0; i < window.localStorage.length; i++) {
      const k = window.localStorage.key(i);
      if (k) totale += k.length + (window.localStorage.getItem(k)?.length ?? 0);
    }
  } catch {
    return 0;
  }
  return Math.round(totale / 1024);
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

// ── LE ALTRE SCHEDE DELLO STESSO BROWSER (10/09/2026) ───────────────────
// Ogni scheda tiene in memoria una copia del suo archivio e, a ogni
// salvataggio, riscrive l'elenco INTERO. Con due schede aperte quella
// rimasta indietro rimetteva a posto quello che l'altra aveva appena
// tolto o spuntato: compiti cancellati che tornavano, «fatto» che
// spariva — e la sincronizzazione poi portava su la copia vecchia.
// Il browser avvisa le altre schede di ogni scrittura (evento «storage»,
// che arriva SOLO alle schede che non hanno scritto): qui lo si ascolta e
// si avvisa lo store giusto, che butta la sua copia e rilegge.
type AscoltatoreAltreSchede = (valore: string | null) => void;
const altreSchede = new Map<string, Set<AscoltatoreAltreSchede>>();

/** Avvisa quando UN'ALTRA scheda scrive questa chiave. */
export function onScrittaAltrove(
  chiave: string,
  l: AscoltatoreAltreSchede,
): () => void {
  let set = altreSchede.get(chiave);
  if (!set) {
    set = new Set();
    altreSchede.set(chiave, set);
  }
  set.add(l);
  return () => {
    set!.delete(l);
  };
}

if (typeof window !== "undefined") {
  window.addEventListener("storage", (e) => {
    // chiave nulla = svuotamento totale: non capita nel CRM
    if (!e.key) return;
    altreSchede.get(e.key)?.forEach((l) => l(e.newValue));
  });
}

/**
 * Avvisa gli ascoltatori come se avesse scritto un'altra scheda: serve
 * quando qualcuno cambia il localStorage SENZA passare dallo store (la
 * sincronizzazione, quando ripara un collegamento rotto), perché la copia
 * che lo store tiene in memoria va buttata anche qui dentro.
 */
export function avvisaScrittaQui(chiave: string, valore: string | null) {
  altreSchede.get(chiave)?.forEach((l) => l(valore));
}
