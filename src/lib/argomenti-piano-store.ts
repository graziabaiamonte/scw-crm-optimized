"use client";
import { spostaInElenco } from "@/lib/nome-azienda-copie";

// GLI ARGOMENTI DEL PIANO EDITORIALE (29/09/2026) — la tendina «Argomento»
// delle righe dei piani mensili (Tecnico, Educativo, Trend di settore…).
// Prima era un elenco fisso nel codice; ora è un'anagrafica che si governa
// da Super Admin › Argomenti piano, come le aree operative: nei piani si
// sceglie soltanto.
// Le righe dei piani portano il NOME dell'argomento, non l'id: lo leggono
// così anche il modulo online del cliente e la stampa. Rinominare qui non
// riscrive le righe già fatte.
// Nel database è la tabella `argomenti_piano` (blocco 61).
//
// PER CLIENTE (12/10/2026, richiesta dell'utente): «gli operativi non devono
// ritrovarsi tutto l'elenco ma solo gli argomenti di quel cliente». Ogni
// argomento si lega a UNO O PIÙ clienti (`aziendeIds`, blocco 83): lo stesso
// «Educativo» può servire a più clienti senza doppioni.
import { useSyncExternalStore } from "react";
import { salvaLocale, leggiLocale, onScrittaAltrove } from "@/lib/storage-sicuro";

export type ArgomentoPiano = {
  id: string;
  nome: string;
  /** i clienti a cui è legato; vuoto = ancora di nessun cliente */
  aziendeIds?: string[];
  createdAt: string;
};

/** Le voci della tendina per un cliente: solo quelle legate a lui. */
export function argomentiPerCliente(
  tutti: ArgomentoPiano[],
  clienteId?: string,
): string[] {
  return clienteId
    ? tutti
        .filter((a) => (a.aziendeIds ?? []).includes(clienteId))
        .map((a) => a.nome)
    : [];
}

const KEY = "crm-argomenti-piano";
const EMPTY: ArgomentoPiano[] = [];
let cache: ArgomentoPiano[] | null = null;
const listeners = new Set<() => void>();
// un'altra scheda ha scritto: si butta la copia in memoria e si rilegge
onScrittaAltrove(KEY, () => {
  cache = null;
  listeners.forEach((l) => l());
});

function read(): ArgomentoPiano[] {
  if (cache) return cache;
  if (typeof window === "undefined") return EMPTY;
  try {
    cache = JSON.parse(leggiLocale(KEY) || "[]") as ArgomentoPiano[];
  } catch {
    cache = [];
  }
  return cache;
}

function write(next: ArgomentoPiano[]) {
  cache = next;
  if (typeof window !== "undefined") salvaLocale(KEY, JSON.stringify(next));
  listeners.forEach((l) => l());
}

/** Nuovo argomento. Se esiste già con lo stesso nome (maiuscole a parte)
 *  non si raddoppia: gli si aggiungono i clienti indicati. */
export function addArgomentoPiano(
  nome: string,
  aziendeIds: string[] = [],
): ArgomentoPiano | null {
  const pulito = nome.trim();
  if (!pulito) return null;
  const gia = read().find(
    (a) => a.nome.toLowerCase() === pulito.toLowerCase(),
  );
  if (gia) {
    const unione = [...new Set([...(gia.aziendeIds ?? []), ...aziendeIds])];
    if (unione.length !== (gia.aziendeIds ?? []).length)
      clientiArgomentoPiano(gia.id, unione);
    return gia;
  }
  const item: ArgomentoPiano = {
    id: crypto.randomUUID(),
    nome: pulito,
    aziendeIds,
    createdAt: new Date().toISOString(),
  };
  write([...read(), item].sort((a, b) => a.nome.localeCompare(b.nome)));
  return item;
}

export function rinominaArgomentoPiano(id: string, nome: string) {
  const pulito = nome.trim();
  if (!pulito) return;
  write(
    read()
      .map((a) => (a.id === id ? { ...a, nome: pulito } : a))
      .sort((a, b) => a.nome.localeCompare(b.nome)),
  );
}

/** I clienti a cui è legato l'argomento (l'elenco intero, già deciso). */
export function clientiArgomentoPiano(id: string, aziendeIds: string[]) {
  write(
    read().map((a) =>
      a.id === id ? { ...a, aziendeIds: [...new Set(aziendeIds)] } : a,
    ),
  );
}

export function removeArgomentoPiano(id: string) {
  write(read().filter((a) => a.id !== id));
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

export function useArgomentiPiano(): ArgomentoPiano[] {
  return useSyncExternalStore(
    subscribe,
    () => read(),
    () => EMPTY,
  );
}

/** L'UNIONE DI DUE AZIENDE (13/10/2026): gli argomenti dei piani del doppione passano
 *  all'azienda che resta. Con `prova` conta soltanto. */
export function spostaAziendaInArgomenti(
  daId: string,
  inId: string,
  nome: string,
  prova = false,
): number {
  const { next, n } = spostaInElenco(read(), daId, inId, nome, [{ id: "aziendeIds", elenco: true }]);
  if (n > 0 && !prova) write(next);
  return n;
}
