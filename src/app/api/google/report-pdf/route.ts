// 📄 IL PDF DEL REPORT GOOGLE (26/09/2026) — riceve le sezioni già
// formattate dalla pagina «Risultati Google» e le impagina (pdf-lib).
// Nessuna chiamata a Google qui: il PDF fotografa quello che si ha davanti.
import { NextResponse } from "next/server";
import {
  generaRisultatiGooglePdf,
  type RisultatiGooglePdfDati,
} from "@/lib/risultati-google-pdf";
import { chiamanteAttivo } from "@/lib/guardia-api";

export async function POST(request: Request) {
  const chi = await chiamanteAttivo();
  if (!chi)
    return NextResponse.json(
      { ok: false, errore: "Devi essere entrato col tuo account." },
      { status: 401 },
    );
  const d = (await request.json().catch(() => null)) as RisultatiGooglePdfDati | null;
  if (!d?.cliente || !d.periodoTxt || !Array.isArray(d.sezioni))
    return NextResponse.json({ ok: false, errore: "Mancano i dati del report." }, { status: 400 });
  const pdf = await generaRisultatiGooglePdf(d);
  const nome = `Report Google - ${d.cliente} - ${d.periodoTxt}.pdf`;
  return new Response(new Uint8Array(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(nome)}`,
    },
  });
}
