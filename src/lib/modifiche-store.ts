"use client";

// 📝 IL DIARIO DELLE MODIFICHE (02/09/2026, richiesta dell'utente): «ogni
// volta che si modificano step, appuntamenti, compiti, scadenze
// calendarizzate che si chieda una motivazione e che vada a registrarsi …
// che rimanga la storicità delle modifiche fatte».
//
// PERCHÉ UN DIARIO E NON UN CAMPO SULLA COSA MODIFICATA. Una data che balla
// tre volte racconta qualcosa che una nota sola, riscritta sopra ogni volta,
// cancellerebbe. Qui resta la fila completa — cosa è cambiato, da cosa a
// cosa, chi, quando, perché — e un domani, rivedendo un progetto, si legge
// tutta la sua storia invece dell'ultimo stato.
//
// `da` e `a` sono TESTO, non date: così lo stesso diario tiene «12/09 →
// 19/09» e «"Bozza grafica" → "Bozza grafica esecutiva"». Chi legge vuole
// sapere cos'è cambiato, non di che tipo era il dato.
//
// LA MOTIVAZIONE È FACOLTATIVA. La modifica si registra comunque: un campo
// obbligatorio su un gesto che si fa venti volte al giorno lo si aggira
// scrivendo «x», e allora tanto vale non averlo. Resta comunque scritto
// cos'è cambiato e per mano di chi.
import { useSyncExternalStore } from "react";
import { salvaLocale, leggiLocale, onScrittaAltrove } from "@/lib/storage-sicuro";
import { chiSeiAdesso } from "@/lib/team-store";

/** Su cosa si è messo mano. */
export type TipoModificato = "step" | "consegna" | "compito" | "evento" | "azienda";

/** Che genere di modifica: serve a leggere il diario a colpo d'occhio. */
export type CosaModificata = "data" | "descrizione" | "durata" | "stato" | "nome" | "unione";

export type Modifica = {
  id: string;
  tipo: TipoModificato;
  /** L'id della cosa toccata (step, progetto, compito, evento). */
  riferimentoId: string;
  /** Il progetto a cui appartiene, quando ce n'è uno (serve ai report). */
  lavoroId?: string;
  /** Nome e cliente copiati qui: il diario si legge senza andare a cercare
   *  la cosa modificata, che intanto potrebbe non esserci più. */
  titolo?: string;
  cliente?: string;
  cosa: CosaModificata;
  da?: string;
  a?: string;
  motivo?: string;
  chiId?: string;
  chiNome?: string;
  createdAt: string;
};

export const TIPO_MODIFICATO_LABELS: Record<TipoModificato, string> = {
  step: "Step",
  consegna: "Consegna del progetto",
  compito: "Compito",
  evento: "Appuntamento",
  // 13/10/2026: la rinomina di un'azienda
  azienda: "Azienda",
};

export const COSA_MODIFICATA_LABELS: Record<CosaModificata, string> = {
  data: "Data",
  descrizione: "Descrizione",
  durata: "Durata",
  stato: "Stato",
  nome: "Nome",
  unione: "Unione",
};

const KEY = "crm-modifiche";
const EMPTY: Modifica[] = [];
let cache: Modifica[] | null = null;
const listeners = new Set<() => void>();
// un'altra scheda ha scritto: si butta la copia in memoria e si rilegge
onScrittaAltrove(KEY, () => {
  cache = null;
  listeners.forEach((l) => l());
});

function read(): Modifica[] {
  if (cache) return cache;
  if (typeof window === "undefined") return EMPTY;
  try {
    cache = JSON.parse(leggiLocale(KEY) || "[]") as Modifica[];
  } catch {
    cache = [];
  }
  return cache;
}

function write(next: Modifica[]) {
  cache = next;
  salvaLocale(KEY, JSON.stringify(next));
  listeners.forEach((l) => l());
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

/** Tutto il diario, o solo quello di una cosa precisa. */
export function useModifiche(riferimentoId?: string): Modifica[] {
  const tutte = useSyncExternalStore(
    subscribe,
    () => read(),
    () => EMPTY,
  );
  return riferimentoId
    ? tutte.filter((m) => m.riferimentoId === riferimentoId)
    : tutte;
}

/** Segna la modifica. Torna l'id, per poterci attaccare il motivo dopo. */
export function registraModifica(
  m: Omit<Modifica, "id" | "createdAt">,
): string {
  const id = crypto.randomUUID();
  write([{ ...m, id, createdAt: new Date().toISOString() }, ...read()]);
  return id;
}

/**
 * LE SPUNTE NEL DIARIO (12/10/2026, richiesta dell'utente: «che non si
 * perda nulla»). Chi segna «Fatto» e chi toglie la spunta, e quando: se
 * una spunta sparisce, il diario dice chi l'aveva messa e chi l'ha tolta.
 */
export function registraSpunta(m: {
  tipo: TipoModificato;
  riferimentoId: string;
  lavoroId?: string;
  titolo?: string;
  cliente?: string;
  fatto: boolean;
}) {
  const chi = chiSeiAdesso();
  registraModifica({
    tipo: m.tipo,
    riferimentoId: m.riferimentoId,
    lavoroId: m.lavoroId,
    titolo: m.titolo,
    cliente: m.cliente,
    cosa: "stato",
    da: m.fatto ? "Da fare" : "Fatto",
    a: m.fatto ? "Fatto" : "Da fare",
    chiId: chi?.id,
    chiNome: chi?.nome,
  });
}

/** Il motivo arriva DOPO: si modifica subito, si spiega con calma. */
export function scriviMotivo(id: string, motivo: string) {
  write(
    read().map((m) =>
      m.id === id ? { ...m, motivo: motivo.trim() || undefined } : m,
    ),
  );
}
