// 📈 I NUMERI DI GOOGLE PER I REPORT (26/09/2026).
//
// Terza tappa dei report automatici di Google, come «Risultati Meta»: dato
// il cliente (le risorse agganciate nella scheda azienda) e il mese, si
// leggono i numeri dal vivo con l'account Google centrale.
//
// - SEARCH CONSOLE: click, impressioni, CTR e posizione media del periodo,
//   col confronto sul periodo prima di pari lunghezza; le 10 ricerche e le
//   10 pagine che hanno portato più click.
// - GOOGLE ADS: una riga per campagna (impressioni, click, spesa,
//   conversioni) con CTR e costo per click calcolati; la valuta è quella
//   dell'account.
//
// I numeri escono GREZZI: la formattazione la fa la pagina, come per Meta.
// SOLO LATO SERVER.
import { accessoGoogle } from "./oauth";
import { VERSIONI_ADS } from "./servizi";

// ── SEARCH CONSOLE ──────────────────────────────────────────────────────
export type TotaliSC = { click: number; impressioni: number; ctr: number; posizione: number };
export type RigaSC = { chiave: string; click: number; impressioni: number; ctr: number; posizione: number };
export type RisultatiSC = {
  totali: TotaliSC;
  precedente: TotaliSC | null;
  ricerche: RigaSC[];
  pagine: RigaSC[];
};

type RigaGrezzaSC = {
  keys?: string[];
  clicks?: number;
  impressions?: number;
  ctr?: number;
  position?: number;
};

async function interrogaSC(
  accesso: string,
  sito: string,
  dal: string,
  al: string,
  dimensione?: "query" | "page",
): Promise<RigaGrezzaSC[]> {
  const r = await fetch(
    `https://www.googleapis.com/webmasters/v3/sites/${encodeURIComponent(sito)}/searchAnalytics/query`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accesso}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        startDate: dal,
        endDate: al,
        dimensions: dimensione ? [dimensione] : [],
        rowLimit: dimensione ? 10 : 1,
        dataState: "final",
      }),
      cache: "no-store",
      signal: AbortSignal.timeout(25_000),
    },
  );
  const j = (await r.json().catch(() => ({}))) as {
    rows?: RigaGrezzaSC[];
    error?: { message?: string };
  };
  if (!r.ok) throw new Error(`Search Console: ${j.error?.message ?? `HTTP ${r.status}`}`);
  return j.rows ?? [];
}

const totaliDi = (righe: RigaGrezzaSC[]): TotaliSC => {
  const r = righe[0];
  return {
    click: r?.clicks ?? 0,
    impressioni: r?.impressions ?? 0,
    ctr: (r?.ctr ?? 0) * 100,
    posizione: r?.position ?? 0,
  };
};

const rigaDi = (r: RigaGrezzaSC): RigaSC => ({
  chiave: r.keys?.[0] ?? "",
  click: r.clicks ?? 0,
  impressioni: r.impressions ?? 0,
  ctr: (r.ctr ?? 0) * 100,
  posizione: r.position ?? 0,
});

/** Il periodo prima, di pari lunghezza, che finisce il giorno prima di `dal`. */
function periodoPrima(dal: string, al: string): { dal: string; al: string } {
  const giorno = 86_400_000;
  const d1 = Date.parse(dal + "T00:00:00Z");
  const d2 = Date.parse(al + "T00:00:00Z");
  const fine = d1 - giorno;
  const inizio = fine - (d2 - d1);
  const iso = (t: number) => new Date(t).toISOString().slice(0, 10);
  return { dal: iso(inizio), al: iso(fine) };
}

export async function risultatiSearchConsole(
  sito: string,
  dal: string,
  al: string,
): Promise<RisultatiSC> {
  const accesso = await accessoGoogle();
  const prima = periodoPrima(dal, al);
  const [tot, totPrima, ricerche, pagine] = await Promise.all([
    interrogaSC(accesso, sito, dal, al),
    interrogaSC(accesso, sito, prima.dal, prima.al).catch(() => null),
    interrogaSC(accesso, sito, dal, al, "query"),
    interrogaSC(accesso, sito, dal, al, "page"),
  ]);
  return {
    totali: totaliDi(tot),
    precedente: totPrima ? totaliDi(totPrima) : null,
    ricerche: ricerche.map(rigaDi),
    pagine: pagine.map(rigaDi),
  };
}

// ── GOOGLE ADS ──────────────────────────────────────────────────────────
export type RigaAds = {
  campagna: string;
  stato: string;
  impressioni: number;
  click: number;
  spesa: number;
  conversioni: number;
  ctr: number;
  cpc: number;
};
export type RisultatiAds = { valuta: string; campagne: RigaAds[] };

/**
 * 🩺 IL MOTIVO VERO DI UN RIFIUTO DI GOOGLE ADS (26/09/2026). Il messaggio
 * di superficie è quasi sempre «The caller does not have permission», che
 * copre casi diversissimi; il codice preciso sta nei dettagli
 * (GoogleAdsFailure → errors[].errorCode). Qui si legge e si traduce.
 */
function spiegaErroreAds(
  errore: { message?: string; details?: unknown } | undefined,
  stato: number,
): string {
  const codici: string[] = [];
  for (const d of (errore?.details as { errors?: { errorCode?: Record<string, string> }[] }[]) ?? [])
    for (const e of d.errors ?? [])
      for (const v of Object.values(e.errorCode ?? {})) codici.push(v);
  const c = codici.join(", ");
  const spiegazioni: [RegExp, string][] = [
    [/DEVELOPER_TOKEN_NOT_APPROVED|DEVELOPER_TOKEN_PROHIBITED/, "il progetto non ha ancora l'approvazione di Google per l'API di Google Ads (accesso «Explorer»/«Basic» in attesa)"],
    [/DEVELOPER_TOKEN|DEVELOPER_TOKEN_PARAMETER_MISSING/, "Google Ads chiede il developer token (Google Ads › Strumenti › Centro API), da mettere su Vercel come GOOGLE_ADS_DEVELOPER_TOKEN"],
    [/USER_PERMISSION_DENIED/, "l'account centrale non può leggere questo account da solo: di solito l'accesso passa da un account gestore, da indicare in GOOGLE_ADS_LOGIN_CUSTOMER_ID"],
    [/CUSTOMER_NOT_ENABLED/, "l'account Google Ads è chiuso o sospeso"],
    [/NOT_ADS_USER|OAUTH_TOKEN/, "l'account Google collegato non risulta utente di Google Ads"],
  ];
  const trovata = spiegazioni.find(([re]) => re.test(c));
  if (trovata) return `Google Ads: ${trovata[1]}. (codice: ${c})`;
  return `Google Ads: ${errore?.message ?? `HTTP ${stato}`}${c ? ` (codice: ${c})` : ""}`;
}

async function interrogaAds(
  accesso: string,
  cliente: string,
  query: string,
): Promise<Record<string, unknown>[]> {
  const intestazioni: Record<string, string> = {
    Authorization: `Bearer ${accesso}`,
    "Content-Type": "application/json",
    "login-customer-id": process.env.GOOGLE_ADS_LOGIN_CUSTOMER_ID?.trim() || cliente,
  };
  const token = process.env.GOOGLE_ADS_DEVELOPER_TOKEN?.trim();
  if (token) intestazioni["developer-token"] = token;

  let ultimoErrore = "";
  for (const v of VERSIONI_ADS) {
    const r = await fetch(
      `https://googleads.googleapis.com/${v}/customers/${cliente}/googleAds:search`,
      {
        method: "POST",
        headers: intestazioni,
        body: JSON.stringify({ query }),
        cache: "no-store",
        signal: AbortSignal.timeout(25_000),
      },
    );
    if (r.status === 404) continue; // versione spenta: si prova la precedente
    const j = (await r.json().catch(() => ({}))) as {
      results?: Record<string, unknown>[];
      error?: { message?: string; details?: unknown };
    };
    if (r.ok) return j.results ?? [];
    ultimoErrore = spiegaErroreAds(j.error, r.status);
    break;
  }
  throw new Error(ultimoErrore || "Google Ads non risponde.");
}

export async function risultatiAds(
  cliente: string,
  dal: string,
  al: string,
): Promise<RisultatiAds> {
  const accesso = await accessoGoogle();
  const id = cliente.replace(/\D/g, "");
  const [valute, righe] = await Promise.all([
    interrogaAds(accesso, id, "SELECT customer.currency_code FROM customer LIMIT 1"),
    interrogaAds(
      accesso,
      id,
      `SELECT campaign.name, campaign.status, metrics.impressions, metrics.clicks, metrics.cost_micros, metrics.conversions FROM campaign WHERE segments.date BETWEEN '${dal}' AND '${al}' AND metrics.impressions > 0 ORDER BY metrics.cost_micros DESC`,
    ),
  ]);
  const valuta =
    ((valute[0]?.customer as { currencyCode?: string } | undefined)?.currencyCode) ?? "EUR";
  const campagne = righe.map((x) => {
    const c = x.campaign as { name?: string; status?: string } | undefined;
    const m = x.metrics as
      | { impressions?: string; clicks?: string; costMicros?: string; conversions?: number }
      | undefined;
    const impressioni = Number(m?.impressions ?? 0);
    const click = Number(m?.clicks ?? 0);
    const spesa = Number(m?.costMicros ?? 0) / 1_000_000;
    return {
      campagna: c?.name ?? "—",
      stato: c?.status ?? "",
      impressioni,
      click,
      spesa,
      conversioni: Number(m?.conversions ?? 0),
      ctr: impressioni > 0 ? (click / impressioni) * 100 : 0,
      cpc: click > 0 ? spesa / click : 0,
    };
  });
  return { valuta, campagne };
}
