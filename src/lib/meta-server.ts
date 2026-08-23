// IL PONTE CON META (Facebook/Instagram) — gira SOLO sul server.
// Come per SharePoint e Brevo: il CRM si presenta con un GETTONE che vive
// in .env.local e nelle variabili di Vercel (META_ACCESS_TOKEN), mai nel
// browser. Il gettone giusto è quello di un UTENTE DI SISTEMA del
// Business Manager di Scalaweb, con le risorse dei clienti assegnate:
// così UN gettone solo legge campagne e pagine di tutti i clienti gestiti.
//
// A cosa serve (cantiere «risultati automatici»): tirare fuori
// impression/click/spesa delle CAMPAGNE e i numeri della parte ORGANICA
// (pagina Facebook / Instagram) per impaginarli nei report del CRM.

const VERSIONE = "v22.0";
const GRAPH = `https://graph.facebook.com/${VERSIONE}`;

export type EsitoMeta<T> =
  | { ok: true; dati: T }
  | { ok: false; errore: string; dettaglio?: string };

export function metaCollegato(): boolean {
  return !!process.env.META_ACCESS_TOKEN;
}

/** Una chiamata al Graph di Meta, con l'errore tradotto in italiano. */
async function graph<T>(
  percorso: string,
  parametri: Record<string, string> = {},
): Promise<EsitoMeta<T>> {
  const gettone = process.env.META_ACCESS_TOKEN;
  if (!gettone) {
    return {
      ok: false,
      errore:
        "Meta non è collegata: manca META_ACCESS_TOKEN in .env.local (e su Vercel).",
    };
  }
  const qs = new URLSearchParams({ ...parametri, access_token: gettone });
  const r = await fetch(`${GRAPH}${percorso}?${qs}`, { cache: "no-store" });
  const dati = (await r.json().catch(() => null)) as
    | (T & { error?: { message?: string; code?: number; type?: string } })
    | null;
  if (!r.ok || dati?.error) {
    const e = dati?.error;
    return {
      ok: false,
      errore:
        e?.code === 190
          ? "Meta non accetta il gettone (scaduto o senza permessi): va rigenerato dall'utente di sistema del Business Manager."
          : `Meta ha risposto: ${e?.message ?? r.status}`,
      dettaglio: e?.type,
    };
  }
  return { ok: true, dati: dati as T };
}

// ── LA PROVA DEL COLLEGAMENTO ───────────────────────────────────────────
// Chi sono per Meta, e quali risorse vedo: account pubblicitari (le
// campagne dei clienti) e pagine (la parte organica).
export type ProvaMeta = {
  chi: string;
  accountPubblicitari: { id: string; nome: string }[];
  pagine: { id: string; nome: string; instagram?: string }[];
};

export async function provaMeta(): Promise<EsitoMeta<ProvaMeta>> {
  const io = await graph<{ id: string; name: string }>("/me", {
    fields: "id,name",
  });
  if (!io.ok) return io;

  const account = await graph<{
    data?: { id: string; name?: string; account_id?: string }[];
  }>("/me/adaccounts", { fields: "name,account_id", limit: "100" });
  const pagine = await graph<{
    data?: {
      id: string;
      name?: string;
      instagram_business_account?: { id: string; username?: string };
    }[];
  }>("/me/accounts", {
    fields: "name,id,instagram_business_account{id,username}",
    limit: "100",
  });

  return {
    ok: true,
    dati: {
      chi: io.dati.name,
      accountPubblicitari: (account.ok ? (account.dati.data ?? []) : []).map(
        (a) => ({ id: a.id, nome: a.name ?? a.account_id ?? a.id }),
      ),
      pagine: (pagine.ok ? (pagine.dati.data ?? []) : []).map((p) => ({
        id: p.id,
        nome: p.name ?? p.id,
        instagram: p.instagram_business_account?.username,
      })),
    },
  };
}

// ── I NUMERI DELLE CAMPAGNE (Marketing API) ─────────────────────────────
export type RigaCampagnaMeta = {
  campagna: string;
  impression: number;
  click: number;
  copertura: number;
  spesa: number;
  ctr: number; // percentuale
  cpc: number; // €
};

export async function insightsCampagne(
  accountPubblicitario: string, // "act_1234…" (o solo il numero)
  dal: string, // "2026-08-01"
  al: string, // "2026-08-31"
): Promise<EsitoMeta<RigaCampagnaMeta[]>> {
  const act = accountPubblicitario.startsWith("act_")
    ? accountPubblicitario
    : `act_${accountPubblicitario}`;
  const r = await graph<{
    data?: {
      campaign_name?: string;
      impressions?: string;
      clicks?: string;
      reach?: string;
      spend?: string;
      ctr?: string;
      cpc?: string;
    }[];
  }>(`/${act}/insights`, {
    level: "campaign",
    fields: "campaign_name,impressions,clicks,reach,spend,ctr,cpc",
    time_range: JSON.stringify({ since: dal, until: al }),
    limit: "200",
  });
  if (!r.ok) return r;
  return {
    ok: true,
    dati: (r.dati.data ?? []).map((x) => ({
      campagna: x.campaign_name ?? "(senza nome)",
      impression: Number(x.impressions ?? 0),
      click: Number(x.clicks ?? 0),
      copertura: Number(x.reach ?? 0),
      spesa: Number(x.spend ?? 0),
      ctr: Number(x.ctr ?? 0),
      cpc: Number(x.cpc ?? 0),
    })),
  };
}

// ── I NUMERI DELLA PARTE ORGANICA (pagina Facebook) ─────────────────────
export type OrganicaMeta = {
  impression: number;
  copertura: number;
  interazioni: number;
  follower: number; // fotografia a fine periodo
};

export async function insightsPagina(
  paginaId: string,
  dal: string,
  al: string,
): Promise<EsitoMeta<OrganicaMeta>> {
  const r = await graph<{
    data?: {
      name?: string;
      values?: { value?: number }[];
    }[];
  }>(`/${paginaId}/insights`, {
    metric:
      "page_impressions,page_impressions_unique,page_post_engagements,page_fans",
    period: "day",
    since: dal,
    until: al,
  });
  if (!r.ok) return r;
  const somma = (nome: string) =>
    (r.dati.data ?? [])
      .find((m) => m.name === nome)
      ?.values?.reduce((t, v) => t + (v.value ?? 0), 0) ?? 0;
  const ultimo = (nome: string) => {
    const v = (r.dati.data ?? []).find((m) => m.name === nome)?.values ?? [];
    return v.length > 0 ? (v[v.length - 1].value ?? 0) : 0;
  };
  return {
    ok: true,
    dati: {
      impression: somma("page_impressions"),
      copertura: somma("page_impressions_unique"),
      interazioni: somma("page_post_engagements"),
      follower: ultimo("page_fans"),
    },
  };
}
