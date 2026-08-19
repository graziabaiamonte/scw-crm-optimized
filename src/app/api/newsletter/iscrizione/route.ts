// 🌐 L'ISCRIZIONE DAL SITO — l'unica porta PUBBLICA del modulo newsletter.
// Il futuro sito di Scalaweb (progetto separato, fatto con Claude) manderà
// qui le iscrizioni del suo form: il CRM crea o aggiorna il CONTATTO,
// de-duplicando per email, col consenso origine «sito».
//
// Sicurezza: la rotta accetta solo chi presenta il TOKEN condiviso
// (NEWSLETTER_SITO_TOKEN in .env.local e su Vercel; lo stesso andrà nel
// sito). Finché il token non è impostato, la porta resta chiusa.
//
// Il contratto della chiamata, per chi farà il sito:
//   POST /api/newsletter/iscrizione
//   header  x-newsletter-token: <token condiviso>
//   corpo   { "email": "persona@esempio.it", "nome": "Nome Cognome" }
//   risposta { "ok": true }  (oppure { "ok": false, "errore": "…" })
import { NextResponse } from "next/server";
import { createClient as createServiceClient } from "@supabase/supabase-js";
import { brevoCollegato, iscriviContattoBrevo } from "@/lib/brevo-server";

// Il form del sito chiama da un altro dominio: servono le porte CORS.
const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "content-type, x-newsletter-token",
};

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS });
}

export async function POST(request: Request) {
  const rispondi = (corpo: object, status = 200) =>
    NextResponse.json(corpo, { status, headers: CORS });

  const tokenAtteso = process.env.NEWSLETTER_SITO_TOKEN;
  if (!tokenAtteso) {
    return rispondi(
      {
        ok: false,
        errore:
          "Le iscrizioni dal sito non sono ancora attive (manca NEWSLETTER_SITO_TOKEN sul server).",
      },
      503,
    );
  }

  const corpo = (await request.json().catch(() => null)) as {
    email?: string;
    nome?: string;
    token?: string;
  } | null;
  const token = request.headers.get("x-newsletter-token") ?? corpo?.token;
  if (token !== tokenAtteso) {
    return rispondi({ ok: false, errore: "Token non valido." }, 403);
  }

  const email = corpo?.email?.trim().toLowerCase() ?? "";
  const nome = corpo?.nome?.trim() || undefined;
  if (!email.includes("@") || email.length < 5) {
    return rispondi({ ok: false, errore: "Scrivi un'email valida." }, 400);
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const chiave = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !chiave) {
    return rispondi(
      { ok: false, errore: "Il database non è configurato sul server." },
      500,
    );
  }
  const admin = createServiceClient(url, chiave, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  // De-duplica per email, maiuscole ignorate (% _ \ scappati per ilike).
  const pattern = email.replace(/([%_\\])/g, "\\$1");
  const { data: esistenti, error: errLettura } = await admin
    .from("contatti")
    .select("id, nome")
    .ilike("email", pattern)
    .limit(1);
  if (errLettura) {
    return rispondi(
      { ok: false, errore: "Lettura non riuscita: " + errLettura.message },
      500,
    );
  }

  const consenso = {
    consenso_newsletter: "si",
    consenso_data: new Date().toISOString(),
    consenso_origine: "sito",
  };

  if (esistenti && esistenti.length > 0) {
    // Contatto già in anagrafica: si accende (o riaccende) il consenso.
    const { error } = await admin
      .from("contatti")
      .update(consenso)
      .eq("id", esistenti[0].id);
    if (error) {
      return rispondi(
        { ok: false, errore: "Aggiornamento non riuscito: " + error.message },
        500,
      );
    }
  } else {
    const { error } = await admin.from("contatti").insert({
      id: crypto.randomUUID(),
      nome: nome || email,
      email,
      ...consenso,
    });
    if (error) {
      return rispondi(
        { ok: false, errore: "Iscrizione non riuscita: " + error.message },
        500,
      );
    }
  }

  // Il contatto si presenta anche a Brevo (se non risponde, pazienza:
  // il CRM è la fonte, in lista ci finisce alla prossima campagna).
  if (brevoCollegato()) {
    try {
      await iscriviContattoBrevo(email, nome);
    } catch {
      // non blocca l'iscrizione
    }
  }

  return rispondi({ ok: true });
}
