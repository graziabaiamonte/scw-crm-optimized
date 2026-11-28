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
// ⚠️ Scoperto sul campo (23/08/2026): le metriche di pagina vogliono il
// GETTONE DELLA PAGINA (l'utente di sistema se lo fa dare da solo), e
// Meta ha PENSIONATO le vecchie «page_impressions/page_fans»: restano
// interazioni, nuovi follower, visite e visualizzazioni video; i
// follower totali si leggono dalla scheda della pagina.
export type OrganicaMeta = {
  interazioni: number;
  followerNuovi: number;
  visitePagina: number;
  videoViste: number;
  followerTotali: number;
};

/** Il gettone della singola pagina (serve per le sue metriche). */
async function gettonePagina(paginaId: string): Promise<EsitoMeta<string>> {
  const r = await graph<{ access_token?: string }>(`/${paginaId}`, {
    fields: "access_token",
  });
  if (!r.ok) return r;
  if (!r.dati.access_token) {
    return {
      ok: false,
      errore:
        "La pagina non dà il suo gettone: in Business Manager va assegnata all'utente di sistema con accesso ai contenuti.",
    };
  }
  return { ok: true, dati: r.dati.access_token };
}

export async function insightsPagina(
  paginaId: string,
  dal: string,
  al: string,
): Promise<EsitoMeta<OrganicaMeta>> {
  const tp = await gettonePagina(paginaId);
  if (!tp.ok) return tp;

  // le metriche col gettone della pagina
  const qs = new URLSearchParams({
    metric:
      "page_post_engagements,page_daily_follows_unique,page_views_total,page_video_views",
    period: "day",
    since: dal,
    until: al,
    access_token: tp.dati,
  });
  const r = await fetch(`${GRAPH}/${paginaId}/insights?${qs}`, {
    cache: "no-store",
  });
  const dati = (await r.json().catch(() => null)) as {
    data?: { name?: string; values?: { value?: number }[] }[];
    error?: { message?: string };
  } | null;
  if (!r.ok || dati?.error) {
    return {
      ok: false,
      errore: `Meta ha risposto: ${dati?.error?.message ?? r.status}`,
    };
  }
  const somma = (nome: string) =>
    (dati?.data ?? [])
      .find((m) => m.name === nome)
      ?.values?.reduce((t, v) => t + (v.value ?? 0), 0) ?? 0;

  // i follower totali (fotografia di oggi) dalla scheda della pagina
  const scheda = await graph<{ followers_count?: number; fan_count?: number }>(
    `/${paginaId}`,
    { fields: "followers_count,fan_count" },
  );
  return {
    ok: true,
    dati: {
      interazioni: somma("page_post_engagements"),
      // 28/11/2026: page_follows è il TOTALE di ogni giorno (sommato dava
      // migliaia): i nuovi del periodo sono page_daily_follows_unique
      followerNuovi: somma("page_daily_follows_unique"),
      visitePagina: somma("page_views_total"),
      videoViste: somma("page_video_views"),
      followerTotali: scheda.ok
        ? (scheda.dati.followers_count ?? scheda.dati.fan_count ?? 0)
        : 0,
    },
  };
}

// ── INSTAGRAM collegato alla pagina ─────────────────────────────────────
export type InstagramMeta = {
  username?: string;
  followerTotali: number;
  post: number;
  copertura: number; // reach del periodo
};

export async function insightsInstagram(
  paginaId: string,
  dal: string,
  al: string,
): Promise<EsitoMeta<InstagramMeta | null>> {
  const pag = await graph<{
    instagram_business_account?: {
      id: string;
      username?: string;
      followers_count?: number;
      media_count?: number;
    };
  }>(`/${paginaId}`, {
    fields:
      "instagram_business_account{id,username,followers_count,media_count}",
  });
  if (!pag.ok) return pag;
  const ig = pag.dati.instagram_business_account;
  if (!ig) return { ok: true, dati: null }; // nessun IG collegato: non è un errore

  const reach = await graph<{
    data?: { name?: string; values?: { value?: number }[] }[];
  }>(`/${ig.id}/insights`, { metric: "reach", period: "day", since: dal, until: al });
  const copertura = reach.ok
    ? ((reach.dati.data ?? [])
        .find((m) => m.name === "reach")
        ?.values?.reduce((t, v) => t + (v.value ?? 0), 0) ?? 0)
    : 0;

  return {
    ok: true,
    dati: {
      username: ig.username,
      followerTotali: ig.followers_count ?? 0,
      post: ig.media_count ?? 0,
      copertura,
    },
  };
}

// ── I NUMERI SOCIAL DEL REPORT MENSILE (28/11/2026) ─────────────────────
// Le metriche dei report Canva, provate sui clienti veri: Facebook
// (page_media_view = visualizzazioni, page_total_media_view_unique =
// copertura, page_views_total = visite, page_post_engagements =
// interazioni, page_daily_follows_unique = nuovi follower) e Instagram
// (views, reach, total_interactions, profile_views, demografia per genere).
// Ogni metrica si chiede da sola: se una manca, le altre arrivano lo stesso.
export type NumeriSocial = {
  follower?: number;
  visualizzazioni?: number;
  copertura?: number;
  interazioni?: number;
  visite?: number;
  nuovi?: number;
  /** percentuali sul totale dei follower di cui si sa il genere */
  uomini?: number;
  donne?: number;
};

/** Un periodo [dal, until) diviso in pezzi da massimo 30 giorni (limite di Meta). */
function pezziDi30(dal: string, until: string): [string, string][] {
  const out: [string, string][] = [];
  let da = new Date(`${dal}T12:00:00Z`);
  const fine = new Date(`${until}T12:00:00Z`);
  while (da < fine) {
    const a = new Date(da);
    a.setUTCDate(a.getUTCDate() + 30);
    const fino = a < fine ? a : fine;
    out.push([da.toISOString().slice(0, 10), fino.toISOString().slice(0, 10)]);
    da = fino;
  }
  return out;
}

/** Il giorno dopo («until» di Meta esclude l'ultimo giorno). */
function giornoDopo(g: string): string {
  const d = new Date(`${g}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}

export async function numeriSocialReport(
  paginaId: string,
  dal: string,
  al: string,
): Promise<EsitoMeta<{ facebook: NumeriSocial; instagram: NumeriSocial | null; username?: string }>> {
  const until = giornoDopo(al);
  const pag = await graph<{
    access_token?: string;
    followers_count?: number;
    fan_count?: number;
    instagram_business_account?: { id: string; username?: string; followers_count?: number };
  }>(`/${paginaId}`, {
    fields: "access_token,followers_count,fan_count,instagram_business_account{id,username,followers_count}",
  });
  if (!pag.ok) return pag;

  // FACEBOOK, col gettone della pagina
  const facebook: NumeriSocial = {
    follower: pag.dati.followers_count ?? pag.dati.fan_count,
  };
  const tp = pag.dati.access_token;
  if (tp) {
    const somma = async (metrica: string) => {
      const qs = new URLSearchParams({ metric: metrica, period: "day", since: dal, until, access_token: tp });
      const r = await fetch(`${GRAPH}/${paginaId}/insights?${qs}`, { cache: "no-store" });
      const j = (await r.json().catch(() => null)) as {
        data?: { values?: { value?: unknown }[] }[];
      } | null;
      const v = j?.data?.[0]?.values;
      return v ? v.reduce((t, x) => t + (typeof x.value === "number" ? x.value : 0), 0) : undefined;
    };
    const [vis, cop, visite, inter, nuovi] = await Promise.all([
      somma("page_media_view"),
      somma("page_total_media_view_unique"),
      somma("page_views_total"),
      somma("page_post_engagements"),
      somma("page_daily_follows_unique"),
    ]);
    Object.assign(facebook, { visualizzazioni: vis, copertura: cop, visite, interazioni: inter, nuovi });
  }

  // INSTAGRAM collegato
  const ig = pag.dati.instagram_business_account;
  if (!ig) return { ok: true, dati: { facebook, instagram: null } };
  // 28/11/2026: Meta non accetta periodi più lunghi di 30 giorni (nei mesi
  // da 31 tornava tutto vuoto). Il mese si legge a pezzi da massimo 30
  // giorni e si somma; la copertura (persone uniche, non si somma) si legge
  // sugli ultimi 30 giorni del mese.
  const pezzi = pezziDi30(dal, until);
  const una = async (metrica: string, da: string, a: string, extra: Record<string, string> = {}) => {
    const r = await graph<{
      data?: {
        total_value?: { value?: number; breakdowns?: { results?: { dimension_values?: string[]; value?: number }[] }[] };
      }[];
    }>(`/${ig.id}/insights`, { metric: metrica, period: "day", metric_type: "total_value", since: da, until: a, ...extra });
    return r.ok ? r.dati.data?.[0]?.total_value : undefined;
  };
  const somma = async (metrica: string) => {
    const v = await Promise.all(pezzi.map(([da, a]) => una(metrica, da, a)));
    return v.every((x) => x?.value == null) ? undefined : v.reduce((t, x) => t + (x?.value ?? 0), 0);
  };
  // i nuovi follower: «follows_and_unfollows» diviso per tipo, la parte FOLLOWER
  const nuoviFollower = async () => {
    const v = await Promise.all(pezzi.map(([da, a]) => una("follows_and_unfollows", da, a, { breakdown: "follow_type" })));
    const di = (x: (typeof v)[number]) =>
      x?.breakdowns?.[0]?.results?.find((r) => r.dimension_values?.[0] === "FOLLOWER")?.value;
    return v.every((x) => di(x) == null) ? undefined : v.reduce((t, x) => t + (di(x) ?? 0), 0);
  };
  // gli ultimi 30 giorni del mese (o tutto il mese, se è più corto)
  const inizio30 = new Date(`${until}T12:00:00Z`);
  inizio30.setUTCDate(inizio30.getUTCDate() - 30);
  const ultimi30: [string, string] = [inizio30.toISOString().slice(0, 10) > dal ? inizio30.toISOString().slice(0, 10) : dal, until];
  const [vis, cop, inter, visite, nuovi] = await Promise.all([
    somma("views"),
    una("reach", ultimi30[0], ultimi30[1]).then((x) => x?.value),
    somma("total_interactions"),
    somma("profile_views"),
    nuoviFollower(),
  ]);
  const instagram: NumeriSocial = {
    follower: ig.followers_count,
    visualizzazioni: vis,
    copertura: cop,
    interazioni: inter,
    visite,
    nuovi,
  };
  const demo = await graph<{
    data?: { total_value?: { breakdowns?: { results?: { dimension_values?: string[]; value?: number }[] }[] } }[];
  }>(`/${ig.id}/insights`, {
    metric: "follower_demographics",
    period: "lifetime",
    metric_type: "total_value",
    breakdown: "gender",
  });
  if (demo.ok) {
    const ris = demo.dati.data?.[0]?.total_value?.breakdowns?.[0]?.results ?? [];
    const di = (g: string) => ris.find((x) => x.dimension_values?.[0] === g)?.value ?? 0;
    const m = di("M"), f = di("F");
    if (m + f > 0) {
      instagram.uomini = Math.round((m / (m + f)) * 1000) / 10;
      instagram.donne = Math.round((f / (m + f)) * 1000) / 10;
    }
  }
  return { ok: true, dati: { facebook, instagram, username: ig.username } };
}
