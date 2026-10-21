// 💾 LA COPIA NOTTURNA (21/10/2026, S3 del piano di sicurezza).
//
// Oggi i dati stanno solo su Supabase (che fa il suo backup giornaliero,
// ma in mano loro e mai provato). Ogni notte qui:
//   1. si leggono TUTTE le tabelle del database (più l'elenco degli
//      utenti: id, email, ruoli — le password non le ha nessuno);
//   2. si fa un file solo, compresso (gzip) e CIFRATO (AES-256-GCM) con la
//      chiave BACKUP_CHIAVE, che sta solo in Vercel e in mano a Scalaweb;
//   3. si deposita su SharePoint, sito Dati Clienti › Documenti condivisi ›
//      «Backup CRM»;
//   4. si tengono gli ultimi 30 giorni più la prima copia di ogni mese per
//      un anno; le altre si cancellano (solo i file della copia notturna).
// Il file: "CRMBK1" + iv (12 byte) + tag (16 byte) + dati cifrati.
// Per riaprirlo: scripts/apri-backup.mjs con la stessa chiave.
import { createCipheriv, randomBytes } from "node:crypto";
import { gzipSync } from "node:zlib";
import { createClient } from "@supabase/supabase-js";
import { gettoneArchivio } from "@/lib/sharepoint-server";

const GRAPH = "https://graph.microsoft.com/v1.0";
/** Dati Clienti › Documenti condivisi (la libreria vuota scelta il 21/10) */
const LIBRERIA = "b!ptVwRx3sEkS0Jo-3QVEW7qDXBRLdDLZOg-FbC5Iq-0mRCPUpIlFqSpSFotugInC7";
const CARTELLA = "Backup CRM";
const PREFISSO = "crm-backup-";
const MAGIA = Buffer.from("CRMBK1");
const GIORNI_TENUTI = 30;
const MESI_TENUTI = 12;

export type EsitoBackup = {
  ok: boolean;
  file?: string;
  byte?: number;
  tabelle?: number;
  righe?: number;
  utenti?: number;
  tolti?: string[];
  errore?: string;
};

/** Le tabelle che il database espone (dal suo indice OpenAPI). */
async function elencoTabelle(url: string, chiave: string): Promise<string[]> {
  const r = await fetch(`${url}/rest/v1/`, {
    headers: { apikey: chiave, Authorization: `Bearer ${chiave}` },
    cache: "no-store",
  });
  if (!r.ok) throw new Error(`indice del database: ${r.status}`);
  const j = (await r.json()) as { paths?: Record<string, unknown> };
  return Object.keys(j.paths ?? {})
    .filter((p) => p !== "/" && !p.startsWith("/rpc/"))
    .map((p) => p.slice(1))
    .sort();
}

/** Tutte le righe di una tabella, a pagine da mille. */
async function tutteLeRighe(url: string, chiave: string, tabella: string) {
  const righe: unknown[] = [];
  for (let da = 0; ; da += 1000) {
    const r = await fetch(`${url}/rest/v1/${encodeURIComponent(tabella)}?select=*`, {
      headers: {
        apikey: chiave,
        Authorization: `Bearer ${chiave}`,
        Range: `${da}-${da + 999}`,
      },
      cache: "no-store",
    });
    if (!r.ok && r.status !== 206) throw new Error(`${tabella}: ${r.status}`);
    const pagina = (await r.json()) as unknown[];
    righe.push(...pagina);
    if (pagina.length < 1000) return righe;
  }
}

/** Cifra con la chiave della copia (32 byte in base64). */
export function cifraBackup(dati: Buffer, chiaveB64: string): Buffer {
  const chiave = Buffer.from(chiaveB64, "base64");
  if (chiave.length !== 32) throw new Error("BACKUP_CHIAVE non è di 32 byte");
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", chiave, iv);
  const corpo = Buffer.concat([c.update(dati), c.final()]);
  return Buffer.concat([MAGIA, iv, c.getAuthTag(), corpo]);
}

async function graph(token: string, percorso: string, init?: RequestInit) {
  return fetch(`${GRAPH}${percorso}`, {
    ...init,
    headers: { Authorization: `Bearer ${token}`, ...(init?.headers ?? {}) },
    cache: "no-store",
  });
}

/** Deposita il file nella cartella, a pezzi (vale per qualunque misura). */
async function deposita(token: string, nome: string, file: Buffer) {
  const percorso = encodeURIComponent(`${CARTELLA}/${nome}`).replace(/%2F/g, "/");
  const s = await graph(token, `/drives/${LIBRERIA}/root:/${percorso}:/createUploadSession`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ item: { "@microsoft.graph.conflictBehavior": "replace" } }),
  });
  const sessione = (await s.json()) as { uploadUrl?: string; error?: { message?: string } };
  if (!s.ok || !sessione.uploadUrl)
    throw new Error(`SharePoint non apre il caricamento: ${sessione.error?.message ?? s.status}`);
  const PEZZO = 320 * 1024 * 16; // 5 MB, multiplo di 320 KB come vuole Microsoft
  for (let da = 0; da < file.length; da += PEZZO) {
    const pezzo = file.subarray(da, Math.min(da + PEZZO, file.length));
    const r = await fetch(sessione.uploadUrl, {
      method: "PUT",
      headers: {
        "Content-Length": String(pezzo.length),
        "Content-Range": `bytes ${da}-${da + pezzo.length - 1}/${file.length}`,
      },
      body: new Uint8Array(pezzo),
    });
    if (!r.ok) throw new Error(`SharePoint ha rifiutato un pezzo del file: ${r.status}`);
  }
}

/** Quali copie tenere: le ultime 30 giornate + la prima di ogni mese per un anno. */
export function daTogliere(nomi: string[], oggi: Date): string[] {
  const conData = nomi
    .map((n) => ({ n, d: /^crm-backup-(\d{4}-\d{2}-\d{2})\.bin$/.exec(n)?.[1] }))
    .filter((x): x is { n: string; d: string } => !!x.d)
    .sort((a, b) => a.d.localeCompare(b.d));
  const limiteGiorni = new Date(oggi.getTime() - GIORNI_TENUTI * 86400_000).toISOString().slice(0, 10);
  const limiteMesi = new Date(oggi.getFullYear(), oggi.getMonth() - MESI_TENUTI, 1).toISOString().slice(0, 7);
  const primaDelMese = new Set<string>();
  const visti = new Set<string>();
  for (const x of conData) {
    const mese = x.d.slice(0, 7);
    if (!visti.has(mese)) {
      visti.add(mese);
      if (mese >= limiteMesi) primaDelMese.add(x.n);
    }
  }
  return conData.filter((x) => x.d < limiteGiorni && !primaDelMese.has(x.n)).map((x) => x.n);
}

/** LA COPIA: legge, impacchetta, cifra, deposita, fa pulizia. */
export async function faiBackup(adesso = new Date()): Promise<EsitoBackup> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const chiaveDb = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const chiaveBackup = process.env.BACKUP_CHIAVE;
  if (!url || !chiaveDb) return { ok: false, errore: "Database non configurato" };
  if (!chiaveBackup) return { ok: false, errore: "Manca BACKUP_CHIAVE nelle impostazioni" };

  try {
    // 1. tutte le tabelle
    const nomi = await elencoTabelle(url, chiaveDb);
    const tabelle: Record<string, unknown[]> = {};
    let righe = 0;
    for (const t of nomi) {
      tabelle[t] = await tutteLeRighe(url, chiaveDb, t);
      righe += tabelle[t].length;
    }
    // …e gli utenti (senza password: nessuno le ha, nemmeno Supabase in chiaro)
    const db = createClient(url, chiaveDb, { auth: { autoRefreshToken: false, persistSession: false } });
    const utenti: unknown[] = [];
    for (let pagina = 1; pagina < 50; pagina++) {
      const { data, error } = await db.auth.admin.listUsers({ page: pagina, perPage: 200 });
      if (error) throw new Error(`utenti: ${error.message}`);
      utenti.push(
        ...data.users.map((u) => ({
          id: u.id,
          email: u.email,
          creato_at: u.created_at,
          app_metadata: u.app_metadata,
          user_metadata: u.user_metadata,
        })),
      );
      if (data.users.length < 200) break;
    }

    // 2. un file solo, compresso e cifrato
    const giorno = adesso.toISOString().slice(0, 10);
    const pacco = {
      versione: 1,
      creatoAt: adesso.toISOString(),
      database: url,
      conteggi: Object.fromEntries(nomi.map((t) => [t, tabelle[t].length])),
      tabelle,
      utenti,
    };
    const file = cifraBackup(gzipSync(Buffer.from(JSON.stringify(pacco))), chiaveBackup);
    const nome = `${PREFISSO}${giorno}.bin`;

    // 3. su SharePoint
    const g = await gettoneArchivio();
    if (!g.ok) return { ok: false, errore: g.errore };
    await deposita(g.dati, nome, file);

    // 4. la pulizia (solo i file della copia notturna)
    const elenco = await graph(
      g.dati,
      `/drives/${LIBRERIA}/root:/${encodeURIComponent(CARTELLA)}:/children?$select=id,name&$top=999`,
    );
    const presenti = ((await elenco.json()) as { value?: { id: string; name: string }[] }).value ?? [];
    const via = daTogliere(presenti.map((x) => x.name), adesso);
    for (const n of via) {
      const f = presenti.find((x) => x.name === n);
      if (f) await graph(g.dati, `/drives/${LIBRERIA}/items/${f.id}`, { method: "DELETE" });
    }

    return { ok: true, file: nome, byte: file.length, tabelle: nomi.length, righe, utenti: utenti.length, tolti: via };
  } catch (e) {
    return { ok: false, errore: e instanceof Error ? e.message : String(e) };
  }
}
