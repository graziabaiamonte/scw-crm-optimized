// 💾 CARICA UNA COPIA NOTTURNA in un database (21/10/2026, prova di
// ripristino S3). Apre il file con la chiave, SVUOTA le tabelle del
// database di destinazione e ci carica tutte le righe (vincoli e trigger
// sospesi durante il carico), poi rilegge e confronta riga per riga.
//
//   RIPRISTINO_CONN="postgresql://…"  RIPRISTINO_URL="https://xxx.supabase.co"
//   RIPRISTINO_KEY="<service_role del DB di destinazione>"
//   node scripts/carica-backup.mjs <file .bin> <BACKUP_CHIAVE>
//
// La copia si scarica da SharePoint: Dati Clienti › Documenti condivisi ›
// Backup CRM. Serve il pacchetto `pg`.
// ⚠️ SVUOTA il database di destinazione: usarlo sul CRM in uso solo in un
// disastro vero, deciso dalla Proprietà. Provato il 21/10 su un progetto di
// prova: 65 tabelle identiche riga per riga, 15.972 righe.
import pg from "pg";
import fs from "node:fs";
import { createDecipheriv } from "node:crypto";
import { gunzipSync } from "node:zlib";

const [file, chiave] = process.argv.slice(2);
const { RIPRISTINO_CONN: conn, RIPRISTINO_URL: url, RIPRISTINO_KEY: key } = process.env;
if (!file || !chiave || !conn || !url || !key)
  throw new Error("Uso: RIPRISTINO_CONN=… RIPRISTINO_URL=… RIPRISTINO_KEY=… node scripts/carica-backup.mjs <file> <chiave>");

// 🧪 (10/12/2026) Sul branch «optimized-structure» si lavora solo sul
// database di prova: lo script si ferma se la connessione non è quella.
const PROGETTO_DI_PROVA = "qqwqrbqkvuarlbzovqcv";
if (!conn.includes(PROGETTO_DI_PROVA) || new URL(url).hostname !== `${PROGETTO_DI_PROVA}.supabase.co`)
  throw new Error(`Su questo branch RIPRISTINO_CONN e RIPRISTINO_URL devono puntare al database di prova (${PROGETTO_DI_PROVA})`);

const dati = fs.readFileSync(file);
if (dati.subarray(0, 6).toString() !== "CRMBK1") throw new Error("Non è una copia del CRM");
const d = createDecipheriv("aes-256-gcm", Buffer.from(chiave, "base64"), dati.subarray(6, 18));
d.setAuthTag(dati.subarray(18, 34));
const pacco = JSON.parse(gunzipSync(Buffer.concat([d.update(dati.subarray(34)), d.final()])).toString("utf8"));
console.log(`copia del ${pacco.creatoAt}: ${Object.keys(pacco.tabelle).length} tabelle`);

const c = new pg.Client({ connectionString: conn, ssl: { rejectUnauthorized: false } });
await c.connect();
const tabelle = (await c.query("select table_name from information_schema.tables where table_schema='public' and table_type='BASE TABLE'")).rows.map((r) => r.table_name);
const viste = Object.keys(pacco.tabelle).filter((t) => !tabelle.includes(t));
if (viste.length) console.log("non tabelle (viste calcolate, si saltano):", viste.join(", "));
await c.query("begin");
await c.query("set local session_replication_role = replica");
await c.query(`truncate ${tabelle.map((t) => `public."${t}"`).join(", ")} cascade`);
let n = 0;
for (const [t, righe] of Object.entries(pacco.tabelle)) {
  if (!tabelle.includes(t) || righe.length === 0) continue;
  for (let i = 0; i < righe.length; i += 500)
    await c.query(`insert into public."${t}" select * from json_populate_recordset(null::public."${t}", $1::json)`, [JSON.stringify(righe.slice(i, i + 500))]);
  n += righe.length;
}
await c.query("commit");
await c.end();
console.log(`caricate ${n} righe`);

const norm = (r) => JSON.stringify(Object.keys(r).sort().map((k) => [k, r[k]]));
const diverse = [];
for (const [t, righe] of Object.entries(pacco.tabelle)) {
  const indietro = [];
  for (let da = 0; ; da += 1000) {
    const p = await (await fetch(`${url}/rest/v1/${encodeURIComponent(t)}?select=*`, { headers: { apikey: key, Authorization: `Bearer ${key}`, Range: `${da}-${da + 999}` } })).json();
    if (!Array.isArray(p)) break;
    indietro.push(...p);
    if (p.length < 1000) break;
  }
  const a = new Set(righe.map(norm));
  if (righe.length !== indietro.length || !indietro.every((r) => a.has(norm(r)))) diverse.push(`${t}: copia ${righe.length}, ora ${indietro.length}`);
}
console.log(diverse.length ? `⚠️ tabelle diverse:\n  ${diverse.join("\n  ")}` : "✓ tutte le tabelle identiche riga per riga");
