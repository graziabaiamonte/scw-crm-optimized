// 📰 LA RASSEGNA — la porta di lettura (31/08/2026, rifatta il 01/09).
//
// GET  → l'elenco, le aree e la riga «va fatto un giro?». NON raccoglie
//        più qui dentro: la raccolta gira tutti e quattro i canali e prende
//        una ventina di secondi, che chi apre la tendina non deve aspettare
//        (e su Vercel gratuito una funzione lenta rischia di essere tagliata).
//        Ci pensa /api/notizie/giro, che il pannello chiama per conto suo.
// POST → i segni sulla singola notizia: «l'ho aperta io» e «tienila da parte».
//
// Riservata a chi è entrato col login (guardia-api).
import { NextResponse } from "next/server";
import { chiamanteAttivo } from "@/lib/guardia-api";
import {
  clienteServizio,
  finestraDiAdesso,
  fuoriArea,
  preparaParoleArea,
} from "@/lib/notizie-server";

export async function GET() {
  const chi = await chiamanteAttivo();
  if (!chi)
    return NextResponse.json({ ok: false, errore: "Non autorizzato" }, { status: 401 });

  const db = clienteServizio();
  if (!db)
    return NextResponse.json(
      { ok: false, errore: "Database non configurato" },
      { status: 500 },
    );

  const finestra = finestraDiAdesso();
  const [
    { data: notizie },
    { data: aree },
    { data: ultima },
    { data: fatta },
    { data: paroleDb },
    { data: bloccateDb },
  ] = await Promise.all([
      db
        .from("notizie")
        .select(
          "id, titolo, link, dominio, fonte_nome, area_id, lingua, pubblicata_at, punteggio, motivo, riprese, aperta_da, tenuta_da",
        )
        .order("punteggio", { ascending: false })
        // TUTTE (la pulizia le tiene a una settimana): si filtrano qui sotto
        .limit(1000),
      db.from("aree_operative").select("id, nome").order("nome"),
      db
        .from("notizie_raccolte")
        .select("fatta_at")
        .order("fatta_at", { ascending: false })
        .limit(1)
        .maybeSingle(),
      finestra
        ? db.from("notizie_raccolte").select("id").eq("id", finestra).maybeSingle()
        : Promise.resolve({ data: null }),
      db.from("notizie_parole_area").select("area_id, parola, tipo"),
      db.from("notizie_fonti").select("dominio").eq("bloccata", true),
    ]);

  // LE REGOLE NUOVE VALGONO ANCHE PER QUELLE GIÀ RACCOLTE (20/10/2026): una
  // notizia fuori dal mestiere della sua area, o di una testata col veto,
  // non si mostra più — senza cancellarla. Quelle tenute da parte restano.
  const paroleArea = preparaParoleArea(
    (paroleDb ?? []) as { area_id: string; parola: string; tipo: string }[],
  );
  const bloccate = new Set((bloccateDb ?? []).map((f) => f.dominio as string));
  const inTema = (notizie ?? []).filter(
    (n) =>
      (n.tenuta_da ?? []).length > 0 ||
      (!bloccate.has(n.dominio as string) &&
        !fuoriArea(n.titolo as string, n.area_id as string, paroleArea)),
  );
  // OGNI AREA HA IL SUO SPAZIO (21/10/2026): prendendo le prime 200 per
  // punteggio, l'Intelligenza Artificiale (che di notizie ne fa tantissime)
  // se ne prendeva 141 e Strategia, Software, Siti restavano con 1-3 pur
  // avendone 20 buone. Ora al massimo PER_AREA a testa, le tenute sempre.
  const PER_AREA = 25;
  const contate = new Map<string, number>();
  const visibili = inTema.filter((n) => {
    if ((n.tenuta_da ?? []).length > 0) return true;
    const k = n.area_id as string;
    const quante = contate.get(k) ?? 0;
    if (quante >= PER_AREA) return false;
    contate.set(k, quante + 1);
    return true;
  });

  return NextResponse.json({
    ok: true,
    // il pannello, vedendo questo, chiama /api/notizie/giro e poi rilegge
    giroDaFare: !!finestra && !fatta,
    aggiornataAt: ultima?.fatta_at ?? null,
    io: chi.nome,
    aree: aree ?? [],
    notizie: visibili.map((n) => ({
      id: n.id,
      titolo: n.titolo,
      link: n.link,
      fonte: n.fonte_nome || n.dominio,
      areaId: n.area_id,
      lingua: n.lingua,
      quando: n.pubblicata_at,
      motivo: n.motivo,
      riprese: n.riprese,
      apertaDa: n.aperta_da ?? [],
      tenutaDa: n.tenuta_da ?? [],
    })),
  });
}

/**
 * I due segni sulla notizia:
 *   «apri»  → l'ho aperta io, così un collega non ci rilavora sopra;
 *   «tieni» → mettila da parte, non buttarla con la pulizia settimanale
 *             (serve il venerdì, quando si monta la newsletter).
 */
export async function POST(richiesta: Request) {
  const chi = await chiamanteAttivo();
  if (!chi)
    return NextResponse.json({ ok: false, errore: "Non autorizzato" }, { status: 401 });
  const db = clienteServizio();
  if (!db)
    return NextResponse.json({ ok: false, errore: "Database non configurato" }, { status: 500 });

  const corpo = (await richiesta.json().catch(() => null)) as {
    id?: string;
    cosa?: "apri" | "tieni" | "lascia";
  } | null;
  if (!corpo?.id)
    return NextResponse.json({ ok: false, errore: "Manca la notizia" }, { status: 400 });

  const { data } = await db
    .from("notizie")
    .select("aperta_da, tenuta_da")
    .eq("id", corpo.id)
    .maybeSingle();
  if (!data)
    return NextResponse.json({ ok: false, errore: "Notizia non trovata" }, { status: 404 });

  const senza = (e: string[]) => e.filter((x) => x !== chi.nome);
  const con = (e: string[]) => (e.includes(chi.nome) ? e : [...e, chi.nome]);

  const campi =
    corpo.cosa === "tieni"
      ? { tenuta_da: con(data.tenuta_da ?? []) }
      : corpo.cosa === "lascia"
        ? { tenuta_da: senza(data.tenuta_da ?? []) }
        : { aperta_da: con(data.aperta_da ?? []) };

  await db.from("notizie").update(campi).eq("id", corpo.id);
  return NextResponse.json({ ok: true });
}
