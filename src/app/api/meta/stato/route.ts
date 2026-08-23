// 📡 IL COLLEGAMENTO A META — dice al Super Admin se il gettone c'è e
// funziona, come si presenta il CRM e quali risorse vede: account
// pubblicitari (campagne) e pagine (parte organica, con l'Instagram
// collegato). Il gettone resta sul server.
import { NextResponse } from "next/server";
import { metaCollegato, provaMeta } from "@/lib/meta-server";
import { chiamanteAttivo } from "@/lib/guardia-api";

export async function GET() {
  const chi = await chiamanteAttivo();
  if (!chi) {
    return NextResponse.json(
      { ok: false, errore: "Devi essere entrato col tuo account." },
      { status: 401 },
    );
  }
  if (!metaCollegato()) {
    return NextResponse.json({
      ok: true,
      collegato: false,
      errore:
        "Meta non è collegata: manca META_ACCESS_TOKEN in .env.local (e su Vercel).",
    });
  }
  const esito = await provaMeta();
  if (!esito.ok) {
    return NextResponse.json({
      ok: true,
      collegato: false,
      errore: esito.errore,
      dettaglio: esito.dettaglio,
    });
  }
  return NextResponse.json({ ok: true, collegato: true, ...esito.dati });
}
