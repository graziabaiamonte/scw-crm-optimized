"use client";

// 🪝 AGGANCIARE AL CODICE I RECORD LEGATI A UN CLIENTE SOLO PER NOME
// (10/12/2026, task L1 del piano «stile Jira», proposta ⑩ «Cliente sempre
// collegato»).
//
// IL PROBLEMA. Tanti record vecchi (progetti, compiti, preventivi, piani…)
// sanno di quale azienda sono solo dal NOME scritto dentro, senza il codice
// dell'azienda. `collegatiA` (collegati-cliente.ts) li trova lo stesso col
// ripiego sul nome e li segna `perNome: true`, ma è un collegamento
// fragile: se l'azienda cambia nome, o c'è un refuso, il record sparisce
// dalla scheda cliente, dalla Bacheca filtrata per cliente e dai conteggi.
//
// LA CURA. Qui si cercano quei record e si propone di scriverci il codice
// dell'azienda:
//  · «sicura»: il nome corrisponde (stesse lettere, maiuscole e spazi a
//    parte, `normalizzaNome`) a UNA sola azienda non archiviata;
//  · «da scegliere»: più aziende hanno quel nome, decide la Proprietà.
// I record il cui nome non è di nessuna azienda non si propongono: non c'è
// niente da agganciare (li vede già il controllo dei collegamenti).
//
// LE REGOLE SONO QUELLE DI `collegatiA`: si usano gli stessi `AGGANCI` (i
// campi azienda di ogni archivio) e lo stesso `normalizzaNome`, così un
// record proposto qui è esattamente uno di quelli che la scheda cliente
// mostra con «per nome». Non si chiama `collegatiA` azienda per azienda
// (sarebbero migliaia di passaggi su tutti gli archivi): si fa UN passaggio
// per archivio, come `attivitaApertePerAzienda`.
//
// SCRIVERE: il codice si scrive con la funzione di aggiornamento di ogni
// store (mai la memoria del browser direttamente), che timbra la riga e la
// manda al database come ogni altra modifica. Si scrive SOLO il codice: il
// nome resta quello che c'è (lo tiene allineato la rinomina sicura).
//
// FUORI, di proposito:
//  · le NOTE: hanno solo il nome del cliente, nessun campo per il codice;
//  · i REPORT MENSILI: nascono sempre col codice dell'azienda;
//  · i DOCUMENTI: sono della scheda a cui sono attaccati, senza nome.
import type { Contatto } from "@/lib/contatti-store";
import {
  AGGANCI,
  normalizzaNome,
  type Archivi,
} from "@/lib/collegati-cliente";
import { updateLavoro } from "@/lib/lavori-store";
import { updateCompito } from "@/lib/compiti-store";
import { updateTicket } from "@/lib/tickets-store";
import { updateInviato } from "@/lib/archivio-preventivi-store";
import { updateContratto } from "@/lib/contratti-store";
import { updatePiano } from "@/lib/piani-store";
import { updateEvento } from "@/lib/eventi-store";
import { updateCosto } from "@/lib/costi-store";
import { leggiAttivitaScadenze, salvaAttivita } from "@/lib/scadenziario";
import { updatePersonaContatto } from "@/lib/persone-store";
import { updateOpportunita } from "@/lib/opportunita-store";

/** Gli archivi in cui si può agganciare (hanno un campo per il codice). */
export type ArchivioAgganciabile = Exclude<
  keyof Archivi,
  "note" | "reportMensili" | "documenti"
>;

type Scrittura = {
  /** «1 progetto», «3 progetti» */
  uno: string;
  tanti: string;
  /** scrive il codice dell'azienda nel record */
  scrivi: (id: string, aziendaId: string) => void;
};

/** Dove ogni archivio tiene il codice dell'azienda, e chi lo scrive. Il
 *  campo è il primo di `AGGANCI[archivio].ids` (lo stesso che sposta
 *  l'unione di due aziende, `spostaAziendaIn*`). */
export const SCRITTURE: Record<ArchivioAgganciabile, Scrittura> = {
  lavori: {
    uno: "progetto",
    tanti: "progetti",
    scrivi: (id, a) => updateLavoro(id, { clienteId: a }),
  },
  compiti: {
    uno: "compito",
    tanti: "compiti",
    scrivi: (id, a) => updateCompito(id, { aziendaId: a }),
  },
  tickets: {
    uno: "comunicazione",
    tanti: "comunicazioni",
    scrivi: (id, a) => updateTicket(id, { aziendaId: a }),
  },
  // ⚠️ updateInviato segna anche la data dell'ultima modifica del
  // preventivo: è l'unica scrittura pubblica dell'archivio preventivi, e
  // agganciare il cliente È una modifica del preventivo
  preventivi: {
    uno: "preventivo",
    tanti: "preventivi",
    scrivi: (id, a) => updateInviato(id, { contattoId: a }),
  },
  contratti: {
    uno: "contratto",
    tanti: "contratti",
    scrivi: (id, a) => updateContratto(id, { contattoId: a }),
  },
  piani: {
    uno: "PED o piano",
    tanti: "PED e piani",
    scrivi: (id, a) => updatePiano(id, { clienteId: a }),
  },
  eventi: {
    uno: "appuntamento",
    tanti: "appuntamenti",
    scrivi: (id, a) => updateEvento(id, { aziendaId: a }),
  },
  costi: {
    uno: "costo",
    tanti: "costi",
    scrivi: (id, a) => updateCosto(id, { aziendaId: a }),
  },
  scadenze: {
    uno: "scadenza",
    tanti: "scadenze",
    scrivi: (id, a) => {
      const prima = leggiAttivitaScadenze().find((x) => x.id === id);
      if (prima) salvaAttivita({ ...prima, aziendaId: a });
    },
  },
  persone: {
    uno: "persona dei Contatti",
    tanti: "persone dei Contatti",
    scrivi: (id, a) => updatePersonaContatto(id, { aziendaId: a }),
  },
  opportunita: {
    uno: "opportunità",
    tanti: "opportunità",
    scrivi: (id, a) => updateOpportunita(id, { aziendaId: a }),
  },
};

export const ARCHIVI_AGGANCIABILI = Object.keys(SCRITTURE) as ArchivioAgganciabile[];

export type PropostaAggancio = {
  /** chiave unica della proposta: «archivio:id» */
  chiave: string;
  archivio: ArchivioAgganciabile;
  /** il codice del record */
  id: string;
  /** cosa mostrare del record (titolo, oggetto, numero…) */
  titolo: string;
  /** il nome scritto nel record che ha dato la corrispondenza */
  nome: string;
  /** le aziende con quel nome: una = sicura, più di una = da scegliere */
  candidati: { id: string; nome: string }[];
  sicura: boolean;
};

const nomeAzienda = (c: Contatto) => (c.azienda || c.nome || "").trim();

/** Nome normalizzato → aziende (non archiviate) che lo portano. */
export function aziendePerNome(
  contatti: Contatto[],
): Map<string, { id: string; nome: string }[]> {
  const m = new Map<string, { id: string; nome: string }[]>();
  for (const c of contatti) {
    if (c.archiviataAt || c.unitaIn) continue;
    const n = normalizzaNome(nomeAzienda(c));
    if (!n) continue;
    const elenco = m.get(n) ?? [];
    elenco.push({ id: c.id, nome: nomeAzienda(c) });
    m.set(n, elenco);
  }
  return m;
}

/** Un'etichetta leggibile per il record, qualunque archivio sia. */
function titoloDi(r: Record<string, unknown>): string {
  for (const k of ["titolo", "oggetto", "nome", "descrizione", "numero", "mese"]) {
    const v = r[k];
    if (typeof v === "string" && v.trim()) return v.trim();
    if (typeof v === "number") return String(v);
  }
  return String(r.id ?? "");
}

/** Tutte le proposte di aggancio, un passaggio per archivio. */
export function proposteAggancio(
  archivi: Archivi & { contatti: Contatto[] },
): PropostaAggancio[] {
  const perNome = aziendePerNome(archivi.contatti);
  const out: PropostaAggancio[] = [];
  for (const archivio of ARCHIVI_AGGANCIABILI) {
    const aggancio = AGGANCI[archivio] as {
      ids: (r: unknown) => (string | undefined)[];
      nomi: (r: unknown) => (string | undefined)[];
    };
    for (const r of archivi[archivio] as { id: string }[]) {
      // ha già un codice di azienda: non è un collegamento per nome
      if (aggancio.ids(r).some((x) => !!x)) continue;
      // i candidati da TUTTI i nomi del record (di solito ne basta uno)
      const candidati = new Map<string, string>();
      let nome = "";
      for (const n of aggancio.nomi(r)) {
        const trovati = n ? perNome.get(normalizzaNome(n)) : undefined;
        if (!trovati) continue;
        if (!nome) nome = n!.trim();
        trovati.forEach((t) => candidati.set(t.id, t.nome));
      }
      if (candidati.size === 0) continue;
      out.push({
        chiave: `${archivio}:${r.id}`,
        archivio,
        id: r.id,
        titolo: titoloDi(r as Record<string, unknown>),
        nome,
        candidati: [...candidati].map(([id, n]) => ({ id, nome: n })),
        sicura: candidati.size === 1,
      });
    }
  }
  return out;
}

/** Scrive il codice dell'azienda nel record della proposta. Per una
 *  proposta «da scegliere» va passata l'azienda scelta (deve essere uno
 *  dei candidati). Torna se ha scritto. */
export function agganciaProposta(p: PropostaAggancio, aziendaId?: string): boolean {
  const scelta = aziendaId ?? (p.sicura ? p.candidati[0]?.id : undefined);
  if (!scelta || !p.candidati.some((c) => c.id === scelta)) return false;
  SCRITTURE[p.archivio].scrivi(p.id, scelta);
  return true;
}

/** Aggancia tutte le proposte SICURE dell'elenco. Torna quante. */
export function agganciaTutteSicure(proposte: PropostaAggancio[]): number {
  let n = 0;
  for (const p of proposte) if (p.sicura && agganciaProposta(p)) n++;
  return n;
}
