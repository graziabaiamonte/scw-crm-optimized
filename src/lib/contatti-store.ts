"use client";
import { spostaInElenco } from "@/lib/nome-azienda-copie";

// Store LOCALE dei contatti — salva nel browser (localStorage), nessun database.
// Quando collegheremo Supabase, questo verrà sostituito dalle query reali.
import { useSyncExternalStore } from "react";
import { salvaLocale, leggiLocale, rimuoviLocale, onScrittaAltrove } from "@/lib/storage-sicuro";
import { firma } from "@/lib/team-store";
import { areeTutte } from "@/lib/aree-operative-store";

export type TipoContatto = "lead" | "chiamare" | "incontrare" | "da_fare";

// Pipeline commerciale del lead.
export type PipelineStage =
  | "nuovo"
  | "contattato"
  | "appuntamento"
  | "proposta"
  | "vinto"
  | "perso";

export const STAGES: PipelineStage[] = [
  "nuovo",
  "contattato",
  "appuntamento",
  "proposta",
  "vinto",
  "perso",
];

export const STAGE_LABELS: Record<PipelineStage, string> = {
  nuovo: "Nuovo",
  contattato: "Contattato",
  appuntamento: "Appuntamento",
  proposta: "Proposta",
  vinto: "Vinto",
  perso: "Perso",
};

// ── Zone dell'anagrafica ────────────────────────────────────────────────
// Una sola tabella con un classificatore: così un contatto che diventa
// cliente conserva tutto il suo storico (non si perde nulla nel passaggio).
export type Relazione = "contatto" | "cliente" | "partner" | "fornitore";

export const RELAZIONI: Relazione[] = [
  "contatto",
  "cliente",
  "partner",
  "fornitore",
];

// Etichette al plurale (per le tab zona) e al singolare (per le azioni).
export const RELAZIONE_LABELS: Record<Relazione, string> = {
  contatto: "Contatti",
  cliente: "Clienti",
  partner: "Partner",
  fornitore: "Fornitori",
};
export const RELAZIONE_SINGOLARE: Record<Relazione, string> = {
  contatto: "Contatto",
  cliente: "Cliente",
  partner: "Partner",
  fornitore: "Fornitore",
};

// La zona Fornitori è riservata a direttore operativo e capo.
export function zoneVisibili(role: string): Relazione[] {
  const puoVedereFornitori = role === "responsabile" || role === "admin";
  return RELAZIONI.filter((r) => r !== "fornitore" || puoVedereFornitori);
}

// ── Classificazione lead ───────────────────────────────────────────────
export type Fonte =
  | "passaparola"
  | "sito"
  | "fiera"
  | "chiamata"
  | "social"
  | "campagna"
  | "import"
  | "altro";
export const FONTI: Fonte[] = [
  "passaparola",
  "sito",
  "fiera",
  "chiamata",
  "social",
  "campagna",
  "import",
  "altro",
];
export const FONTE_LABELS: Record<Fonte, string> = {
  passaparola: "Passaparola",
  sito: "Sito web",
  fiera: "Fiera / evento",
  chiamata: "Chiamata a freddo",
  social: "Social",
  campagna: "Campagna",
  import: "Import",
  altro: "Altro",
};

export type Temperatura = "caldo" | "tiepido" | "freddo";
export const TEMPERATURE: Temperatura[] = ["caldo", "tiepido", "freddo"];
export const TEMP_LABELS: Record<Temperatura, string> = {
  caldo: "🔥 Caldo",
  tiepido: "🌤 Tiepido",
  freddo: "❄️ Freddo",
};

// Motivi di perdita (mostrati quando lo stadio è "perso").
export const MOTIVI_PERSO = [
  "Prezzo",
  "Tempi",
  "Concorrente",
  "Non interessato",
  "No budget",
  "Nessuna risposta",
  "Altro",
] as const;

export type Contatto = {
  id: string;
  nome: string; // referente
  azienda?: string;
  telefono?: string;
  email?: string;
  settore?: string; // (storico) settore scritto a mano
  settori?: string[]; // uno o più settori scelti dall'elenco
  indirizzo?: string; // stringa leggibile (composta da via/città/prov/cap o GPS)
  via?: string; // località compilabile a mano
  citta?: string;
  provincia?: string;
  cap?: string;
  lat?: number; // posizione per la mappa
  lng?: number;
  tipo: TipoContatto;
  relazione?: Relazione; // zona anagrafica (default: "contatto")
  stage?: PipelineStage; // solo per i lead
  venditore?: string; // owner nella rete vendita (simulato in locale)
  quando?: string; // ISO date/ora (appuntamento, chiamata, scadenza)
  note?: string; // info importanti
  // Classificazione lead (tutti opzionali)
  fonte?: Fonte;
  temperatura?: Temperatura;
  valorePotenziale?: number; // stima € della trattativa
  motivoPerdita?: string; // solo se stage === "perso"
  tags?: string[]; // etichette libere
  clienteDal?: string; // ISO: quando è stato promosso a cliente
  /**
   * MONTE ORE MENSILE pattuito col cliente (la colonna «Ore/mese» della
   * check-list aziendale): serve al Residuo dei report — ore pattuite meno
   * ore fatte (step spuntati) nel mese.
   */
  oreMese?: number | null;
  // ── DATI DI FATTURAZIONE (19/08/2026: serviranno alle fatture) ──
  partitaIva?: string;
  codiceFiscale?: string; // se diverso dalla P.IVA
  codiceSdi?: string; // codice destinatario per la fatturazione elettronica
  pecFatturazione?: string;
  // Sede legale, separata dall'indirizzo operativo qui sopra
  sedeVia?: string;
  sedeCap?: string;
  sedeCitta?: string;
  sedeProvincia?: string;
  sedeNazione?: string;
  iban?: string;
  condizioniPagamento?: string; // es. "Bonifico 30gg df", "SDD mensile"
  ivaDefault?: string; // aliquota o regime: "22", "esente art. 10"…
  /**
   * IL CONSENSO NEWSLETTER della CASELLA AZIENDALE (21/08/2026): vale per
   * l'email generica dell'azienda (info@…). Riceve solo chi è 'si'.
   */
  consensoNewsletter?: "si" | "no" | "disiscritto";
  consensoData?: string;
  consensoOrigine?: "sito" | "manuale" | "import";
  /**
   * LE AREE OPERATIVE DELL'AZIENDA (25/11/2026, richiesta dell'utente):
   * come per i contatti, servono a mirare le newsletter alla casella
   * aziendale. Almeno una, obbligatoria nei moduli. Colonna
   * `aree_operative` (blocco 148).
   */
  areeOperative?: string[];
  /**
   * REPORT AUTOMATICI (~20/08/2026): quali canali entrano nel report del
   * cliente ('facebook' | 'instagram' | 'google' | 'brevo') e l'aggancio
   * alle risorse Meta del cliente (tendine dal collegamento).
   */
  reportCanali?: string[];
  metaAdAccount?: string; // "act_1234…"
  metaPaginaId?: string;
  metaPaginaNome?: string; // fotografia leggibile
  metaInstagram?: string; // username IG collegato alla pagina
  /**
   * AGGANCIO ALLE RISORSE GOOGLE (26/09/2026): le tendine dal collegamento
   * dell'account Google centrale (Super Admin › Google). Tutte e quattro
   * insieme anche se oggi ne funzionano due, per non cambiare le colonne
   * della tabella due volte (ogni cambio fa ripartire le ricevute della
   * sincronizzazione, vedi `sincronizzazione.ts`).
   */
  googleScSito?: string; // Search Console: «https://…/» o «sc-domain:…»
  googleAdsCliente?: string; // Google Ads: codice account, solo cifre
  googleAdsNome?: string; // fotografia leggibile
  googleAnalyticsProprieta?: string; // «properties/123…»
  googleBusinessScheda?: string; // «locations/123…»
  /**
   * LA CARTELLA SHAREPOINT DEL CLIENTE (13/10/2026, blocco 87): il suo
   * codice su «Progetti Attivi». Con questo la cartella si ritrova anche
   * se l'azienda o la cartella cambiano nome (il caso Canobbio). Il nome e
   * il link sono solo da mostrare: si aggiornano quando la si ritrova.
   */
  cartellaSpId?: string;
  cartellaSpNome?: string;
  cartellaSpUrl?: string;
  /**
   * L'AZIENDA UNITA IN UN'ALTRA (13/10/2026, blocco 89): era un doppione,
   * tutto quello che aveva è passato all'azienda `unitaIn`. Resta
   * ARCHIVIATA: sparisce da elenchi, ricerche e tendine (useContatti non
   * la dà più) ma si ritrova dal diario. Non si cancella: non si perde niente.
   */
  unitaIn?: string;
  archiviataAt?: string;
  // Gruppo aziendale: questa azienda è "membro di" un'altra azienda del CRM
  // (es. i clienti di un nostro cliente). Ricorsivo su più livelli.
  membroDiId?: string;
  // Persone del CRM da tenere informate su questa scheda (Alert)
  assegnatiA?: string[];
  // Chi ha inserito la scheda: firmata dallo store, serve ai report
  creatoDaId?: string;
  creatoDaNome?: string;
  fatto: boolean;
  createdAt: string;
};

// ── Settori delle aziende ───────────────────────────────────────────────
// Elenco di partenza: si può ampliare scrivendo un settore nuovo nel campo.
export const SETTORI_BASE = [
  "Agricoltura",
  "Alimentari e ristorazione",
  "Abbigliamento e moda",
  "Arredamento",
  "Artigianato",
  "Assicurazioni",
  "Automotive",
  "Bellezza e benessere",
  "Commercio al dettaglio",
  "Commercio all'ingrosso",
  "Costruzioni ed edilizia",
  "Elettronica",
  "Energia e rinnovabili",
  "Eventi e spettacolo",
  "Formazione e scuole",
  "Immobiliare",
  "Impiantistica",
  "Industria e manifattura",
  "Informatica e software",
  "Logistica e trasporti",
  "Marketing e comunicazione",
  "Meccanica",
  "Medicale e sanità",
  "No profit e associazioni",
  "Pubblica amministrazione",
  "Servizi alle imprese",
  "Servizi legali e consulenza",
  "Sport e tempo libero",
  "Studi professionali",
  "Turismo e ospitalità",
];

/** Tutti i settori: quelli di base più quelli già usati dalle aziende. */
export function settoriDisponibili(tutti: Contatto[]): string[] {
  const set = new Set(SETTORI_BASE);
  tutti.forEach((c) => {
    (c.settori ?? []).forEach((s) => set.add(s));
    if (c.settore?.trim()) set.add(c.settore.trim());
  });
  return [...set].sort((a, b) => a.localeCompare(b));
}

/** I settori di un'azienda (comprende il vecchio campo testuale). */
export function settoriDi(c: Contatto): string[] {
  if (c.settori?.length) return c.settori;
  return c.settore?.trim() ? [c.settore.trim()] : [];
}

// ── Gruppo aziendale (Membro di) ────────────────────────────────────────
// Nome dell'azienda madre (risolto al volo: se la madre cambia nome, si
// aggiorna ovunque).
export function madreDi(
  tutti: Contatto[],
  c: Contatto,
): Contatto | undefined {
  return c.membroDiId ? tutti.find((x) => x.id === c.membroDiId) : undefined;
}

/** Aziende che dipendono direttamente da questa. */
export function figlieDi(tutti: Contatto[], id: string): Contatto[] {
  return tutti.filter((x) => x.membroDiId === id);
}

/** Tutti i discendenti (figlie, nipoti…), per evitare legami circolari. */
export function discendentiDi(tutti: Contatto[], id: string): string[] {
  const out: string[] = [];
  const coda = [id];
  while (coda.length) {
    const corrente = coda.shift()!;
    for (const f of tutti.filter((x) => x.membroDiId === corrente)) {
      if (!out.includes(f.id)) {
        out.push(f.id);
        coda.push(f.id);
      }
    }
  }
  return out;
}

/**
 * Aziende selezionabili come "Membro di" per l'azienda `id`:
 * tutte tranne sé stessa e le proprie discendenti (niente cerchi).
 */
export function possibiliMadri(tutti: Contatto[], id?: string): Contatto[] {
  if (!id) return tutti;
  const vietate = new Set([id, ...discendentiDi(tutti, id)]);
  return tutti.filter((x) => !vietate.has(x.id));
}

/** Catena dalla radice fino all'azienda (per mostrare "A → B → C"). */
export function catenaMadri(tutti: Contatto[], c: Contatto): Contatto[] {
  const catena: Contatto[] = [];
  let corrente = c;
  const visti = new Set([c.id]);
  while (corrente.membroDiId) {
    const madre = tutti.find((x) => x.id === corrente.membroDiId);
    if (!madre || visti.has(madre.id)) break;
    catena.unshift(madre);
    visti.add(madre.id);
    corrente = madre;
  }
  return catena;
}

// I contatti "storici" (senza campo relazione) sono contatti/lead.
export function relazioneDi(c: Contatto): Relazione {
  return c.relazione ?? "contatto";
}

// Compone un indirizzo leggibile dai campi strutturati.
// Es. "Via Roma 10, 20100 Milano (MI)".
export function componiIndirizzo(p: {
  via?: string;
  citta?: string;
  provincia?: string;
  cap?: string;
}): string {
  const via = p.via?.trim();
  const citta = p.citta?.trim();
  const cap = p.cap?.trim();
  const prov = p.provincia?.trim();
  const cittaCompleta = [cap, citta].filter(Boolean).join(" ");
  const cittaProv = [cittaCompleta, prov ? `(${prov})` : ""]
    .filter(Boolean)
    .join(" ");
  return [via, cittaProv].filter(Boolean).join(", ");
}

const KEY = "crm-contatti";
const EMPTY: Contatto[] = []; // riferimento stabile per il render lato server
let cache: Contatto[] | null = null;
const listeners = new Set<() => void>();
// un'altra scheda ha scritto: si butta la copia in memoria e si rilegge
onScrittaAltrove(KEY, () => {
  cache = null;
  listeners.forEach((l) => l());
});

function read(): Contatto[] {
  if (cache) return cache;
  if (typeof window === "undefined") return EMPTY;
  try {
    cache = JSON.parse(leggiLocale(KEY) || "[]") as Contatto[];
  } catch {
    cache = [];
  }
  return cache;
}

function write(next: Contatto[]) {
  cache = next;
  if (typeof window !== "undefined") {
    salvaLocale(KEY, JSON.stringify(next));
  }
  listeners.forEach((l) => l());
}

export type NuovoContatto = Omit<Contatto, "id" | "createdAt" | "fatto">;

export function addContatto(c: NuovoContatto): Contatto {
  const item: Contatto = {
    // la firma di chi sta usando il CRM, se la maschera non l'ha già messa
    ...firma(),
    ...c,
    // LA NEWSLETTER (25/11/2026, richiesta dell'utente): ogni azienda
    // nuova nasce «Iscritto», a meno che chi la crea abbia già scelto
    ...(c.consensoNewsletter == null
      ? {
          consensoNewsletter: "si" as const,
          consensoData: new Date().toISOString(),
          consensoOrigine: c.consensoOrigine ?? ("manuale" as const),
        }
      : {}),
    // senza aree scelte (importazioni, mappa…): tutte (25/11/2026)
    areeOperative: c.areeOperative?.length ? c.areeOperative : areeTutte().map((a) => a.id),
    id: crypto.randomUUID(),
    fatto: false,
    createdAt: new Date().toISOString(),
  };
  write([item, ...read()]);
  return item;
}

export function toggleFatto(id: string) {
  write(read().map((c) => (c.id === id ? { ...c, fatto: !c.fatto } : c)));
}

/** Una scheda sola, per chi ha bisogno di leggerla fuori da un componente. */
export function getContatto(id?: string): Contatto | undefined {
  return id ? read().find((c) => c.id === id) : undefined;
}

export function updateContatto(id: string, patch: Partial<Contatto>) {
  const prima = read().find((c) => c.id === id);
  write(read().map((c) => (c.id === id ? { ...c, ...patch } : c)));
  // L'AZIENDA RINOMINATA (07/10/2026): progetti, piani e preventivi la
  // seguono (prima restava il nome del giorno dell'accettazione e la
  // sveglia mostrava due clienti). Import dinamico: quei negozi importano
  // già questo file, e un giro di import li romperebbe.
  if (prima && ("azienda" in patch || "nome" in patch)) {
    const dopo = { ...prima, ...patch };
    const nome = (dopo.azienda || dopo.nome || "").trim();
    const vecchio = (prima.azienda || prima.nome || "").trim();
    if (nome && nome !== vecchio) {
      // LA RINOMINA SICURA (13/10/2026): tutte le copie del nome, il
      // diario e l'avviso alla Proprietà, da un posto solo
      void import("@/lib/rinomina-azienda").then((m) =>
        m.rinominaAzienda(id, nome, vecchio),
      );
    }
  }
}

/** Collega all'azienda la sua cartella SharePoint (o la scollega con
 *  null). Scrive solo se cambia qualcosa: la si ritrova spesso, e ogni
 *  scrittura inutile sarebbe una riga in più da sincronizzare. */
export function collegaCartellaSp(
  id: string | undefined,
  cartella: { id: string; nome: string; url?: string } | null,
) {
  if (!id) return;
  const c = read().find((x) => x.id === id);
  if (!c) return;
  const patch = {
    cartellaSpId: cartella?.id,
    cartellaSpNome: cartella?.nome,
    cartellaSpUrl: cartella?.url,
  };
  if (
    c.cartellaSpId === patch.cartellaSpId &&
    c.cartellaSpNome === patch.cartellaSpNome &&
    c.cartellaSpUrl === patch.cartellaSpUrl
  )
    return;
  write(read().map((x) => (x.id === id ? { ...x, ...patch } : x)));
}

export function removeContatto(id: string) {
  write(read().filter((c) => c.id !== id));
}

// Sposta un'anagrafica in un'altra zona. Passando a "cliente" registra la
// data di promozione (clienteDal) la prima volta.
export function spostaInZona(id: string, relazione: Relazione) {
  write(
    read().map((c) =>
      c.id === id
        ? {
            ...c,
            relazione,
            clienteDal:
              relazione === "cliente"
                ? c.clienteDal ?? new Date().toISOString()
                : c.clienteDal,
          }
        : c,
    ),
  );
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

// Hook React: la lista si aggiorna ovunque quando cambia.
// le archiviate (unite in un'altra) non si vedono: elenco filtrato e
// tenuto fermo finché l'archivio non cambia (useSyncExternalStore vuole
// sempre lo stesso oggetto se niente è cambiato)
let attiveDa: Contatto[] | null = null;
let attive: Contatto[] = EMPTY;
function leggiAttive(): Contatto[] {
  const tutte = read();
  if (tutte !== attiveDa) {
    attiveDa = tutte;
    attive = tutte.some((c) => c.unitaIn) ? tutte.filter((c) => !c.unitaIn) : tutte;
  }
  return attive;
}

/** Le aziende in uso (SENZA quelle archiviate perché unite in un'altra). */
export function useContatti(): Contatto[] {
  return useSyncExternalStore(subscribe, leggiAttive, () => EMPTY);
}

/** Tutte, anche le archiviate: per il diario, l'unione e i controlli. */
export function useContattiConArchiviate(): Contatto[] {
  return useSyncExternalStore(
    subscribe,
    () => read(),
    () => EMPTY,
  );
}

/** Tutte le aziende in questo momento, anche le archiviate (fuori da React). */
export const elencoAziende = (): Contatto[] => read();

/** L'UNIONE DI DUE AZIENDE (13/10/2026): le aziende «membro di» del doppione passano
 *  all'azienda che resta. Con `prova` conta soltanto. */
export function spostaAziendaInMembri(
  daId: string,
  inId: string,
  nome: string,
  prova = false,
): number {
  const { next, n } = spostaInElenco(read(), daId, inId, nome, [{ id: "membroDiId" }]);
  if (n > 0 && !prova) write(next);
  return n;
}
