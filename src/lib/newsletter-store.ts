"use client";

// Store LOCALE delle NEWSLETTER DI SCALAWEB — le campagne che l'azienda
// manda ai PROPRI contatti (da non confondere col servizio mail marketing
// venduto ai clienti). La grafica vive in Brevo; qui stanno le campagne,
// i destinatari fotografati e i numeri dopo l'invio.
// Nel database sono `newsletter_campagne` + `newsletter_destinatari`.
import { useSyncExternalStore } from "react";
import { salvaLocale, leggiLocale, onScrittaAltrove } from "@/lib/storage-sicuro";
import { firma } from "@/lib/team-store";

// ── IL CONSENSO (vive su contatti e aziende, qui stanno le etichette) ──
// Nessun valore = mai chiesto: e chi non ha detto sì NON riceve niente.
export type ConsensoNewsletter = "si" | "no" | "disiscritto";
export const CONSENSI_NEWSLETTER: ConsensoNewsletter[] = [
  "si",
  "no",
  "disiscritto",
];
export const CONSENSO_LABELS: Record<ConsensoNewsletter, string> = {
  si: "✅ Iscritto",
  no: "Non iscritto",
  disiscritto: "🚫 Disiscritto",
};
export type OrigineConsenso = "sito" | "manuale" | "import";
export const ORIGINE_CONSENSO_LABELS: Record<OrigineConsenso, string> = {
  sito: "dal sito",
  manuale: "a mano",
  import: "da import",
};

// ── I TIPI ─────────────────────────────────────────────────────────────
export type DestinatarioNewsletter = {
  email: string; // già in minuscolo, chiave della de-duplica
  nome?: string;
  fonte: "contatto" | "azienda";
  refId?: string; // id della scheda di provenienza (snapshot, niente vincoli)
};

export type RisultatiNewsletter = {
  inviate?: number;
  consegnate?: number;
  aperture?: number;
  click?: number;
  disiscrizioni?: number;
  bounce?: number;
  aggiornatoAt?: string; // ISO: quando abbiamo chiesto i numeri a Brevo
};

export type StatoCampagna = "bozza" | "inviata";

export type CampagnaNewsletter = {
  id: string;
  nome: string;
  /** Raggruppamento libero dell'elenco (come nei Report): «Mensile»,
   *  «Auguri», «Promozioni»… Serve a non vedere il listone unico. */
  tipologia?: string;
  oggetto?: string;
  mittenteNome?: string;
  mittenteEmail?: string;
  /** Il modello grafico DENTRO Brevo: la mail si disegna lì. */
  modelloId?: number;
  modelloNome?: string; // fotografia leggibile
  stato: StatoCampagna;
  destinatari: DestinatarioNewsletter[];
  brevoCampagnaId?: number;
  brevoListaId?: number;
  inviataAt?: string;
  risultati?: RisultatiNewsletter;
  creatoDaId?: string;
  creatoDaNome?: string;
  createdAt: string;
};

const KEY = "crm-newsletter";
const EMPTY: CampagnaNewsletter[] = [];
let cache: CampagnaNewsletter[] | null = null;
const listeners = new Set<() => void>();
// un'altra scheda ha scritto: si butta la copia in memoria e si rilegge
onScrittaAltrove(KEY, () => {
  cache = null;
  listeners.forEach((l) => l());
});

function read(): CampagnaNewsletter[] {
  if (cache) return cache;
  if (typeof window === "undefined") return EMPTY;
  try {
    cache = JSON.parse(leggiLocale(KEY) || "[]") as CampagnaNewsletter[];
  } catch {
    cache = [];
  }
  return cache;
}

function write(next: CampagnaNewsletter[]) {
  cache = next;
  if (typeof window !== "undefined") {
    salvaLocale(KEY, JSON.stringify(next));
  }
  listeners.forEach((l) => l());
}

export function addCampagna(
  c: Omit<CampagnaNewsletter, "id" | "createdAt">,
): CampagnaNewsletter {
  const item: CampagnaNewsletter = {
    ...firma(),
    ...c,
    id: crypto.randomUUID(),
    createdAt: new Date().toISOString(),
  };
  write([item, ...read()]);
  return item;
}

export function updateCampagna(
  id: string,
  patch: Partial<CampagnaNewsletter>,
) {
  write(read().map((c) => (c.id === id ? { ...c, ...patch } : c)));
}

export function removeCampagna(id: string) {
  write(read().filter((c) => c.id !== id));
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

export function useCampagneNewsletter(): CampagnaNewsletter[] {
  return useSyncExternalStore(
    subscribe,
    () => read(),
    () => EMPTY,
  );
}

/** Lettura secca per moduli non-React. */
export function campagneTutte(): CampagnaNewsletter[] {
  return read();
}

/**
 * Quante newsletter GIÀ SPEDITE hanno raggiunto questa email: il piccolo
 * storico che compare nella scheda del contatto/azienda.
 */
export function newsletterRicevute(email?: string): number {
  if (!email) return 0;
  const e = email.trim().toLowerCase();
  if (!e) return 0;
  return read().filter(
    (c) => c.stato === "inviata" && c.destinatari.some((d) => d.email === e),
  ).length;
}
