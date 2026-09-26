// 🔎 COSA VEDE L'ACCOUNT GOOGLE CENTRALE (26/09/2026).
//
// GET → per ciascun servizio (Analytics, Search Console, Ads, Business
// Profile) se funziona e l'elenco delle risorse che l'account centrale vede.
// Serve a Super Admin › Google («Prova i servizi») e, nella tappa dopo, alle
// tendine della scheda azienda che agganciano ogni cliente alle sue risorse.
//
// Riservata a chi è entrato col login (guardia-api): non restituisce mai
// chiavi né accessi, solo nomi e codici delle risorse.
import { NextResponse } from "next/server";
import { chiamanteAttivo } from "@/lib/guardia-api";
import { provaServiziGoogle } from "@/lib/google/servizi";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET() {
  const chi = await chiamanteAttivo();
  if (!chi)
    return NextResponse.json({ ok: false, errore: "Non autorizzato" }, { status: 401 });
  return NextResponse.json({ ok: true, ...(await provaServiziGoogle()) });
}
