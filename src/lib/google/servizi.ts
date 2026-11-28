// 🔎 COSA VEDE L'ACCOUNT GOOGLE CENTRALE (26/09/2026).
//
// Prima tappa dei report automatici di Google, come si è fatto per Meta:
// prima di agganciare i clienti e leggere i numeri, si verifica servizio per
// servizio che il collegamento funzioni e COSA vede l'account centrale —
// le proprietà Analytics, i siti di Search Console, gli account Google Ads,
// le schede Business Profile.
//
// Ogni prova torna «ok» con l'elenco, oppure il motivo per cui non va,
// detto in chiaro: API da attivare nel progetto Google Cloud (col link),
// permesso mancante, approvazione di Google in attesa…
//
// SOLO LATO SERVER: usa l'accesso ricavato dal permesso cifrato.
import { accessoGoogle } from "./oauth";

export type Risorsa = { id: string; nome: string; dettaglio?: string };

export type EsitoServizio = {
  ok: boolean;
  risorse: Risorsa[];
  /** il motivo, in italiano, quando non va */
  errore?: string;
  /** il link per attivare l'API nel progetto, se è quello il problema */
  attivaApi?: string;
  /** note utili anche quando va (es. elenco tagliato) */
  nota?: string;
};

type ErroreGoogle = {
  error?: {
    code?: number;
    message?: string;
    status?: string;
    details?: {
      reason?: string;
      metadata?: Record<string, string>;
    }[];
  };
};

/** Traduce la risposta d'errore di Google in qualcosa di leggibile. */
function spiega(stato: number, corpo: unknown): Pick<EsitoServizio, "errore" | "attivaApi"> {
  const e = (corpo as ErroreGoogle)?.error;
  const dettagli = e?.details ?? [];
  const disattivata = dettagli.find((d) => d.reason === "SERVICE_DISABLED");
  if (disattivata)
    return {
      errore:
        "L'API di questo servizio non è ancora attiva nel progetto Google Cloud «Scalaweb Reporting CRM».",
      attivaApi: disattivata.metadata?.activationUrl,
    };
  if (dettagli.some((d) => d.reason === "ACCESS_TOKEN_SCOPE_INSUFFICIENT"))
    return {
      errore:
        "Il permesso concesso non comprende questo servizio: va rifatto il collegamento spuntando tutte le caselle.",
    };
  if (stato === 429 || e?.status === "RESOURCE_EXHAUSTED")
    return {
      errore:
        "Google non concede ancora l'uso di questo servizio al progetto (quota a zero): di solito vuol dire che l'accesso va richiesto e approvato da Google.",
    };
  return { errore: `Google risponde ${stato}${e?.message ? `: ${e.message}` : ""}` };
}

async function chiedi(
  url: string,
  accesso: string,
  intestazioni: Record<string, string> = {},
  metodo: "GET" | "POST" = "GET",
): Promise<{ ok: boolean; stato: number; corpo: unknown }> {
  const r = await fetch(url, {
    method: metodo,
    headers: { Authorization: `Bearer ${accesso}`, ...intestazioni },
    cache: "no-store",
    signal: AbortSignal.timeout(20_000),
  });
  const testo = await r.text();
  let corpo: unknown = testo;
  try {
    corpo = JSON.parse(testo);
  } catch {
    // non è JSON: resta il testo
  }
  return { ok: r.ok, stato: r.status, corpo };
}

// ── GOOGLE ANALYTICS 4: le proprietà (i siti misurati) ───────────────────
async function provaAnalytics(accesso: string): Promise<EsitoServizio> {
  const r = await chiedi(
    "https://analyticsadmin.googleapis.com/v1beta/accountSummaries?pageSize=200",
    accesso,
  );
  if (!r.ok) return { ok: false, risorse: [], ...spiega(r.stato, r.corpo) };
  const conti =
    (r.corpo as {
      accountSummaries?: {
        displayName?: string;
        propertySummaries?: { property: string; displayName?: string }[];
      }[];
    }).accountSummaries ?? [];
  const risorse = conti.flatMap((c) =>
    (c.propertySummaries ?? []).map((p) => ({
      id: p.property, // «properties/123456789»
      nome: p.displayName ?? p.property,
      dettaglio: c.displayName,
    })),
  );
  return { ok: true, risorse };
}

// ── SEARCH CONSOLE: i siti ────────────────────────────────────────────────
async function provaSearchConsole(accesso: string): Promise<EsitoServizio> {
  const r = await chiedi("https://www.googleapis.com/webmasters/v3/sites", accesso);
  if (!r.ok) return { ok: false, risorse: [], ...spiega(r.stato, r.corpo) };
  const siti =
    (r.corpo as { siteEntry?: { siteUrl: string; permissionLevel?: string }[] })
      .siteEntry ?? [];
  return {
    ok: true,
    risorse: siti.map((s) => ({
      id: s.siteUrl,
      nome: s.siteUrl.replace(/^sc-domain:/, "dominio "),
      dettaglio: s.permissionLevel,
    })),
  };
}

// ── GOOGLE ADS: gli account pubblicitari raggiungibili ───────────────────
// La versione dell'API cambia più volte l'anno e le vecchie si spengono:
// si prova dalla più recente, e se una non esiste si scende.
export const VERSIONI_ADS = ["v23", "v22", "v21", "v20"];

/**
 * 🩺 IL MOTIVO VERO DI UN RIFIUTO DI GOOGLE ADS (26/09/2026). Il messaggio
 * di superficie è quasi sempre «The caller does not have permission», che
 * copre casi diversissimi; il codice preciso sta nei dettagli
 * (GoogleAdsFailure → errors[].errorCode). Qui si legge e si traduce.
 */
export function spiegaErroreAds(
  errore: { message?: string; details?: unknown } | undefined,
  stato: number,
): string {
  const c = codiciErroreAds(errore).join(", ");
  const spiegazioni: [RegExp, string][] = [
    [/DEVELOPER_TOKEN_NOT_APPROVED|DEVELOPER_TOKEN_PROHIBITED/, "il developer token non ha ancora l'approvazione di Google per gli account veri (accesso «Explorer»/«Basic» in attesa)"],
    [/DEVELOPER_TOKEN|DEVELOPER_TOKEN_PARAMETER_MISSING/, "Google Ads chiede il developer token (Google Ads › Strumenti › Centro API), da mettere su Vercel come GOOGLE_ADS_DEVELOPER_TOKEN"],
    [/USER_PERMISSION_DENIED/, "l'account non è collegato sotto il gestore Scalaweb AMM (701-263-5388) e l'account Google centrale non lo può leggere da solo: va collegato al gestore (richiesta dal gestore, accettata dall'account del cliente)"],
    [/CUSTOMER_NOT_ENABLED/, "l'account Google Ads è chiuso o sospeso"],
    [/NOT_ADS_USER|OAUTH_TOKEN/, "l'account Google collegato non risulta utente di Google Ads"],
  ];
  const trovata = spiegazioni.find(([re]) => re.test(c));
  if (trovata) return `Google Ads: ${trovata[1]}. (codice: ${c})`;
  return `Google Ads: ${errore?.message ?? `HTTP ${stato}`}${c ? ` (codice: ${c})` : ""}`;
}

function codiciErroreAds(errore: { details?: unknown } | undefined): string[] {
  const codici: string[] = [];
  for (const d of (errore?.details as { errors?: { errorCode?: Record<string, string> }[] }[]) ?? [])
    for (const e of d.errors ?? [])
      for (const v of Object.values(e.errorCode ?? {})) codici.push(v);
  return codici;
}

export type EsitoRicercaAds =
  | { ok: true; risultati: Record<string, unknown>[] }
  | { ok: false; stato: number; errore?: { message?: string; details?: unknown } };

/**
 * Una domanda (GAQL) a un account Google Ads. 28/11/2026: si entra dal
 * gestore (GOOGLE_ADS_LOGIN_CUSTOMER_ID); se Google risponde che dal gestore
 * quell'account non si vede (USER_PERMISSION_DENIED: account non collegato
 * sotto l'MCC), si riprova entrando dall'account stesso, con l'accesso
 * diretto dell'account Google centrale.
 */
export async function cercaAds(
  versione: string,
  id: string,
  accesso: string,
  query: string,
  msAttesa = 25_000,
): Promise<EsitoRicercaAds> {
  const token = process.env.GOOGLE_ADS_DEVELOPER_TOKEN?.trim();
  const gestore = process.env.GOOGLE_ADS_LOGIN_CUSTOMER_ID?.trim();
  const ingressi = gestore && gestore !== id ? [gestore, id] : [id];
  let ultimo: EsitoRicercaAds = { ok: false, stato: 0 };
  for (const ingresso of ingressi) {
    const r = await fetch(
      `https://googleads.googleapis.com/${versione}/customers/${id}/googleAds:search`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${accesso}`,
          "Content-Type": "application/json",
          "login-customer-id": ingresso,
          ...(token ? { "developer-token": token } : {}),
        },
        body: JSON.stringify({ query }),
        cache: "no-store",
        signal: AbortSignal.timeout(msAttesa),
      },
    );
    const j = (await r.json().catch(() => ({}))) as {
      results?: Record<string, unknown>[];
      error?: { message?: string; details?: unknown };
    };
    if (r.ok) return { ok: true, risultati: j.results ?? [] };
    ultimo = { ok: false, stato: r.status, errore: j.error };
    // dal gestore non si vede: si riprova dall'account stesso
    if (!codiciErroreAds(j.error).includes("USER_PERMISSION_DENIED")) break;
  }
  return ultimo;
}

/** Il nome di un account Google Ads (o perché non si riesce a leggerlo). */
async function nomeAccountAds(
  versione: string,
  id: string,
  accesso: string,
): Promise<{ nome?: string; chiuso?: boolean; errore?: string }> {
  try {
    const r = await cercaAds(
      versione,
      id,
      accesso,
      "SELECT customer.descriptive_name, customer.status FROM customer LIMIT 1",
      20_000,
    );
    if (!r.ok) {
      const testo = JSON.stringify(r.errore ?? "");
      if (/CUSTOMER_NOT_ENABLED|not yet enabled or has been deactivated/i.test(testo))
        return { chiuso: true };
      return { errore: spiegaErroreAds(r.errore, r.stato) };
    }
    const c = r.risultati[0]?.customer as
      | { descriptiveName?: string; status?: string }
      | undefined;
    return { nome: c?.descriptiveName, chiuso: c?.status === "CANCELED" };
  } catch (e) {
    return { errore: (e as Error).message };
  }
}

async function provaAds(accesso: string): Promise<EsitoServizio> {
  const intestazioni: Record<string, string> = {};
  const tokenSviluppatore = process.env.GOOGLE_ADS_DEVELOPER_TOKEN?.trim();
  if (tokenSviluppatore) intestazioni["developer-token"] = tokenSviluppatore;
  const gestore = process.env.GOOGLE_ADS_LOGIN_CUSTOMER_ID?.trim();
  if (gestore) intestazioni["login-customer-id"] = gestore;

  let ultimo: { stato: number; corpo: unknown } | null = null;
  for (const v of VERSIONI_ADS) {
    const r = await chiedi(
      `https://googleads.googleapis.com/${v}/customers:listAccessibleCustomers`,
      accesso,
      intestazioni,
    );
    if (r.ok) {
      // il gestore (Scalaweb AMM) non è un cliente: fuori dall'elenco (28/11)
      const ids = ((r.corpo as { resourceNames?: string[] }).resourceNames ?? [])
        .map((n) => n.replace("customers/", ""))
        .filter((id) => id !== gestore);
      // i NOMI degli account: una domanda per account. È anche la prova di
      // cosa serve per leggere i dati veri (developer token sì o no).
      const nomi = await Promise.all(
        ids.map((id) => nomeAccountAds(v, id, accesso)),
      );
      const bloccati = nomi.filter((n) => n.errore);
      const tokenRichiesto =
        !tokenSviluppatore && bloccati.some((n) => /DEVELOPER_TOKEN/i.test(n.errore ?? ""));
      // i motivi diversi, ognuno col numero di account che lo hanno
      const motivi = new Map<string, number>();
      for (const n of bloccati) motivi.set(n.errore!, (motivi.get(n.errore!) ?? 0) + 1);
      const leggibili = nomi.filter((n) => n.nome).length;
      return {
        ok: true,
        risorse: ids.map((id, i) => ({
          id,
          nome: nomi[i].nome ?? id.replace(/(\d{3})(\d{3})(\d{4})/, "$1-$2-$3"),
          dettaglio: nomi[i].nome
            ? id.replace(/(\d{3})(\d{3})(\d{4})/, "$1-$2-$3")
            : nomi[i].chiuso
              ? "account chiuso"
              : nomi[i].errore
                ? "non leggibile"
                : undefined,
        })),
        nota: tokenRichiesto
          ? "L'elenco si legge, ma per i NOMI e i NUMERI degli account Google Ads chiede il developer token (Google Ads › Strumenti › Centro API): va messo su Vercel come GOOGLE_ADS_DEVELOPER_TOKEN."
          : bloccati.length > 0
            ? `API ${v}: ${leggibili} account leggibili, ${bloccati.length} no. ` +
              [...motivi].map(([m, quanti]) => `${quanti} × ${m}`).join(" · ")
            : `API Google Ads ${v}${tokenSviluppatore ? "" : ", senza developer token"}: nomi e dati leggibili.`,
      };
    }
    ultimo = r;
    // versione inesistente o spenta: si prova la precedente
    if (r.stato === 404) continue;
    break;
  }
  const spiegato = spiega(ultimo?.stato ?? 0, ultimo?.corpo);
  const testo = JSON.stringify(ultimo?.corpo ?? "");
  if (/DEVELOPER_TOKEN/i.test(testo) && !tokenSviluppatore)
    return {
      ok: false,
      risorse: [],
      errore:
        "Google Ads chiede il «developer token» (si trova in Google Ads › Strumenti › Centro API, dall'account gestore). Va messo su Vercel come GOOGLE_ADS_DEVELOPER_TOKEN.",
    };
  return { ok: false, risorse: [], ...spiegato };
}

// ── BUSINESS PROFILE: gli account e le schede ────────────────────────────
async function provaBusiness(accesso: string): Promise<EsitoServizio> {
  const conti = await chiedi(
    "https://mybusinessaccountmanagement.googleapis.com/v1/accounts?pageSize=20",
    accesso,
  );
  if (!conti.ok) return { ok: false, risorse: [], ...spiega(conti.stato, conti.corpo) };
  const elenco =
    (conti.corpo as { accounts?: { name: string; accountName?: string }[] })
      .accounts ?? [];
  const risorse: Risorsa[] = [];
  let problema: Pick<EsitoServizio, "errore" | "attivaApi"> | null = null;
  for (const a of elenco) {
    const s = await chiedi(
      `https://mybusinessbusinessinformation.googleapis.com/v1/${a.name}/locations?readMask=name,title&pageSize=100`,
      accesso,
    );
    if (!s.ok) {
      problema = spiega(s.stato, s.corpo);
      continue;
    }
    for (const l of (s.corpo as { locations?: { name: string; title?: string }[] })
      .locations ?? [])
      risorse.push({
        id: l.name, // «locations/123…»
        nome: l.title ?? l.name,
        dettaglio: a.accountName,
      });
  }
  if (problema && risorse.length === 0) return { ok: false, risorse, ...problema };
  return {
    ok: true,
    risorse,
    nota:
      elenco.length === 0
        ? "L'account centrale non gestisce nessuna scheda Business Profile."
        : problema
          ? `Alcune schede non si leggono: ${problema.errore}`
          : undefined,
  };
}

/** Le quattro prove insieme. Se manca il collegamento, lo dice una volta. */
export async function provaServiziGoogle(): Promise<
  | { collegato: false; errore: string }
  | {
      collegato: true;
      analytics: EsitoServizio;
      searchConsole: EsitoServizio;
      ads: EsitoServizio;
      business: EsitoServizio;
    }
> {
  let accesso: string;
  try {
    accesso = await accessoGoogle();
  } catch (e) {
    return { collegato: false, errore: (e as Error).message };
  }
  const protetto = async (f: (a: string) => Promise<EsitoServizio>) => {
    try {
      return await f(accesso);
    } catch (e) {
      return { ok: false, risorse: [], errore: `Nessuna risposta: ${(e as Error).message}` };
    }
  };
  const [analytics, searchConsole, ads, business] = await Promise.all([
    protetto(provaAnalytics),
    protetto(provaSearchConsole),
    protetto(provaAds),
    protetto(provaBusiness),
  ]);
  return { collegato: true, analytics, searchConsole, ads, business };
}
