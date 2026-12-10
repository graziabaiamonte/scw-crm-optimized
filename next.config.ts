import type { NextConfig } from "next";

// LE INTESTAZIONI DI SICUREZZA (S8 del piano di sicurezza, 16/10/2026).
// Regole che il sito dà al browser: non farsi mettere dentro pagine altrui,
// non indovinare il tipo dei file, non passare l'indirizzo completo ad
// altri siti, niente fotocamera/microfono.
// La regola sulle FONTI FIDATE (CSP): dal 16/10 in sola osservazione
// (Report-Only); dal 20/10/2026 ATTIVA, dopo 4 giorni di uso vero con zero
// segnalazioni. Il browser BLOCCA ciò che non viene da qui sotto e lo
// segnala comunque a /api/csp-segnalazione (tabella csp_segnalazioni):
// se qualcosa smette di funzionare, lì si vede cosa. Per tornare alla
// sola osservazione basta rimettere «-Report-Only» nel nome.
// Le fonti esterne che il browser usa davvero (verificato 16/10/2026):
// Supabase (dati e aggiornamenti in diretta), le miniature di SharePoint
// (*.sharepoint.com, *.svc.ms), le mappe di OpenStreetMap con le ricerche
// di Nominatim e Overpass. Tutto il resto passa dal nostro server.

const supabase = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";

// 🧪 QUESTO BRANCH VA SOLO SUL DATABASE DI PROVA (10/12/2026).
// Sul branch «optimized-structure» il CRM non deve mai collegarsi al
// database vero: qualunque comando di Next (dev, build, start, anche
// «npx next dev» o una build su Vercel) si ferma subito se l'indirizzo
// Supabase non è quello del progetto di prova. Le variabili arrivano da
// .env.prova tramite scripts/dev-prova.mjs (npm run dev / build / start).
// Da oggi questo codice vive nella repo scw-crm-optimized (dove il branch
// è diventato «main»), separata da quella del CRM vero.
// ATTENZIONE: se un giorno questo codice tornerà nel CRM vero, il blocco
// va tolto prima, altrimenti il CRM vero smette di partire.
const PROGETTO_DI_PROVA = "qqwqrbqkvuarlbzovqcv";
if (new URL(supabase || "http://vuoto").hostname !== `${PROGETTO_DI_PROVA}.supabase.co`) {
  throw new Error(
    `Questo branch funziona solo con il database di prova (${PROGETTO_DI_PROVA}). ` +
      `Indirizzo Supabase trovato: «${supabase || "nessuno"}». Avvia con «npm run dev» (legge .env.prova).`,
  );
}

const supabaseWs = supabase.replace(/^https:/, "wss:");

const fontiFidate = [
  "default-src 'self'",
  // Next.js mette degli script in pagina: senza «nonce» serve unsafe-inline
  "script-src 'self' 'unsafe-inline'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https://*.sharepoint.com https://*.svc.ms https://tile.openstreetmap.org https://*.tile.openstreetmap.org",
  `connect-src 'self' ${supabase} ${supabaseWs} https://overpass-api.de https://nominatim.openstreetmap.org`,
  "font-src 'self'",
  "worker-src 'self'",
  "frame-src 'none'",
  "frame-ancestors 'none'",
  "form-action 'self'",
  "base-uri 'self'",
  "object-src 'none'",
  "report-uri /api/csp-segnalazione",
].join("; ");

const nextConfig: NextConfig = {
  // CARTELLA DI LAVORO SEPARATA PER IL DATABASE DI PROVA (09/12/2026).
  // «npm run dev:prova» imposta CRM_CARTELLA=.next-prova: così la versione
  // collegata al database di prova compila in una cartella sua e non si
  // mescola mai con quella del database vero (gli indirizzi Supabase
  // finiscono dentro i file compilati). Senza la variabile resta «.next».
  distDir: process.env.CRM_CARTELLA || ".next",
  async headers() {
    const sempre = [
      { key: "X-Content-Type-Options", value: "nosniff" },
      { key: "X-Frame-Options", value: "DENY" },
      { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
      // la posizione serve alla mappa di Vendita
      {
        key: "Permissions-Policy",
        value: "camera=(), microphone=(), geolocation=(self), payment=(), usb=()",
      },
    ];
    // in sviluppo Next ha bisogno di eval e del suo websocket: la CSP solo
    // in produzione
    if (process.env.NODE_ENV === "production") {
      sempre.push({
        key: "Content-Security-Policy",
        value: fontiFidate,
      });
    }
    return [{ source: "/:percorso*", headers: sempre }];
  },
};

export default nextConfig;
