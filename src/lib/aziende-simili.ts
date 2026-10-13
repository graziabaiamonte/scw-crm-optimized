"use client";

// 🔎 L'AZIENDA ESISTE GIÀ? La logica sta in nomi-simili.ts (la usa anche il
// server); qui c'è il gancio per le schermate, che legge l'anagrafica.
import { useMemo } from "react";
import { useContatti } from "@/lib/contatti-store";
import { aziendeSimili, type AziendaSimile, type DatiNuovaAzienda } from "@/lib/nomi-simili";

export { aziendeSimili, type AziendaSimile, type DatiNuovaAzienda };

/** Le stesse, lette dall'anagrafica completa (non da un elenco filtrato). */
export function useAziendeSimili(nuova: DatiNuovaAzienda): AziendaSimile[] {
  const tutte = useContatti();
  const { nome, partitaIva, email, telefono } = nuova;
  return useMemo(
    () => aziendeSimili({ nome, partitaIva, email, telefono }, tutte),
    [tutte, nome, partitaIva, email, telefono],
  );
}
