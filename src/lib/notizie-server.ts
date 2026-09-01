// 📰 LA RASSEGNA DEL GIORNO — il motore, lato server (31/08/2026).
//
// COME TROVA LE NOTIZIE. Non c'è un elenco di testate da mantenere: si
// cerca per ARGOMENTO (le parole chiave delle Aree Operative) su Google
// News, che risponde con quello che OGGI sta uscendo su quel tema, da
// qualunque testata lo stia trattando. Le fonti quindi non si inseriscono:
// si scoprono. Una testata nuova entra domani da sola, senza che nessuno
// digiti un indirizzo.
//
// COME LE PESA. Quattro cose leggibili, che finiscono scritte accanto a
// ogni notizia (niente scatola nera):
//   · quante testate la RIPRENDONO — se ne parlano in quattro è un fatto,
//     se ne parla una sola è una voce;
//   · quanto è FRESCA — quella di stamattina batte quella di tre giorni fa;
//   · il PESO della fonte — sale da sé per chi ricorre e viene ripreso;
//   · quanto è CENTRATA sulle parole cercate.
//
// ⚠️ Il CRM non può stabilire se una notizia è VERA: può dire se è
// confermata da più testate indipendenti e se chi la pubblica è una firma
// che ricorre. È un indizio di serietà, non una garanzia — per questo il
// motivo si mostra sempre, e la valutazione resta a chi legge.
import { createClient } from "@supabase/supabase-js";

export type Ricerca = { areaId: string; testo: string };

export type NotiziaRaccolta = {
  id: string;
  titolo: string;
  link: string;
  dominio: string;
  fonteNome: string;
  areaId: string;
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

export function finestraDiAdesso(adesso = new Date()): string | null {
  const ora = adesso.getHours();
  const passate = ORE_RACCOLTA.filter((o) => ora >= o);
  if (passate.length === 0) return null; // prima delle 9: vale quella di ieri
  const g = `${adesso.getFullYear()}-${String(adesso.getMonth() + 1).padStart(2, "0")}-${String(adesso.getDate()).padStart(2, "0")}`;
  return `${g}-${String(passate[passate.length - 1]).padStart(2, "0")}`;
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
export function impronta(titolo: string): string {
  const pulito = titolo
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ");
  const parole = pulito
    .split(/\s+/)
    .filter((p) => p.length > 3 && !PAROLE_VUOTE.has(p))
    .sort();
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

/** Legge un feed RSS e ne tira fuori le voci. Niente librerie: il formato
 *  è prevedibile e un parser leggero evita una dipendenza in più. */
export function leggiFeed(xml: string): Voce[] {
  const voci: Voce[] = [];
  for (const m of xml.matchAll(/<item[\s>]([\s\S]*?)<\/item>/gi)) {
    const blocco = m[1];
    let titolo = dentro(blocco, "title");
    if (!titolo) continue;
    const link = dentro(blocco, "link");
    if (!link) continue;

    // Google News firma il titolo con « - Testata» e mette la fonte a parte
    const fonte = blocco.match(/<source[^>]*url="([^"]*)"[^>]*>([\s\S]*?)<\/source>/i);
    const fonteNome = fonte ? decodifica(fonte[2]) : "";
    if (fonteNome && titolo.endsWith(` - ${fonteNome}`))
      titolo = titolo.slice(0, -(fonteNome.length + 3)).trim();

    let dominio = "";
    try {
      dominio = new URL(fonte ? fonte[1] : link).hostname.replace(/^www\./, "");
    } catch {
      dominio = "";
    }

    const data = dentro(blocco, "pubDate") || dentro(blocco, "published");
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

const indirizzoRicerca = (testo: string) =>
  `https://news.google.com/rss/search?q=${encodeURIComponent(testo)}&hl=it&gl=IT&ceid=IT:it`;

async function scarica(url: string): Promise<string | null> {
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), 9000);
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

// ── IL PUNTEGGIO ────────────────────────────────────────────────────────

const oreDa = (iso?: string): number =>
  iso ? (Date.now() - new Date(iso).getTime()) / 3_600_000 : 48;

/**
 * Da 0 a 100, con il motivo scritto in italiano. I pesi sono scelti così:
 * la conferma di più testate conta quanto la freschezza, perché una
 * notizia ripresa da quattro redazioni è quasi sempre quella che vale.
 */
function punteggia(
  riprese: number,
  pubblicataAt: string | undefined,
  pesoFonte: number,
  centratura: number,
): { punteggio: number; motivo: string } {
  const ore = oreDa(pubblicataAt);
  const pFresca = ore <= 6 ? 30 : ore <= 24 ? 22 : ore <= 48 ? 12 : ore <= 72 ? 5 : 0;
  const pRiprese = Math.min(riprese, 5) * 6; // fino a 30
  const pFonte = ((pesoFonte - 1) / 4) * 25; // 1→0, 5→25
  const pCentro = centratura * 15; // 0..15

  const pezzi: string[] = [];
  if (riprese > 1) pezzi.push(`ripresa da ${riprese} testate`);
  if (ore <= 6) pezzi.push("di poche ore fa");
  else if (ore <= 24) pezzi.push("di oggi");
  else if (ore <= 48) pezzi.push("di ieri");
  if (pesoFonte >= 4) pezzi.push("fonte che ricorre su questo tema");
  if (centratura >= 0.6) pezzi.push("centrata sull'argomento");

  return {
    punteggio: Math.round(pFresca + pRiprese + pFonte + pCentro),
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

// ── LA RACCOLTA ─────────────────────────────────────────────────────────

/**
 * Gira tutte le ricerche, raggruppa le stesse storie, dà il punteggio e
 * torna le notizie pronte da salvare. Le fonti bloccate restano fuori.
 */
export async function raccogli(
  ricerche: Ricerca[],
  pesi: Map<string, number>,
  bloccate: Set<string>,
): Promise<NotiziaRaccolta[]> {
  // un gruppo per storia: la stessa notizia raccontata da più testate
  type Gruppo = {
    voci: Voce[];
    areaId: string;
    centratura: number;
  };
  const gruppi = new Map<string, Gruppo>();

  // a blocchi di sei: gentili con le fonti e comunque veloci
  for (let i = 0; i < ricerche.length; i += 6) {
    const lotto = ricerche.slice(i, i + 6);
    const risposte = await Promise.all(
      lotto.map(async (r) => ({ r, xml: await scarica(indirizzoRicerca(r.testo)) })),
    );
    for (const { r, xml } of risposte) {
      if (!xml) continue;
      for (const v of leggiFeed(xml).slice(0, 25)) {
        if (!v.dominio || bloccate.has(v.dominio)) continue;
        if (oreDa(v.pubblicataAt) > 96) continue; // più vecchia di 4 giorni: fuori
        const chiave = impronta(v.titolo);
        if (!chiave) continue;
        const g = gruppi.get(chiave);
        const c = centratura(v.titolo, r.testo);
        if (g) {
          if (!g.voci.some((x) => x.dominio === v.dominio)) g.voci.push(v);
          if (c > g.centratura) {
            g.centratura = c;
            g.areaId = r.areaId; // vince l'area che la centra di più
          }
        } else {
          gruppi.set(chiave, { voci: [v], areaId: r.areaId, centratura: c });
        }
      }
    }
  }

  const notizie: NotiziaRaccolta[] = [];
  for (const [chiave, g] of gruppi) {
    // si mostra la voce della testata che pesa di più
    const migliore = [...g.voci].sort(
      (a, b) => (pesi.get(b.dominio) ?? 3) - (pesi.get(a.dominio) ?? 3),
    )[0];
    const { punteggio, motivo } = punteggia(
      g.voci.length,
      migliore.pubblicataAt,
      pesi.get(migliore.dominio) ?? 3,
      g.centratura,
    );
    notizie.push({
      id: chiave,
      titolo: migliore.titolo,
      link: migliore.link,
      dominio: migliore.dominio,
      fonteNome: migliore.fonteNome,
      areaId: g.areaId,
      pubblicataAt: migliore.pubblicataAt,
      punteggio,
      motivo,
      riprese: g.voci.length,
    });
  }
  return notizie.sort((a, b) => b.punteggio - a.punteggio);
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
