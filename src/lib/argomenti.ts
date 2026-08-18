"use client";

// ARGOMENTO: a cosa si riferisce una cosa del CRM (una notifica, un impegno
// personale in calendario…). Non solo un'azienda: anche un contatto, un
// prodotto/servizio, un preventivo o una singola voce di preventivo.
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

/** Quello che si salva sul record: il tipo, l'id, il nome leggibile e
 *  l'azienda a cui la cosa fa capo (ricavata dall'argomento). */
export type Argomento = {
  collegatoTipo?: ArgomentoTipo;
  collegatoId?: string;
  collegatoNome?: string;
  aziendaId?: string;
  aziendaNome?: string;
};
