// 🖼 I CONTENUTI GRAFICI DEL PIANO — la scheda del piano editoriale chiede
// qui le anteprime: si legge la cartella concordata dentro la cartella del
// cliente su Progetti Attivi («Condivisa/Piani Mensili/Contenuti grafici
// definitivi piani») e si rispondono nomi, miniature (indirizzi a tempo di
// Microsoft) e link. Sola lettura: i file restano su SharePoint.
import { NextResponse } from "next/server";
import { contenutiPianoCliente } from "@/lib/sharepoint-server";
import { chiamanteAttivo } from "@/lib/guardia-api";

export const maxDuration = 30;

export async function POST(request: Request) {
  const chi = await chiamanteAttivo();
  if (!chi) {
    return NextResponse.json(
      { ok: false, errore: "Devi essere entrato col tuo account." },
      { status: 401 },
    );
  }

  const corpo = (await request.json().catch(() => null)) as {
    cliente?: string;
    /** la cartella collegata all'azienda (13/10/2026) */
    cartellaId?: string;
  } | null;
  const cliente = corpo?.cliente?.trim();
  if (!cliente) {
    return NextResponse.json(
      { ok: false, errore: "Manca il nome del cliente." },
      { status: 400 },
    );
  }

  const r = await contenutiPianoCliente(cliente, corpo?.cartellaId || undefined);
  if (!r.ok) {
    return NextResponse.json({
      ok: false,
      errore: r.errore,
      dettaglio: r.dettaglio,
    });
  }
  return NextResponse.json({ ok: true, ...r.dati });
}
