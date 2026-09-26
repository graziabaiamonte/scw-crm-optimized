// 🔑 AVVIA L'AUTORIZZAZIONE DELL'ACCOUNT GOOGLE CENTRALE (26/09/2026).
//
// Ci si arriva dal pulsante di Super Admin › Google: porta a Google, dove
// chi ha l'account centrale dà il permesso. Risponde solo alla Proprietà
// (vedi `proprietarioAttivo`). Il resto sta in `src/lib/google/oauth.ts`.
import crypto from "node:crypto";
import { NextResponse } from "next/server";
import {
  COOKIE_STATO,
  COOKIE_PERCORSO,
  indirizzoAutorizzazione,
  proprietarioAttivo,
} from "@/lib/google/oauth";

export const dynamic = "force-dynamic";

export async function GET() {
  if (!(await proprietarioAttivo()))
    return new NextResponse(
      "Il collegamento a Google lo può fare solo la Proprietà.",
      { status: 403 },
    );

  // il gettone che Google ci rimanda indietro: se non combacia, la
  // risposta non viene da un'autorizzazione partita da qui
  const stato = crypto.randomBytes(16).toString("hex");
  const r = NextResponse.redirect(indirizzoAutorizzazione(stato));
  r.cookies.set(COOKIE_STATO, stato, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: COOKIE_PERCORSO,
    maxAge: 600,
  });
  return r;
}
