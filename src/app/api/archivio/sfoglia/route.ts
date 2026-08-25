// 📁 SFOGLIA L'ARCHIVIO CLIENTI — la maschera «Collega documento» naviga
// da qui la raccolta «Progetti Attivi»: cartelle e file col loro link.
// Sola lettura, riservata a chi è entrato col suo account.
import { NextResponse } from "next/server";
import { sfogliaArchivio } from "@/lib/sharepoint-server";
import { chiamanteAttivo } from "@/lib/guardia-api";

export async function POST(request: Request) {
  const chi = await chiamanteAttivo();
  if (!chi) {
    return NextResponse.json(
      { ok: false, errore: "Devi essere entrato col tuo account." },
      { status: 401 },
    );
  }

  const corpo = (await request.json().catch(() => null)) as {
    percorso?: string[];
  } | null;
  const percorso = Array.isArray(corpo?.percorso)
    ? corpo.percorso.map((p) => String(p))
    : [];

  const r = await sfogliaArchivio(percorso);
  if (!r.ok) {
    return NextResponse.json({
      ok: false,
      errore: r.errore,
      dettaglio: r.dettaglio,
    });
  }
  return NextResponse.json({ ok: true, ...r.dati });
}
