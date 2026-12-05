"use client";
import { spostaInElenco, CODICI_AZIENDA } from "@/lib/nome-azienda-copie";
import { rinominaInElenco, CAMPI_AZIENDA } from "@/lib/nome-azienda-copie";

// Store LOCALE dei TICKET di assistenza clienti (apertura manuale;
// il collegamento alle email arriverà in fase 2).
import { useSyncExternalStore } from "react";
import { salvaLocale, leggiLocale, rimuoviLocale, onScrittaAltrove } from "@/lib/storage-sicuro";
import { addNotifica } from "@/lib/notifiche-store";
import { personeDa, type Gruppo } from "@/lib/gruppi-store";

export type StatoTicket = "aperto" | "in_lavorazione" | "chiuso";

export type CommentoTicket = {
  id: string;
  testo: string;
  daId?: string;
  daNome: string;
  createdAt: string;
};

export const STATO_TICKET_LABELS: Record<StatoTicket, string> = {
  aperto: "Aperto",
  in_lavorazione: "In lavorazione",
  chiuso: "Chiuso",
};

// A COSA si riferisce la notifica: non solo un'azienda, ma anche un
// contatto, un prodotto/servizio, un preventivo o una singola voce di un
// preventivo.
export type ArgomentoTipo =
  | "azienda"
  | "contatto"
  | "servizio"
  | "preventivo"
  | "voce_preventivo";

export const ARGOMENTI: ArgomentoTipo[] = [
  "azienda",
  "contatto",
  "servizio",
  "preventivo",
  "voce_preventivo",
];

export const ARGOMENTO_LABELS: Record<ArgomentoTipo, string> = {
  azienda: "Azienda",
  contatto: "Contatto",
  servizio: "Prodotto/Servizio",
  preventivo: "Preventivo",
  voce_preventivo: "Voce di un preventivo",
};

/**
 * L'AMBITO (05/12/2026, richiesta della Proprietà): decide a chi va la
 * comunicazione e dove esce.
 *  · Vendite: al gruppo Venditori e alla Proprietà, non alle operative (lo
 *    garantisce anche il database, blocco 161);
 *  · Produzione: legata al lavoro di un cliente (preventivo, voce/progetto,
 *    eventualmente lo step), così si ritrova dove si lavora;
 *  · Generica: tutto il resto. Le comunicazioni di prima sono Generica.
 */
export type AmbitoComunicazione = "vendite" | "produzione" | "generica";
export const AMBITI: AmbitoComunicazione[] = ["vendite", "produzione", "generica"];
export const AMBITO_LABELS: Record<AmbitoComunicazione, string> = {
  vendite: "Vendite",
  produzione: "Produzione",
  generica: "Generica",
};
export const AMBITO_BADGE: Record<AmbitoComunicazione, string> = {
  vendite: "bg-sky-100 text-sky-800",
  produzione: "bg-violet-100 text-violet-800",
  generica: "bg-slate-100 text-slate-600",
};
export const ambitoDi = (t: { ambito?: AmbitoComunicazione }): AmbitoComunicazione =>
  t.ambito ?? "generica";

/** IL TIPO: che cos'è la comunicazione (05/12/2026). */
export type TipologiaComunicazione = "telefonata" | "mail" | "decisione" | "richiesta" | "altro";
export const TIPOLOGIE: TipologiaComunicazione[] = ["telefonata", "mail", "decisione", "richiesta", "altro"];
export const TIPOLOGIA_LABELS: Record<TipologiaComunicazione, string> = {
  telefonata: "📞 Telefonata",
  mail: "✉️ Mail del cliente",
  decisione: "✅ Decisione presa",
  richiesta: "🙋 Richiesta",
  altro: "Altro",
};

/** Il gruppo che riceve le Vendite (si riconosce dal nome, come nel database). */
export const gruppoVenditori = (gruppi: Gruppo[]) =>
  gruppi.find((g) => g.nome.trim().toLowerCase() === "venditori");

/** Chi vede le comunicazioni di Vendite: Proprietà (amministratori o accesso
 *  totale), il gruppo Venditori e chi le ha scritte. Stessa regola del
 *  database (`vede_vendite`, blocco 161). */
export function vedeVendite(
  io: { id: string; ruolo?: string; accessoTotale?: boolean } | null | undefined,
  gruppi: Gruppo[],
): boolean {
  if (!io) return false;
  if (io.ruolo === "admin" || io.accessoTotale) return true;
  return !!gruppoVenditori(gruppi)?.membri.includes(io.id);
}
export function puoVedereComunicazione(
  t: Ticket,
  io: { id: string; ruolo?: string; accessoTotale?: boolean } | null | undefined,
  gruppi: Gruppo[],
): boolean {
  if (ambitoDi(t) !== "vendite") return true;
  return vedeVendite(io, gruppi) || (!!io && t.creatoDaId === io.id);
}

export type Ticket = {
  id: string;
  titolo: string;
  /** Vendite / Produzione / Generica (assente = Generica) */
  ambito?: AmbitoComunicazione;
  /** telefonata, mail del cliente, decisione presa, richiesta, altro */
  tipologia?: TipologiaComunicazione;
  /** PRODUZIONE: il lavoro a cui si riferisce. La voce (`rigaId`) è il
   *  progetto (anche quelli che nasceranno); lo step si riconosce dalla
   *  chiave «sezione::testo» come le note, così non si stacca se gli step
   *  vengono rifatti. `stepTesto` è il nome da far vedere. */
  preventivoId?: string;
  rigaId?: string;
  stepChiave?: string;
  stepTesto?: string;
  /** l'argomento della notifica (tipo + record scelto) */
  collegatoTipo?: ArgomentoTipo;
  collegatoId?: string;
  collegatoNome?: string;
  /** azienda di riferimento: ricavata dall'argomento, tiene insieme le
   *  RELAZIONI della scheda cliente anche quando la notifica parla d'altro */
  aziendaId?: string;
  aziendaNome?: string;
  descrizione?: string;
  stato: StatoTicket;
  priorita: "alta" | "media" | "bassa";
  assegnatiA?: string[]; // "Assegnato a": persone e/o gruppi
  assegnatoA?: string; // vecchio campo a persona singola (ticket già in archivio)
  assegnatoNome?: string;
  creatoDaId?: string;
  creatoDaNome?: string;
  commenti?: CommentoTicket[]; // cronologia della gestione
  chiusoAt?: string; // quando è stato chiuso
  /**
   * LA COMUNICAZIONE PUÒ ANDARE IN AGENDA (21/09/2026, richiesta
   * dell'utente). Oltre alla campana, la si può mettere nel calendario di
   * chi la riceve: come COMPITO da fare entro quella data, o come
   * APPUNTAMENTO a quell'ora. `quando` è la data scelta; `agenda` dice
   * cosa farne; `agendaIds` sono le cose create, e servono a non fare
   * doppioni quando la comunicazione si corregge e si risalva.
   */
  quando?: string; // ISO data+ora
  agenda?: DestinazioneAgenda;
  agendaIds?: string[];
  createdAt: string;
};

/** Dove finisce una comunicazione, oltre alla campana. */
export type DestinazioneAgenda = "compito" | "calendario";
export const AGENDA_LABELS: Record<DestinazioneAgenda, string> = {
  compito: "Anche un compito",
  calendario: "Anche in calendario",
};

const KEY = "crm-tickets";
const EMPTY: Ticket[] = [];
let cache: Ticket[] | null = null;
const listeners = new Set<() => void>();
// un'altra scheda ha scritto: si butta la copia in memoria e si rilegge
onScrittaAltrove(KEY, () => {
  cache = null;
  listeners.forEach((l) => l());
});

function read(): Ticket[] {
  if (cache) return cache;
  if (typeof window === "undefined") return EMPTY;
  try {
    cache = JSON.parse(leggiLocale(KEY) || "[]") as Ticket[];
  } catch {
    cache = [];
  }
  return cache;
}

function write(next: Ticket[]) {
  cache = next;
  if (typeof window !== "undefined") {
    salvaLocale(KEY, JSON.stringify(next));
  }
  listeners.forEach((l) => l());
}

/**
 * Le PERSONE che seguono il ticket: gli assegnati (i gruppi si aprono nei
 * loro membri) più l'eventuale assegnatario dei vecchi ticket.
 */
export function destinatariTicket(t: Ticket, gruppi: Gruppo[] = []): string[] {
  const ids = personeDa(t.assegnatiA ?? [], gruppi);
  if (t.assegnatoA && !ids.includes(t.assegnatoA)) ids.push(t.assegnatoA);
  return ids;
}

export function addTicket(t: Omit<Ticket, "id" | "createdAt">): Ticket {
  const item: Ticket = {
    ...t,
    id: crypto.randomUUID(),
    createdAt: new Date().toISOString(),
  };
  write([item, ...read()]);
  return item;
}

export function updateTicket(id: string, patch: Partial<Ticket>) {
  write(
    read().map((t) => {
      if (t.id !== id) return t;
      const next = { ...t, ...patch };
      // La chiusura registra la data; la riapertura la azzera.
      if (patch.stato === "chiuso" && t.stato !== "chiuso")
        next.chiusoAt = new Date().toISOString();
      if (patch.stato && patch.stato !== "chiuso") next.chiusoAt = undefined;
      return next;
    }),
  );
}

// Commento sulla cronologia del ticket + notifica alla controparte
// (se commenta il creatore avvisa gli assegnati e viceversa).
export function addCommentoTicket(
  id: string,
  commento: { testo: string; daId?: string; daNome: string },
  gruppi: Gruppo[] = [],
) {
  const t = read().find((x) => x.id === id);
  if (!t || !commento.testo.trim()) return;
  const voce: CommentoTicket = {
    id: crypto.randomUUID(),
    testo: commento.testo.trim(),
    daId: commento.daId,
    daNome: commento.daNome,
    createdAt: new Date().toISOString(),
  };
  write(
    read().map((x) =>
      x.id === id ? { ...x, commenti: [...(x.commenti ?? []), voce] } : x,
    ),
  );
  const destinatari = [...destinatariTicket(t, gruppi), t.creatoDaId].filter(
    (p): p is string => !!p && p !== commento.daId,
  );
  if (destinatari.length > 0) {
    addNotifica({
      tipo: "ticket",
      testo: `${commento.daNome} ha commentato il ticket "${t.titolo}": ${voce.testo.slice(0, 60)}`,
      daNome: commento.daNome,
      perIds: [...new Set(destinatari)],
      href: `/assistenza?apri=${t.id}`,
    });
  }
}

export function removeTicket(id: string) {
  write(read().filter((t) => t.id !== id));
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

export function useTickets(): Ticket[] {
  return useSyncExternalStore(
    subscribe,
    () => read(),
    () => EMPTY,
  );
}

/** L'AZIENDA RINOMINATA (13/10/2026): il nome nuovo anche in le comunicazioni dell'assistenza.
 *  Con `prova` conta soltanto (il riquadro di conferma lo mostra prima). */
export function rinominaAziendaInTicket(
  aziendaId: string,
  nuovo: string,
  vecchio: string,
  prova = false,
): number {
  const { next, n } = rinominaInElenco(read(), aziendaId, nuovo, vecchio, CAMPI_AZIENDA);
  if (n > 0 && !prova) write(next);
  return n;
}

/** L'UNIONE DI DUE AZIENDE (13/10/2026): le comunicazioni dell'assistenza del doppione passano
 *  all'azienda che resta. Con `prova` conta soltanto. */
export function spostaAziendaInTicket(
  daId: string,
  inId: string,
  nome: string,
  prova = false,
): number {
  const { next, n } = spostaInElenco(read(), daId, inId, nome, CODICI_AZIENDA);
  if (n > 0 && !prova) write(next);
  return n;
}
