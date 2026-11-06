// ⏰ LA SCADENZA DEI PROGETTI E IL SEMAFORO (06/11/2026, richiesta
// dell'utente). La scadenza di un progetto è la sua data della sveglia
// («quando?»): la mettono gli operativi, si sposta trascinandola in
// calendario, e può nascere già scritta dalla voce del preventivo.
// Se il progetto non ce l'ha NON se ne inventa una (06/11/2026, decisione
// dell'utente): niente data del preventivo né fine del mese. Il report
// scrive «manca la data di scadenza» e il semaforo non c'è.
// Report, semaforo e avvisi la leggono da qui: spostandola, cambia ovunque.
import type { Lavoro } from "@/lib/lavori-store";
import type { PreventivoInviato } from "@/lib/archivio-preventivi-store";

/** Il primo giorno del mese "2026-11". */
function inizioDelMese(mese: string): string | undefined {
  const [a, m] = mese.split("-").map(Number);
  if (!a || !m) return undefined;
  return new Date(a, m - 1, 1, 12).toISOString();
}

/** La scadenza del progetto (ISO), o niente se non ce n'è nessuna. */
export function scadenzaDelProgetto(l: Lavoro): string | undefined {
  return l.scadenza;
}

/** Da quando corre il tempo del progetto: l'inizio del suo mese (giri), o
 *  il passaggio in produzione / l'accettazione del preventivo. */
export function inizioProgetto(l: Lavoro, prev?: PreventivoInviato): string | undefined {
  if (l.numeroGiro != null && l.mese) return inizioDelMese(l.mese);
  return prev?.produzioneAt ?? prev?.accettatoAt ?? l.createdAt;
}

export type ColoreSemaforo = "fatto" | "verde" | "giallo" | "rosso" | "scaduto";

export type Semaforo = {
  colore: ColoreSemaforo;
  /** giorni alla scadenza (negativi: già passata) */
  giorni: number;
  /** quanto tempo è passato, dall'inizio alla scadenza (0-100) */
  tempoPct: number;
  testo: string;
};

const giornoDi = (iso: string) => {
  const d = new Date(iso);
  d.setHours(0, 0, 0, 0);
  return d;
};

/**
 * IL SEMAFORO: il lavoro fatto confrontato col tempo passato.
 *  · fatto   — tutto fatto (o progetto chiuso);
 *  · scaduto — la data è passata e non è finito;
 *  · rosso   — indietro di oltre 20 punti, o mancano 3 giorni o meno e
 *              resta più del 20% del lavoro;
 *  · giallo  — un po' indietro (oltre 5 punti: sotto è rumore), o mancano
 *              7 giorni o meno e non è finito;
 *  · verde   — in pari o avanti.
 */
export function semaforo(params: {
  pct: number | null | undefined;
  inizio?: string;
  scadenza?: string;
  chiuso?: boolean;
  oggi?: Date;
}): Semaforo | null {
  const { inizio, scadenza } = params;
  if (!scadenza) return null;
  const oggi = params.oggi ? new Date(params.oggi) : new Date();
  oggi.setHours(0, 0, 0, 0);
  const fine = giornoDi(scadenza);
  const giorni = Math.round((fine.getTime() - oggi.getTime()) / 86_400_000);
  const ini = inizio ? giornoDi(inizio) : null;
  const tempoPct =
    ini && fine > ini
      ? Math.max(0, Math.min(100, ((oggi.getTime() - ini.getTime()) / (fine.getTime() - ini.getTime())) * 100))
      : giorni < 0
        ? 100
        : 0;
  const pct = params.pct ?? 0;
  const quando =
    giorni < 0
      ? `scaduto da ${-giorni} ${giorni === -1 ? "giorno" : "giorni"}`
      : giorni === 0
        ? "scade oggi"
        : giorni === 1
          ? "scade domani"
          : `mancano ${giorni} giorni`;
  if (params.chiuso || pct >= 100)
    return { colore: "fatto", giorni, tempoPct: Math.round(tempoPct), testo: "fatto" };
  if (giorni < 0) return { colore: "scaduto", giorni, tempoPct: 100, testo: quando };
  const ritardo = tempoPct - pct;
  const colore: ColoreSemaforo =
    ritardo > 20 || (giorni <= 3 && pct < 80)
      ? "rosso"
      : ritardo > 5 || giorni <= 7
        ? "giallo"
        : "verde";
  return { colore, giorni, tempoPct: Math.round(tempoPct), testo: quando };
}
