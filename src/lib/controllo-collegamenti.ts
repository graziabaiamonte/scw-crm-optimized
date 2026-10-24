"use client";

// 🩺 LA SALUTE DEI COLLEGAMENTI (13/10/2026, fase 3 della «rinomina
// sicura»). Un controllo generale che trova quello che gli avvisi sul
// momento non vedono:
//  · possibili aziende doppie;
//  · cose che puntano a un'azienda archiviata (unita in un'altra) o che
//    non esiste più;
//  · clienti senza cartella SharePoint collegata;
//  · cartelle collegate che su SharePoint non ci sono più, o rinominate
//    lì direttamente (queste il CRM le sistema da solo, link compresi);
//  · cartelle di SharePoint che non sono di nessuna azienda;
//  · nomi rimasti indietro rispetto all'azienda.
// Lo usa il pannello in Super Admin e il controllo automatico di ogni
// giorno (alla prima apertura della Proprietà: avviso SOLO se trova
// qualcosa). Le cartelle «di servizio» e le coppie che non sono doppioni
// si possono ignorare: non tornano più nell'avviso.
import {
  elencoAziende,
  collegaCartellaSp,
  type Contatto,
} from "@/lib/contatti-store";
import { aziendeSimili } from "@/lib/nomi-simili";
import { contaCollegati } from "@/lib/rinomina-azienda";
import { leggiImpostazioni, righe } from "@/lib/impostazioni-store";
import { riscriviLinkCartellaNeiPiani } from "@/lib/piani-store";
import { riscriviLinkCartellaNeiDocumenti } from "@/lib/documenti-store";
import { leggiLocale } from "@/lib/storage-sicuro";
import { nomeDi } from "@/lib/unisci-aziende";
import { gruppiDoppi } from "@/lib/progetti-doppi";

type Cartella = { id: string; nome: string; url?: string };

export type Orfano = {
  archivio: string;
  cosa: string;
  titolo: string;
  aziendaId: string;
  /** l'azienda è archiviata: si ripara spostandolo in `versoId` */
  versoId?: string;
};

export type RisultatoControllo = {
  doppioni: { a: Contatto; b: Contatto; perche: string; chiave: string }[];
  orfani: Orfano[];
  clientiSenzaCartella: Contatto[];
  cartelleSparite: Contatto[];
  cartelleRinominate: { azienda: string; da: string; a: string; link: number }[];
  cartelleNonCollegate: Cartella[];
  nomiIndietro: { azienda: Contatto; n: number }[];
  /** PROGETTI NATI DUE VOLTE (24/10/2026): stesso preventivo, servizio,
   *  pezzo e giro. Solo da sapere: quale tenere lo decide chi ci lavora. */
  progettiDoppi: { chiave: string; titolo: string; cliente: string; preventivoId: string; n: number }[];
  /** null = SharePoint letto; altrimenti il motivo per cui non si è potuto */
  sharepoint: string | null;
};

/** Gli archivi e i campi che puntano a un'azienda. */
const PUNTATORI: {
  chiave: string;
  cosa: string;
  campi: string[];
  titolo: string;
}[] = [
  { chiave: "crm-lavori", cosa: "progetto", campi: ["clienteId"], titolo: "titolo" },
  { chiave: "crm-piani", cosa: "piano", campi: ["clienteId"], titolo: "clienteNome" },
  { chiave: "crm-archivio-preventivi", cosa: "preventivo", campi: ["contattoId"], titolo: "cliente" },
  { chiave: "crm-persone", cosa: "persona", campi: ["aziendaId"], titolo: "nome" },
  { chiave: "crm-opportunita", cosa: "opportunità", campi: ["aziendaId"], titolo: "areaNome" },
  { chiave: "crm-interazioni", cosa: "voce del diario contatti", campi: ["aziendaId"], titolo: "testo" },
  // contattoId degli appuntamenti NON conta: è una copia di aziendaId che
  // resta solo nel browser (non va al database) e dopo un'unione fatta
  // altrove resterebbe indietro, segnalando un problema che non c'è
  { chiave: "crm-eventi", cosa: "appuntamento", campi: ["aziendaId", "collegatoId"], titolo: "titolo" },
  { chiave: "crm-compiti", cosa: "compito", campi: ["aziendaId", "collegatoId"], titolo: "titolo" },
  { chiave: "crm-scad-attivita", cosa: "scadenza", campi: ["aziendaId", "collegatoId"], titolo: "titolo" },
  { chiave: "crm-tickets", cosa: "comunicazione", campi: ["aziendaId", "collegatoId"], titolo: "titolo" },
  { chiave: "crm-costi", cosa: "costo", campi: ["aziendaId"], titolo: "descrizione" },
  { chiave: "crm-contratti", cosa: "contratto", campi: ["contattoId"], titolo: "clienteNome" },
];

const leggi = <T,>(chiave: string): T[] => {
  try {
    const v = JSON.parse(leggiLocale(chiave) || "[]");
    return Array.isArray(v) ? (v as T[]) : [];
  } catch {
    return [];
  }
};

/** Chiave stabile di una coppia (per ignorarla). */
export const chiaveCoppia = (x: string, y: string) => [x, y].sort().join("|");

export async function controllaCollegamenti(): Promise<RisultatoControllo> {
  const tutte = elencoAziende();
  const attive = tutte.filter((a) => !a.unitaIn);
  const perId = new Map(tutte.map((a) => [a.id, a]));
  const imp = leggiImpostazioni();
  const coppieIgnorate = new Set(righe(imp.doppioniIgnorati));
  const cartelleIgnorate = new Set(righe(imp.cartelleIgnorate));

  // 1. possibili doppioni (ogni coppia una volta, quelle ignorate no)
  const doppioni: RisultatoControllo["doppioni"] = [];
  attive.forEach((a, i) => {
    const dopo = attive.slice(i + 1);
    for (const s of aziendeSimili(
      { nome: nomeDi(a), partitaIva: a.partitaIva, email: a.email, telefono: a.telefono },
      dopo,
      10,
    )) {
      const chiave = chiaveCoppia(a.id, s.azienda.id);
      if (!coppieIgnorate.has(chiave))
        doppioni.push({ a, b: s.azienda, perche: s.perche, chiave });
    }
  });

  // 2. cose che puntano ad aziende archiviate o che non esistono più
  const orfani: Orfano[] = [];
  for (const p of PUNTATORI) {
    for (const r of leggi<Record<string, unknown>>(p.chiave)) {
      for (const campo of p.campi) {
        if (campo === "collegatoId" && r.collegatoTipo !== "azienda") continue;
        const id = r[campo];
        if (typeof id !== "string" || !id) continue;
        const a = perId.get(id);
        if (a && !a.unitaIn) continue;
        // in catena: A unita in B, B unita in C → C
        let verso = a?.unitaIn;
        for (let k = 0; verso && perId.get(verso)?.unitaIn && k < 10; k++)
          verso = perId.get(verso)?.unitaIn;
        orfani.push({
          archivio: p.chiave,
          cosa: p.cosa,
          titolo: String(r[p.titolo] ?? "").slice(0, 80) || "(senza titolo)",
          aziendaId: id,
          versoId: verso,
        });
        break;
      }
    }
  }

  // 3. clienti (preventivo accettato) senza cartella collegata
  const conAccettato = new Set(
    leggi<{ contattoId?: string; stato?: string }>("crm-archivio-preventivi")
      .filter((p) => p.stato === "accettato" && p.contattoId)
      .map((p) => p.contattoId as string),
  );
  const clientiSenzaCartella = attive.filter(
    (a) => conAccettato.has(a.id) && !a.cartellaSpId,
  );

  // 4. SharePoint: le cartelle vere
  const cartelleSparite: Contatto[] = [];
  const cartelleRinominate: RisultatoControllo["cartelleRinominate"] = [];
  let cartelleNonCollegate: Cartella[] = [];
  let sharepoint: string | null = null;
  try {
    const r = await fetch("/api/archivio/cartella", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ azione: "elenco" }),
    });
    const j = await r.json();
    if (!j.ok) throw new Error(j.errore ?? "SharePoint non risponde");
    const cartelle = j.cartelle as Cartella[];
    const perCodice = new Map(cartelle.map((c) => [c.id, c]));
    for (const a of attive) {
      if (!a.cartellaSpId) continue;
      const c = perCodice.get(a.cartellaSpId);
      if (!c) {
        cartelleSparite.push(a);
        continue;
      }
      // rinominata direttamente su SharePoint: il CRM si aggiorna da sé,
      // e i link salvati che puntavano dentro passano al nuovo indirizzo
      if (c.nome !== a.cartellaSpNome) {
        let link = 0;
        if (a.cartellaSpUrl && c.url && a.cartellaSpUrl !== c.url)
          link =
            riscriviLinkCartellaNeiPiani(a.cartellaSpUrl, c.url) +
            riscriviLinkCartellaNeiDocumenti(a.cartellaSpUrl, c.url);
        cartelleRinominate.push({
          azienda: nomeDi(a),
          da: a.cartellaSpNome ?? "?",
          a: c.nome,
          link,
        });
        collegaCartellaSp(a.id, c);
      }
    }
    const collegate = new Set(attive.map((a) => a.cartellaSpId).filter(Boolean));
    cartelleNonCollegate = cartelle.filter(
      (c) => !collegate.has(c.id) && !cartelleIgnorate.has(c.id),
    );
  } catch (e) {
    sharepoint = e instanceof Error ? e.message : "SharePoint non risponde";
  }

  // 5. nomi rimasti indietro (copie col codice ma col nome di un tempo)
  const nomiIndietro = attive
    .map((a) => {
      const nome = nomeDi(a);
      const n = nome ? contaCollegati(a.id, nome, nome).reduce((t, c) => t + c.n, 0) : 0;
      return { azienda: a, n };
    })
    .filter((x) => x.n > 0);

  // 6. progetti nati due volte (24/10/2026)
  let lavori: Record<string, unknown>[] = [];
  try {
    lavori = JSON.parse(leggiLocale("crm-lavori") ?? "[]");
  } catch {
    /* illeggibili: niente da dire */
  }
  const progettiDoppi = gruppiDoppi(lavori).map((g) => {
    const l = g[0];
    const giro = l.numeroGiro ? ` (giro ${l.numeroGiro})` : l.mese ? ` (${l.mese})` : "";
    return {
      chiave: g.map((x) => String(x.id)).join(","),
      titolo: `${String(l.titolo ?? "progetto")}${giro}`,
      cliente: String(l.cliente ?? ""),
      preventivoId: String(l.preventivoId ?? ""),
      n: g.length,
    };
  });

  return {
    progettiDoppi,
    doppioni,
    orfani,
    clientiSenzaCartella,
    cartelleSparite,
    cartelleRinominate,
    cartelleNonCollegate,
    nomiIndietro,
    sharepoint,
  };
}

/** Le voci che vanno nell'avviso di ogni giorno (le cose sistemabili). */
export function riassunto(r: RisultatoControllo): string[] {
  const out: string[] = [];
  const n = (k: number, uno: string, tanti: string) => `${k} ${k === 1 ? uno : tanti}`;
  if (r.doppioni.length) out.push(n(r.doppioni.length, "possibile azienda doppia", "possibili aziende doppie"));
  const versoArchiviate = r.orfani.filter((o) => o.versoId).length;
  if (versoArchiviate) out.push(n(versoArchiviate, "cosa legata a un'azienda unita in un'altra", "cose legate ad aziende unite in altre"));
  if (r.clientiSenzaCartella.length) out.push(n(r.clientiSenzaCartella.length, "cliente senza cartella SharePoint", "clienti senza cartella SharePoint"));
  if (r.cartelleSparite.length) out.push(n(r.cartelleSparite.length, "cartella collegata che su SharePoint non c'è più", "cartelle collegate che su SharePoint non ci sono più"));
  if (r.cartelleNonCollegate.length) out.push(n(r.cartelleNonCollegate.length, "cartella SharePoint senza azienda", "cartelle SharePoint senza azienda"));
  if (r.progettiDoppi.length) out.push(n(r.progettiDoppi.length, "progetto nato due volte", "progetti nati due volte"));
  if (r.nomiIndietro.length) out.push(n(r.nomiIndietro.length, "azienda con nomi rimasti indietro", "aziende con nomi rimasti indietro"));
  return out;
}
