// 📁 LA CARTELLA SHAREPOINT DI UN'AZIENDA (13/10/2026) — la scheda azienda
// chiede qui:
//   · «cerca»: la cartella collegata (dal codice) o quella col nome esatto;
//     se non c'è, quelle che le somigliano, da proporre;
//   · «elenco»: tutte le cartelle dei clienti, per sceglierne una a mano.
// Sola lettura: il collegamento lo salva il browser sull'azienda.
import { NextResponse } from "next/server";
import {
  cercaCartellaCliente,
  elencoCartelleClienti,
} from "@/lib/sharepoint-server";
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
    azione?: "cerca" | "elenco";
    nome?: string;
    cartellaId?: string;
  } | null;

  if (corpo?.azione === "elenco") {
    const r = await elencoCartelleClienti();
    if (!r.ok) return NextResponse.json({ ok: false, errore: r.errore });
    return NextResponse.json({ ok: true, cartelle: r.dati });
  }

  const r = await cercaCartellaCliente({
    nome: corpo?.nome?.trim() || undefined,
    cartellaId: corpo?.cartellaId || undefined,
  });
  if (!r.ok) return NextResponse.json({ ok: false, errore: r.errore });
  return NextResponse.json({ ok: true, ...r.dati });
}
