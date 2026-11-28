// 📄 I NUMERI DEL REPORT MENSILE (28/11/2026): in un colpo solo tutto ciò
// che arriva dai collegamenti per un cliente e un mese — Facebook e
// Instagram (organico), campagne Meta, sito (Search Console), Google Ads.
// Quello che non c'è (o non risponde) torna come avviso: l'operativo lo
// scrive a mano. Solo letture.
import { NextResponse } from "next/server";
import { chiamanteAttivo } from "@/lib/guardia-api";
import { insightsCampagne, numeriSocialReport } from "@/lib/meta-server";
import { risultatiAds, risultatiSearchConsole } from "@/lib/google/risultati";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const MESE = /^\d{4}-\d{2}$/;

export async function POST(request: Request) {
  const chi = await chiamanteAttivo();
  if (!chi) return NextResponse.json({ ok: false, errore: "Devi essere entrato col tuo account." }, { status: 401 });

  const b = (await request.json().catch(() => null)) as {
    mese?: string;
    paginaId?: string;
    adAccount?: string;
    sito?: string;
    adsCliente?: string;
  } | null;
  if (!b?.mese || !MESE.test(b.mese))
    return NextResponse.json({ ok: false, errore: "Mese non valido." }, { status: 400 });

  const [a, m] = b.mese.split("-").map(Number);
  const dal = `${b.mese}-01`;
  const al = `${b.mese}-${String(new Date(a, m, 0).getDate()).padStart(2, "0")}`;
  const avvisi: string[] = [];

  const [social, campagne, sc, ads] = await Promise.all([
    b.paginaId
      ? numeriSocialReport(b.paginaId, dal, al).then((r) => {
          if (!r.ok) avvisi.push(`Facebook/Instagram: ${r.errore}`);
          return r.ok ? r.dati : undefined;
        })
      : undefined,
    b.adAccount
      ? insightsCampagne(b.adAccount, dal, al).then((r) => {
          if (!r.ok) avvisi.push(`Campagne Meta: ${r.errore}`);
          return r.ok ? r.dati : undefined;
        })
      : undefined,
    b.sito
      ? risultatiSearchConsole(b.sito, dal, al).catch((e: Error) => {
          avvisi.push(`Search Console: ${e.message}`);
          return undefined;
        })
      : undefined,
    b.adsCliente
      ? risultatiAds(b.adsCliente, dal, al).catch((e: Error) => {
          avvisi.push(`Google Ads: ${e.message}`);
          return undefined;
        })
      : undefined,
  ]);

  return NextResponse.json({
    ok: true,
    dal,
    al,
    social,
    campagne,
    sito: sc?.totali,
    ads,
    avvisi,
  });
}
