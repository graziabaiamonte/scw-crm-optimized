// IL PONTE CON BREVO — solo lato server (rotte /api/newsletter/…).
// Si parla direttamente con le API v3 (https://api.brevo.com/v3): niente
// librerie di mezzo, come già per SharePoint. La chiave BREVO_API_KEY vive
// in .env.local e nelle variabili di Vercel — mai nel browser.

const BASE = "https://api.brevo.com/v3";

/** La cartella di Brevo dove il CRM mette le sue liste destinatari. */
const CARTELLA_CRM = "CRM Scalaweb";

export function brevoCollegato(): boolean {
  return !!process.env.BREVO_API_KEY;
}

export class BrevoErrore extends Error {
  constructor(
    message: string,
    public status?: number,
  ) {
    super(message);
  }
}

/** Una chiamata a Brevo: errore già tradotto in italiano leggibile. */
async function brevo<T>(
  percorso: string,
  init?: RequestInit & { corpo?: unknown },
): Promise<T> {
  const chiave = process.env.BREVO_API_KEY;
  if (!chiave) {
    throw new BrevoErrore(
      "Brevo non è collegato: manca BREVO_API_KEY sul server.",
      503,
    );
  }
  const r = await fetch(BASE + percorso, {
    method: init?.method ?? "GET",
    headers: {
      "api-key": chiave,
      accept: "application/json",
      ...(init?.corpo !== undefined
        ? { "content-type": "application/json" }
        : {}),
    },
    body: init?.corpo !== undefined ? JSON.stringify(init.corpo) : undefined,
    cache: "no-store",
  });
  if (!r.ok) {
    let dettaglio = "";
    try {
      const j = (await r.json()) as { message?: string; code?: string };
      dettaglio = j.message || j.code || "";
    } catch {
      // corpo non JSON: pazienza
    }
    throw new BrevoErrore(
      `Brevo ha risposto ${r.status}${dettaglio ? `: ${dettaglio}` : ""}`,
      r.status,
    );
  }
  // Alcune chiamate (sendNow, sendTest) rispondono 204 senza corpo.
  if (r.status === 204) return undefined as T;
  const testo = await r.text();
  return (testo ? JSON.parse(testo) : undefined) as T;
}

// ── ANAGRAFICA DEL COLLEGAMENTO ────────────────────────────────────────

export async function account(): Promise<{ email: string; societa?: string }> {
  const a = await brevo<{ email: string; companyName?: string }>("/account");
  return { email: a.email, societa: a.companyName };
}

export type MittenteBrevo = { id: number; nome: string; email: string; attivo: boolean };
export async function mittenti(): Promise<MittenteBrevo[]> {
  const r = await brevo<{
    senders?: { id: number; name: string; email: string; active: boolean }[];
  }>("/senders");
  return (r.senders ?? []).map((s) => ({
    id: s.id,
    nome: s.name,
    email: s.email,
    attivo: s.active,
  }));
}

export type ModelloBrevo = { id: number; nome: string; oggetto?: string };
export async function modelli(): Promise<ModelloBrevo[]> {
  // I modelli ATTIVI, i più recenti in cima: sono quelli disegnati in Brevo.
  const r = await brevo<{
    templates?: { id: number; name: string; subject?: string }[];
  }>("/smtp/templates?templateStatus=true&limit=50&sort=desc");
  return (r.templates ?? []).map((t) => ({
    id: t.id,
    nome: t.name,
    oggetto: t.subject,
  }));
}

// ── LISTE E CONTATTI ───────────────────────────────────────────────────

/** Trova (o crea) la cartella del CRM e risponde col suo id. */
async function cartellaCrm(): Promise<number> {
  const r = await brevo<{ folders?: { id: number; name: string }[] }>(
    "/contacts/folders?limit=50&offset=0",
  );
  const c = (r.folders ?? []).find((f) => f.name === CARTELLA_CRM);
  if (c) return c.id;
  const nuova = await brevo<{ id: number }>("/contacts/folders", {
    method: "POST",
    corpo: { name: CARTELLA_CRM },
  });
  return nuova.id;
}

/** Crea la lista destinatari di una campagna e risponde col suo id. */
export async function creaLista(nome: string): Promise<number> {
  const folderId = await cartellaCrm();
  const r = await brevo<{ id: number }>("/contacts/lists", {
    method: "POST",
    corpo: { name: nome, folderId },
  });
  return r.id;
}

/**
 * Carica i destinatari nella lista (creandoli o aggiornandoli in Brevo) e
 * ASPETTA che l'import finisca: la campagna si crea solo a lista piena.
 */
export async function caricaDestinatari(
  listaId: number,
  destinatari: { email: string; nome?: string }[],
): Promise<void> {
  if (destinatari.length === 0) return;
  const r = await brevo<{ processId?: number }>("/contacts/import", {
    method: "POST",
    corpo: {
      listIds: [listaId],
      updateExistingContacts: true,
      emptyContactsAttributes: false,
      jsonBody: destinatari.map((d) => ({
        email: d.email,
        attributes: d.nome ? { NOME: d.nome, FIRSTNAME: d.nome } : {},
      })),
    },
  });
  const processId = r.processId;
  if (!processId) return;
  // L'import è asincrono: per qualche centinaio di righe finisce in pochi
  // secondi. Si aspetta fino a ~25s, poi si prosegue comunque.
  for (let i = 0; i < 25; i++) {
    await new Promise((ok) => setTimeout(ok, 1000));
    try {
      const p = await brevo<{ status?: string }>(`/processes/${processId}`);
      if (p.status === "completed") return;
    } catch {
      return; // il processo non si legge: meglio proseguire che bloccare
    }
  }
}

/**
 * Le email DISISCRITTE (blacklist) tra i contatti di una lista: servono a
 * riportare nel CRM chi ha tolto il consenso da una newsletter.
 */
export async function disiscrittiDellaLista(
  listaId: number,
): Promise<string[]> {
  const fuori: string[] = [];
  // al massimo 2000 destinatari (4 pagine da 500): oltre non serve, oggi
  for (let offset = 0; offset < 2000; offset += 500) {
    const r = await brevo<{
      contacts?: { email?: string; emailBlacklisted?: boolean }[];
      count?: number;
    }>(`/contacts/lists/${listaId}/contacts?limit=500&offset=${offset}`);
    const pagina = r.contacts ?? [];
    for (const c of pagina) {
      if (c.emailBlacklisted && c.email) fuori.push(c.email.toLowerCase());
    }
    if (pagina.length < 500) break;
  }
  return fuori;
}

/**
 * Un'iscrizione singola (dal sito): il contatto si crea o aggiorna in
 * Brevo, senza lista — nelle liste ci finisce quando si prepara una
 * campagna. Se Brevo non risponde non è un dramma: il CRM resta la fonte.
 */
export async function iscriviContattoBrevo(
  email: string,
  nome?: string,
): Promise<void> {
  await brevo("/contacts", {
    method: "POST",
    corpo: {
      email,
      attributes: nome ? { NOME: nome, FIRSTNAME: nome } : {},
      updateEnabled: true,
    },
  });
}

// ── CAMPAGNE ───────────────────────────────────────────────────────────

export async function creaCampagna(dati: {
  nome: string;
  oggetto: string;
  mittenteNome: string;
  mittenteEmail: string;
  modelloId: number;
  listaId: number;
}): Promise<number> {
  const r = await brevo<{ id: number }>("/emailCampaigns", {
    method: "POST",
    corpo: {
      name: dati.nome,
      subject: dati.oggetto,
      sender: { name: dati.mittenteNome, email: dati.mittenteEmail },
      type: "classic",
      templateId: dati.modelloId,
      recipients: { listIds: [dati.listaId] },
    },
  });
  return r.id;
}

export async function inviaAdesso(campagnaId: number): Promise<void> {
  await brevo(`/emailCampaigns/${campagnaId}/sendNow`, { method: "POST" });
}

export async function inviaProva(
  campagnaId: number,
  email: string[],
): Promise<void> {
  await brevo(`/emailCampaigns/${campagnaId}/sendTest`, {
    method: "POST",
    corpo: { emailTo: email },
  });
}

export type StatisticheCampagna = {
  inviate?: number;
  consegnate?: number;
  aperture?: number;
  click?: number;
  disiscrizioni?: number;
  bounce?: number;
};

type NumeriBrevo = {
  sent?: number;
  delivered?: number;
  uniqueViews?: number;
  uniqueClicks?: number;
  unsubscriptions?: number;
  softBounces?: number;
  hardBounces?: number;
};

export async function statistiche(
  campagnaId: number,
): Promise<StatisticheCampagna> {
  const r = await brevo<{
    statistics?: { globalStats?: NumeriBrevo; campaignStats?: NumeriBrevo[] };
  }>(`/emailCampaigns/${campagnaId}`);
  // I numeri VERI stanno nelle statistiche PER LISTA (campaignStats):
  // il riquadro "globale" per le campagne appena spedite resta a zero
  // (visto dal vivo il 21/08/2026: globalStats tutto 0, campaignStats
  // con sent/delivered/uniqueViews giusti). Si sommano le liste; il
  // globale resta solo come riserva.
  const liste = r.statistics?.campaignStats ?? [];
  if (liste.length > 0) {
    const somma = (campo: keyof NumeriBrevo) =>
      liste.reduce((tot, x) => tot + (x[campo] ?? 0), 0);
    return {
      inviate: somma("sent"),
      consegnate: somma("delivered"),
      aperture: somma("uniqueViews"),
      click: somma("uniqueClicks"),
      disiscrizioni: somma("unsubscriptions"),
      bounce: somma("softBounces") + somma("hardBounces"),
    };
  }
  const g = r.statistics?.globalStats;
  if (!g) return {};
  return {
    inviate: g.sent,
    consegnate: g.delivered,
    aperture: g.uniqueViews,
    click: g.uniqueClicks,
    disiscrizioni: g.unsubscriptions,
    bounce: (g.softBounces ?? 0) + (g.hardBounces ?? 0),
  };
}
