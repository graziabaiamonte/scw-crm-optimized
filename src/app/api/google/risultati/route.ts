// 📈 I RISULTATI GOOGLE DI UN CLIENTE (26/09/2026).
//
// POST { sito?, adsCliente?, dal, al } → Search Console del sito e/o Google
// Ads dell'account, nel periodo. Una sezione che fallisce non ferma l'altra:
// il suo errore arriva fra gli avvisi. Riservata a chi è entrato col login.
import { NextResponse } from "next/server";
import { chiamanteAttivo } from "@/lib/guardia-api";
import { risultatiAds, risultatiSearchConsole } from "@/lib/google/risultati";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const giorno = /^\d{4}-\d{2}-\d{2}$/;

export async function POST(request: Request) {
  const chi = await chiamanteAttivo();
  if (!chi)
    return NextResponse.json({ ok: false, errore: "Non autorizzato" }, { status: 401 });

  const b = (await request.json().catch(() => null)) as {
    sito?: string;
    adsCliente?: string;
    dal?: string;
    al?: string;
  } | null;
  if (!b?.dal || !b.al || !giorno.test(b.dal) || !giorno.test(b.al))
    return NextResponse.json({ ok: false, errore: "Periodo non valido." }, { status: 400 });
  if (!b.sito && !b.adsCliente)
    return NextResponse.json(
      { ok: false, errore: "Il cliente non ha né un sito Search Console né un account Google Ads agganciato." },
      { status: 400 },
    );

  const avvisi: string[] = [];
  const [sc, ads] = await Promise.all([
    b.sito
      ? risultatiSearchConsole(b.sito, b.dal, b.al).catch((e: Error) => {
          avvisi.push(e.message);
          return undefined;
        })
      : undefined,
    b.adsCliente
      ? risultatiAds(b.adsCliente, b.dal, b.al).catch((e: Error) => {
          avvisi.push(e.message);
          return undefined;
        })
      : undefined,
  ]);

  if (!sc && !ads)
    return NextResponse.json({ ok: false, errore: avvisi.join(" · ") || "Google non risponde." });
  return NextResponse.json({ ok: true, searchConsole: sc, ads, avvisi });
}
