"use client";

// 🔗 UNISCI DUE AZIENDE (13/10/2026, fase 3 della «rinomina sicura»).
// Quando un'azienda è stata inserita due volte (delama / De Lama Spa), la
// Proprietà la unisce in quella giusta. Decisioni dell'utente:
//  · dati diversi: vince la scheda che resta, i vuoti si riempiono
//    dall'altra, i campi compilati in modo diverso si scelgono uno per uno
//    (la scelta arriva qui già fatta, in `scelte`);
//  · due cartelle SharePoint: si collega quella scelta, i file dell'altra
//    si spostano A MANO (il CRM non tocca i file: dice solo quale svuotare);
//  · la scheda doppia NON si cancella: resta ARCHIVIATA («unita in…»),
//    invisibile in elenchi, ricerche e tendine;
//  · alla fine si cerca in TUTTI gli archivi il codice vecchio: se è
//    rimasto da qualche parte, lo si dice (e lo sa la Proprietà).
import {
  getContatto,
  updateContatto,
  collegaCartellaSp,
  spostaAziendaInMembri,
  type Contatto,
} from "@/lib/contatti-store";
import { spostaAziendaInProgetti } from "@/lib/lavori-store";
import { spostaAziendaInPiani } from "@/lib/piani-store";
import { spostaAziendaInPreventivi } from "@/lib/archivio-preventivi-store";
import { spostaAziendaInBozza } from "@/lib/preventivo-store";
import { spostaAziendaInPersone } from "@/lib/persone-store";
import { spostaAziendaInOpportunita } from "@/lib/opportunita-store";
import { spostaAziendaInInterazioni } from "@/lib/interazioni-store";
import { spostaAziendaInEventi } from "@/lib/eventi-store";
import { spostaAziendaInCompiti } from "@/lib/compiti-store";
import { spostaAziendaInScadenziario } from "@/lib/scadenziario";
import { spostaAziendaInTicket } from "@/lib/tickets-store";
import { spostaAziendaInCosti } from "@/lib/costi-store";
import { spostaAziendaInMovimenti } from "@/lib/movimenti-store";
import { spostaAziendaInRendiconto } from "@/lib/rendiconto-store";
import { spostaAziendaInContratti } from "@/lib/contratti-store";
import { spostaAziendaInDocumenti } from "@/lib/documenti-store";
import { spostaAziendaInNoteDiario } from "@/lib/note-diario-store";
import { spostaAziendaInArgomenti } from "@/lib/argomenti-piano-store";
import { rinominaAziendaNeiReport } from "@/lib/report-store";
import { spostaAziendaInReportMensili } from "@/lib/report-mensili-store";
import { rinominaClienteInNote } from "@/lib/note-store";
import { sbloccata, cassaforteCreata } from "@/lib/password-store";
import { registraModifica } from "@/lib/modifiche-store";
import { chiSeiAdesso } from "@/lib/team-store";
import { avvisaCollegamenti } from "@/lib/avvisi-collegamenti";
import { leggiLocale } from "@/lib/storage-sicuro";
import type { Conteggio } from "@/lib/rinomina-azienda";

type Passo = (daId: string, inId: string, nome: string, prova?: boolean) => number;

const PASSI: [string, string, Passo][] = [
  ["progetto", "progetti", spostaAziendaInProgetti],
  ["PED o piano", "PED e piani", spostaAziendaInPiani],
  ["preventivo", "preventivi", spostaAziendaInPreventivi],
  ["preventivo aperto", "preventivi aperti", spostaAziendaInBozza],
  ["persona dei Contatti", "persone dei Contatti", spostaAziendaInPersone],
  ["opportunità", "opportunità", spostaAziendaInOpportunita],
  ["voce del diario contatti", "voci del diario contatti", spostaAziendaInInterazioni],
  ["appuntamento", "appuntamenti", spostaAziendaInEventi],
  ["compito", "compiti", spostaAziendaInCompiti],
  ["scadenza", "scadenze", spostaAziendaInScadenziario],
  ["comunicazione", "comunicazioni", spostaAziendaInTicket],
  ["costo", "costi", spostaAziendaInCosti],
  ["incasso", "incassi", spostaAziendaInMovimenti],
  ["mese del Rendiconto", "mesi del Rendiconto", spostaAziendaInRendiconto],
  ["contratto", "contratti", spostaAziendaInContratti],
  ["documento collegato", "documenti collegati", spostaAziendaInDocumenti],
  ["nota del calendario", "note del calendario", spostaAziendaInNoteDiario],
  ["argomento dei piani", "argomenti dei piani", spostaAziendaInArgomenti],
  ["azienda «membro di»", "aziende «membro di»", spostaAziendaInMembri],
  // (10/12/2026, task L3) mancavano: i report mensili del doppione e le
  // note, che hanno SOLO il nome del cliente: quello del doppione diventa
  // quello dell'azienda che resta (la scheda doppia, anche archiviata,
  // tiene il suo nome, quindi funziona anche da `spostaResti`)
  ["report mensile", "report mensili", spostaAziendaInReportMensili],
  [
    "nota",
    "note",
    (daId, _inId, nome, prova) =>
      rinominaClienteInNote(nomeDi(getContatto(daId)), nome, prova),
  ],
];

export const nomeDi = (a?: Contatto) =>
  a ? (a.azienda || a.nome || "").trim() : "";

/** Cosa passerebbe all'azienda che resta: solo conteggi. */
export function contaDaSpostare(daId: string, inId: string): Conteggio[] {
  const nome = nomeDi(getContatto(inId));
  return PASSI.map(([uno, tanti, passo]) => ({
    uno,
    tanti,
    n: passo(daId, inId, nome, true),
  })).filter((c) => c.n > 0);
}

// ── I CAMPI DELLA SCHEDA: cosa si confronta ──────────────────────────────
export type CampoScheda = { campo: keyof Contatto; etichetta: string };

/** I campi «semplici» che si confrontano uno per uno. */
export const CAMPI_SCHEDA: CampoScheda[] = [
  { campo: "azienda", etichetta: "Ragione sociale" },
  { campo: "nome", etichetta: "Referente" },
  { campo: "relazione", etichetta: "Tipo" },
  { campo: "telefono", etichetta: "Telefono" },
  { campo: "email", etichetta: "Email" },
  { campo: "indirizzo", etichetta: "Indirizzo" },
  { campo: "partitaIva", etichetta: "Partita IVA" },
  { campo: "codiceFiscale", etichetta: "Codice fiscale" },
  { campo: "codiceSdi", etichetta: "Codice SDI" },
  { campo: "pecFatturazione", etichetta: "PEC" },
  { campo: "sedeVia", etichetta: "Sede: via" },
  { campo: "sedeCap", etichetta: "Sede: CAP" },
  { campo: "sedeCitta", etichetta: "Sede: città" },
  { campo: "sedeProvincia", etichetta: "Sede: provincia" },
  { campo: "iban", etichetta: "IBAN" },
  { campo: "condizioniPagamento", etichetta: "Condizioni di pagamento" },
  { campo: "ivaDefault", etichetta: "IVA" },
  { campo: "oreMese", etichetta: "Ore/mese pattuite" },
  { campo: "note", etichetta: "Note" },
  { campo: "membroDiId", etichetta: "Membro di" },
  { campo: "metaAdAccount", etichetta: "Meta: account pubblicitario" },
  { campo: "metaPaginaId", etichetta: "Meta: pagina" },
  { campo: "googleScSito", etichetta: "Google Search Console" },
  { campo: "googleAdsCliente", etichetta: "Google Ads" },
  { campo: "googleAnalyticsProprieta", etichetta: "Google Analytics" },
  { campo: "googleBusinessScheda", etichetta: "Google Business" },
];

const vuoto = (v: unknown) =>
  v == null || (typeof v === "string" && v.trim() === "");

/** Confronto delle due schede: i vuoti da riempire e i campi in conflitto. */
export function confronta(resta: Contatto, va: Contatto) {
  const riempi: Partial<Contatto> = {};
  const conflitti: (CampoScheda & { resta: unknown; va: unknown })[] = [];
  for (const c of CAMPI_SCHEDA) {
    const a = resta[c.campo];
    const b = va[c.campo];
    if (vuoto(b)) continue;
    if (vuoto(a)) {
      (riempi as Record<string, unknown>)[c.campo] = b;
      continue;
    }
    if (String(a).trim() !== String(b).trim())
      conflitti.push({ ...c, resta: a, va: b });
  }
  // gli elenchi si uniscono (settori, etichette, chi va avvisato, canali)
  const unione = (x?: string[], y?: string[]) =>
    [...new Set([...(x ?? []), ...(y ?? [])])];
  for (const k of ["settori", "tags", "assegnatiA", "reportCanali"] as const) {
    const u = unione(resta[k] as string[] | undefined, va[k] as string[] | undefined);
    if (u.length > ((resta[k] as string[] | undefined)?.length ?? 0))
      (riempi as Record<string, unknown>)[k] = u;
  }
  // cliente dal: la data più vecchia
  if (va.clienteDal && (!resta.clienteDal || va.clienteDal < resta.clienteDal))
    riempi.clienteDal = va.clienteDal;
  return { riempi, conflitti };
}

// ── LA RICERCA DEI RESTI: il codice vecchio è rimasto da qualche parte? ──
const ARCHIVI_DA_IGNORARE = new Set([
  "crm-contatti", // c'è la scheda archiviata stessa (controllata a parte)
  "crm-modifiche", // il diario: è storia, deve ricordare
  "crm-notifiche", // gli avvisi: storia
  "crm-cassaforte", // cifrata: non si legge
]);

/** Gli archivi (chiavi della memoria) dove compare ancora il codice. */
export function restiDelCodice(daId: string): string[] {
  const resti: string[] = [];
  if (typeof window === "undefined") return resti;
  const ago = `"${daId}"`;
  for (let i = 0; i < window.localStorage.length; i++) {
    const k = window.localStorage.key(i);
    if (!k || !k.startsWith("crm-") || ARCHIVI_DA_IGNORARE.has(k)) continue;
    if (k.startsWith("crm-sync") || k.startsWith("crm-lapidi")) continue;
    if ((leggiLocale(k) ?? "").includes(ago)) resti.push(k);
  }
  // nelle altre aziende (fuori dalla scheda archiviata stessa)
  const altre = (() => {
    try {
      return (JSON.parse(leggiLocale("crm-contatti") || "[]") as Contatto[]).filter(
        (c) => c.id !== daId && JSON.stringify(c).includes(ago) && c.unitaIn !== daId,
      );
    } catch {
      return [];
    }
  })();
  if (altre.length) resti.push("crm-contatti");
  return resti;
}

export type EsitoUnione = {
  spostati: Conteggio[];
  resti: string[];
  password: "spostate" | "bloccata" | "nessuna";
  cartellaDaSvuotare?: { nome: string; url?: string };
};

/** L'UNIONE: `daId` (il doppione) passa tutto in `inId` (quella che resta). */
export async function unisciAziende(o: {
  daId: string;
  inId: string;
  /** i valori scelti per la scheda che resta (vuoti riempiti + conflitti) */
  scelte: Partial<Contatto>;
  /** la cartella SharePoint da collegare a quella che resta */
  cartella?: { id: string; nome: string; url?: string } | null;
}): Promise<EsitoUnione> {
  const va = getContatto(o.daId);
  const resta = getContatto(o.inId);
  if (!va || !resta || o.daId === o.inId)
    return { spostati: [], resti: [], password: "nessuna" };
  const nomeVa = nomeDi(va);
  const nomeResta =
    ((o.scelte.azienda ?? resta.azienda) || (o.scelte.nome ?? resta.nome) || "").trim();

  // 1. tutto quello che era del doppione passa a quella che resta
  const spostati = PASSI.map(([uno, tanti, passo]) => ({
    uno,
    tanti,
    n: passo(o.daId, o.inId, nomeResta),
  })).filter((c) => c.n > 0);
  // i filtri dei report scritti col nome del doppione
  const filtri = rinominaAziendaNeiReport(o.daId, nomeResta, nomeVa);
  if (filtri > 0) spostati.push({ uno: "filtro dei report", tanti: "filtri dei report", n: filtri });

  // 2. le password sono cifrate: passano da sole all'azienda che resta
  //    la prossima volta che qualcuno apre la cassaforte col PIN (vedi
  //    password-store); se adesso è aperta, succede qui sotto
  const password: EsitoUnione["password"] = sbloccata()
    ? "spostate"
    : cassaforteCreata()
      ? "bloccata"
      : "nessuna";

  // 3. la scheda che resta: i dati scelti (se cambia il nome, la rinomina
  //    sicura aggiorna da sé anche le sue copie)
  if (Object.keys(o.scelte).length > 0) updateContatto(o.inId, o.scelte);
  // la cartella: quella scelta resta collegata, l'altra va svuotata a mano
  let cartellaDaSvuotare: EsitoUnione["cartellaDaSvuotare"];
  if (o.cartella) collegaCartellaSp(o.inId, o.cartella);
  const altre = [
    { id: resta.cartellaSpId, nome: resta.cartellaSpNome, url: resta.cartellaSpUrl },
    { id: va.cartellaSpId, nome: va.cartellaSpNome, url: va.cartellaSpUrl },
  ].filter((c) => c.id && c.id !== (o.cartella?.id ?? resta.cartellaSpId));
  if (altre[0]?.nome) cartellaDaSvuotare = { nome: altre[0].nome, url: altre[0].url };

  // 4. il doppione si ARCHIVIA (non si cancella) e lascia la cartella
  updateContatto(o.daId, {
    unitaIn: o.inId,
    archiviataAt: new Date().toISOString(),
    cartellaSpId: undefined,
    cartellaSpNome: undefined,
    cartellaSpUrl: undefined,
  });
  // cassaforte aperta adesso: le password passano subito
  if (password === "spostate") {
    const pw = await import("@/lib/password-store");
    await pw.spostaPasswordOra?.();
  }

  // 5. la prova: il codice vecchio è rimasto da qualche parte?
  const resti = restiDelCodice(o.daId);

  // 6. il diario e l'avviso
  const chi = chiSeiAdesso();
  registraModifica({
    tipo: "azienda",
    riferimentoId: o.inId,
    titolo: nomeResta,
    cliente: nomeResta,
    cosa: "unione",
    da: nomeVa,
    a: nomeResta,
    chiId: chi?.id,
    chiNome: chi?.nome,
  });
  const pezzi = spostati.map((c) => `${c.n} ${c.n === 1 ? c.uno : c.tanti}`).join(", ");
  avvisaCollegamenti({
    chiave: `unione:${o.daId}:${o.inId}`,
    testo: `${chi?.nome ?? "Qualcuno"} ha unito «${nomeVa}» in «${nomeResta}»${pezzi ? `: passati ${pezzi}` : ""}.${
      cartellaDaSvuotare ? ` Su SharePoint la cartella «${cartellaDaSvuotare.nome}» va svuotata a mano e poi cancellata.` : ""
    }${password === "bloccata" ? " Le password passeranno da sole alla prossima apertura della cassaforte." : ""}${
      resti.length ? ` ⚠️ Il codice vecchio è rimasto in: ${resti.join(", ")}.` : ""
    }`,
    href: `/vendita/${o.inId}`,
  });

  return { spostati, resti, password, cartellaDaSvuotare };
}

/** Per la riparazione: quello che punta ancora a un'azienda ARCHIVIATA
 *  passa a quella in cui è stata unita (dal controllo dei collegamenti). */
export function spostaResti(daId: string, inId: string): number {
  const nome = nomeDi(getContatto(inId));
  return PASSI.reduce((t, [, , passo]) => t + passo(daId, inId, nome), 0);
}
