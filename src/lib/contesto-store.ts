"use client";

// DOVE SONO adesso nel CRM: la scheda che l'utente sta guardando.
// Serve al pannello RELAZIONI di destra, che mostra i totali di ciò che è
// collegato a quella scheda. Non si salva nel browser: è informazione del
// momento, muore con la pagina.
import { useEffect, useSyncExternalStore } from "react";

export type TipoContesto =
  | "azienda"
  | "contatto"
  | "preventivo"
  | "ticket"
  | "servizio";

export type Contesto = {
  tipo: TipoContesto;
  id: string;
  titolo: string; // come si chiama la scheda (si vede nel pannello)
  /** azienda di riferimento: è lì che vivono contatti, ticket e preventivi */
  aziendaId?: string;
};

export const TIPO_CONTESTO_LABELS: Record<TipoContesto, string> = {
  azienda: "Azienda",
  contatto: "Contatto",
  preventivo: "Preventivo",
  ticket: "Ticket",
  servizio: "Prodotto/Servizio",
};

let corrente: Contesto | null = null;
const listeners = new Set<() => void>();

function notifica() {
  listeners.forEach((l) => l());
}

export function impostaContesto(c: Contesto | null) {
  const uguale =
    corrente?.tipo === c?.tipo &&
    corrente?.id === c?.id &&
    corrente?.titolo === c?.titolo &&
    corrente?.aziendaId === c?.aziendaId;
  if (uguale) return;
  corrente = c;
  notifica();
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

export function useContesto(): Contesto | null {
  return useSyncExternalStore(
    subscribe,
    () => corrente,
    () => null,
  );
}

/**
 * Da usare nelle pagine che aprono una scheda: dichiara "sto guardando
 * questo". Quando la scheda si chiude (o si cambia pagina) il contesto si
 * azzera da solo.
 */
export function useContestoAttivo(c: Contesto | null) {
  const { tipo, id, titolo, aziendaId } = c ?? {};
  useEffect(() => {
    impostaContesto(
      tipo && id ? { tipo, id, titolo: titolo ?? "", aziendaId } : null,
    );
    return () => impostaContesto(null);
  }, [tipo, id, titolo, aziendaId]);
}
