// 📰 LA RASSEGNA DEL GIORNO — il motore, lato server (31/08/2026,
// allargato il 01/09/2026).
//
// COME TROVA LE NOTIZIE. Non c'è un elenco di testate da mantenere: si
// cerca per ARGOMENTO (le parole chiave delle Aree Operative) e le testate
// escono da sole, quelle che OGGI stanno trattando quel tema. Una testata
// nuova entra domani senza che nessuno digiti un indirizzo. I canali sono
// quattro, e ognuno serve a qualcosa di diverso:
//
//   ① Google News «ultime 24 ore» — il grosso del fresco. Misurato il
//     01/09: cercando senza questo filtro, su 82 risultati di «GDPR
//     aziende» ZERO erano delle ultime 96 ore; col filtro, 3 su 3. Si
//     scaricava il 95% di roba vecchia per buttarla via.
//   ② Google News «ultimi 7 giorni» — solo per le ricerche venute magre,
//     così un argomento lento non resta a mani vuote.
//   ③ Bing News — a turno su qualche ricerca. Porta poco fresco (misurato:
//     spesso zero), ma quando conferma una storia già vista da Google vale
//     il segnale «l'hanno ripresa in due».
//   ④ Il FEED DELLA TESTATA — quando una fonte si è guadagnata il peso, il
//     CRM le cerca da solo il canale RSS sul sito e da lì la legge per
//     intero, non solo quel che passa dai motori.
//
// PORTALI DIVERSI OGNI GIORNO (richiesta dell'utente, 01/09). Cercare per
// argomento non basta: se rispondono sempre i soliti tre siti, siamo legati
// a loro lo stesso. Quindi chi è già uscito molto in questi giorni viene
// messo indietro, e chi non si vede da giorni prende una spinta (il tetto
// di due notizie per testata lo mette poi chi sceglie la vetrina). La
// reputazione serve a tenere fuori la spazzatura, non a creare tre cocchi
// di casa.
//
// ⚠️ Il CRM non può stabilire se una notizia è VERA: può dire se è
// confermata da più testate indipendenti e se chi la pubblica è una firma
// che ricorre. È un indizio di serietà, non una garanzia — per questo il
// motivo si mostra sempre, e la valutazione resta a chi legge.
import { createClient } from "@supabase/supabase-js";

export type Ricerca = { areaId: string; testo: string; lingua: string };

/** Quello che il motore sa delle fonti quando parte un giro. */
export type Fonte = {
  dominio: string;
  peso: number;
  feed?: string | null;
  bloccata: boolean;
};

export type NotiziaRaccolta = {
  id: string;
  titolo: string;
  link: string;
  dominio: string;
  fonteNome: string;
  areaId: string;
  lingua: string;
  pubblicataAt?: string;
  punteggio: number;
  motivo: string;
  riprese: number;
};

/** Il cliente con la chiave di servizio: scrive senza passare dalle regole. */
export function clienteServizio() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const chiave = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !chiave) return null;
  return createClient(url, chiave, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

// ── LE FINESTRE DEL GIORNO: 9, 13, 16 ───────────────────────────────────
// La raccolta scatta quando il primo entra dopo l'ora; l'id della finestra
// ("2026-08-31-13") fa da lucchetto, così dieci persone insieme non la
// fanno dieci volte.
export const ORE_RACCOLTA = [9, 13, 16];

/**
 * ⚠️ ORA ITALIANA, NON QUELLA DEL SERVER (corretto il 01/09/2026). Il CRM
 * gira su Vercel, che ha l'orologio su UTC: il primo giro vero, quello
 * segnato «delle 9», e' partito alle 11 del mattino in Italia. D'estate
 * sono due ore di scarto, d'inverno una — e a cavallo del cambio d'ora
 * sarebbero cambiate da sole. Le tre finestre sono quelle dell'ufficio,
 * quindi l'ora e la data si chiedono al fuso di Roma.
 */
function adessoARoma(d: Date): { data: string; ora: number } {
  const p = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Rome",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    hour12: false,
  }).formatToParts(d);
  const pezzo = (t: string) => p.find((x) => x.type === t)?.value ?? "";
  return {
    data: `${pezzo("year")}-${pezzo("month")}-${pezzo("day")}`,
    // a mezzanotte certi ambienti scrivono "24": va riportata a 0
    ora: Number(pezzo("hour")) % 24,
  };
}

export function finestraDiAdesso(adesso = new Date()): string | null {
  const { data, ora } = adessoARoma(adesso);
  const passate = ORE_RACCOLTA.filter((o) => ora >= o);
  if (passate.length === 0) return null; // prima delle 9: vale quella di ieri
  return `${data}-${String(passate[passate.length - 1]).padStart(2, "0")}`;
}

// ── LETTURA DEI FEED ────────────────────────────────────────────────────

const PAROLE_VUOTE = new Set([
  "il","lo","la","i","gli","le","un","uno","una","di","a","da","in","con",
  "su","per","tra","fra","del","della","dei","degli","delle","dal","dalla",
  "al","alla","ai","agli","alle","nel","nella","nei","negli","nelle","sul",
  "sulla","e","ed","o","od","che","non","come","piu","anche","the","of",
  "to","and","for","with","new","is","are",
]);

/** Titolo ridotto all'osso: serve a capire se due testate raccontano la
 *  STESSA notizia (accenti, punteggiatura e parole vuote non contano). */
export function paroleChiave(titolo: string): string[] {
  return titolo
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((p) => p.length > 3 && !PAROLE_VUOTE.has(p));
}

export function impronta(titolo: string): string {
  const parole = paroleChiave(titolo);
  // le sei parole più lunghe: bastano a riconoscere la stessa storia
  return parole
    .sort((a, b) => b.length - a.length)
    .slice(0, 6)
    .sort()
    .join("-");
}

const decodifica = (s: string) =>
  s
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&nbsp;/g, " ")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/&amp;/g, "&")
    .replace(/<[^>]+>/g, "")
    .trim();

const dentro = (blocco: string, tag: string): string => {
  const m = blocco.match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)</${tag}>`, "i"));
  return m ? decodifica(m[1]) : "";
};

type Voce = {
  titolo: string;
  link: string;
  dominio: string;
  fonteNome: string;
  pubblicataAt?: string;
};

/**
 * Bing non dà il link dell'articolo: dà un suo rimbalzo con l'indirizzo
 * vero infilato nel parametro `url`. Senza sbucciarlo, ogni notizia
 * risulterebbe pubblicata da «bing.com».
 */
function linkVero(link: string): string {
  if (!link.includes("bing.com")) return link;
  const m = link.match(/[?&]url=([^&]+)/);
  if (!m) return link;
  try {
    return decodeURIComponent(m[1]);
  } catch {
    return link;
  }
}

/** Legge un feed RSS o Atom e ne tira fuori le voci. Niente librerie: il
 *  formato è prevedibile e un parser leggero evita una dipendenza in più. */
export function leggiFeed(xml: string): Voce[] {
  const voci: Voce[] = [];
  // <item> è RSS, <entry> è Atom: i feed delle testate usano l'uno o l'altro
  const blocchi = [
    ...xml.matchAll(/<item[\s>]([\s\S]*?)<\/item>/gi),
    ...xml.matchAll(/<entry[\s>]([\s\S]*?)<\/entry>/gi),
  ];
  for (const m of blocchi) {
    const blocco = m[1];
    let titolo = dentro(blocco, "title");
    if (!titolo) continue;

    // in Atom il link sta nell'attributo href, non nel corpo del tag
    let link = dentro(blocco, "link");
    if (!link) {
      const alt =
        blocco.match(/<link[^>]+rel="alternate"[^>]+href="([^"]+)"/i) ??
        blocco.match(/<link[^>]+href="([^"]+)"/i);
      link = alt ? decodifica(alt[1]) : "";
    }
    if (!link) continue;
    link = linkVero(link);

    // Google News firma il titolo con « - Testata» e mette la fonte a parte;
    // Bing la mette in <News:Source>
    const fonte = blocco.match(
      /<source[^>]*url="([^"]*)"[^>]*>([\s\S]*?)<\/source>/i,
    );
    const fonteBing = blocco.match(/<News:Source>([\s\S]*?)<\/News:Source>/i);
    const fonteNome = fonte
      ? decodifica(fonte[2])
      : fonteBing
        ? decodifica(fonteBing[1])
        : "";
    if (fonteNome && titolo.endsWith(` - ${fonteNome}`))
      titolo = titolo.slice(0, -(fonteNome.length + 3)).trim();

    // IL DOMINIO DELLA TESTATA VERA. Google News non dà il link
    // dell'articolo ma un suo rimbalzo, e mette l'indirizzo del giornale
    // nell'attributo url di <source>: quello va guardato PER PRIMO. Senza,
    // ogni notizia risulta pubblicata da «news.google.com» — e allora
    // saltano turnazione, filtro sulla qualità e soprattutto il conteggio
    // delle riprese, perché due testate diverse sembrano la stessa.
    let dominio = "";
    for (const candidato of [fonte?.[1], link]) {
      if (!candidato) continue;
      try {
        const h = new URL(candidato).hostname.replace(/^www\./, "");
        if (h && !h.endsWith("news.google.com")) {
          dominio = h;
          break;
        }
      } catch {
        /* indirizzo storto: si prova il prossimo */
      }
    }

    const data =
      dentro(blocco, "pubDate") ||
      dentro(blocco, "published") ||
      dentro(blocco, "updated");
    const quando = data ? new Date(data) : null;
    voci.push({
      titolo,
      link,
      dominio,
      fonteNome: fonteNome || dominio,
      pubblicataAt:
        quando && !Number.isNaN(quando.getTime())
          ? quando.toISOString()
          : undefined,
    });
  }
  return voci;
}

// ── GLI INDIRIZZI DEI CANALI ────────────────────────────────────────────

const mercato = (lingua: string) =>
  lingua === "en" ? "hl=en-US&gl=US&ceid=US:en" : "hl=it&gl=IT&ceid=IT:it";

/** `finestra` è l'operatore di Google News: "when:1d" = ultime 24 ore. */
const indirizzoGoogle = (testo: string, lingua: string, finestra: string) =>
  `https://news.google.com/rss/search?q=${encodeURIComponent(`${testo} ${finestra}`)}&${mercato(lingua)}`;

const indirizzoBing = (testo: string, lingua: string) =>
  `https://www.bing.com/news/search?q=${encodeURIComponent(testo)}&format=RSS&setmkt=${lingua === "en" ? "en-US" : "it-IT"}`;

async function scarica(url: string, secondi = 9): Promise<string | null> {
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), secondi * 1000);
  try {
    const r = await fetch(url, {
      signal: stop.signal,
      headers: { "user-agent": "Mozilla/5.0 (compatible; CRM Scalaweb)" },
      cache: "no-store",
    });
    return r.ok ? await r.text() : null;
  } catch {
    return null; // una fonte muta non deve fermare la raccolta
  } finally {
    clearTimeout(timer);
  }
}

/**
 * IL CANALE DELLA TESTATA, TROVATO DA SOLI. Si apre la home e si cerca il
 * collegamento al feed che i siti dichiarano nell'intestazione; se non c'è,
 * si prova la strada solita (/feed, /rss). Nessuno incolla indirizzi.
 * Torna "" quando non si trova — vuol dire «cercato, niente» (certe testate
 * bloccano i robot: misurate PMI.it e 01net il 01/09) e non si ritenta a
 * ogni giro.
 */
export async function trovaFeed(dominio: string): Promise<string> {
  const home = await scarica(`https://${dominio}/`, 7);
  if (home) {
    for (const tag of home.matchAll(
      /<link[^>]+type=["']application\/(?:rss|atom)\+xml["'][^>]*>/gi,
    )) {
      const href = tag[0].match(/href=["']([^"']+)["']/i)?.[1];
      if (!href || /comment/i.test(href)) continue;
      try {
        return new URL(href, `https://${dominio}/`).toString();
      } catch {
        /* indirizzo storto: si passa al prossimo */
      }
    }
  }
  for (const tentativo of [`https://${dominio}/feed`, `https://${dominio}/rss`]) {
    const xml = await scarica(tentativo, 7);
    if (xml && /<(item|entry)[\s>]/i.test(xml)) return tentativo;
  }
  return "";
}

// ── QUALITÀ E TURNAZIONE DELLE TESTATE ──────────────────────────────────

/**
 * IL PAVIMENTO CONTRO LA SPAZZATURA. Non è un elenco di testate buone —
 * sarebbe esattamente quello che non vogliamo. Sono due indizi meccanici:
 * un dominio di un paese lontano che scrive di PMI italiane è quasi sempre
 * un ripubblicatore automatico (misurato il 01/09: «vietnam.vn» usciva
 * cinque volte su cinque ricerche), e un sito mai visto prima parte un
 * gradino sotto finché non si conferma. Nessuno dei due è un veto.
 */
const CODE_ATTESE = new Set([
  "it","com","net","org","eu","info","io","news","tech","uk","dev","ai",
]);

function qualitaDominio(dominio: string, conosciuta: boolean): number {
  const coda = dominio.split(".").pop() ?? "";
  let q = 0;
  if (!CODE_ATTESE.has(coda)) q -= 14; // dominio di paese lontano
  if (!conosciuta) q -= 3; // mai vista: un gradino sotto, non un veto
  return q;
}

// ── IL PUNTEGGIO ────────────────────────────────────────────────────────

const oreDa = (iso?: string): number =>
  iso ? (Date.now() - new Date(iso).getTime()) / 3_600_000 : 48;

type Pesatura = {
  riprese: number;
  pubblicataAt?: string;
  pesoFonte: number;
  centratura: number;
  dominio: string;
  conosciuta: boolean;
  /** quante volte questa testata è già uscita in rassegna in questi giorni */
  usciteRecenti: number;
};

/**
 * Da 0 a 100, con il motivo scritto in italiano. I pesi sono scelti così:
 * la conferma di più testate conta quanto la freschezza, perché una
 * notizia ripresa da quattro redazioni è quasi sempre quella che vale.
 */
function punteggia(p: Pesatura): { punteggio: number; motivo: string } {
  const ore = oreDa(p.pubblicataAt);
  const pFresca = ore <= 6 ? 30 : ore <= 24 ? 22 : ore <= 48 ? 12 : ore <= 72 ? 5 : 0;
  const pRiprese = Math.min(p.riprese, 5) * 6; // fino a 30
  const pFonte = ((p.pesoFonte - 1) / 4) * 25; // 1→0, 5→25
  const pCentro = p.centratura * 15; // 0..15
  const pQualita = qualitaDominio(p.dominio, p.conosciuta);

  // TURNAZIONE: chi è già uscito molto in questi giorni scende, chi non si
  // vede da un po' sale. Serve a non affezionarsi a tre portali.
  const pGiro = p.usciteRecenti === 0 ? 8 : -Math.min(p.usciteRecenti, 6) * 2.5;

  const pezzi: string[] = [];
  if (p.riprese > 1) pezzi.push(`ripresa da ${p.riprese} testate`);
  if (ore <= 6) pezzi.push("di poche ore fa");
  else if (ore <= 24) pezzi.push("di oggi");
  else if (ore <= 48) pezzi.push("di ieri");
  if (p.pesoFonte >= 4) pezzi.push("fonte che ricorre su questo tema");
  if (p.usciteRecenti === 0) pezzi.push("testata che non usciva da giorni");
  if (p.centratura >= 0.6) pezzi.push("centrata sull'argomento");

  return {
    punteggio: Math.max(
      0,
      Math.round(pFresca + pRiprese + pFonte + pCentro + pQualita + pGiro),
    ),
    motivo: pezzi.length ? pezzi.join(" · ") : "attinente all'argomento",
  };
}

/** Quanto il titolo risponde davvero a quello che si cercava (0..1). */
function centratura(titolo: string, ricerca: string): number {
  const parole = ricerca
    .toLowerCase()
    .split(/\s+/)
    .filter((p) => p.length > 2 && !PAROLE_VUOTE.has(p));
  if (parole.length === 0) return 0;
  const t = titolo.toLowerCase();
  return parole.filter((p) => t.includes(p)).length / parole.length;
}

// ── IL VOCABOLARIO DI OGNI AREA (20/10/2026, blocco 101) ──────────────
// Le operative hanno trovato sagre e sport in tv fra gli Eventi, cucine
// fra la Grafica, «Revolut down» fra i Software, Garlasco fra la Privacy:
// Google restituisce quel che vuole e il motore teneva tutto. Ora una
// notizia sta in un'area solo se il titolo usa almeno UNA parola del suo
// mestiere («serve») e nessuna di quelle che lì portano fuori strada
// («evita»). Le liste stanno nella tabella notizie_parole_area.
// Una parola si cerca dall'INIZIO di una parola del titolo, senza accenti
// («pericolos» prende «pericolosi»); quelle fino a 4 lettere, o scritte con
// «=» davanti, devono essere intere («ai» non prende «aiuto»).

export type ParoleArea = Map<string, { serve: RegExp[]; evita: RegExp[] }>;

const senzaAccenti = (t: string) =>
  t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[’']/g, " ");

function regolaParola(parola: string): RegExp {
  let p = senzaAccenti(parola.trim());
  let intera = p.length <= 4;
  if (p.startsWith("=")) {
    p = p.slice(1);
    intera = true;
  }
  const sicura = p.replace(/[.*+?^()|[\]{}\\$]/g, "\\$&");
  return new RegExp(`(^|[^a-z0-9])${sicura}${intera ? "([^a-z0-9]|$)" : ""}`);
}

export function preparaParoleArea(
  righe: { area_id: string; parola: string; tipo: string }[],
): ParoleArea {
  const out: ParoleArea = new Map();
  for (const r of righe) {
    if (!r.parola?.trim()) continue;
    const a = out.get(r.area_id) ?? { serve: [], evita: [] };
    (r.tipo === "evita" ? a.evita : a.serve).push(regolaParola(r.parola));
    out.set(r.area_id, a);
  }
  return out;
}

/** Perché un titolo NON sta in quell'area (null = ci sta). Un'area senza
 *  vocabolario tiene tutto, come prima. */
export function fuoriArea(
  titolo: string,
  areaId: string,
  pa: ParoleArea | undefined,
): "evita" | "fuori" | null {
  const a = pa?.get(areaId);
  if (!a) return null;
  const t = senzaAccenti(titolo);
  if (a.evita.some((r) => r.test(t))) return "evita";
  if (a.serve.length > 0 && !a.serve.some((r) => r.test(t))) return "fuori";
  return null;
}

// ── LA RACCOLTA ─────────────────────────────────────────────────────────

const ORE_MASSIME = 96; // più vecchia di quattro giorni: fuori
const A_BLOCCHI = 8; // quante chiamate insieme: gentili e comunque veloci

async function aBlocchi<T>(
  cose: T[],
  quanto: number,
  fai: (c: T) => Promise<void>,
): Promise<void> {
  for (let i = 0; i < cose.length; i += quanto)
    await Promise.all(cose.slice(i, i + quanto).map(fai));
}

/** Una fetta che si sposta a ogni giro: in qualche giorno si copre tutto
 *  senza moltiplicare le chiamate di ogni singola raccolta. */
function ruota<T>(tutti: T[], giro: number, quanti: number): T[] {
  if (tutti.length <= quanti) return tutti;
  const da = (giro * quanti) % tutti.length;
  return [...tutti, ...tutti].slice(da, da + quanti);
}

export type Contesto = {
  ricerche: Ricerca[];
  fonti: Fonte[];
  /** parole che buttano fuori una notizia (tabella notizie_esclusioni) */
  escluse: string[];
  /** il vocabolario di ogni area (notizie_parole_area) */
  paroleArea?: ParoleArea;
  /** dominio → quante volte è uscito in rassegna negli ultimi giorni */
  usciteRecenti: Map<string, number>;
  /** per far ruotare i canali a turno fra un giro e l'altro */
  giro: number;
};

/**
 * Gira tutti i canali, raggruppa le stesse storie, dà il punteggio e torna
 * le notizie pronte da salvare. Le fonti bloccate restano fuori.
 */
/** Quello che il giro ha visto: serve a capire, non a indovinare. */
export type Dettaglio = {
  ricerche: number;
  risposte: number;
  vuote: number;
  perLingua: Record<string, number>;
  candidate: number;
  scartate: {
    vecchie: number;
    parolaVietata: number;
    esteroSenzaConferma: number;
    ingleseFuoriTema: number;
    /** il titolo non usa le parole dell'area, o ne usa una da evitare */
    fuoriArea: number;
  };
  storieUnite: number;
};

export async function raccogli(
  c: Contesto,
): Promise<{ notizie: NotiziaRaccolta[]; dettaglio: Dettaglio }> {
  const pesi = new Map(c.fonti.map((f) => [f.dominio, f.peso]));
  const bloccate = new Set(
    c.fonti.filter((f) => f.bloccata).map((f) => f.dominio),
  );
  const conosciute = new Set(c.fonti.map((f) => f.dominio));

  type Gruppo = {
    voci: Voce[];
    areaId: string;
    lingua: string;
    centratura: number;
    parole: Set<string>;
  };
  const gruppi = new Map<string, Gruppo>();

  const conto = {
    ricerche: c.ricerche.length,
    risposte: 0,
    vuote: 0,
    perLingua: {} as Record<string, number>,
    candidate: 0,
    scartate: {
      vecchie: 0,
      parolaVietata: 0,
      esteroSenzaConferma: 0,
      ingleseFuoriTema: 0,
      fuoriArea: 0,
    },
    storieUnite: 0,
  };

  // LE PAROLE CHE BUTTANO FUORI. Nel primo giro vero è entrato «Basket, la
  // nuova brand identity di Derthona»: la ricerca era «brand identity» e il
  // titolo la centrava in pieno. Nessun punteggio può capire da solo che
  // parliamo di aziende e non di pallacanestro.
  // Si confrontano PAROLE INTERE, non pezzi di testo: «nba» dentro
  // un'altra parola non deve buttare fuori niente, e così si possono
  // mettere in elenco anche le sigle.
  const vietate = c.escluse
    .map((p) => p.trim().toLowerCase())
    .filter(Boolean)
    .map((p) => {
      const sicura = p.replace(/[.*+?^()|[\]{}\\$]/g, "\\$&");
      return new RegExp(`(^|[^a-z0-9])${sicura}([^a-z0-9]|$)`, "i");
    });
  const vietata = (titolo: string) => {
    const t = titolo.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
    return vietate.some((r) => r.test(t));
  };

  const raccogliVoci = (voci: Voce[], r: Ricerca) => {
    for (const v of voci.slice(0, 30)) {
      if (!v.dominio || bloccate.has(v.dominio)) continue;
      if (oreDa(v.pubblicataAt) > ORE_MASSIME) {
        conto.scartate.vecchie += 1;
        continue;
      }
      if (vietata(v.titolo)) {
        conto.scartate.parolaVietata += 1;
        continue;
      }
      const chiave = impronta(v.titolo);
      if (!chiave) continue;
      conto.perLingua[r.lingua] = (conto.perLingua[r.lingua] ?? 0) + 1;
      const g = gruppi.get(chiave);
      const cen = centratura(v.titolo, r.testo);
      if (g) {
        if (!g.voci.some((x) => x.dominio === v.dominio)) g.voci.push(v);
        if (cen > g.centratura) {
          g.centratura = cen;
          g.areaId = r.areaId; // vince l'area che la centra di più
          g.lingua = r.lingua;
        }
      } else {
        gruppi.set(chiave, {
          voci: [v],
          areaId: r.areaId,
          lingua: r.lingua,
          centratura: cen,
          parole: new Set(paroleChiave(v.titolo)),
        });
      }
    }
  };

  // ① IL FRESCO: ultime 24 ore, su ogni ricerca ─────────────────────────
  const quante = new Map<string, number>();
  await aBlocchi(c.ricerche, A_BLOCCHI, async (r) => {
    const xml = await scarica(indirizzoGoogle(r.testo, r.lingua, "when:1d"));
    if (!xml) return;
    conto.risposte += 1;
    const voci = leggiFeed(xml);
    if (voci.length === 0) conto.vuote += 1;
    quante.set(r.testo, voci.length);
    raccogliVoci(voci, r);
  });

  // ② LA RETE PIÙ LARGA, solo dove è venuto poco: un argomento lento non
  //    deve restare a mani vuote perché oggi non è uscito niente.
  const magre = c.ricerche.filter((r) => (quante.get(r.testo) ?? 0) < 5);
  await aBlocchi(magre, A_BLOCCHI, async (r) => {
    const xml = await scarica(indirizzoGoogle(r.testo, r.lingua, "when:7d"));
    if (xml) raccogliVoci(leggiFeed(xml), r);
  });

  // ③ BING, a turno su una fetta di ricerche: porta poco fresco, ma quando
  //    conferma una storia già vista fa scattare «ripresa da più testate».
  await aBlocchi(ruota(c.ricerche, c.giro, 10), A_BLOCCHI, async (r) => {
    const xml = await scarica(indirizzoBing(r.testo, r.lingua));
    if (xml) raccogliVoci(leggiFeed(xml), r);
  });

  // ④ I FEED DELLE TESTATE che si sono guadagnate il peso: si leggono per
  //    intero e ogni voce si aggancia all'area che il titolo centra di più.
  //    Se non centra niente si scarta: qui non entra la cronaca generica.
  // LE PAROLE CHE VALGONO DA SOLE. Una rivista di settore E' del settore:
  // pretendere che il titolo ripeta le parole della ricerca («e-commerce
  // Italia») butta via il suo lavoro migliore — misurato il 01/09, delle
  // 21 riviste erano passate 4 notizie su 92. Quindi da un feed di
  // testata basta UNA parola che significhi qualcosa da sola:
  // «packaging», «ransomware», «congressi», «accessibilita». Le parole
  // corte e generiche («siti», «nuovo», «aziende») non bastano, altrimenti
  // entrerebbe tutto.
  const parolaArea = new Map<string, Ricerca>();
  for (const r of c.ricerche)
    for (const p of r.testo.toLowerCase().split(/\s+/))
      if (p.length >= 7 && !PAROLE_VUOTE.has(p) && !parolaArea.has(p))
        parolaArea.set(p, r);

  const conFeed = c.fonti.filter((f) => !f.bloccata && f.peso >= 4 && f.feed);
  await aBlocchi(ruota(conFeed, c.giro, 20), A_BLOCCHI, async (f) => {
    const xml = await scarica(f.feed as string, 8);
    if (!xml) return;
    for (const v of leggiFeed(xml).slice(0, 20)) {
      if (oreDa(v.pubblicataAt) > ORE_MASSIME) continue;
      let meglio: Ricerca | null = null;
      let punto = 0;
      for (const r of c.ricerche) {
        const cen = centratura(v.titolo, r.testo);
        if (cen > punto) {
          punto = cen;
          meglio = r;
        }
      }
      if (!meglio || punto < 0.5) {
        // la seconda strada: una parola che vale da sola
        const t = v.titolo.toLowerCase();
        for (const [parola, r] of parolaArea)
          if (t.includes(parola)) {
            meglio = r;
            punto = 0.5;
            break;
          }
      }
      if (meglio && punto >= 0.5)
        raccogliVoci([{ ...v, dominio: v.dominio || f.dominio }], meglio);
    }
  });

  // ── LE STORIE DOPPIE, UNITE ─────────────────────────────────────────
  // L'impronta prende le sei parole più lunghe del titolo: basta a
  // riconoscere la stessa notizia quando i titoli si somigliano, non
  // quando una testata aggiunge la citazione. Nel primo giro vero sono
  // usciti due «Basket, la nuova brand identity di Derthona», uno col
  // virgolettato e uno senza. Qui si passa una seconda volta e si
  // uniscono i gruppi che parlano evidentemente della stessa cosa —
  // guadagnandoci anche il conteggio delle riprese.
  const chiavi = [...gruppi.keys()];
  for (let i = 0; i < chiavi.length; i++) {
    const a = gruppi.get(chiavi[i]);
    if (!a) continue;
    for (let j = i + 1; j < chiavi.length; j++) {
      const b = gruppi.get(chiavi[j]);
      if (!b) continue;
      if (somiglianza(a.parole, b.parole) < 0.6) continue;
      for (const v of b.voci)
        if (!a.voci.some((x) => x.dominio === v.dominio)) a.voci.push(v);
      if (b.centratura > a.centratura) {
        a.centratura = b.centratura;
        a.areaId = b.areaId;
        a.lingua = b.lingua;
      }
      gruppi.delete(chiavi[j]);
      conto.storieUnite += 1;
    }
  }

  // ── il punteggio ────────────────────────────────────────────────────
  const notizie: NotiziaRaccolta[] = [];
  for (const [chiave, g] of gruppi) {
    // si mostra la voce della testata che pesa di più
    const migliore = [...g.voci].sort(
      (a, b) => (pesi.get(b.dominio) ?? 3) - (pesi.get(a.dominio) ?? 3),
    )[0];
    conto.candidate += 1;

    // IL GIRO IN INGLESE SERVE AD ANTICIPARE I TREND, non a raccogliere il
    // rumore americano: cercando «social media trends» è arrivata in cima
    // una notizia scolastica del Texas, ripresa da quattro siti perché
    // distribuita in sindacazione. Quindi in inglese si tiene solo quello
    // che risponde davvero all'argomento.
    if (g.lingua === "en" && g.centratura < 0.5) {
      conto.scartate.ingleseFuoriTema += 1;
      continue;
    }

    // IL MESTIERE DELL'AREA (20/10/2026): fuori le sagre dagli Eventi,
    // le cucine dalla Grafica, i «down» dai Software
    if (fuoriArea(migliore.titolo, g.areaId, c.paroleArea)) {
      conto.scartate.fuoriArea += 1;
      continue;
    }

    // IL DOMINIO DI UN PAESE LONTANO ENTRA SOLO SE QUALCUNO CONFERMA. Nel
    // primo giro «vietnam.vn» è passato due volte pur avendo la penalità:
    // era fresco e centrato, e tanto bastava. Sono ripubblicatori
    // automatici; se la notizia è vera l'ha scritta anche qualcun altro.
    if (
      !CODE_ATTESE.has(migliore.dominio.split(".").pop() ?? "") &&
      g.voci.length < 2
    ) {
      conto.scartate.esteroSenzaConferma += 1;
      continue;
    }

    const { punteggio, motivo } = punteggia({
      riprese: g.voci.length,
      pubblicataAt: migliore.pubblicataAt,
      pesoFonte: pesi.get(migliore.dominio) ?? 3,
      centratura: g.centratura,
      dominio: migliore.dominio,
      conosciuta: conosciute.has(migliore.dominio),
      usciteRecenti: c.usciteRecenti.get(migliore.dominio) ?? 0,
    });
    notizie.push({
      id: chiave,
      titolo: migliore.titolo,
      link: migliore.link,
      dominio: migliore.dominio,
      fonteNome: migliore.fonteNome,
      areaId: g.areaId,
      lingua: g.lingua,
      pubblicataAt: migliore.pubblicataAt,
      punteggio,
      motivo,
      riprese: g.voci.length,
    });
  }
  return {
    notizie: notizie.sort((a, b) => b.punteggio - a.punteggio),
    dettaglio: conto,
  };
}

/** Quanto due titoli parlano della stessa cosa (0..1, parole in comune). */
function somiglianza(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 || b.size === 0) return 0;
  let insieme = 0;
  for (const p of a) if (b.has(p)) insieme += 1;
  return insieme / Math.min(a.size, b.size);
}

/**
 * LA REPUTAZIONE SI COSTRUISCE DA SOLA: chi compare spesso, e soprattutto
 * chi racconta storie che altre testate riprendono, sale di peso. Si parte
 * da 3 e si arriva al massimo a 5; nessuno digita niente.
 */
export function pesoAggiornato(apparizioni: number): number {
  if (apparizioni >= 60) return 5;
  if (apparizioni >= 30) return 4.5;
  if (apparizioni >= 12) return 4;
  if (apparizioni >= 4) return 3.5;
  return 3;
}
