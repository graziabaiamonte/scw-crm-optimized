"use client";

// ✏️ LA RINOMINA SICURA DI UN'AZIENDA (13/10/2026, richiesta dell'utente:
// «risolvere una volta per tutte il discorso di rinomina azienda, che non
// trova più i collegamenti in giro nel CRM e/o su SharePoint»).
// Un posto solo che sa TUTTE le copie del nome: cambiato il nome
// dell'azienda (da qualunque schermata) si aggiornano tutte, la rinomina
// finisce nel diario e lo sa la Proprietà. La scheda azienda, prima di
// salvare, usa `contaCollegati` per dire cosa succederà.
// La cartella SharePoint non c'entra: è legata col suo codice (blocco 87)
// e resta collegata qualunque nome abbia.
import { rinominaAziendaInProgetti } from "@/lib/lavori-store";
import { rinominaAziendaInPiani } from "@/lib/piani-store";
import { rinominaAziendaInPreventivi } from "@/lib/archivio-preventivi-store";
import { rinominaAziendaInBozza } from "@/lib/preventivo-store";
import { rinominaAziendaInPersone } from "@/lib/persone-store";
import { rinominaAziendaInOpportunita } from "@/lib/opportunita-store";
import { rinominaAziendaInEventi } from "@/lib/eventi-store";
import { rinominaAziendaInCompiti } from "@/lib/compiti-store";
import { rinominaAziendaInScadenziario } from "@/lib/scadenziario";
import { rinominaAziendaInTicket } from "@/lib/tickets-store";
import { rinominaAziendaInCosti } from "@/lib/costi-store";
import { rinominaAziendaInContratti } from "@/lib/contratti-store";
import { rinominaAziendaNeiReport } from "@/lib/report-store";
import { rinominaAziendaInReportMensili } from "@/lib/report-mensili-store";
import { rinominaClienteInNote } from "@/lib/note-store";
import { registraModifica } from "@/lib/modifiche-store";
import { chiSeiAdesso } from "@/lib/team-store";
import { avvisaCollegamenti } from "@/lib/avvisi-collegamenti";

type Passo = (id: string, nuovo: string, vecchio: string, prova?: boolean) => number;

/** Le copie del nome, con l'etichetta da mostrare nel riquadro. */
const PASSI: [string, string, Passo][] = [
  ["progetto", "progetti", rinominaAziendaInProgetti],
  ["PED o piano", "PED e piani", rinominaAziendaInPiani],
  ["preventivo", "preventivi", rinominaAziendaInPreventivi],
  ["preventivo aperto", "preventivi aperti", rinominaAziendaInBozza],
  ["persona dei Contatti", "persone dei Contatti", rinominaAziendaInPersone],
  ["opportunità", "opportunità", rinominaAziendaInOpportunita],
  ["appuntamento", "appuntamenti", rinominaAziendaInEventi],
  ["compito", "compiti", rinominaAziendaInCompiti],
  ["scadenza", "scadenze", rinominaAziendaInScadenziario],
  ["comunicazione", "comunicazioni", rinominaAziendaInTicket],
  ["costo", "costi", rinominaAziendaInCosti],
  ["contratto", "contratti", rinominaAziendaInContratti],
  ["filtro dei report", "filtri dei report", rinominaAziendaNeiReport],
  // (10/12/2026, task L3) mancavano: il nome nei report mensili e il
  // cliente delle note (che hanno SOLO il nome: si cambia quello vecchio)
  ["report mensile", "report mensili", rinominaAziendaInReportMensili],
  ["nota", "note", (_id, nuovo, vecchio, prova) => rinominaClienteInNote(vecchio, nuovo, prova)],
];

export type Conteggio = { uno: string; tanti: string; n: number };

/** «1 progetto», «3 progetti» */
export const etichetta = (c: Conteggio) => (c.n === 1 ? c.uno : c.tanti);

/** Cosa cambierebbe rinominando: solo conteggi, non tocca niente. */
export function contaCollegati(
  aziendaId: string,
  nuovo: string,
  vecchio: string,
): Conteggio[] {
  return PASSI.map(([uno, tanti, passo]) => ({
    uno,
    tanti,
    n: passo(aziendaId, nuovo, vecchio, true),
  })).filter((c) => c.n > 0);
}

/** «12 progetti, 3 PED e piani, 2 persone dei Contatti» */
export const comeTesto = (c: Conteggio[]) =>
  c.map((x) => `${x.n} ${etichetta(x)}`).join(", ");

/** La rinomina vera: aggiorna tutte le copie, la segna nel diario e
 *  avvisa la Proprietà e chi l'ha fatta. Torna cosa è cambiato. */
export function rinominaAzienda(
  aziendaId: string,
  nuovo: string,
  vecchio: string,
): Conteggio[] {
  const nome = nuovo.trim();
  if (!nome || nome === vecchio.trim()) return [];
  const fatto = PASSI.map(([uno, tanti, passo]) => ({
    uno,
    tanti,
    n: passo(aziendaId, nome, vecchio),
  })).filter((c) => c.n > 0);

  const chi = chiSeiAdesso();
  registraModifica({
    tipo: "azienda",
    riferimentoId: aziendaId,
    titolo: nome,
    cliente: nome,
    cosa: "nome",
    da: vecchio,
    a: nome,
    chiId: chi?.id,
    chiNome: chi?.nome,
  });
  avvisaCollegamenti({
    chiave: `rinomina:${aziendaId}:${nome}`,
    testo: `${chi?.nome ?? "Qualcuno"} ha rinominato «${vecchio}» in «${nome}»${
      fatto.length ? `: aggiornati ${comeTesto(fatto)}` : ""
    }.`,
    href: `/vendita/${aziendaId}`,
  });
  return fatto;
}

/** Riallinea in silenzio le copie del nome di un'azienda al nome di oggi
 *  (dal pannello «Salute dei collegamenti»): niente diario, niente avviso,
 *  perché il nome non cambia. */
export function riallineaNomi(aziendaId: string, nome: string): number {
  if (!nome.trim()) return 0;
  return PASSI.reduce((t, [, , passo]) => t + passo(aziendaId, nome, nome), 0);
}
