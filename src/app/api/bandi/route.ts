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
    return NextResponse.json(
      {
        ok: false,
        errore: `Non riesco a leggere incentivi.gov.it: ${e instanceof Error ? e.message : String(e)}`,
      },
      { status: 502 },
    );
  }
}
