// 💶 I BANDI A FONDO PERDUTO — la lettura dalla fonte (25/09/2026).
//
// Richiesta dell'utente: un elenco sempre aggiornato di bandi e voucher a
// fondo perduto per Piemonte, Lombardia, Liguria, Valle d'Aosta ed
// Emilia-Romagna (più i nazionali), per imprese e pubbliche amministrazioni,
// da usare con clienti e potenziali clienti. Il suo assillo: non perdere
// tempo su una notizia che poi si rivela falsa o non fattibile.
//
// LA FONTE è una sola ed è ufficiale: incentivi.gov.it, il registro del
// Ministero delle Imprese che raccoglie i bandi di ministeri, regioni e
// camere di commercio. Il pulsante «Scarica JSON» della sua pagina open data
// interroga un motore di ricerca (Solr) pubblico: lo stesso che usiamo qui.
// ⚠️ Non è un'API documentata: può cambiare senza avviso. Se smette di
// rispondere, la pagina lo dice chiaro invece di mostrare un elenco vuoto.
//
// LE REGOLE CONCORDATE, che questo file fa rispettare:
// 1. niente entra senza il link ufficiale dell'ente;
// 2. importi e date NON si riscrivono: si prendono dalla scheda così come
//    sono, e se un numero non è credibile si lascia vuoto;
// 3. passata la scadenza il bando sparisce;
// 4. il CRM non dice se un cliente è ammissibile: filtra, il resto è
//    lettura umana della scheda ufficiale.
//
// ⚠️ PERCHÉ DUE CHIAMATE. I campi della fonte sono memorizzati ma non
// cercabili (i filtri lato Solr vengono ignorati, provato il 25/09): quindi
// prima si scarica l'elenco LEGGERO di tutti gli incentivi (~1,4 MB, meno di
// un secondo), si scelgono qui quelli giusti, e poi si chiede la scheda
// completa solo di quelli, per identificativo.

const SOLR = "https://www.incentivi.gov.it/solr/coredrupal/select";
const SITO = "https://www.incentivi.gov.it";

/** Le regioni che interessano. I nomi sono quelli della fonte. */
export const REGIONI_BANDI = [
  "Piemonte",
  "Lombardia",
  "Liguria",
  "Valle d'Aosta/Vallée d'Aoste",
  "Emilia-Romagna",
] as const;

/** Con almeno tante regioni un bando vale per tutta Italia (sono 20). */
const SOGLIA_NAZIONALE = 19;

export type Bando = {
  id: string;
  titolo: string;
  ente?: string;
  /** vuoto = tutta Italia (nazionale o regioni non indicate) */
  regioni: string[];
  nazionale: boolean;
  soggetti: string[];
  dimensioni: string[];
  finalita: string[];
  settori: string[];
  spese: string[];
  apertura?: string; // AAAA-MM-GG
  chiusura?: string; // AAAA-MM-GG; assente = senza scadenza indicata
  /** euro, solo se il numero della scheda è credibile */
  spesaMax?: number;
  agevolazioneMax?: number;
  dotazione?: number;
  norma?: string;
  gazzetta?: string;
  /** il sito dell'ente: la fonte da leggere */
  link: string;
  /** la scheda su incentivi.gov.it */
  scheda?: string;
  descrizione?: string;
  aggiornatoIl?: string;
};

type Grezzo = Record<string, unknown>;

const lista = (v: unknown): string[] =>
  Array.isArray(v) ? v.map(String) : v == null || v === "" ? [] : [String(v)];

const testo = (v: unknown): string | undefined => {
  const s = typeof v === "string" ? v.trim() : "";
  return s || undefined;
};

const giorno = (v: unknown): string | undefined => {
  const s = testo(v);
  return s && /^\d{4}-\d{2}-\d{2}/.test(s) ? s.slice(0, 10) : undefined;
};

/**
 * Un importo della scheda, in euro, SOLO se è credibile. Nella fonte ci sono
 * segnaposto (999.999.990.000.000) e percentuali scritte nel campo degli
 * euro (1, 35, 50, 100): meglio lasciare vuoto che scrivere «fino a 50 €»
 * su un bando che dice «fino al 50%».
 */
const euro = (v: unknown): number | undefined => {
  const n = Number(v);
  if (!Number.isFinite(n) || n <= 100 || n >= 1e11) return undefined;
  return n;
};

const oggi = () => new Date().toISOString().slice(0, 10);

/**
 * 🌉 IL PONTE (25/09/2026). incentivi.gov.it non accetta connessioni dai
 * server di Amazon: né da Vercel, dove gira il CRM (anche spostando la
 * funzione a Francoforte), né da Supabase — provati tutti e due, «Connect
 * Timeout». Dai server di Cloudflare invece risponde. Si passa quindi da un
 * Worker di Cloudflare (cloudflare/bandi-ponte.js) che restituisce la
 * risposta del Ministero così com'è.
 *
 * Indirizzo e chiave stanno nelle variabili BANDI_PONTE_URL e
 * BANDI_PONTE_CHIAVE (su Vercel e in .env.local). Senza, si prova la strada
 * diretta: funziona dal PC dell'ufficio, non dal CRM online.
 */
function strada(parametri: Record<string, string>): { url: string; init: RequestInit } {
  const ponte = process.env.BANDI_PONTE_URL;
  const chiave = process.env.BANDI_PONTE_CHIAVE;
  if (ponte && chiave)
    return {
      url: ponte,
      init: {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${chiave}`,
        },
        body: JSON.stringify(parametri),
      },
    };
  return {
    url: SOLR,
    init: {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ wt: "json", ...parametri }),
    },
  };
}

async function chiedi(parametri: Record<string, string>): Promise<Grezzo[]> {
  const { url, init } = strada(parametri);
  const r = await fetch(url, {
    ...init,
    cache: "no-store",
    signal: AbortSignal.timeout(40_000),
  });
  if (r.status === 401 && url !== SOLR)
    throw new Error("il ponte di Cloudflare rifiuta la chiave: BANDI_PONTE_CHIAVE non coincide con PONTE_CHIAVE");
  if (!r.ok) {
    const dettaglio = await r.text().catch(() => "");
    throw new Error(`risposta ${r.status}${dettaglio ? `: ${dettaglio.slice(0, 200)}` : ""}`);
  }
  const j = (await r.json()) as { response?: { docs?: Grezzo[] } };
  if (!j.response?.docs) throw new Error("risposta di incentivi.gov.it non riconosciuta");
  return j.response.docs;
}

/** Il bando interessa? Fondo perduto, aperto, nelle nostre regioni o nazionale. */
function interessa(d: Grezzo, adesso: string): boolean {
  const forme = lista(d.forma);
  if (!forme.some((f) => /fondo perduto/i.test(f))) return false;
  const chiusura = giorno(d.chiusura);
  if (chiusura && chiusura < adesso) return false;
  const regioni = lista(d.regioni);
  if (regioni.length === 0 || regioni.length >= SOGLIA_NAZIONALE) return true;
  return regioni.some((r) => (REGIONI_BANDI as readonly string[]).includes(r));
}

function monta(d: Grezzo): Bando | null {
  const link = testo(d.link);
  const titolo = testo(d.titolo);
  // regola 1: senza il link dell'ente non entra
  if (!link || !/^https?:\/\//i.test(link) || !titolo) return null;
  const regioni = lista(d.regioni);
  const nazionale = regioni.length === 0 || regioni.length >= SOGLIA_NAZIONALE;
  const url = testo(d.url);
  return {
    id: String(d.id),
    titolo,
    ente: testo(d.ente),
    regioni: nazionale ? [] : regioni,
    nazionale,
    soggetti: lista(d.soggetti),
    dimensioni: lista(d.dimensioni),
    finalita: lista(d.finalita),
    settori: lista(d.settori),
    spese: lista(d.spese),
    apertura: giorno(d.apertura),
    chiusura: giorno(d.chiusura),
    spesaMax: euro(d.costoMax),
    agevolazioneMax: euro(d.agevMax),
    dotazione: euro(d.dotazione),
    norma: testo(d.norma),
    gazzetta: testo(d.gu),
    link,
    scheda: url ? SITO + url : undefined,
    descrizione: testo(d.corpo),
    aggiornatoIl: giorno(d.agg),
  };
}

const CAMPI_LEGGERI =
  "id,forma:zm_field_support_form_value,chiusura:zs_field_close_date,regioni:zm_field_regions_value";

const CAMPI_COMPLETI = [
  "id",
  "titolo:zs_title",
  "ente:zs_field_subject_grant",
  "regioni:zm_field_regions_value",
  "soggetti:zm_field_subject_type_value",
  "dimensioni:zm_field_dimensions_value",
  "finalita:zm_field_scopes_value",
  "settori:zm_field_activity_sector_value",
  "spese:zm_field_granted_costs_value",
  "apertura:zs_field_open_date",
  "chiusura:zs_field_close_date",
  "costoMax:zs_field_cost_max",
  "agevMax:zs_field_support_grant_type_max",
  "dotazione:zs_field_budget_allocation",
  "norma:zs_field_primary_ruleset",
  "gu:zs_field_official_references",
  "link:zs_field_link",
  "url:zs_url",
  "corpo:zs_body",
  "agg:ds_last_update",
].join(",");

/** Le virgolette nell'identificativo romperebbero la domanda: si scappano. */
const tra = (id: string) => `"${id.replace(/(["\\])/g, "\\$1")}"`;

async function scaricaBandi(): Promise<Bando[]> {
  const adesso = oggi();
  const leggeri = await chiedi({
    q: "index_id:incentivi",
    rows: "20000",
    fl: CAMPI_LEGGERI,
  });
  const scelti = leggeri
    .filter((d) => interessa(d, adesso))
    .map((d) => String(d.id));

  const bandi: Bando[] = [];
  // a gruppi, per non fare domande troppo lunghe
  for (let i = 0; i < scelti.length; i += 100) {
    const gruppo = scelti.slice(i, i + 100);
    const docs = await chiedi({
      q: `id:(${gruppo.map(tra).join(" OR ")})`,
      rows: String(gruppo.length),
      fl: CAMPI_COMPLETI,
    });
    for (const d of docs) {
      const b = monta(d);
      if (b) bandi.push(b);
    }
  }
  // prima quelli che scadono prima; i senza scadenza in fondo
  return bandi.sort((a, b) =>
    (a.chiusura ?? "9999").localeCompare(b.chiusura ?? "9999"),
  );
}

// ── LA MEMORIA ─────────────────────────────────────────────────────────
// La fonte si aggiorna nell'arco della giornata: tre ore bastano, e chi
// apre la pagina non aspetta il ministero ogni volta. Una sola lettura alla
// volta: se due persone aprono insieme, la seconda aspetta la prima.
const DURATA = 3 * 60 * 60 * 1000;
let memoria: { bandi: Bando[]; letti: number } | null = null;
let inCorso: Promise<{ bandi: Bando[]; letti: number }> | null = null;

export async function bandiAperti(
  rileggi = false,
): Promise<{ bandi: Bando[]; letti: number }> {
  const fresca = memoria && Date.now() - memoria.letti < DURATA;
  if (fresca && !rileggi) {
    // la scadenza vale anche fra una lettura e l'altra
    const adesso = oggi();
    return {
      ...memoria!,
      bandi: memoria!.bandi.filter((b) => !b.chiusura || b.chiusura >= adesso),
    };
  }
  if (!inCorso)
    inCorso = scaricaBandi()
      .then((bandi) => (memoria = { bandi, letti: Date.now() }))
      .finally(() => {
        inCorso = null;
      });
  return inCorso;
}
