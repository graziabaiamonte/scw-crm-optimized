// 🔑 IL RITORNO DA GOOGLE (26/09/2026).
//
// È l'«URI di reindirizzamento» registrato nel client OAuth:
// http://localhost:3002/api/google/callback. Riceve il codice da Google, lo
// scambia col permesso duraturo e lo salva cifrato nel database. Come la
// partenza, funziona solo dal CRM di prova sul computer.
import { NextResponse, type NextRequest } from "next/server";
import {
  COOKIE_STATO,
  COOKIE_PERCORSO,
  scambiaESalva,
  autorizzazionePermessa,
} from "@/lib/google/oauth";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  if (!autorizzazionePermessa())
    return new NextResponse("Non trovato", { status: 404 });

  const p = request.nextUrl.searchParams;
  const atteso = request.cookies.get(COOKIE_STATO)?.value;
  let messaggio: string;
  let status = 200;

  try {
    const erroreGoogle = p.get("error");
    if (erroreGoogle) throw new Error(`Google ha risposto con l'errore: ${erroreGoogle}`);
    if (!atteso || p.get("state") !== atteso)
      throw new Error(
        "Autorizzazione non valida o scaduta: riparti da /api/google/authorize.",
      );
    const codice = p.get("code");
    if (!codice) throw new Error("Manca il codice di autorizzazione.");

    await scambiaESalva(codice);
    messaggio =
      "Account Google centrale autorizzato: il permesso è salvato, cifrato. Puoi chiudere questa pagina.";
  } catch (e) {
    messaggio = `Errore: ${(e as Error).message}`;
    status = 400;
  }

  const r = new NextResponse(messaggio, {
    status,
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "no-store",
    },
  });
  r.cookies.set(COOKIE_STATO, "", { path: COOKIE_PERCORSO, maxAge: 0 });
  return r;
}
