"use client";
import { spostaInElenco } from "@/lib/nome-azienda-copie";
import { rinominaInElenco } from "@/lib/nome-azienda-copie";

// Store LOCALE dei CONTATTI (persone/referenti) collegati alle AZIENDE —
// stile vtenext: "Contatti" = persone, "Aziende" = ragioni sociali.
// L'azienda è il record del contatti-store attuale (id = Contatto.id).
// Diventerà la tabella `contacts` (con account_id) con Supabase.
import { useSyncExternalStore } from "react";
import { salvaLocale, leggiLocale, rimuoviLocale, onScrittaAltrove } from "@/lib/storage-sicuro";
import { firma } from "@/lib/team-store";
import { areeTutte } from "@/lib/aree-operative-store";
import { rimuoviInterazioniDi } from "@/lib/interazioni-store";
import { rimuoviOpportunitaDi } from "@/lib/opportunita-store";
import type { Relazione } from "@/lib/contatti-store";

export type PersonaContatto = {
  id: string;
  nome: string; // nome e cognome
  aziendaId?: string; // collegamento all'azienda (Contatto.id)
  aziendaNome?: string; // snapshot leggibile
  ruolo?: string; // es. "Titolare", "Resp. marketing"
  /** IL TIPO (10/10/2026): cliente, fornitore, partner, prospect. Vuoto =
   *  quello della sua azienda (vedi components/tipo-relazione.tsx). */
  relazione?: Relazione;
  telefono?: string;
  email?: string;
  note?: string;
  /**
   * LA RICORRENZA COMMERCIALE (19/08/2026): compleanno, onomastico o
   * un'altra data cara al contatto. Ogni anno, quando si avvicina, la
   * campanella la ricorda: una telefonata di auguri tiene legato il cliente.
   */
  ricorrenzaData?: string; // ISO data (l'anno conta solo come partenza)
  ricorrenzaTipo?: TipoRicorrenza;
  /**
   * IL CONSENSO NEWSLETTER (21/08/2026): riceve le newsletter di Scalaweb
   * solo chi è 'si'. Nessun valore = mai chiesto. 'disiscritto' arriva
   * anche da Brevo e non va riacceso a mano senza un nuovo consenso.
   */
  consensoNewsletter?: "si" | "no" | "disiscritto";
  consensoData?: string; // ISO: quando è stato dato/tolto
  consensoOrigine?: "sito" | "manuale" | "import";
  /**
   * LE AREE OPERATIVE (25/08/2026): id delle aree di Scalaweb (Privacy,
   * Siti Web, Grafica…) a cui il contatto è interessato — servono a
   * MIRARE le newsletter. L'elenco vive in aree-operative-store.
   */
  areeOperative?: string[];
  /**
   * «RISENTIRE IL…» (09/09/2026): la data viva del prossimo contatto,
   * decisa dal venditore scrivendo nel diario. Una sola per persona: la
   * Dashboard la mostra nel riquadro «Da risentire» quando arriva o è
   * passata; si azzera scrivendo la voce successiva o col «fatto».
   */
  risentireIl?: string; // "YYYY-MM-DD"
  assegnatoA?: string; // id persona del team che lo gestisce
  assegnatiA?: string[]; // persone del CRM da tenere informate (Alert)
  // Chi ha inserito il contatto: firmato dallo store, serve ai report
  creatoDaId?: string;
  creatoDaNome?: string;
  createdAt: string;
};

export type TipoRicorrenza =
  | "compleanno"
  | "onomastico"
  | "anniversario"
  | "altro";
export const TIPI_RICORRENZA: TipoRicorrenza[] = [
  "compleanno",
  "onomastico",
  "anniversario",
  "altro",
];
export const TIPO_RICORRENZA_LABELS: Record<TipoRicorrenza, string> = {
  compleanno: "🎂 Compleanno",
  onomastico: "Onomastico",
  anniversario: "Anniversario",
  altro: "Ricorrenza",
};

/**
 * Quanti giorni mancano alla PROSSIMA volta che la ricorrenza cade
 * (giorno e mese contano, l'anno no). null = nessuna ricorrenza.
 */
export function giorniAllaRicorrenza(p: PersonaContatto): number | null {
  if (!p.ricorrenzaData) return null;
  const base = new Date(p.ricorrenzaData);
  if (Number.isNaN(base.getTime())) return null;
  const oggi = new Date();
  oggi.setHours(0, 0, 0, 0);
  const prossima = new Date(
    oggi.getFullYear(),
    base.getMonth(),
    base.getDate(),
  );
  if (prossima < oggi) prossima.setFullYear(oggi.getFullYear() + 1);
  return Math.round((prossima.getTime() - oggi.getTime()) / 86400000);
}

/**
 * Quanti giorni mancano al «risentire il» (0 = oggi, negativo = in
 * ritardo). null = nessun promemoria.
 */
export function giorniAlRisentire(p: PersonaContatto): number | null {
  if (!p.risentireIl) return null;
  const d = new Date(p.risentireIl + "T00:00:00");
  if (Number.isNaN(d.getTime())) return null;
  const oggi = new Date();
  oggi.setHours(0, 0, 0, 0);
  return Math.round((d.getTime() - oggi.getTime()) / 86400000);
}

/** Lettura secca per moduli non-React (campanella, report). */
export function personeTutte(): PersonaContatto[] {
  return read();
}

const KEY = "crm-persone";
const EMPTY: PersonaContatto[] = [];
let cache: PersonaContatto[] | null = null;
const listeners = new Set<() => void>();
// un'altra scheda ha scritto: si butta la copia in memoria e si rilegge
onScrittaAltrove(KEY, () => {
  cache = null;
  listeners.forEach((l) => l());
});

function read(): PersonaContatto[] {
  if (cache) return cache;
  if (typeof window === "undefined") return EMPTY;
  try {
    cache = JSON.parse(
      leggiLocale(KEY) || "[]",
    ) as PersonaContatto[];
  } catch {
    cache = [];
  }
  return cache;
}

function write(next: PersonaContatto[]) {
  cache = next;
  if (typeof window !== "undefined") {
    salvaLocale(KEY, JSON.stringify(next));
  }
  listeners.forEach((l) => l());
}

export function addPersonaContatto(
  p: Omit<PersonaContatto, "id" | "createdAt">,
): PersonaContatto {
  const item: PersonaContatto = {
    ...firma(),
    ...p,
    // LA NEWSLETTER (25/11/2026, richiesta dell'utente): ogni contatto
    // nuovo nasce «Iscritto», a meno che chi lo crea abbia già scelto
    ...(p.consensoNewsletter == null
      ? {
          consensoNewsletter: "si" as const,
          consensoData: new Date().toISOString(),
          consensoOrigine: p.consensoOrigine ?? ("manuale" as const),
        }
      : {}),
    // senza aree scelte (contatto al volo, importazioni…): tutte (25/11/2026)
    areeOperative: p.areeOperative?.length ? p.areeOperative : areeTutte().map((a) => a.id),
    id: crypto.randomUUID(),
    createdAt: new Date().toISOString(),
  };
  write([item, ...read()]);
  return item;
}

export function updatePersonaContatto(
  id: string,
  patch: Partial<PersonaContatto>,
) {
  write(read().map((p) => (p.id === id ? { ...p, ...patch } : p)));
}

export function removePersonaContatto(id: string) {
  write(read().filter((p) => p.id !== id));
  // il diario segue la persona (sul database lo fa la cascata; qui va
  // fatto a mano, altrimenti restano voci orfane nel browser)
  rimuoviInterazioniDi({ personaId: id });
  rimuoviOpportunitaDi({ personaId: id });
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

// Tutte le persone (o solo quelle di un'azienda).
export function usePersone(aziendaId?: string): PersonaContatto[] {
  const all = useSyncExternalStore(
    subscribe,
    () => read(),
    () => EMPTY,
  );
  return aziendaId ? all.filter((p) => p.aziendaId === aziendaId) : all;
}

/** L'AZIENDA RINOMINATA (13/10/2026): il nome nuovo anche in le persone dei Contatti.
 *  Con `prova` conta soltanto (il riquadro di conferma lo mostra prima). */
export function rinominaAziendaInPersone(
  aziendaId: string,
  nuovo: string,
  vecchio: string,
  prova = false,
): number {
  const { next, n } = rinominaInElenco(read(), aziendaId, nuovo, vecchio, [{ id: "aziendaId", nome: "aziendaNome" }]);
  if (n > 0 && !prova) write(next);
  return n;
}

/** L'UNIONE DI DUE AZIENDE (13/10/2026): le persone dei Contatti del doppione passano
 *  all'azienda che resta. Con `prova` conta soltanto. */
export function spostaAziendaInPersone(
  daId: string,
  inId: string,
  nome: string,
  prova = false,
): number {
  const { next, n } = spostaInElenco(read(), daId, inId, nome, [{ id: "aziendaId", nome: "aziendaNome" }]);
  if (n > 0 && !prova) write(next);
  return n;
}
