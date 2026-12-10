// 🧱 RICOSTRUISCE LA STRUTTURA DEL CRM in un database Supabase VUOTO
// (21/10/2026, prova di ripristino S3). Esegue in ordine i blocchi di
// supabase/schema (tranne 67-indietro, che serviva solo a disfare il 67).
// Gli errori dei blocchi che inserivano dati di allora (gruppi, persone,
// prodotti che in un DB vuoto non esistono) sono attesi: la struttura c'è
// tutta lo stesso. Provato il 21/10: 65 tabelle, 8 blocchi «solo dati» saltati.
//
//   RIPRISTINO_CONN="postgresql://…" node scripts/ricostruisci-schema.mjs
//
// Serve il pacchetto `pg` (npm install pg, in una cartella a parte).
// ⚠️ MAI sul database del CRM in uso: solo su un progetto nuovo e vuoto.
import pg from "pg";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const conn = process.env.RIPRISTINO_CONN;
if (!conn) throw new Error("Manca RIPRISTINO_CONN (la stringa di connessione del DB NUOVO)");

// 🧪 (10/12/2026) Sul branch «optimized-structure» si lavora solo sul
// database di prova: lo script si ferma se la connessione non è quella.
const PROGETTO_DI_PROVA = "qqwqrbqkvuarlbzovqcv";
if (!conn.includes(PROGETTO_DI_PROVA)) throw new Error(`Su questo branch RIPRISTINO_CONN deve puntare al database di prova (${PROGETTO_DI_PROVA})`);
const DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "supabase", "schema");
const num = (f) => {
  const m = /^(\d+)(b?)/.exec(f);
  return m ? Number(m[1]) + (m[2] ? 0.5 : 0) : null;
};
const file = fs
  .readdirSync(DIR)
  .filter((f) => f.endsWith(".sql") && num(f) !== null && f !== "67-indietro.sql")
  .sort((a, b) => num(a) - num(b) || a.localeCompare(b));

const c = new pg.Client({ connectionString: conn, ssl: { rejectUnauthorized: false } });
await c.connect();
const giaPiene = (await c.query("select count(*)::int n from information_schema.tables where table_schema='public'")).rows[0].n;
if (giaPiene > 0) throw new Error(`Il database ha già ${giaPiene} tabelle: non è vuoto, mi fermo.`);
const errori = [];
for (const f of file) {
  try {
    await c.query(fs.readFileSync(path.join(DIR, f), "utf8"));
    process.stdout.write(".");
  } catch (e) {
    errori.push(`${f}: ${e.message.split("\n")[0]}`);
    process.stdout.write("X");
  }
}
console.log(`\n${file.length} blocchi, ${errori.length} con errore`);
errori.forEach((e) => console.log("  ✗", e));
const t = await c.query("select count(*)::int n from information_schema.tables where table_schema='public' and table_type='BASE TABLE'");
console.log("tabelle create:", t.rows[0].n);
await c.end();
