"use client";

// IL DIARIO «COSA ABBIAMO FATTO» — il registro delle interazioni:
// chiamate, email, WhatsApp, incontri e note. Salva nel browser e la
// sincronizzazione lo porta nella tabella `interazioni`.
//
// Nato per le AZIENDE (il vecchio campo `contattoId` era l'azienda), dal
// 09/09/2026 vale anche e soprattutto per le PERSONE: i contatti a freddo
// dei venditori. Ogni voce può stare su una persona, su un'azienda, o su
// tutte e due. Regola voluta dall'utente: VELOCE e SENZA CAMPI OBBLIGATORI —
// una voce può essere anche solo «Chiamata», senza una parola di testo.
import { useSyncExternalStore } from "react";
import { salvaLocale, leggiLocale } from "@/lib/storage-sicuro";
import { firma } from "@/lib/team-store";

export type TipoInterazione =
  | "chiamata"
  | "email"
  | "whatsapp"
  | "incontro"
  | "nota";

export const TIPI_INTERAZIONE: TipoInterazione[] = [
  "chiamata",
  "email",
  "whatsapp",
  "incontro",
  "nota",
];

export type Interazione = {
  id: string;
  /** la persona (tabella `contatti`) a cui si riferisce la voce */
  personaId?: string;
  /** l'azienda (tabella `aziende`) — quella della persona, o da sola */
  aziendaId?: string;
  tipo: TipoInterazione;
  testo?: string;
  data: string; // ISO: quando è successo
  /** «risentire il…» deciso in questa voce ("YYYY-MM-DD") */
  risentireIl?: string;
  // chi l'ha scritta: firmato dallo store
  creatoDaId?: string;
  creatoDaNome?: string;
  createdAt?: string;
};

export const TIPO_INTERAZIONE_LABELS: Record<TipoInterazione, string> = {
  chiamata: "Chiamata",
  email: "Email",
  whatsapp: "WhatsApp",
  incontro: "Incontro",
  nota: "Nota",
};

const KEY = "crm-interazioni";
const EMPTY: Interazione[] = [];
let cache: Interazione[] | null = null;
const listeners = new Set<() => void>();

function read(): Interazione[] {
  if (cache) return cache;
  if (typeof window === "undefined") return EMPTY;
  try {
    const grezze = JSON.parse(leggiLocale(KEY) || "[]") as (Interazione & {
      contattoId?: string;
    })[];
    // le voci di prima del 09/09/2026 chiamavano l'azienda `contattoId`
    cache = grezze.map(({ contattoId, ...i }) =>
      contattoId && !i.aziendaId ? { ...i, aziendaId: contattoId } : i,
    );
  } catch {
    cache = [];
  }
  return cache;
}

function write(next: Interazione[]) {
  cache = next;
  if (typeof window !== "undefined") {
    salvaLocale(KEY, JSON.stringify(next));
  }
  listeners.forEach((l) => l());
}

export function addInterazione(i: {
  personaId?: string;
  aziendaId?: string;
  tipo: TipoInterazione;
  testo?: string;
  risentireIl?: string;
  /** quando è successo; se manca, adesso */
  data?: string;
}): Interazione {
  const adesso = new Date().toISOString();
  const item: Interazione = {
    ...firma(),
    ...i,
    testo: i.testo?.trim() || undefined,
    risentireIl: i.risentireIl || undefined,
    id: crypto.randomUUID(),
    data: i.data ?? adesso,
    createdAt: adesso,
  };
  write([item, ...read()]);
  return item;
}

export function updateInterazione(id: string, patch: Partial<Interazione>) {
  write(read().map((i) => (i.id === id ? { ...i, ...patch } : i)));
}

export function removeInterazione(id: string) {
  write(read().filter((i) => i.id !== id));
}

/** Tutte le voci di una persona (o di un'azienda): quando si cancella lei. */
export function rimuoviInterazioniDi(di: {
  personaId?: string;
  aziendaId?: string;
}) {
  const resto = read().filter(
    (i) =>
      !(
        (di.personaId && i.personaId === di.personaId) ||
        (di.aziendaId && i.aziendaId === di.aziendaId)
      ),
  );
  if (resto.length !== read().length) write(resto);
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

/** Le voci di una persona, o di un'azienda (dalla più recente). */
export function useInterazioni(filtro: {
  personaId?: string;
  aziendaId?: string;
}): Interazione[] {
  const all = useSyncExternalStore(
    subscribe,
    () => read(),
    () => EMPTY,
  );
  return all
    .filter(
      (i) =>
        (filtro.personaId && i.personaId === filtro.personaId) ||
        (filtro.aziendaId && i.aziendaId === filtro.aziendaId),
    )
    .sort((a, b) => b.data.localeCompare(a.data));
}

/** TUTTE le interazioni, senza filtro: le leggono i Report e la Dashboard. */
export function useTutteInterazioni(): Interazione[] {
  return useSyncExternalStore(
    subscribe,
    () => read(),
    () => EMPTY,
  );
}

/** L'ultima voce scritta su una persona (per la riga «Da risentire»). */
export function ultimaInterazioneDi(
  tutte: Interazione[],
  personaId: string,
): Interazione | undefined {
  let ultima: Interazione | undefined;
  for (const i of tutte) {
    if (i.personaId !== personaId) continue;
    if (!ultima || i.data > ultima.data) ultima = i;
  }
  return ultima;
}
