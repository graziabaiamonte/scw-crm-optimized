// 📄 I REPORT NELLE CARTELLE DEI CLIENTI (16/11/2026) — la «Situazione del
// cliente» chiede qui l'elenco dei file in Condivisa/Brief e Report delle
// cartelle collegate, per accorgersi dei report nuovi da leggere. Solo nomi
// e date, SOLA LETTURA.
import { NextResponse } from "next/server";
import { reportDeiClienti } from "@/lib/sharepoint-server";
import { chiamanteAttivo } from "@/lib/guardia-api";

export async function POST(request: Request) {
  const chi = await chiamanteAttivo();
  if (!chi) {
    return NextResponse.json({ ok: false, errore: "Devi essere entrato col tuo account." }, { status: 401 });
  }
  const corpo = (await request.json().catch(() => null)) as { cartelle?: string[] } | null;
  const cartelle = (corpo?.cartelle ?? []).filter((x) => typeof x === "string" && x).slice(0, 200);
  if (cartelle.length === 0) return NextResponse.json({ ok: true, report: {} });
  const r = await reportDeiClienti(cartelle);
  if (!r.ok) return NextResponse.json({ ok: false, errore: r.errore });
  return NextResponse.json({ ok: true, report: r.dati });
}
