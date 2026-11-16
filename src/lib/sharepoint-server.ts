// COLLEGAMENTO A SHAREPOINT — gira SOLO sul server.
// Il CRM si presenta a Microsoft come applicazione (non come persona) usando
// i tre dati del file .env.local. Il segreto non esce mai da qui: il browser
// riceve solo l'elenco dei file.
//
// Perché il CRM veda qualcosa servono due cose, fatte una volta sola:
//  1. il permesso Sites.Selected sulla registrazione app (Entra ID);
//  2. la concessione su QUEL sito (chiamata a Graph /sites/{id}/permissions).
// Senza la seconda, Microsoft risponde "accesso negato" anche se il resto è
// a posto: è il caso più frequente quando qualcosa non funziona.

import { nomiSimili } from "@/lib/nomi-simili";

const GRAPH = "https://graph.microsoft.com/v1.0";

/** Il sito dedicato ai contratti. Si può cambiare da .env.local. */
export const SITO_CONTRATTI =
  process.env.SHAREPOINT_SITE_URL ??
  "https://scalaweborg.sharepoint.com/sites/SITOCRM";

/**
 * L'IDENTIFICATIVO del sito, quello coi tre pezzi separati da virgola.
 * Con `Sites.Selected` Microsoft NON lascia cercare il sito per indirizzo
 * (risponde "generalException"): bisogna chiederlo per id. Questo è l'id
 * del sito dei contratti, lo stesso usato per dargli il permesso.
 */
export const ID_SITO_CONTRATTI =
  process.env.SHAREPOINT_SITE_ID ??
  "scalaweborg.sharepoint.com,585d54df-e80d-47be-a97e-09020f752fd4,85d0d05b-c213-486a-a1eb-c96e77dbe484";

export type EsitoSharePoint<T> =
  | { ok: true; dati: T }
  | { ok: false; errore: string; dettaglio?: string };

// ── DUE APP, DUE MESTIERI (scelta dell'utente, sera del rientro) ────────
// «contratti» = l'app storica «CRM Scalaweb» → sito SITOCRM (modelli e
// PDF unico). «archivio» = l'app «CRM Scalaweb - Documenti Clienti» →
// sito DatiClienti (cartelle dei clienti). Tenant unico, credenziali
// separate e ben discriminate in .env.local: un domani si può unificare
// senza archeologia.
type AppMicrosoft = "contratti" | "archivio";

/** Il sito dell'ARCHIVIO CLIENTI (DatiClienti): l'id coi tre pezzi. */
export const ID_SITO_ARCHIVIO = process.env.SHAREPOINT_ARCHIVIO_SITE_ID ?? "";

function credenziali(app: AppMicrosoft) {
  if (app === "archivio") {
    return {
      tenant: process.env.MICROSOFT_TENANT_ID,
      client: process.env.MICROSOFT_ARCHIVIO_CLIENT_ID,
      segreto: process.env.MICROSOFT_ARCHIVIO_CLIENT_SECRET,
      nomi: [
        "MICROSOFT_TENANT_ID",
        "MICROSOFT_ARCHIVIO_CLIENT_ID",
        "MICROSOFT_ARCHIVIO_CLIENT_SECRET",
      ],
    };
  }
  return {
    tenant: process.env.MICROSOFT_TENANT_ID,
    client: process.env.MICROSOFT_CLIENT_ID,
    segreto: process.env.MICROSOFT_CLIENT_SECRET,
    nomi: [
      "MICROSOFT_TENANT_ID",
      "MICROSOFT_CLIENT_ID",
      "MICROSOFT_CLIENT_SECRET",
    ],
  };
}

/** Il gettone di accesso: vale un'ora, lo richiediamo a ogni chiamata. */
async function gettone(
  app: AppMicrosoft = "contratti",
): Promise<EsitoSharePoint<string>> {
  const c = credenziali(app);
  const buchi = c.nomi.filter(
    (n, i) => ![c.tenant, c.client, c.segreto][i],
  );
  if (buchi.length > 0) {
    return {
      ok: false,
      errore:
        app === "archivio"
          ? "Mancano le credenziali dell'app Archivio clienti in .env.local."
          : "Mancano le credenziali Microsoft nel file .env.local del progetto.",
      dettaglio: `Da compilare: ${buchi.join(", ")}`,
    };
  }

  const risposta = await fetch(
    `https://login.microsoftonline.com/${c.tenant}/oauth2/v2.0/token`,
    {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        client_id: c.client!,
        client_secret: c.segreto!,
        scope: "https://graph.microsoft.com/.default",
        grant_type: "client_credentials",
      }),
      cache: "no-store",
    },
  );

  const dati = (await risposta.json()) as {
    access_token?: string;
    error?: string;
    error_description?: string;
  };
  if (!risposta.ok || !dati.access_token) {
    return {
      ok: false,
      errore: "Microsoft non ha accettato le credenziali del CRM.",
      // il messaggio di Microsoft è lungo: si tiene solo la prima riga
      dettaglio: (dati.error_description ?? dati.error ?? "").split("\r\n")[0],
    };
  }
  return { ok: true, dati: dati.access_token };
}

/** Il gettone dell'app Archivio clienti, per chi scrive nel sito Dati
 *  Clienti da fuori di qui (la copia notturna, 21/10/2026). */
export async function gettoneArchivio(): Promise<EsitoSharePoint<string>> {
  return gettone("archivio");
}

async function chiedi<T>(
  token: string,
  percorso: string,
): Promise<EsitoSharePoint<T>> {
  const risposta = await fetch(`${GRAPH}${percorso}`, {
    headers: { Authorization: `Bearer ${token}` },
    cache: "no-store",
  });
  const dati = await risposta.json();
  if (!risposta.ok) {
    const codice = dati?.error?.code ?? String(risposta.status);
    return {
      ok: false,
      errore:
        codice === "accessDenied"
          ? "Il CRM è riconosciuto, ma non ha accesso a questo sito: manca la concessione su /sites/{id}/permissions."
          : `Microsoft ha risposto: ${codice}`,
      dettaglio: dati?.error?.message,
    };
  }
  return { ok: true, dati: dati as T };
}

export type FileSharePoint = {
  nome: string;
  /** dove sta dentro la raccolta, es. "- Contratti Matrici" */
  cartella?: string;
  dimensione?: number;
  modificato?: string;
  link?: string;
  /** l'identificativo del file, serve per scaricarlo */
  id?: string;
};

type VoceGraph = {
  id: string;
  name: string;
  size?: number;
  lastModifiedDateTime?: string;
  webUrl?: string;
  folder?: unknown;
};

/** Scarica un file per identificativo (i byte del .docx). */
export async function scaricaFile(
  idFile: string,
  idSito = ID_SITO_CONTRATTI,
): Promise<EsitoSharePoint<Uint8Array>> {
  const t = await gettone();
  if (!t.ok) return t;
  const r = await fetch(
    `${GRAPH}/sites/${idSito}/drive/items/${idFile}/content`,
    { headers: { Authorization: `Bearer ${t.dati}` }, cache: "no-store" },
  );
  if (!r.ok)
    return {
      ok: false,
      errore: `Non riesco a scaricare il modello (${r.status}).`,
    };
  return { ok: true, dati: new Uint8Array(await r.arrayBuffer()) };
}

/**
 * WORD → PDF col giro di SharePoint (serve la concessione WRITE, data e
 * collaudata la sera del rientro): si carica il file in una cartella
 * d'appoggio del sito («CRM-appoggio»), si chiede a Microsoft la versione
 * PDF e si cancella l'appoggio. I modelli veri non vengono mai toccati.
 */
export async function docxInPdf(
  nome: string,
  byte: Uint8Array,
  idSito = ID_SITO_CONTRATTI,
): Promise<EsitoSharePoint<Uint8Array>> {
  const t = await gettone();
  if (!t.ok) return t;
  const h = { Authorization: `Bearer ${t.dati}` };

  // nome unico: due generazioni insieme non si pestano i piedi
  const percorso = `CRM-appoggio/${crypto.randomUUID()}-${nome}`;
  const su = await fetch(
    `${GRAPH}/sites/${idSito}/drive/root:/${encodeURIComponent(percorso).replace(/%2F/g, "/")}:/content`,
    {
      method: "PUT",
      headers: {
        ...h,
        "Content-Type":
          "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      },
      body: new Uint8Array(byte),
      cache: "no-store",
    },
  );
  if (!su.ok) {
    return {
      ok: false,
      errore:
        su.status === 403
          ? "Il CRM non ha (più) il permesso di SCRITTURA sul sito SharePoint: senza, il PDF non si può generare."
          : `Caricamento del file d'appoggio non riuscito (${su.status}).`,
    };
  }
  const file = (await su.json()) as { id: string };

  try {
    const pdf = await fetch(
      `${GRAPH}/sites/${idSito}/drive/items/${file.id}/content?format=pdf`,
      { headers: h, cache: "no-store" },
    );
    if (!pdf.ok) {
      return {
        ok: false,
        errore: `Microsoft non è riuscito a convertire il documento in PDF (${pdf.status}).`,
      };
    }
    return { ok: true, dati: new Uint8Array(await pdf.arrayBuffer()) };
  } finally {
    // pulizia SEMPRE, anche se la conversione è andata male
    await fetch(`${GRAPH}/sites/${idSito}/drive/items/${file.id}`, {
      method: "DELETE",
      headers: h,
    }).catch(() => {});
  }
}

/**
 * Il modello giusto per il tipo di contratto. Si riconosce dal nome del
 * file: "…Rateale…" oppure "…Unatantum…". Così se un domani il file viene
 * rinominato o spostato in un'altra sottocartella lo si trova lo stesso.
 */
export async function modelloPerTipo(
  tipo: "rateale" | "una_tantum",
): Promise<EsitoSharePoint<{ nome: string; file: Uint8Array }>> {
  const elenco = await elencoModelli();
  if (!elenco.ok) return elenco;
  const cerca = tipo === "rateale" ? /rateale/i : /una\s*tantum/i;
  const trovato = elenco.dati.file.find(
    (f) => f.nome.toLowerCase().endsWith(".docx") && cerca.test(f.nome),
  );
  if (!trovato?.id)
    return {
      ok: false,
      errore:
        tipo === "rateale"
          ? "Su SharePoint non trovo il modello del contratto Rateale/Mensile."
          : "Su SharePoint non trovo il modello del contratto Una Tantum.",
      dettaglio: `File presenti: ${elenco.dati.file.map((f) => f.nome).join(", ") || "nessuno"}`,
    };
  const byte = await scaricaFile(trovato.id);
  if (!byte.ok) return byte;
  return { ok: true, dati: { nome: trovato.nome, file: byte.dati } };
}

/**
 * LA PROVA DELL'ARCHIVIO CLIENTI (DatiClienti, app separata): legge il
 * nome del sito e le cartelle nella radice della raccolta. Se risponde,
 * il cantiere delle cartelle automatiche può partire.
 */
export async function provaArchivio(): Promise<
  EsitoSharePoint<{ sito: string; cartelle: string[] }>
> {
  if (!ID_SITO_ARCHIVIO) {
    return {
      ok: false,
      errore:
        "Manca SHAREPOINT_ARCHIVIO_SITE_ID in .env.local: è l'identificativo del sito DatiClienti (i tre pezzi separati da virgole che escono dalla chiamata Graph).",
    };
  }
  const t = await gettone("archivio");
  if (!t.ok) return t;

  const info = await chiedi<{ displayName?: string }>(
    t.dati,
    `/sites/${ID_SITO_ARCHIVIO}?$select=displayName`,
  );
  if (!info.ok) return info;

  const radice = await chiedi<{ value: VoceGraph[] }>(
    t.dati,
    `/sites/${ID_SITO_ARCHIVIO}/drive/root/children`,
  );
  if (!radice.ok) return radice;

  return {
    ok: true,
    dati: {
      sito: info.dati.displayName ?? "DatiClienti",
      cartelle: radice.dati.value.filter((v) => v.folder).map((v) => v.name),
    },
  };
}

// ── L'ARCHIVIO AUTOMATICO DEI CLIENTI ───────────────────────────────────
// La raccolta «Progetti Attivi» di Dati Clienti: ogni cliente è una
// cartella nella radice. Il modello «A) Standard Cliente» (Condivisa con
// le sue sottocartelle + Interna) si COPIA e si rinomina col nome del
// cliente quando un preventivo passa ad «Accettato SÌ».
const RACCOLTA_CLIENTI = "Progetti Attivi";
const MODELLO_CLIENTE = "A) Standard Cliente";

/** I caratteri che SharePoint vieta nei nomi delle cartelle. */
export function nomeCartellaSicuro(nome: string): string {
  return nome
    .replace(/["*:<>?/\\|#%]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/\.+$/, "")
    .slice(0, 100);
}

/** L'id della raccolta «Progetti Attivi» (le raccolte del sito sono più
 *  d'una: la predefinita è vuota, i clienti stanno qui). */
async function raccoltaClienti(
  token: string,
): Promise<EsitoSharePoint<string>> {
  const r = await chiedi<{ value: { id: string; name: string }[] }>(
    token,
    `/sites/${ID_SITO_ARCHIVIO}/drives?$select=id,name`,
  );
  if (!r.ok) return r;
  const d = r.dati.value.find((x) => x.name === RACCOLTA_CLIENTI);
  if (!d) {
    return {
      ok: false,
      errore: `Sul sito Dati Clienti non trovo la raccolta «${RACCOLTA_CLIENTI}».`,
      dettaglio: `Raccolte presenti: ${r.dati.value.map((x) => x.name).join(", ")}`,
    };
  }
  return { ok: true, dati: d.id };
}

// ── LA CARTELLA È LEGATA ALL'AZIENDA COL SUO CODICE (13/10/2026) ────────
// Prima la cartella del cliente si ritrovava SOLO dal nome: rinominata
// l'azienda nel CRM (o la cartella su SharePoint), il preventivo accettato
// dopo ne creava una NUOVA — il caso Canobbio — e «scegli» nei PED non
// trovava più le grafiche. Ora l'azienda si ricorda l'id della sua
// cartella (colonne cartella_sp_*, blocco 87): con quello la si ritrova
// qualunque nome abbiano l'una o l'altra. Il nome serve solo la prima
// volta, per trovarla e collegarla.
export type CartellaCliente = { id: string; nome: string; url?: string };

type VoceCartella = {
  id: string;
  name: string;
  webUrl?: string;
  folder?: unknown;
  deleted?: unknown;
  parentReference?: { path?: string };
};

const comeCartella = (v: VoceCartella): CartellaCliente => ({
  id: v.id,
  nome: v.name,
  url: v.webUrl,
});

/** La cartella del cliente: dal codice se c'è (e se esiste ancora nella
 *  radice di Progetti Attivi), altrimenti dal nome. Null = non c'è. */
async function trovaCartella(
  token: string,
  drive: string,
  rif: { cartellaId?: string; nome?: string },
): Promise<CartellaCliente | null> {
  if (rif.cartellaId) {
    const r = await chiedi<VoceCartella>(
      token,
      `/drives/${drive}/items/${encodeURIComponent(rif.cartellaId)}?$select=id,name,webUrl,folder,deleted,parentReference`,
    );
    // nel cestino o spostata fuori dalla radice: non vale più
    if (
      r.ok &&
      r.dati.folder &&
      !r.dati.deleted &&
      (r.dati.parentReference?.path ?? "").replace(/\/$/, "").endsWith("root:")
    )
      return comeCartella(r.dati);
  }
  const nome = nomeCartellaSicuro(rif.nome ?? "");
  if (!nome) return null;
  const r = await chiedi<VoceCartella>(
    token,
    `/drives/${drive}/root:/${encodeURIComponent(nome)}?$select=id,name,webUrl,folder`,
  );
  return r.ok && r.dati.folder ? comeCartella(r.dati) : null;
}

/** Tutte le cartelle dei clienti (la radice di Progetti Attivi), senza i
 *  modelli («A) Standard Cliente»…). */
async function tutteLeCartelle(
  token: string,
  drive: string,
): Promise<CartellaCliente[]> {
  const out: CartellaCliente[] = [];
  let pagina: string | null =
    `/drives/${drive}/root/children?$select=id,name,webUrl,folder&$top=999`;
  while (pagina) {
    const r: EsitoSharePoint<{
      value: VoceCartella[];
      "@odata.nextLink"?: string;
    }> = await chiedi(token, pagina);
    if (!r.ok) break;
    out.push(
      ...r.dati.value
        .filter((v) => v.folder && !/^[A-Z]\)\s/.test(v.name))
        .map(comeCartella),
    );
    const dopo: string | undefined = r.dati["@odata.nextLink"];
    pagina = dopo ? dopo.replace(GRAPH, "") : null;
  }
  return out.sort((a, b) => a.nome.localeCompare(b.nome, "it"));
}

/** Le cartelle che somigliano al nome (es. «Leomec» per «Leo Mec»). */
async function cartelleSimili(
  token: string,
  drive: string,
  nome: string,
): Promise<CartellaCliente[]> {
  const tutte = await tutteLeCartelle(token, drive);
  return nomiSimili(
    nome,
    tutte.map((c) => c.nome),
  )
    .map((n) => tutte.find((c) => c.nome === n))
    .filter((c): c is CartellaCliente => !!c);
}

/** Per la scheda dell'azienda: la sua cartella, oppure le simili. */
export async function cercaCartellaCliente(rif: {
  cartellaId?: string;
  nome?: string;
}): Promise<
  EsitoSharePoint<{ cartella?: CartellaCliente; simili: CartellaCliente[] }>
> {
  const t = await gettone("archivio");
  if (!t.ok) return t;
  const drive = await raccoltaClienti(t.dati);
  if (!drive.ok) return drive;
  const cartella = await trovaCartella(t.dati, drive.dati, rif);
  if (cartella) return { ok: true, dati: { cartella, simili: [] } };
  return {
    ok: true,
    dati: { simili: await cartelleSimili(t.dati, drive.dati, rif.nome ?? "") },
  };
}

/** RINOMINA LA CARTELLA (13/10/2026): solo quando, rinominando l'azienda,
 *  si sceglie «Rinomina anche la cartella». Torna la cartella col nome e
 *  l'indirizzo nuovi (il CRM ci riporta i link salvati). */
export async function rinominaCartellaCliente(
  cartellaId: string,
  nuovoNome: string,
): Promise<EsitoSharePoint<CartellaCliente>> {
  const nome = nomeCartellaSicuro(nuovoNome);
  if (!nome) return { ok: false, errore: "Il nome nuovo è vuoto." };
  const t = await gettone("archivio");
  if (!t.ok) return t;
  const drive = await raccoltaClienti(t.dati);
  if (!drive.ok) return drive;
  const r = await fetch(
    `${GRAPH}/drives/${drive.dati}/items/${encodeURIComponent(cartellaId)}?$select=id,name,webUrl`,
    {
      method: "PATCH",
      headers: {
        Authorization: `Bearer ${t.dati}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ name: nome }),
      cache: "no-store",
    },
  );
  if (r.status === 409)
    return {
      ok: false,
      errore: `Su SharePoint c'è già una cartella «${nome}»: la cartella è rimasta col nome di prima.`,
    };
  if (!r.ok)
    return {
      ok: false,
      errore: `SharePoint non ha rinominato la cartella (${r.status}): è rimasta col nome di prima.`,
    };
  const v = (await r.json()) as VoceCartella;
  return { ok: true, dati: comeCartella(v) };
}

/** Per «Cambia cartella» nella scheda: l'elenco completo da cui scegliere. */
/** Un report mensile nella cartella «Brief e Report» del cliente. */
export type ReportCliente = { nome: string; modificato?: string; link?: string };

/**
 * I REPORT DEI CLIENTI (16/11/2026, la «Situazione del cliente»): per ogni
 * cartella cliente l'elenco dei file in Condivisa/Brief e Report — solo
 * nomi e date, SOLA LETTURA. Serve ad accorgersi che è arrivato un report
 * nuovo da leggere. Una cartella senza «Brief e Report» torna vuota.
 */
export async function reportDeiClienti(
  cartellaIds: string[],
): Promise<EsitoSharePoint<Record<string, ReportCliente[]>>> {
  const t = await gettone("archivio");
  if (!t.ok) return t;
  const drive = await raccoltaClienti(t.dati);
  if (!drive.ok) return drive;
  const out: Record<string, ReportCliente[]> = {};
  // 8 cartelle alla volta: con 30 clienti risponde in pochi secondi
  for (let k = 0; k < cartellaIds.length; k += 8) {
    await Promise.all(
      cartellaIds.slice(k, k + 8).map(async (id) => {
        const r = await chiedi<{ value: VoceGraph[] }>(
          t.dati,
          `/drives/${drive.dati}/items/${encodeURIComponent(id)}:/Condivisa/${encodeURIComponent("Brief e Report")}:/children?$select=name,lastModifiedDateTime,webUrl,folder&$top=500`,
        );
        out[id] = r.ok
          ? r.dati.value
              .filter((x) => !x.folder && /\.pdf$/i.test(x.name))
              .map((x) => ({ nome: x.name, modificato: x.lastModifiedDateTime, link: x.webUrl }))
          : [];
      }),
    );
  }
  return { ok: true, dati: out };
}

export async function elencoCartelleClienti(): Promise<
  EsitoSharePoint<CartellaCliente[]>
> {
  const t = await gettone("archivio");
  if (!t.ok) return t;
  const drive = await raccoltaClienti(t.dati);
  if (!drive.ok) return drive;
  return { ok: true, dati: await tutteLeCartelle(t.dati, drive.dati) };
}

/**
 * La cartella del cliente al preventivo accettato:
 *  · c'è quella collegata (o una col nome esatto) → si riusa;
 *  · non c'è, ma ce ne sono di SIMILI → NON si crea niente: torna l'elenco
 *    e chi ha accettato sceglie (collega quella, oppure «creane una nuova»);
 *  · non c'è niente di simile, o si è chiesto `nuova` → si COPIA il modello
 *    «A) Standard Cliente» col nome del cliente.
 */
export async function creaCartellaCliente(
  nomeCliente: string,
  opz: { cartellaId?: string; nuova?: boolean } = {},
): Promise<
  EsitoSharePoint<{
    cartella?: CartellaCliente;
    creata: boolean;
    simili?: CartellaCliente[];
  }>
> {
  if (!ID_SITO_ARCHIVIO) {
    return {
      ok: false,
      errore: "Manca SHAREPOINT_ARCHIVIO_SITE_ID in .env.local.",
    };
  }
  const nome = nomeCartellaSicuro(nomeCliente);
  if (!nome) return { ok: false, errore: "Il nome del cliente è vuoto." };

  const t = await gettone("archivio");
  if (!t.ok) return t;
  const drive = await raccoltaClienti(t.dati);
  if (!drive.ok) return drive;
  const h = { Authorization: `Bearer ${t.dati}` };

  // c'è già? allora si riusa (niente doppioni ai ri-«Accettato»)
  const gia = await trovaCartella(t.dati, drive.dati, {
    cartellaId: opz.cartellaId,
    nome: nomeCliente,
  });
  if (gia) return { ok: true, dati: { cartella: gia, creata: false } };

  // non c'è col nome esatto: prima di crearne una, quelle che somigliano
  if (!opz.nuova) {
    const simili = await cartelleSimili(t.dati, drive.dati, nomeCliente);
    if (simili.length > 0) return { ok: true, dati: { creata: false, simili } };
  }

  // il modello da copiare
  const rModello = await fetch(
    `${GRAPH}/drives/${drive.dati}/root:/${encodeURIComponent(MODELLO_CLIENTE)}?$select=id`,
    { headers: h, cache: "no-store" },
  );
  if (!rModello.ok) {
    return {
      ok: false,
      errore: `Non trovo il modello «${MODELLO_CLIENTE}» nella raccolta «${RACCOLTA_CLIENTI}».`,
    };
  }
  const modello = (await rModello.json()) as { id: string };

  const rRadice = await fetch(`${GRAPH}/drives/${drive.dati}/root?$select=id`, {
    headers: h,
    cache: "no-store",
  });
  const radice = (await rRadice.json()) as { id: string };

  // la copia è ASINCRONA: Microsoft risponde "accettato" e lavora dietro
  const rCopia = await fetch(
    `${GRAPH}/drives/${drive.dati}/items/${modello.id}/copy`,
    {
      method: "POST",
      headers: { ...h, "Content-Type": "application/json" },
      body: JSON.stringify({
        parentReference: { driveId: drive.dati, id: radice.id },
        name: nome,
      }),
      cache: "no-store",
    },
  );
  if (rCopia.status !== 202 && !rCopia.ok) {
    return {
      ok: false,
      errore: `La copia del modello non è partita (${rCopia.status}).`,
    };
  }
  // si aspetta che la cartella nuova esista (di solito 2-5 secondi)
  for (let i = 0; i < 25; i++) {
    await new Promise((ok) => setTimeout(ok, 1000));
    const c = await trovaCartella(t.dati, drive.dati, { nome: nomeCliente });
    if (c) return { ok: true, dati: { cartella: c, creata: true } };
  }
  return {
    ok: false,
    errore:
      "La copia del modello è partita ma la cartella non è ancora comparsa: riprova tra un momento.",
  };
}

/** Deposita un file dentro la cartella del cliente (es. in
 *  «Condivisa/Documenti»), trovata col suo CODICE. Sovrascrive se esiste
 *  già con lo stesso nome; le sottocartelle mancanti le crea Microsoft. */
export async function depositaFileCliente(
  cartellaId: string,
  sottoPercorso: string,
  nomeFile: string,
  byte: Uint8Array,
  tipo = "application/pdf",
): Promise<EsitoSharePoint<{ url?: string }>> {
  const t = await gettone("archivio");
  if (!t.ok) return t;
  const drive = await raccoltaClienti(t.dati);
  if (!drive.ok) return drive;

  const percorso = [
    ...sottoPercorso.split("/").filter(Boolean),
    nomeCartellaSicuro(nomeFile),
  ]
    .map((p) => encodeURIComponent(p))
    .join("/");
  const r = await fetch(
    `${GRAPH}/drives/${drive.dati}/items/${encodeURIComponent(cartellaId)}:/${percorso}:/content`,
    {
      method: "PUT",
      headers: { Authorization: `Bearer ${t.dati}`, "Content-Type": tipo },
      body: new Uint8Array(byte),
      cache: "no-store",
    },
  );
  if (!r.ok) {
    return {
      ok: false,
      errore: `Deposito del file non riuscito (${r.status}).`,
    };
  }
  const v = (await r.json()) as { webUrl?: string };
  return { ok: true, dati: { url: v.webUrl } };
}

// ── I CONTENUTI GRAFICI DEI PIANI EDITORIALI ────────────────────────────
// La cartella concordata con l'utente (23/08/2026): dentro la cartella del
// cliente, «Condivisa/Piani Mensili/Contenuti grafici definitivi piani»
// (già presente nel modello «A) Standard Cliente», quindi in ogni cartella
// creata dal CRM). Il CRM la LEGGE e mostra le anteprime nella scheda del
// piano: le miniature le prepara Microsoft (indirizzi a tempo, ~1 ora),
// i file NON entrano nel CRM.
const CARTELLA_CONTENUTI =
  "Condivisa/Piani Mensili/Contenuti grafici definitivi piani";

type VoceContenuto = {
  name: string;
  webUrl?: string;
  lastModifiedDateTime?: string;
  folder?: unknown;
  file?: { mimeType?: string };
  thumbnails?: { large?: { url?: string } }[];
};

/**
 * IL NUOVO «SCEGLI» DEI PED (16/10/2026, risposte di Kristal): non più
 * tutti i file in un mucchio, ma UNA cartella alla volta, come in
 * SharePoint. Si parte dalla cartella dell'anno della riga («2026»), si
 * entra nei mesi e nei caroselli; le voci tornano con il tipo (immagine,
 * video, pdf) e la miniatura grande di Microsoft.
 * `baseId` = la cartella «Contenuti grafici definitivi piani» già trovata
 * la prima volta: le volte dopo si salta la ricerca del cliente.
 */
export type VoceContenuti = {
  nome: string;
  cartella: boolean;
  link?: string;
  miniatura?: string;
  tipo?: "immagine" | "video" | "pdf" | "altro";
  /** per le cartelle: quanti elementi contiene */
  quanti?: number;
};

type VoceContenutiGraph = VoceContenuto & {
  folder?: { childCount?: number };
};

const tipoDelFile = (v: VoceContenutiGraph): VoceContenuti["tipo"] => {
  const mime = v.file?.mimeType ?? "";
  if (mime.startsWith("image/")) return "immagine";
  if (mime.startsWith("video/")) return "video";
  if (mime === "application/pdf" || /\.pdf$/i.test(v.name)) return "pdf";
  if (/\.(jpe?g|png|gif|webp|heic)$/i.test(v.name)) return "immagine";
  if (/\.(mp4|mov|m4v|avi|webm)$/i.test(v.name)) return "video";
  return "altro";
};

export async function sfogliaContenutiPiano(rif: {
  cliente: string;
  cartellaId?: string;
  baseId?: string;
  percorso: string[];
  /** alla prima apertura: l'anno della riga, si entra nella sua cartella */
  anno?: string;
}): Promise<
  EsitoSharePoint<{
    baseId: string;
    percorso: string[];
    cartellaUrl?: string;
    voci: VoceContenuti[];
    /** la cartella del cliente, quando è stata cercata (il CRM la collega) */
    cartella?: CartellaCliente;
  }>
> {
  const t = await gettone("archivio");
  if (!t.ok) return t;
  const drive = await raccoltaClienti(t.dati);
  if (!drive.ok) return drive;

  // la cartella dei contenuti: già nota, o cercata come prima
  let baseId = rif.baseId;
  let cartella: CartellaCliente | undefined;
  if (baseId) {
    const r = await chiedi<{ id: string; folder?: unknown }>(
      t.dati,
      `/drives/${drive.dati}/items/${encodeURIComponent(baseId)}?$select=id,folder`,
    );
    if (!r.ok || !r.dati.folder) baseId = undefined;
  }
  if (!baseId) {
    const r = await contenutiBase(t.dati, drive.dati, rif.cliente, rif.cartellaId);
    if (!r.ok) return r;
    baseId = r.dati.id;
    cartella = r.dati.cliente;
  }

  // niente scherzi nel percorso: segmenti semplici, profondità limitata
  let percorso = rif.percorso
    .filter((p) => p && !p.includes("/") && !p.includes(".."))
    .slice(0, 8);

  const SELECT =
    "$select=name,webUrl,folder,file&$expand=thumbnails($select=large)&$top=500";
  const leggi = (sotto: string[]) =>
    chiedi<{ value: VoceContenutiGraph[] }>(
      t.dati,
      sotto.length > 0
        ? `/drives/${drive.dati}/items/${baseId}:/${sotto.map(encodeURIComponent).join("/")}:/children?${SELECT}`
        : `/drives/${drive.dati}/items/${baseId}/children?${SELECT}`,
    );

  let r = await leggi(percorso);
  // la prima apertura: dentro la cartella dell'anno, se c'è («2026», o un
  // nome che lo contiene come «Social 2026»)
  if (r.ok && percorso.length === 0 && rif.anno) {
    const anni = r.dati.value.filter((v) => v.folder);
    const anno =
      anni.find((v) => v.name.trim() === rif.anno) ??
      anni.find((v) => v.name.includes(rif.anno!));
    if (anno) {
      const dentro = await leggi([anno.name]);
      if (dentro.ok) {
        percorso = [anno.name];
        r = dentro;
      }
    }
  }
  // una cartella sparita (rinominata nel frattempo): si torna all'inizio
  if (!r.ok && percorso.length > 0) {
    percorso = [];
    r = await leggi([]);
  }
  if (!r.ok) return r;

  // l'indirizzo della cartella dove si è, per «apri in SharePoint»
  const qui = await chiedi<{ webUrl?: string }>(
    t.dati,
    percorso.length > 0
      ? `/drives/${drive.dati}/items/${baseId}:/${percorso.map(encodeURIComponent).join("/")}?$select=webUrl`
      : `/drives/${drive.dati}/items/${baseId}?$select=webUrl`,
  );

  const voci: VoceContenuti[] = r.dati.value.map((v) =>
    v.folder
      ? {
          nome: v.name,
          cartella: true,
          link: v.webUrl,
          quanti: v.folder.childCount,
        }
      : {
          nome: v.name,
          cartella: false,
          link: v.webUrl,
          miniatura: v.thumbnails?.[0]?.large?.url,
          tipo: tipoDelFile(v),
        },
  );

  return {
    ok: true,
    dati: {
      baseId,
      percorso,
      cartellaUrl: qui.ok ? qui.dati.webUrl : undefined,
      voci,
      cartella,
    },
  };
}

/** La cartella «Contenuti grafici definitivi piani» del cliente (dentro
 *  la Condivisa del modello o una storica numerata). */
async function contenutiBase(
  token: string,
  drive: string,
  nomeCliente: string,
  cartellaId?: string,
): Promise<EsitoSharePoint<{ id: string; cliente: CartellaCliente }>> {
  const cliente = await trovaCartella(token, drive, {
    cartellaId,
    nome: nomeCliente,
  });
  if (!cliente) {
    return {
      ok: false,
      errore: `Su Progetti Attivi non trovo la cartella di «${nomeCliente}»: collegala dalla scheda dell'azienda (Cartella SharePoint).`,
    };
  }
  const dentro = CARTELLA_CONTENUTI.split("/").slice(1).map(encodeURIComponent).join("/");
  const condivise = ["Condivisa"];
  const figlie = await chiedi<{ value: VoceCartella[] }>(
    token,
    `/drives/${drive}/items/${cliente.id}/children?$select=name,folder&$top=200`,
  );
  if (figlie.ok)
    condivise.push(
      ...figlie.dati.value
        .filter((v) => v.folder && v.name !== "Condivisa" && /^\s*\d+\s*[.)_-]?\s*condivisa\s*$/i.test(v.name))
        .map((v) => v.name),
    );
  for (const nome of condivise) {
    const r = await chiedi<{ id: string }>(
      token,
      `/drives/${drive}/items/${cliente.id}:/${encodeURIComponent(nome)}/${dentro}?$select=id`,
    );
    if (r.ok) return { ok: true, dati: { id: r.dati.id, cliente } };
  }
  return {
    ok: false,
    errore: `Nella cartella «${cliente.nome}» su Progetti Attivi non trovo «${CARTELLA_CONTENUTI}».`,
  };
}

/**
 * SFOGLIA L'ARCHIVIO CLIENTI (25/08/2026): l'elenco di una cartella della
 * raccolta «Progetti Attivi» — sottocartelle e file, ognuno col suo link.
 * Serve alla maschera «Collega documento»: si naviga DENTRO al CRM e un
 * click sul file compila il collegamento da solo, senza copiare niente.
 */
export type VoceArchivio = {
  nome: string;
  cartella: boolean;
  link?: string;
  modificato?: string;
};

export async function sfogliaArchivio(
  percorso: string[],
): Promise<EsitoSharePoint<{ voci: VoceArchivio[] }>> {
  const t = await gettone("archivio");
  if (!t.ok) return t;
  const drive = await raccoltaClienti(t.dati);
  if (!drive.ok) return drive;
  // niente scherzi nel percorso: segmenti semplici, profondità limitata
  const pulito = percorso
    .filter((p) => p && !p.includes("/") && !p.includes(".."))
    .slice(0, 12);
  const base =
    pulito.length > 0
      ? `root:/${pulito.map(encodeURIComponent).join("/")}:`
      : "root";
  const r = await chiedi<{
    value: {
      name: string;
      webUrl?: string;
      folder?: unknown;
      lastModifiedDateTime?: string;
    }[];
  }>(
    t.dati,
    `/drives/${drive.dati}/${base}/children?$select=name,webUrl,folder,file,lastModifiedDateTime&$top=200`,
  );
  if (!r.ok) return r;
  const voci: VoceArchivio[] = r.dati.value
    .map((v) => ({
      nome: v.name,
      cartella: !!v.folder,
      link: v.webUrl,
      modificato: v.lastModifiedDateTime,
    }))
    .sort((a, b) =>
      a.cartella === b.cartella
        ? a.nome.localeCompare(b.nome)
        : a.cartella
          ? -1
          : 1,
    );
  return { ok: true, dati: { voci } };
}

/**
 * LA MINIATURA DIETRO A UN LINK SHAREPOINT (24/08/2026, per i report dei
 * contenuti dei piani): dato l'indirizzo di un file su SharePoint, Graph lo
 * risolve con l'API «shares» e risponde con l'indirizzo (a tempo, ~1 ora)
 * della miniatura pronta. Sola lettura, funziona per i file che l'app
 * «archivio» può vedere.
 */
export async function miniaturaDaLink(
  link: string,
): Promise<EsitoSharePoint<{ url: string }>> {
  const t = await gettone("archivio");
  if (!t.ok) return t;
  // la codifica «u!» dell'API shares: base64 senza padding, con -_ al
  // posto di +/
  const codificato =
    "u!" +
    Buffer.from(link, "utf8")
      .toString("base64")
      .replace(/\+/g, "-")
      .replace(/\//g, "_")
      .replace(/=+$/, "");
  const r = await chiedi<{
    value: { large?: { url?: string }; medium?: { url?: string } }[];
  }>(t.dati, `/shares/${codificato}/driveItem/thumbnails?$select=large,medium`);
  if (!r.ok) return r;
  const url = r.dati.value?.[0]?.large?.url ?? r.dati.value?.[0]?.medium?.url;
  if (!url) {
    return { ok: false, errore: "Questo file non ha una miniatura." };
  }
  return { ok: true, dati: { url } };
}

/** I file (e le cartelle) della raccolta Documenti del sito dei contratti. */
export async function elencoModelli(
  idSito = ID_SITO_CONTRATTI,
): Promise<EsitoSharePoint<{ sito: string; file: FileSharePoint[] }>> {
  const t = await gettone();
  if (!t.ok) return t;

  const info = await chiedi<{ id: string; displayName?: string }>(
    t.dati,
    `/sites/${idSito}`,
  );
  if (!info.ok) return info;

  // I modelli possono stare in una sottocartella (da noi: "- Contratti
  // Matrici"): si guarda la radice e si entra nelle cartelle che si trovano.
  const trovati: FileSharePoint[] = [];
  const leggi = async (
    percorso: string,
    dentro: string | undefined,
  ): Promise<string | null> => {
    const r = await chiedi<{ value: VoceGraph[] }>(t.dati, percorso);
    if (!r.ok) return r.errore;
    for (const v of r.dati.value) {
      if (v.folder) {
        // una sola discesa: basta per com'è organizzata la cartella
        if (!dentro)
          await leggi(
            `/sites/${info.dati.id}/drive/items/${v.id}/children`,
            v.name,
          );
        continue;
      }
      trovati.push({
        nome: v.name,
        cartella: dentro,
        dimensione: v.size,
        modificato: v.lastModifiedDateTime,
        link: v.webUrl,
        id: v.id,
      });
    }
    return null;
  };

  const errore = await leggi(
    `/sites/${info.dati.id}/drive/root/children`,
    undefined,
  );
  if (errore) return { ok: false, errore };

  return {
    ok: true,
    dati: {
      sito: info.dati.displayName ?? SITO_CONTRATTI,
      file: trovati,
    },
  };
}
