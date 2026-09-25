// 💶 I BANDI A FONDO PERDUTO — la porta di lettura (25/09/2026).
//
// GET              → i bandi aperti, dalla memoria di tre ore
// GET ?rileggi=1   → si torna subito dalla fonte (il pulsante «Aggiorna»)
//
// Riservata a chi è entrato col login (guardia-api). La fonte e le regole
// stanno in `bandi-server.ts`.
import { NextResponse, type NextRequest } from "next/server";
import { chiamanteAttivo } from "@/lib/guardia-api";
import { bandiAperti } from "@/lib/bandi-server";

// A FRANCOFORTE, NON IN AMERICA (25/09/2026). Sul piano gratuito di Vercel
// questa impostazione per singola rotta viene IGNORATA (l'intestazione
// x-vercel-id diceva «fra1::iad1»: entra a Francoforte, gira a Washington).
// Quella che conta è `regions` in vercel.json, che sposta tutto il CRM a
// Francoforte: così anche il ponte di Cloudflare viene eseguito in Europa
// (da Washington il Ministero rispondeva 522). Qui resta come promemoria.
export const preferredRegion = "fra1";
// l'elenco completo più le schede a gruppi: qualche secondo, non di più
export const maxDuration = 60;

export async function GET(request: NextRequest) {
  const chi = await chiamanteAttivo();
  if (!chi)
    return NextResponse.json({ ok: false, errore: "Non autorizzato" }, { status: 401 });

  const rileggi = request.nextUrl.searchParams.get("rileggi") === "1";
  try {
    const { bandi, letti } = await bandiAperti(rileggi);
    return NextResponse.json({
      ok: true,
      bandi,
      lettiAt: new Date(letti).toISOString(),
    });
  } catch (e) {
    // «fetch failed» da solo non dice niente: la causa vera (rete rifiutata,
    // certificato, tempo scaduto…) sta un livello sotto
    const causa =
      e instanceof Error && e.cause
        ? ` (${e.cause instanceof Error ? `${(e.cause as { code?: string }).code ?? ""} ${e.cause.message}`.trim() : String(e.cause)})`
        : "";
    console.error("[bandi]", e);
    return NextResponse.json(
      {
        ok: false,
        errore: `Non riesco a leggere incentivi.gov.it: ${e instanceof Error ? e.message : String(e)}${causa}`,
      },
      { status: 502 },
    );
  }
}
