// 🖼 LA MINIATURA DI UN LINK SHAREPOINT — usata dai report dei contenuti
// dei piani: la cella «Anteprima» punta qui con il link del materiale, e
// questa rotta rimanda (302) alla miniatura pronta di Microsoft. Con la
// cache privata di mezz'ora il browser non torna a bussare a ogni riga.
import { NextResponse } from "next/server";
import { miniaturaDaLink } from "@/lib/sharepoint-server";
import { chiamanteAttivo } from "@/lib/guardia-api";

export async function GET(request: Request) {
  const chi = await chiamanteAttivo();
  if (!chi) {
    return new NextResponse(null, { status: 401 });
  }

  const link = new URL(request.url).searchParams.get("link")?.trim();
  if (!link || !/^https:\/\//i.test(link)) {
    return new NextResponse(null, { status: 400 });
  }

  const r = await miniaturaDaLink(link);
  if (!r.ok) {
    // niente miniatura (file senza anteprima, o link fuori dall'archivio):
    // 404 secco, la cella mostra il ripiego
    return new NextResponse(null, { status: 404 });
  }
  return NextResponse.redirect(r.dati.url, {
    status: 302,
    headers: { "Cache-Control": "private, max-age=1800" },
  });
}
