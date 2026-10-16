import type { NextConfig } from "next";

// LE INTESTAZIONI DI SICUREZZA (S8 del piano di sicurezza, 16/10/2026).
// Regole che il sito dà al browser: non farsi mettere dentro pagine altrui,
// non indovinare il tipo dei file, non passare l'indirizzo completo ad
// altri siti, niente fotocamera/microfono.
// La regola sulle FONTI FIDATE (CSP) per ora è in SOLA OSSERVAZIONE
// (Report-Only): il browser non blocca niente, segnala soltanto a
// /api/csp-segnalazione cosa avrebbe bloccato. Quando per qualche giorno
// non arriva niente di strano, si toglie «-Report-Only» e diventa attiva.
// Le fonti esterne che il browser usa davvero (verificato 16/10/2026):
// Supabase (dati e aggiornamenti in diretta), le miniature di SharePoint
// (*.sharepoint.com, *.svc.ms), le mappe di OpenStreetMap con le ricerche
// di Nominatim e Overpass. Tutto il resto passa dal nostro server.

const supabase = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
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
        key: "Content-Security-Policy-Report-Only",
        value: fontiFidate,
      });
    }
    return [{ source: "/:percorso*", headers: sempre }];
  },
};

export default nextConfig;
