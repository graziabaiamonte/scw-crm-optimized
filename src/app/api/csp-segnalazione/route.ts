// 🛡 LE SEGNALAZIONI DELLA REGOLA SULLE FONTI FIDATE (S8, 16/10/2026)
// Il browser chiama qui da solo quando la CSP (per ora in sola
// osservazione, vedi next.config.ts) avrebbe bloccato qualcosa. Rotta
// APERTA (il browser non manda il login con le segnalazioni): si tiene
// solo il minimo — regola, ORIGINE bloccata, percorso della pagina senza
// parametri né gettoni — una riga per combinazione con il conteggio
// (blocco 93). Le estensioni del browser non contano.
import { NextResponse } from "next/server";
import { createClient as createServiceClient } from "@supabase/supabase-js";

const servizio = () => {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const chiave = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !chiave) return null;
  return createServiceClient(url, chiave, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
};

type Rapporto = {
  "document-uri"?: string;
  "violated-directive"?: string;
  "effective-directive"?: string;
  "blocked-uri"?: string;
  "source-file"?: string;
};

const ESTENSIONE = /^(chrome|moz|safari|safari-web|ms-browser)-extension/i;

/** Solo l'origine (https://host) o la parola chiave (inline, eval, data…). */
const fonte = (b: string) => {
  try {
    const u = new URL(b);
    if (/^(https?|wss?):$/.test(u.protocol)) return u.origin;
    return u.protocol.replace(":", "");
  } catch {
    return b.slice(0, 40) || "(vuoto)";
  }
};

/** Il percorso della pagina, senza parametri e senza il gettone del cliente. */
const pagina = (d: string) => {
  try {
    return new URL(d).pathname
      .replace(/^\/piano-cliente\/[^/]+/, "/piano-cliente/:gettone")
      .slice(0, 120);
  } catch {
    return "(sconosciuta)";
  }
};

export async function POST(request: Request) {
  const testo = await request.text().catch(() => "");
  // niente di grosso: una segnalazione vera sta in poche centinaia di byte
  if (!testo || testo.length > 8000) return new NextResponse(null, { status: 204 });

  let r: Rapporto | undefined;
  try {
    r = (JSON.parse(testo) as { "csp-report"?: Rapporto })["csp-report"];
  } catch {
    return new NextResponse(null, { status: 204 });
  }
  if (!r) return new NextResponse(null, { status: 204 });

  const bloccatoGrezzo = r["blocked-uri"] ?? "";
  if (ESTENSIONE.test(bloccatoGrezzo) || ESTENSIONE.test(r["source-file"] ?? ""))
    return new NextResponse(null, { status: 204 });

  const direttiva = (r["effective-directive"] || r["violated-directive"] || "?")
    .split(" ")[0]
    .slice(0, 40);
  const bloccato = fonte(bloccatoGrezzo);
  const dove = pagina(r["document-uri"] ?? "");
  const chiave = `${direttiva}|${bloccato}|${dove}`;

  const db = servizio();
  if (!db) return new NextResponse(null, { status: 204 });

  const { data: esiste } = await db
    .from("csp_segnalazioni")
    .select("volte")
    .eq("chiave", chiave)
    .maybeSingle();
  if (esiste) {
    // oltre le mille non serve contare ancora
    if (esiste.volte < 1000)
      await db
        .from("csp_segnalazioni")
        .update({ volte: esiste.volte + 1, ultimo_at: new Date().toISOString() })
        .eq("chiave", chiave);
  } else {
    await db
      .from("csp_segnalazioni")
      .insert({ chiave, direttiva, bloccato, pagina: dove });
  }
  return new NextResponse(null, { status: 204 });
}
