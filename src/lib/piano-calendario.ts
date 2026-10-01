"use client";

// L'OK DEL PIANO — il piano approvato diventa UN impegno in calendario.
//
// Dal 01/10/2026 (decisione dell'utente, per TUTTI i piani: social, blog,
// Email Marketing, campagne Google, Meta e LinkedIn) all'OK del cliente:
//   1. il piano si timbra approvato e le righe tengono il loro SI/NO;
//      lo Stato delle righe non si tocca (è un appunto degli operativi);
//   2. nasce UN SOLO step, già FATTO: «Piano approvato», adesso, col tempo
//      che ci è voluto (lo chiede chi preme il pulsante). Sta in calendario
//      e nei report delle ore; nella sveglia non compare come step in più:
//      la riga «Apri il piano» diventa verde.
//   3. Nient'altro: niente step per riga, niente «Messa online» o «Fine
//      campagna». Se dopo l'OK il cliente chiede modifiche, si fa «Duplica»
//      su questo impegno, col motivo (la duplica legata del 01/10/2026).
//
// Prima (28/08 → 01/10/2026) ogni riga approvata diventava uno step nel suo
// giorno: con 12 post al mese erano 12 impegni da spuntare per cliente.
//
// Questo modulo è il PONTE tra i due store: importa entrambi, e nessuno
// dei due importa lui.
import {
  getLavoro,
  updateLavoro,
  type Lavoro,
  type SezioneProgetto,
} from "@/lib/lavori-store";
import {
  SEZIONE_PIANO_OK,
  STEP_PIANO_OK,
} from "@/lib/piano-campagna";
import { pianoDiLavoro, segnaApprovato } from "@/lib/piani-store";

/**
 * L'OK DEL CLIENTE: timbra il piano e mette in calendario l'impegno «Piano
 * approvato», già fatto, col tempo dichiarato.
 * `perScadenza` = ok tacito (il cliente non ha risposto in tempo).
 * Si può richiamare senza paura: l'impegno non si duplica; un secondo OK
 * (dopo un «Chiede modifiche») aggiunge il suo tempo a quello di prima.
 */
export function approvaEManda(
  pianoId: string,
  lavoroId: string,
  opts: {
    minuti: number;
    perScadenza?: boolean;
    daId?: string;
    daNome?: string;
  },
) {
  segnaApprovato(pianoId, opts.perScadenza ?? false);

  const piano = pianoDiLavoro(lavoroId);
  const giro: Lavoro | undefined = getLavoro(lavoroId);
  if (!piano || !giro) return;

  const adesso = new Date().toISOString();
  const chiave = `${STEP_PIANO_OK}:${piano.id}`;
  const sezioni: SezioneProgetto[] = (giro.sezioni ?? []).map((sez) => ({
    ...sez,
    step: [...sez.step],
  }));

  const esistente = sezioni
    .flatMap((s) => s.step)
    .find((s) => s.rigaPianoId === chiave);
  if (esistente) {
    esistente.minuti = (esistente.minuti ?? 0) + opts.minuti;
  } else {
    let sez = sezioni.find((s) => s.nome === SEZIONE_PIANO_OK);
    if (!sez) {
      sez = { id: crypto.randomUUID(), nome: SEZIONE_PIANO_OK, step: [] };
      sezioni.push(sez);
    }
    sez.step.push({
      id: crypto.randomUUID(),
      testo: "Piano approvato",
      fatto: true,
      fattoAt: adesso,
      fattoDaId: opts.daId,
      fattoDaNome: opts.daNome,
      quando: adesso,
      minuti: opts.minuti,
      assegnatoA: opts.daId ?? giro.assegnatiA?.[0],
      assegnatoNome: opts.daNome ?? giro.assegnatiNomi?.[0],
      rigaPianoId: chiave,
    });
  }
  updateLavoro(giro.id, { sezioni });
}
