// 🖼 I CONTENUTI GRAFICI DEL PIANO — il selettore «scegli» dei PED chiede
// qui UNA cartella alla volta (16/10/2026) dentro la cartella concordata
// del cliente su Progetti Attivi («Condivisa/Piani Mensili/Contenuti
// grafici definitivi piani»): sottocartelle e file con tipo, miniatura
// (indirizzo a tempo di Microsoft) e link. Sola lettura: i file restano
// su SharePoint.
import { NextResponse } from "next/server";
import { sfogliaContenutiPiano } from "@/lib/sharepoint-server";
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
    /** la cartella dei contenuti già trovata la volta prima */
    baseId?: string;
    percorso?: string[];
    /** prima apertura: l'anno della riga */
    anno?: string;
  } | null;
  const cliente = corpo?.cliente?.trim();
  if (!cliente) {
    return NextResponse.json(
      { ok: false, errore: "Manca il nome del cliente." },
      { status: 400 },
    );
  }

  const r = await sfogliaContenutiPiano({
    cliente,
    cartellaId: corpo?.cartellaId || undefined,
    baseId: corpo?.baseId || undefined,
    percorso: Array.isArray(corpo?.percorso)
      ? corpo.percorso.map((p) => String(p))
      : [],
    anno: /^\d{4}$/.test(corpo?.anno ?? "") ? corpo?.anno : undefined,
  });
  if (!r.ok) {
    return NextResponse.json({
      ok: false,
      errore: r.errore,
      dettaglio: r.dettaglio,
    });
  }
  return NextResponse.json({ ok: true, ...r.dati });
}
