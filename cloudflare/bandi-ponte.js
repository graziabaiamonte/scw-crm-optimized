// 🌉 IL PONTE PER I BANDI — Cloudflare Worker (25/09/2026)
//
// incentivi.gov.it non accetta connessioni dai server di Amazon: né da Vercel
// (dove gira il CRM, anche a Francoforte) né da Supabase. Dai server di
// Cloudflare invece risponde (provato il 25/09: 200 in 126 ms). Questo Worker
// fa da ponte: il CRM chiede a lui, lui chiede al Ministero e restituisce la
// risposta così com'è.
//
// SICUREZZA — perché non è un «ponte aperto»:
// - parla con UN SOLO indirizzo, scritto qui sotto: non si può usare per
//   raggiungere altri siti;
// - accetta solo i parametri che servono ai bandi (q, rows, fl);
// - risponde solo a chi presenta la chiave segreta PONTE_CHIAVE, che sta
//   come «secret» qui su Cloudflare e fra le variabili di Vercel
//   (BANDI_PONTE_CHIAVE), mai nel browser.
//
// Si crea da Cloudflare › Workers & Pages › Create › «Hello World», nome
// `bandi-ponte`, poi «Edit code», si incolla questo file e «Deploy». La
// chiave si aggiunge in Settings › Variables and Secrets › Secret, col nome
// PONTE_CHIAVE.

const FONTE = "https://www.incentivi.gov.it/solr/coredrupal/select";
const PARAMETRI_AMMESSI = ["q", "rows", "fl"];

const json = (dati, status = 200) =>
  new Response(JSON.stringify(dati), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8" },
  });

/** Confronto a tempo costante: non dice «quanto» la chiave è sbagliata. */
function uguali(a, b) {
  if (typeof a !== "string" || typeof b !== "string" || a.length !== b.length)
    return false;
  let diversi = 0;
  for (let i = 0; i < a.length; i++) diversi |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diversi === 0;
}

export default {
  async fetch(request, env) {
    if (request.method !== "POST") return json({ ok: false, errore: "Solo POST" }, 405);

    const chiave = env.PONTE_CHIAVE;
    const presentata = (request.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
    if (!chiave || chiave.length < 32 || !uguali(presentata, chiave))
      return json({ ok: false, errore: "Non autorizzato" }, 401);

    let richiesta;
    try {
      richiesta = await request.json();
    } catch {
      return json({ ok: false, errore: "Richiesta non leggibile" }, 400);
    }

    const corpo = new URLSearchParams({ wt: "json" });
    for (const nome of PARAMETRI_AMMESSI) {
      const v = richiesta[nome];
      if (typeof v === "string" && v.length <= 20000) corpo.set(nome, v);
    }
    if (!corpo.get("q")) return json({ ok: false, errore: "Manca la domanda" }, 400);

    try {
      const r = await fetch(FONTE, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: corpo,
        signal: AbortSignal.timeout(30000),
      });
      return new Response(r.body, {
        status: r.status,
        headers: { "Content-Type": "application/json; charset=utf-8" },
      });
    } catch (e) {
      return json({ ok: false, errore: `incentivi.gov.it non risponde: ${e}` }, 502);
    }
  },
};
