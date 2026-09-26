// 🔑 AVVIA L'AUTORIZZAZIONE DELL'ACCOUNT GOOGLE CENTRALE (26/09/2026).
//
// Si apre SOLO dal CRM di prova sul computer, da loggati:
// http://localhost:3002/api/google/authorize — porta a Google, dove chi ha
// l'account centrale dà il permesso. Sul CRM online risponde «non trovato».
// Il resto sta in `src/lib/google/oauth.ts`.
import crypto from "node:crypto";
import { NextResponse } from "next/server";
import {
  COOKIE_STATO,
  COOKIE_PERCORSO,
  indirizzoAutorizzazione,
  autorizzazionePermessa,
} from "@/lib/google/oauth";

export const dynamic = "force-dynamic";

export async function GET() {
  if (!autorizzazionePermessa())
    return new NextResponse("Non trovato", { status: 404 });

  // il gettone che Google ci rimanda indietro: se non combacia, la
  // risposta non viene da un'autorizzazione partita da qui
  const stato = crypto.randomBytes(16).toString("hex");
  const r = NextResponse.redirect(indirizzoAutorizzazione(stato));
  r.cookies.set(COOKIE_STATO, stato, {
    httpOnly: true,
    sameSite: "lax",
    path: COOKIE_PERCORSO,
    maxAge: 600,
  });
  return r;
}
