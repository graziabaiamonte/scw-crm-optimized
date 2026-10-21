// 💾 RIAPRE UNA COPIA NOTTURNA (21/10/2026, S3).
//
//   node scripts/apri-backup.mjs <file .bin> <chiave base64> [uscita.json]
//
// Controlla che il file sia una copia del CRM, la decifra con la chiave
// (la stessa di BACKUP_CHIAVE in Vercel), la scompatta e stampa quante
// righe ci sono per tabella. Con il terzo argomento scrive anche il JSON
// completo (attenzione: contiene tutti i dati in chiaro).
import { createDecipheriv } from "node:crypto";
import { gunzipSync } from "node:zlib";
import fs from "node:fs";

const [file, chiaveB64, uscita] = process.argv.slice(2);
if (!file || !chiaveB64) {
  console.error("Uso: node scripts/apri-backup.mjs <file .bin> <chiave base64> [uscita.json]");
  process.exit(1);
}
const dati = fs.readFileSync(file);
if (dati.subarray(0, 6).toString() !== "CRMBK1") {
  console.error("Non è una copia del CRM (manca l'intestazione CRMBK1).");
  process.exit(1);
}
const iv = dati.subarray(6, 18);
const tag = dati.subarray(18, 34);
const corpo = dati.subarray(34);
let chiaro;
try {
  const d = createDecipheriv("aes-256-gcm", Buffer.from(chiaveB64, "base64"), iv);
  d.setAuthTag(tag);
  chiaro = Buffer.concat([d.update(corpo), d.final()]);
} catch {
  console.error("Chiave sbagliata o file rovinato: la copia non si apre.");
  process.exit(1);
}
const pacco = JSON.parse(gunzipSync(chiaro).toString("utf8"));
const righe = Object.values(pacco.conteggi).reduce((a, b) => a + b, 0);
console.log(`Copia del ${pacco.creatoAt} · ${Object.keys(pacco.tabelle).length} tabelle · ${righe} righe · ${pacco.utenti.length} utenti`);
for (const [t, n] of Object.entries(pacco.conteggi)) {
  const davvero = pacco.tabelle[t]?.length ?? 0;
  console.log(`  ${t.padEnd(32)} ${String(n).padStart(6)}${davvero !== n ? `  ⚠️ nel file ${davvero}` : ""}`);
}
if (uscita) {
  fs.writeFileSync(uscita, JSON.stringify(pacco));
  console.log(`\nJSON completo scritto in ${uscita} (dati in chiaro: cancellarlo dopo).`);
}
