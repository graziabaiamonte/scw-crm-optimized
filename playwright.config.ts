// I TEST AUTOMATICI DEL CRM CON PLAYWRIGHT (10/12/2026).
// Servono a ripetere con un comando solo (`npm run e2e`) le verifiche di
// fine fase della checklist (_plan/piano-sviluppo-checklist.md): A-V per la
// Bacheca e B-V per la scheda cliente. Girano SOLO sul database di prova:
// la configurazione legge .env.prova e si ferma subito se l'indirizzo
// Supabase è un altro, come fa next.config.ts per il server.
//
// Ordine: «prepara» crea gli utenti e2e-* e i dati «E2E · …», poi le due
// fasi, poi «pulizia» cancella i dati (gli utenti restano). Un worker solo:
// i test scrivono sullo stesso database e non devono pestarsi i piedi.
import { defineConfig, devices } from "@playwright/test";
import { existsSync } from "node:fs";

if (existsSync(".env.prova")) process.loadEnvFile(".env.prova");

const PROGETTO_DI_PROVA = "qqwqrbqkvuarlbzovqcv";
const indirizzo = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
if (new URL(indirizzo || "http://vuoto").hostname !== `${PROGETTO_DI_PROVA}.supabase.co`) {
  throw new Error(
    `I test girano solo sul database di prova (${PROGETTO_DI_PROVA}). Indirizzo trovato: «${indirizzo || "nessuno"}».`,
  );
}

// un server SOLO per i test (10/12/2026): porta e cartella di compilazione
// sue, così parte sempre con le variabili attuali di .env.prova e non
// tocca il server di sviluppo sulla 3012
const PORTA = 3022;

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 120_000,
  expect: { timeout: 15_000 },
  reporter: [["list"], ["html", { open: "never" }]],
  use: {
    baseURL: `http://localhost:${PORTA}`,
    viewport: { width: 1440, height: 900 },
    locale: "it-IT",
    timezoneId: "Europe/Rome",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    // la prima apertura di una pagina in dev compila: si lascia tempo
    navigationTimeout: 90_000,
    actionTimeout: 20_000,
  },
  projects: [
    { name: "prepara", testMatch: /prepara\.setup\.ts/, teardown: "pulizia" },
    { name: "pulizia", testMatch: /pulizia\.teardown\.ts/ },
    {
      name: "fase-a",
      testMatch: /fase-a\.spec\.ts/,
      dependencies: ["prepara"],
      use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } },
    },
    {
      name: "fase-b",
      testMatch: /fase-b\.spec\.ts/,
      dependencies: ["prepara"],
      use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } },
    },
  ],
  webServer: {
    // passa da scripts/dev-prova.mjs, che legge .env.prova; PORTA e
    // CRM_CARTELLA già impostate qui vincono su quelle del file
    command: "npm run dev",
    env: { PORTA: String(PORTA), CRM_CARTELLA: ".next-e2e" },
    url: `http://localhost:${PORTA}/login`,
    reuseExistingServer: false,
    timeout: 180_000,
  },
});
