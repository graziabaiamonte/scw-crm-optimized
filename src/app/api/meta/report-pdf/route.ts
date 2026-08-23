// 📄 IL PDF DEL REPORT META — riceve i numeri già formattati dalla pagina
// «Risultati Meta» e li impagina (pdf-lib). Nessuna chiamata a Meta qui:
// il PDF fotografa quello che l'utente ha davanti.
import { NextResponse } from "next/server";
import {
  generaRisultatiMetaPdf,
  type RisultatiMetaPdfDati,
} from "@/lib/risultati-meta-pdf";
import { chiamanteAttivo } from "@/lib/guardia-api";

export async function POST(request: Request) {
  const chi = await chiamanteAttivo();
  if (!chi) {
    return NextResponse.json(
      { ok: false, errore: "Devi essere entrato col tuo account." },
      { status: 401 },
    );
  }
  const d = (await request.json().catch(() => null)) as RisultatiMetaPdfDati | null;
  if (!d?.cliente || !d.periodoTxt) {
    return NextResponse.json(
      { ok: false, errore: "Mancano i dati del report." },
      { status: 400 },
    );
  }
  const pdf = await generaRisultatiMetaPdf(d);
  const nome = `Report Meta - ${d.cliente} - ${d.periodoTxt}.pdf`;
  return new Response(new Uint8Array(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(nome)}`,
    },
  });
}
