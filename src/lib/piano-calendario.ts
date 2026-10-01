"use client";

// L'ANELLO CHE CHIUDE IL FLUSSO — righe approvate ⇒ impegni in calendario.
//
// Quando arriva l'OK del cliente (dal 28/08/2026 il piano non è più un
// cancello: nessuna sezione bloccante da spuntare, il lavoro può partire
// anche prima):
//   1. il piano si timbra approvato (piani-store);
//   2. ogni riga approvata con una data diventa uno STEP del giro nella
//      sezione «Contenuti approvati dal cliente», programmato al suo
//      giorno: da lì sta in calendario e nella sveglia come tutto il resto;
//   3. la riga si timbra "programmato"; quando poi lo step si spunta, la
//      riga diventa "pubblicato" (lo fa aggiornaStep in lavori-store).
//
// Questo modulo è il PONTE tra i due store: importa entrambi, e nessuno
// dei due importa lui.
import {
  getLavoro,
  updateLavoro,
  type Lavoro,
  type SezioneProgetto,
  type StepProgetto,
} from "@/lib/lavori-store";
import {
  STEP_FINE_CAMPAGNA,
  STEP_MESSA_ONLINE,
  pianoCampagnaGoogle,
  pianoEmail,
} from "@/lib/piano-campagna";
import {
  pianoDiLavoro,
  segnaApprovato,
  updateRigaPiano,
  type RigaPiano,
} from "@/lib/piani-store";
import { testiPerCanale } from "@/lib/piano-canali";

/** Il nome della sezione dove finiscono i contenuti approvati. */
export const SEZIONE_CONTENUTI = "Contenuti approvati dal cliente";
/** Dove finiscono gli step della campagna Google approvata. */
export const SEZIONE_CAMPAGNA = "Campagna approvata dal cliente";

// L'ora di fabbrica: le righe del piano hanno solo il GIORNO (l'input è
// una data secca, salvata a mezzanotte), ma un impegno in calendario vuole
// un'ora. Si parte dalle 9: poi si sposta col solito riquadro o col drag.
const ORA_DI_FABBRICA = 9;

function quandoDellaRiga(r: RigaPiano): string | undefined {
  if (!r.data) return undefined; // riga "da tutto il mese": si programma a mano
  const d = new Date(r.data);
  // l'input della riga è una data secca, salvata a mezzanotte UTC: da noi
  // sarebbe l'1 di notte — se non c'è un'ora vera, si parte dalle 9 locali
  if (d.getUTCHours() === 0 && d.getUTCMinutes() === 0)
    d.setHours(ORA_DI_FABBRICA, 0, 0, 0);
  return d.toISOString();
}

/** Il testo dello step: si capisce cos'è senza aprire il piano. */
function testoDellaRiga(r: RigaPiano): string {
  const pezzi = [
    r.tipologia,
    (r.canali ?? []).length > 0 ? (r.canali ?? []).join("+") : undefined,
  ]
    .filter(Boolean)
    .join(" · ");
  // con un testo per canale (01/10/2026) vale il primo scritto: i canali
  // stanno già davanti, nei «pezzi»
  const contenuto = (
    testiPerCanale(r)?.find((t) => t.testo.trim())?.testo ??
    r.contenuto ??
    ""
  ).trim();
  const corto =
    contenuto.length > 70 ? contenuto.slice(0, 67) + "…" : contenuto;
  return [pezzi, corto || "contenuto da definire"].filter(Boolean).join(" — ");
}

export type EsitoApprovazione = {
  /** righe finite in calendario (nuove o riallineate) */
  inCalendario: number;
  /** righe approvate ma SENZA data: restano da programmare a mano */
  senzaData: number;
};

/**
 * L'OK DEL CLIENTE, tutto insieme: timbra il piano, spunta la sezione
 * bloccante del giro e manda le righe approvate in calendario.
 * `perScadenza` = ok tacito (il cliente non ha risposto in tempo).
 * Si può richiamare senza paura: le righe già mandate non si duplicano,
 * si riallineano (finché il loro step non è stato spuntato).
 */
export function approvaEManda(
  pianoId: string,
  lavoroId: string,
  opts?: { perScadenza?: boolean; daId?: string; daNome?: string },
): EsitoApprovazione {
  segnaApprovato(pianoId, opts?.perScadenza ?? false);

  const piano = pianoDiLavoro(lavoroId);
  const giro: Lavoro | undefined = getLavoro(lavoroId);
  if (!piano || !giro) return { inCalendario: 0, senzaData: 0 };

  const adesso = new Date().toISOString();
  const sezioni: SezioneProgetto[] = (giro.sezioni ?? []).map((sez) => ({
    ...sez,
    step: [...sez.step],
  }));

  // ── LA CAMPAGNA GOOGLE (01/10/2026): le sezioni non sono contenuti da
  // pubblicare uno per giorno — all'OK vanno in calendario DUE step:
  // «Messa online della campagna» il primo giorno e «Fine campagna e
  // report» l'ultimo. Spuntando la messa online, tutte le sezioni
  // risultano pubblicate (aggiornaStep in lavori-store).
  if (pianoCampagnaGoogle(piano)) {
    let sez = sezioni.find((s) => s.nome === SEZIONE_CAMPAGNA);
    if (!sez) {
      sez = { id: crypto.randomUUID(), nome: SEZIONE_CAMPAGNA, step: [] };
      sezioni.push(sez);
    }
    const alle = (giorno: string | undefined, ora: number) => {
      if (!giorno) return undefined;
      const d = new Date(`${giorno}T00:00:00`);
      d.setHours(ora, 0, 0, 0);
      return d.toISOString();
    };
    const tappe = [
      {
        chiave: STEP_MESSA_ONLINE,
        testo: "Messa online della campagna",
        quando: alle(piano.campagna?.dal, ORA_DI_FABBRICA),
      },
      {
        chiave: STEP_FINE_CAMPAGNA,
        testo: "Fine campagna e report",
        quando: alle(piano.campagna?.al, 17),
      },
    ];
    let inCal = 0;
    let senza = 0;
    for (const t of tappe) {
      const esistente = sezioni
        .flatMap((s) => s.step)
        .find((s) => s.rigaPianoId === `${t.chiave}:${piano.id}`);
      if (esistente) {
        if (!esistente.fatto) esistente.quando = t.quando ?? esistente.quando;
      } else {
        sez.step.push({
          id: crypto.randomUUID(),
          testo: t.testo,
          fatto: false,
          quando: t.quando,
          minuti: 60,
          assegnatoA: giro.assegnatiA?.[0],
          assegnatoNome: giro.assegnatiNomi?.[0],
          rigaPianoId: `${t.chiave}:${piano.id}`,
        });
      }
      if (t.quando) inCal += 1;
      else senza += 1;
    }
    // le sezioni approvate aspettano la messa online
    for (const r of piano.righe)
      if (r.stato === "da_programmare")
        updateRigaPiano(piano.id, r.id, {
          stato: "programmato",
          programmatoAt: r.programmatoAt ?? adesso,
        });
    updateLavoro(giro.id, { sezioni });
    return { inCalendario: inCal, senzaData: senza };
  }

  // ── 3. le righe approvate diventano step programmati ─────────────────
  let contenuti = sezioni.find((s) => s.nome === SEZIONE_CONTENUTI);
  if (!contenuti) {
    contenuti = { id: crypto.randomUUID(), nome: SEZIONE_CONTENUTI, step: [] };
    sezioni.push(contenuti);
  }
  // per non duplicare: uno step per riga, riconosciuto dalla riga stessa
  const stepPerRiga = new Map<string, StepProgetto>();
  for (const sez of sezioni)
    for (const s of sez.step) if (s.rigaPianoId) stepPerRiga.set(s.rigaPianoId, s);

  let inCalendario = 0;
  let senzaData = 0;
  for (const r of piano.righe) {
    if (r.stato !== "da_programmare" && r.stato !== "programmato") continue;
    // l'Email Marketing va per MESE: il giorno d'invio lo decide chi la
    // manda, quindi lo step nasce da programmare (01/10/2026)
    const quando = pianoEmail(piano) ? undefined : quandoDellaRiga(r);
    const esistente = stepPerRiga.get(r.id);
    if (esistente) {
      if (!esistente.fatto) {
        // il piano è stato rimandato e ri-approvato: si riallinea
        esistente.testo = testoDellaRiga(r);
        esistente.quando = quando ?? esistente.quando;
      }
    } else {
      contenuti.step.push({
        id: crypto.randomUUID(),
        testo: testoDellaRiga(r),
        fatto: false,
        quando,
        minuti: 60,
        assegnatoA: giro.assegnatiA?.[0],
        assegnatoNome: giro.assegnatiNomi?.[0],
        rigaPianoId: r.id,
      });
    }
    if (quando) {
      inCalendario += 1;
      updateRigaPiano(piano.id, r.id, {
        stato: "programmato",
        programmatoAt: r.programmatoAt ?? adesso,
      });
    } else {
      senzaData += 1;
    }
  }

  updateLavoro(giro.id, { sezioni });
  return { inCalendario, senzaData };
}
