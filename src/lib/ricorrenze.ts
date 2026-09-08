// 🔁 IL CALCOLO DELLE DATE DI UNA SERIE — solo conti, nessuna schermata.
//
// Sta qui e non dentro al componente perché lo usano in due: il modulo che
// crea la serie (src/components/ricorrenza-nuovo.tsx) e la manutenzione che
// allunga da sola le serie senza fine (src/lib/riparazioni.ts). La regola
// del mese è delicata: una copia sola, o le due divergono.

export type Cadenza = "" | "settimana" | "due-settimane" | "mese" | "trimestre";

export const CADENZE: { id: Cadenza; label: string }[] = [
  { id: "", label: "Una volta sola" },
  { id: "settimana", label: "Ogni settimana" },
  { id: "due-settimane", label: "Ogni due settimane" },
  { id: "mese", label: "Ogni mese" },
  { id: "trimestre", label: "Ogni tre mesi" },
];

/** Quante copie al massimo si possono chiedere a mano, con «per N volte». */
export const RIPETIZIONI_MAX = 52;

/** Tetto di sicurezza: nessun calcolo può generare più righe di così. */
export const TETTO_COPIE = 250;

/**
 * SENZA FINE (08/09/2026, richiesta dell'utente: «come fa Outlook»).
 *
 * Con le copie vere l'infinito non esiste: qualcuno le deve pur scrivere.
 * Quindi si guarda avanti DUE ANNI e basta — e il CRM allunga la serie da
 * solo, man mano che il tempo passa, quando si accorge che sta finendo.
 * Per chi lavora è infinito; per il database è un elenco che resta sano.
 */
export const MESI_AVANTI_SENZA_FINE = 24;

/** Quante copie servono per coprire due anni con questa cadenza. */
export function quanteSenzaFine(cadenza: Cadenza): number {
  if (cadenza === "settimana")
    return Math.round((MESI_AVANTI_SENZA_FINE * 52) / 12);
  if (cadenza === "due-settimane")
    return Math.round((MESI_AVANTI_SENZA_FINE * 26) / 12);
  if (cadenza === "trimestre") return Math.round(MESI_AVANTI_SENZA_FINE / 3);
  return MESI_AVANTI_SENZA_FINE; // mese
}

/**
 * Le date della serie, partendo da quella scelta (compresa).
 *
 * Il mese si sposta col calendario, non a 30 giorni: chi mette «ogni mese»
 * il 31 gennaio intende il 28 febbraio, non il 2 marzo. Se il giorno non
 * esiste nel mese d'arrivo si scala all'ultimo disponibile.
 */
export function dateRicorrenti(
  inizio: Date,
  cadenza: Cadenza,
  quante: number,
): Date[] {
  if (!cadenza || quante <= 1) return [inizio];
  const totale = Math.min(Math.max(1, Math.round(quante)), TETTO_COPIE);
  const giorno = inizio.getDate();
  const out: Date[] = [];
  for (let i = 0; i < totale; i++) {
    const d = new Date(inizio);
    if (cadenza === "settimana") d.setDate(giorno + i * 7);
    else if (cadenza === "due-settimane") d.setDate(giorno + i * 14);
    else {
      const passo = cadenza === "mese" ? 1 : 3;
      d.setDate(1); // prima il mese, poi il giorno: evita il salto di mese
      d.setMonth(inizio.getMonth() + i * passo);
      const ultimo = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
      d.setDate(Math.min(giorno, ultimo));
      d.setHours(inizio.getHours(), inizio.getMinutes(), inizio.getSeconds(), 0);
    }
    out.push(d);
  }
  return out;
}

/** Il riassunto in italiano, così si sa cosa si sta per creare. */
export function riassuntoSerie(
  inizio: Date,
  cadenza: Cadenza,
  quante: number,
  senzaFine = false,
): string {
  const date = dateRicorrenti(
    inizio,
    cadenza,
    senzaFine ? quanteSenzaFine(cadenza) : quante,
  );
  if (date.length <= 1) return "";
  const ultima = date[date.length - 1].toLocaleDateString("it-IT");
  if (senzaFine)
    return `Non finisce: per ora ne prepara ${date.length} (fino al ${ultima}) e va avanti da sé.`;
  return `Se ne creano ${date.length}, l'ultima il ${ultima}.`;
}

/**
 * L'ID di una copia, ricavato dalla serie e dal giorno.
 *
 * NON è casuale, ed è una scelta: le serie senza fine le allunga il browser
 * di chi lavora, e la stessa persona può avere il CRM aperto sul fisso e
 * sul portatile. Con un id casuale nascerebbero due copie dello stesso
 * giorno; così i due browser scrivono la STESSA riga e la
 * sincronizzazione ne tiene una sola.
 */
export function idCopiaSerie(serieId: string, quando: Date): string {
  const due = (n: number) => String(n).padStart(2, "0");
  const giorno = `${quando.getFullYear()}-${due(quando.getMonth() + 1)}-${due(quando.getDate())}`;
  return `serie-${serieId}-${giorno}`;
}
