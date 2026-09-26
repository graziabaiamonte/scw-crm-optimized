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

/** Il nome di un account Google Ads (o perché non si riesce a leggerlo). */
async function nomeAccountAds(
  versione: string,
  id: string,
  accesso: string,
  intestazioni: Record<string, string>,
): Promise<{ nome?: string; chiuso?: boolean; errore?: string }> {
  try {
    const r = await fetch(
      `https://googleads.googleapis.com/${versione}/customers/${id}/googleAds:search`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${accesso}`,
          "Content-Type": "application/json",
          // senza gestore l'account si interroga «da sé»
          "login-customer-id": intestazioni["login-customer-id"] ?? id,
          ...(intestazioni["developer-token"]
            ? { "developer-token": intestazioni["developer-token"] }
            : {}),
        },
        body: JSON.stringify({
          query: "SELECT customer.descriptive_name, customer.status FROM customer LIMIT 1",
        }),
        cache: "no-store",
        signal: AbortSignal.timeout(20_000),
      },
    );
    const j = (await r.json().catch(() => ({}))) as {
      results?: { customer?: { descriptiveName?: string; status?: string } }[];
      error?: { message?: string; details?: unknown };
    };
    if (!r.ok) {
      const testo = JSON.stringify(j.error ?? j);
      if (/CUSTOMER_NOT_ENABLED|not yet enabled or has been deactivated/i.test(testo))
        return { chiuso: true };
      return { errore: /DEVELOPER_TOKEN/i.test(testo) ? "DEVELOPER_TOKEN" : j.error?.message ?? `HTTP ${r.status}` };
    }
    const c = j.results?.[0]?.customer;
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
      const ids = ((r.corpo as { resourceNames?: string[] }).resourceNames ?? []).map(
        (n) => n.replace("customers/", ""),
      );
      // i NOMI degli account: una domanda per account. È anche la prova di
      // cosa serve per leggere i dati veri (developer token sì o no).
      const nomi = await Promise.all(
        ids.map((id) => nomeAccountAds(v, id, accesso, intestazioni)),
      );
      const bloccati = nomi.filter((n) => n.errore);
      const tokenRichiesto = bloccati.some((n) => /DEVELOPER_TOKEN/i.test(n.errore ?? ""));
      return {
        ok: true,
        risorse: ids.map((id, i) => ({
          id,
          nome: nomi[i].nome ?? id.replace(/(\d{3})(\d{3})(\d{4})/, "$1-$2-$3"),
          dettaglio: nomi[i].nome
            ? id.replace(/(\d{3})(\d{3})(\d{4})/, "$1-$2-$3")
            : nomi[i].chiuso
              ? "account chiuso"
              : undefined,
        })),
        nota: tokenRichiesto
          ? "L'elenco si legge, ma per i NOMI e i NUMERI degli account Google Ads chiede il developer token (Google Ads › Strumenti › Centro API): va messo su Vercel come GOOGLE_ADS_DEVELOPER_TOKEN."
          : bloccati.length > 0
            ? `API ${v}: ${bloccati.length} account non leggibili (${bloccati[0].errore}).`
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
