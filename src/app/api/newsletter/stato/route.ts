// 📡 IL COLLEGAMENTO A BREVO — dice alla pagina Newsletter se la chiave
// c'è e funziona, con che account, e quali MITTENTI verificati esistono
// (il mittente di una campagna deve essere uno di quelli).
import { NextResponse } from "next/server";
import {
  brevoCollegato,
  account,
  mittenti,
  BrevoErrore,
} from "@/lib/brevo-server";
import { chiamanteAttivo } from "@/lib/guardia-api";

export async function GET() {
  const chi = await chiamanteAttivo();
  if (!chi) {
    return NextResponse.json(
      { ok: false, errore: "Devi essere entrato col tuo account." },
      { status: 401 },
    );
  }
  if (!brevoCollegato()) {
    return NextResponse.json({
      ok: true,
      collegato: false,
      errore:
        "Brevo non è collegato: manca BREVO_API_KEY in .env.local (e su Vercel).",
    });
  }
  try {
    const [a, m] = await Promise.all([account(), mittenti()]);
    return NextResponse.json({
      ok: true,
      collegato: true,
      account: a,
      mittenti: m.filter((x) => x.attivo),
    });
  } catch (e) {
    const msg = e instanceof BrevoErrore ? e.message : "Brevo non risponde.";
    return NextResponse.json({ ok: true, collegato: false, errore: msg });
  }
}
