// 🔑 IL RITORNO DA GOOGLE (26/09/2026).
//
// È l'«URI di reindirizzamento» registrato nel client OAuth:
// https://crm.scalaweb.it/api/google/callback (e la versione localhost:3002
// per il CRM di prova). Riceve il codice da Google, lo scambia col permesso
// duraturo, lo salva cifrato e riporta in Super Admin › Google con l'esito.
// Come la partenza, risponde solo alla Proprietà.
import { NextResponse, type NextRequest } from "next/server";
import {
  COOKIE_STATO,
  COOKIE_PERCORSO,
  scambiaESalva,
  proprietarioAttivo,
} from "@/lib/google/oauth";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const p = request.nextUrl.searchParams;
  const atteso = request.cookies.get(COOKIE_STATO)?.value;
  let esito: "ok" | "errore" = "ok";
  let messaggio = "";

  try {
    if (!(await proprietarioAttivo()))
      throw new Error("Il collegamento a Google lo può fare solo la Proprietà.");
    const erroreGoogle = p.get("error");
    if (erroreGoogle)
      throw new Error(
        erroreGoogle === "access_denied"
          ? "Su Google l'autorizzazione è stata annullata."
          : `Google ha risposto con l'errore: ${erroreGoogle}`,
      );
    if (!atteso || p.get("state") !== atteso)
      throw new Error("Autorizzazione non valida o scaduta: riprova dal pulsante.");
    const codice = p.get("code");
    if (!codice) throw new Error("Manca il codice di autorizzazione.");

    await scambiaESalva(codice);
  } catch (e) {
    esito = "errore";
    messaggio = (e as Error).message;
  }

  // di nuovo in Super Admin, sulla scheda Google, con l'esito
  const ritorno = new URL("/super-admin", request.nextUrl.origin);
  ritorno.searchParams.set("tab", "google");
  ritorno.searchParams.set("google", esito);
  if (messaggio) ritorno.searchParams.set("messaggio", messaggio.slice(0, 300));
  const r = NextResponse.redirect(ritorno);
  r.cookies.set(COOKIE_STATO, "", { path: COOKIE_PERCORSO, maxAge: 0 });
  return r;
}
