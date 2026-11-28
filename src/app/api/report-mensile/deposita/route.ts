// 📄 IL REPORT APPROVATO VA IN SHAREPOINT (28/11/2026): quando la Proprietà
// dà l'OK, il PDF (preparato nel browser) arriva qui e finisce nella
// cartella del cliente, «Condivisa/Brief e Report», col nome di sempre
// («Report 05-12-26 Cliente.pdf»). Se c'è già lo stesso nome, si sostituisce.
// Solo la Proprietà.
import { NextResponse } from "next/server";
import { chiamanteAttivo } from "@/lib/guardia-api";
import { depositaFileCliente } from "@/lib/sharepoint-server";

export const maxDuration = 60;

const CARTELLA = "Condivisa/Brief e Report";

export async function POST(request: Request) {
  const chi = await chiamanteAttivo();
  if (!chi) return NextResponse.json({ ok: false, errore: "Devi essere entrato col tuo account." }, { status: 401 });
  if (chi.ruolo !== "admin")
    return NextResponse.json({ ok: false, errore: "Solo la Proprietà approva i report." }, { status: 403 });

  const b = (await request.json().catch(() => null)) as {
    cartellaId?: string;
    nome?: string;
    pdf?: string; // base64
  } | null;
  if (!b?.cartellaId || !b.nome || !b.pdf)
    return NextResponse.json(
      { ok: false, errore: "Mancano la cartella del cliente, il nome o il PDF." },
      { status: 400 },
    );
  if (!/\.pdf$/i.test(b.nome))
    return NextResponse.json({ ok: false, errore: "Il nome deve finire con .pdf" }, { status: 400 });

  const byte = Uint8Array.from(Buffer.from(b.pdf, "base64"));
  if (byte.length < 1000 || byte.length > 30_000_000)
    return NextResponse.json({ ok: false, errore: "Il PDF non è valido." }, { status: 400 });

  const r = await depositaFileCliente(b.cartellaId, CARTELLA, b.nome, byte);
  if (!r.ok) return NextResponse.json({ ok: false, errore: r.errore });
  return NextResponse.json({ ok: true, url: r.dati.url, cartella: CARTELLA });
}
