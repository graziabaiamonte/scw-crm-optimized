// 🧪 IL CRM COLLEGATO AL DATABASE DI PROVA (09/12/2026).
// «npm run dev:prova» passa da qui: si leggono le variabili di .env.prova
// (progetto Supabase di prova, cartella .next-prova) e poi si avvia Next
// sulla porta 3012. Le variabili già presenti vincono su .env.local, che
// Next legge dopo: così questa copia non tocca mai il database vero.
// Non si usa «node --env-file» perché Next passa le opzioni di Node al
// suo processo figlio tramite NODE_OPTIONS, dove --env-file è vietato.
//
// (10/12/2026) Sul branch «optimized-structure» ci passano TUTTI i comandi:
// «npm run dev», «npm run build» e «npm run start» chiamano questo file con
// il comando di Next da lanciare (dev, build o start; senza nulla è dev).
// Il controllo vero sull'indirizzo del database sta in next.config.ts.
import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import { existsSync } from "node:fs";

const comando = process.argv[2] ?? "dev";
if (!["dev", "build", "start"].includes(comando)) throw new Error(`Comando sconosciuto: «${comando}» (dev, build o start)`);

// (10/12/2026) .env.prova non è nella repo: in locale c'è e si legge, su
// Vercel manca e allora valgono le variabili di .env.production (che Next
// legge da solo e che puntano anch'esse al database di prova). Se manca
// l'indirizzo, è next.config.ts a fermare tutto.
if (existsSync(".env.prova")) process.loadEnvFile(".env.prova");

const next = createRequire(import.meta.url).resolve("next/dist/bin/next");
// (10/12/2026) PORTA cambia la porta (di solito 3012): i test automatici
// (playwright.config.ts) avviano un server loro sulla 3022, con una
// cartella di compilazione loro, senza toccare quello di chi lavora.
const porta = process.env.PORTA || "3012";
const argomenti = comando === "build" ? [next, "build"] : [next, comando, "-p", porta];
const figlio = spawn(process.execPath, argomenti, { stdio: "inherit", env: process.env });
figlio.on("exit", (codice) => process.exit(codice ?? 0));
