// 🧪 IL CRM COLLEGATO AL DATABASE DI PROVA (09/12/2026).
// «npm run dev:prova» passa da qui: si leggono le variabili di .env.prova
// (progetto Supabase di prova, cartella .next-prova) e poi si avvia Next
// sulla porta 3012. Le variabili già presenti vincono su .env.local, che
// Next legge dopo: così questa copia non tocca mai il database vero.
// Non si usa «node --env-file» perché Next passa le opzioni di Node al
// suo processo figlio tramite NODE_OPTIONS, dove --env-file è vietato.
import { spawn } from "node:child_process";
import { createRequire } from "node:module";

process.loadEnvFile(".env.prova");
if (!process.env.NEXT_PUBLIC_SUPABASE_URL) throw new Error("In .env.prova manca NEXT_PUBLIC_SUPABASE_URL");

const next = createRequire(import.meta.url).resolve("next/dist/bin/next");
const figlio = spawn(process.execPath, [next, "dev", "-p", "3012"], { stdio: "inherit", env: process.env });
figlio.on("exit", (codice) => process.exit(codice ?? 0));
