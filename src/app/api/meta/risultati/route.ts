// 📊 I RISULTATI META — la pagina «Risultati Meta» (dentro Report) chiede
// qui i numeri veri di un cliente per il periodo scelto: le CAMPAGNE
// dell'account pubblicitario e/o la parte ORGANICA (pagina Facebook +
// Instagram collegato). Solo letture; il gettone resta sul server.
import { NextResponse } from "next/server";
import {
  insightsCampagne,
  insightsPagina,
  insightsInstagram,
} from "@/lib/meta-server";
import { chiamanteAttivo } from "@/lib/guardia-api";

export const maxDuration = 60;

export async function POST(request: Request) {
  const chi = await chiamanteAttivo();
  if (!chi) {
    return NextResponse.json(
      { ok: false, errore: "Devi essere entrato col tuo account." },
      { status: 401 },
    );
  }
  const corpo = (await request.json().catch(() => null)) as {
    adAccount?: string;
    paginaId?: string;
    dal?: string;
    al?: string;
  } | null;
  const dal = corpo?.dal;
  const al = corpo?.al;
  if (!dal || !al || (!corpo?.adAccount && !corpo?.paginaId)) {
    return NextResponse.json(
      {
        ok: false,
        errore:
          "Servono il periodo (dal/al) e almeno una risorsa: account pubblicitario o pagina.",
      },
      { status: 400 },
    );
  }

  const avvisi: string[] = [];
  const fuori: Record<string, unknown> = { ok: true, dal, al };

  if (corpo.adAccount) {
    const c = await insightsCampagne(corpo.adAccount, dal, al);
    if (c.ok) fuori.campagne = c.dati;
    else avvisi.push(`campagne: ${c.errore}`);
  }
  if (corpo.paginaId) {
    const o = await insightsPagina(corpo.paginaId, dal, al);
    if (o.ok) fuori.organico = o.dati;
    else avvisi.push(`organico: ${o.errore}`);
    const ig = await insightsInstagram(corpo.paginaId, dal, al);
    if (ig.ok) fuori.instagram = ig.dati;
    else avvisi.push(`instagram: ${ig.errore}`);
  }
  fuori.avvisi = avvisi;
  return NextResponse.json(fuori);
}
