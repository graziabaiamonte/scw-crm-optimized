// 📊 I RISULTATI — dopo l'invio la pagina chiede a Brevo i numeri della
// campagna (inviate, aperture, click…) e le email che si sono DISISCRITTE
// dalla lista: la pagina le riporta sui consensi del CRM.
import { NextResponse } from "next/server";
import {
  statistiche,
  disiscrittiDellaLista,
  BrevoErrore,
} from "@/lib/brevo-server";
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
    brevoCampagnaId?: number;
    brevoListaId?: number;
  } | null;
  if (!corpo?.brevoCampagnaId) {
    return NextResponse.json(
      { ok: false, errore: "Questa campagna non risulta spedita da Brevo." },
      { status: 400 },
    );
  }
  try {
    const risultati = await statistiche(corpo.brevoCampagnaId);
    const disiscritti = corpo.brevoListaId
      ? await disiscrittiDellaLista(corpo.brevoListaId)
      : [];
    return NextResponse.json({
      ok: true,
      risultati: { ...risultati, aggiornatoAt: new Date().toISOString() },
      disiscritti,
    });
  } catch (e) {
    const msg = e instanceof BrevoErrore ? e.message : "Brevo non risponde.";
    return NextResponse.json({ ok: false, errore: msg }, { status: 502 });
  }
}
