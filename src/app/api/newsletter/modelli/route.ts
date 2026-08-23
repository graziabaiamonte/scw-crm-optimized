// 🎨 I MODELLI GRAFICI DI BREVO — la mail si DISEGNA in Brevo (deciso il
// 21/08/2026): qui si legge l'elenco dei modelli attivi per la tendina
// della campagna.
import { NextResponse } from "next/server";
import { modelli, BrevoErrore } from "@/lib/brevo-server";
import { chiamanteAttivo } from "@/lib/guardia-api";

export async function GET() {
  const chi = await chiamanteAttivo();
  if (!chi) {
    return NextResponse.json(
      { ok: false, errore: "Devi essere entrato col tuo account." },
      { status: 401 },
    );
  }
  try {
    return NextResponse.json({ ok: true, modelli: await modelli() });
  } catch (e) {
    const msg = e instanceof BrevoErrore ? e.message : "Brevo non risponde.";
    return NextResponse.json({ ok: false, errore: msg }, { status: 502 });
  }
}
