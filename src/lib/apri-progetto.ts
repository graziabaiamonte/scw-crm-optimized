"use client";

// 🔗 DOVE SI APRE UN PROGETTO (10/12/2026, al posto della sveglia ⏰).
// Fino a ieri «apri il progetto» voleva dire aprire la sveglia in alto già
// posizionata sul progetto. La sveglia non c'è più: un progetto si apre
// nella scheda del suo cliente, linguetta Progetti, già aperto a
// fisarmonica (`?scheda=progetti&progetto=<id>`), dove si lavorano gli step.
//
// L'azienda si trova come nel resto della scheda cliente: prima il codice
// (`clienteId`), poi il nome se è di un'azienda sola (`aziendaDelRecord`).
// Un progetto senza azienda riconoscibile si cerca nella Bacheca.
import { useCallback } from "react";
import { useRouter } from "next/navigation";
import { useContatti, type Contatto } from "@/lib/contatti-store";
import { getLavoro, type Lavoro } from "@/lib/lavori-store";
import { AGGANCI, aziendaDelRecord, indiceNomi } from "@/lib/collegati-cliente";

/** L'indirizzo del progetto: scheda del cliente, oppure Bacheca filtrata. */
export function hrefProgetto(l: Lavoro, contatti: Contatto[]): string {
  const azienda = aziendaDelRecord(l, AGGANCI.lavori, indiceNomi(contatti));
  if (azienda)
    return `/vendita/${azienda}?scheda=progetti&progetto=${encodeURIComponent(l.id)}`;
  return `/bacheca?tipi=progetto&q=${encodeURIComponent(l.titolo)}`;
}

/** `apri(id)`: porta alla scheda del cliente con il progetto aperto. */
export function useApriProgetto(): (id: string) => void {
  const router = useRouter();
  const contatti = useContatti();
  return useCallback(
    (id: string) => {
      const l = getLavoro(id);
      if (l) router.push(hrefProgetto(l, contatti));
    },
    [router, contatti],
  );
}
