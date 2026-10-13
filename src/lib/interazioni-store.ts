"use client";
import { spostaInElenco } from "@/lib/nome-azienda-copie";

// IL DIARIO «COSA ABBIAMO FATTO» — il registro delle interazioni:
// chiamate, email, WhatsApp, incontri e note. Salva nel browser e la
// sincronizzazione lo porta nella tabella `interazioni`.
//
// Nato per le AZIENDE (il vecchio campo `contattoId` era l'azienda), dal
// 09/09/2026 vale anche e soprattutto per le PERSONE: i contatti a freddo
// dei venditori. Ogni voce può stare su una persona, su un'azienda, o su
// tutte e due. Regola voluta dall'utente: VELOCE e SENZA CAMPI OBBLIGATORI —
// una voce può essere anche solo «Chiamata», senza una parola di testo.
//
// UNA VOCE È UNO STEP (sempre 09/09/2026, col calendario vendite): se
// `fatto` è vero è una cosa successa, se è falso è in PROGRAMMA e compare
// nel calendario vendite alla sua data. Con `opportunitaId` lo step entra
// nella timeline di quell'opportunità (contatto × area operativa).
import { useSyncExternalStore } from "react";
import { salvaLocale, leggiLocale, onScrittaAltrove } from "@/lib/storage-sicuro";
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
  /** l'opportunità (contatto × area) di cui questo step fa parte */
  opportunitaId?: string;
  tipo: TipoInterazione;
  testo?: string;
  data: string; // ISO: quando è successo, o quando è in programma
  /** vero = successo; falso = in programma (calendario vendite) */
  fatto: boolean;
  /** quanto dura lo step in programma (minuti) */
  durataMin?: number;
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
// un'altra scheda ha scritto: si butta la copia in memoria e si rilegge
onScrittaAltrove(KEY, () => {
  cache = null;
  listeners.forEach((l) => l());
});

function read(): Interazione[] {
  if (cache) return cache;
  if (typeof window === "undefined") return EMPTY;
  try {
    const grezze = JSON.parse(leggiLocale(KEY) || "[]") as (Omit<
      Interazione,
      "fatto"
    > & {
      contattoId?: string;
      fatto?: boolean;
    })[];
    cache = grezze.map(({ contattoId, ...i }) => ({
      ...i,
      // le voci di prima del 09/09/2026 chiamavano l'azienda `contattoId`
      ...(contattoId && !i.aziendaId ? { aziendaId: contattoId } : {}),
      // …e non sapevano di essere step: una voce scritta è una cosa fatta
      fatto: i.fatto !== false,
    }));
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
  opportunitaId?: string;
  tipo: TipoInterazione;
  testo?: string;
  risentireIl?: string;
  /** quando è successo (o quando è in programma); se manca, adesso */
  data?: string;
  /** falso = in programma; se manca, è una cosa fatta */
  fatto?: boolean;
  durataMin?: number;
}): Interazione {
  const adesso = new Date().toISOString();
  const item: Interazione = {
    ...firma(),
    ...i,
    testo: i.testo?.trim() || undefined,
    risentireIl: i.risentireIl || undefined,
    id: crypto.randomUUID(),
    data: i.data ?? adesso,
    fatto: i.fatto !== false,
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

/** Lettura secca per moduli non-React. */
export function interazioniTutte(): Interazione[] {
  return read();
}

/** Le voci di una persona, di un'azienda o di un'opportunità (dalla più recente). */
export function useInterazioni(filtro: {
  personaId?: string;
  aziendaId?: string;
  opportunitaId?: string;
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
        (filtro.aziendaId && i.aziendaId === filtro.aziendaId) ||
        (filtro.opportunitaId && i.opportunitaId === filtro.opportunitaId),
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
  return ultimoStepFatto(tutte, { personaId });
}

/** L'ultimo step FATTO di una persona, di un'azienda o di un'opportunità. */
export function ultimoStepFatto(
  tutte: Interazione[],
  di: { personaId?: string; aziendaId?: string; opportunitaId?: string },
): Interazione | undefined {
  let ultima: Interazione | undefined;
  for (const i of tutte) {
    if (!i.fatto) continue;
    const mio =
      (di.personaId && i.personaId === di.personaId) ||
      (di.aziendaId && i.aziendaId === di.aziendaId) ||
      (di.opportunitaId && i.opportunitaId === di.opportunitaId);
    if (!mio) continue;
    if (!ultima || i.data > ultima.data) ultima = i;
  }
  return ultima;
}

/** Il prossimo step IN PROGRAMMA (il più vicino nel tempo). */
export function prossimoStep(
  tutte: Interazione[],
  di: { personaId?: string; aziendaId?: string; opportunitaId?: string },
): Interazione | undefined {
  let prossimo: Interazione | undefined;
  for (const i of tutte) {
    if (i.fatto) continue;
    const mio =
      (di.personaId && i.personaId === di.personaId) ||
      (di.aziendaId && i.aziendaId === di.aziendaId) ||
      (di.opportunitaId && i.opportunitaId === di.opportunitaId);
    if (!mio) continue;
    if (!prossimo || i.data < prossimo.data) prossimo = i;
  }
  return prossimo;
}

/** L'UNIONE DI DUE AZIENDE (13/10/2026): il diario dei contatti del doppione passano
 *  all'azienda che resta. Con `prova` conta soltanto. */
export function spostaAziendaInInterazioni(
  daId: string,
  inId: string,
  nome: string,
  prova = false,
): number {
  const { next, n } = spostaInElenco(read(), daId, inId, nome, [{ id: "aziendaId" }]);
  if (n > 0 && !prova) write(next);
  return n;
}
