// 📰 LA RASSEGNA — la porta del CRM (31/08/2026).
//
// GET  → l'elenco del giorno, già ordinato, con le aree per la tendina.
//        Se la finestra delle 9 / 13 / 16 non è ancora stata fatta, la fa
//        adesso: il primo che entra aggiorna per tutti, senza aspettare.
// POST → segna una notizia come «aperta da», così due operativi non
//        lavorano sulla stessa.
//
// Riservata a chi è entrato col login (guardia-api). Il motore scrive con
// la chiave di servizio: le notizie non sono dati di nessuno, stanno nel
// database una volta sola e le legge tutta la squadra.
import { NextResponse } from "next/server";
import { chiamanteAttivo } from "@/lib/guardia-api";
import {
  clienteServizio,
  finestraDiAdesso,
  pesoAggiornato,
  raccogli,
  type Ricerca,
} from "@/lib/notizie-server";

/** Quante se ne tengono per area: dieci in vetrina, qualcuna di scorta. */
const PER_AREA = 12;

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

  // ── la finestra di adesso è già stata fatta? ──────────────────────────
  const finestra = finestraDiAdesso();
  let aggiornataOra = false;
  if (finestra) {
    const { data: gia } = await db
      .from("notizie_raccolte")
      .select("id")
      .eq("id", finestra)
      .maybeSingle();
    if (!gia) {
      // il lucchetto è la chiave primaria: se due entrano insieme, uno solo
      // riesce a inserire e l'altro tira dritto a leggere
      const { error } = await db
        .from("notizie_raccolte")
        .insert({ id: finestra, quante: 0 });
      if (!error) {
        const quante = await aggiorna(db);
        await db
          .from("notizie_raccolte")
          .update({ quante, fatta_at: new Date().toISOString() })
          .eq("id", finestra);
        aggiornataOra = true;
      }
    }
  }

  const [{ data: notizie }, { data: aree }, { data: ultima }] = await Promise.all([
    db
      .from("notizie")
      .select(
        "id, titolo, link, dominio, fonte_nome, area_id, pubblicata_at, punteggio, motivo, riprese, aperta_da",
      )
      .order("punteggio", { ascending: false })
      .limit(120),
    db.from("aree_operative").select("id, nome").order("nome"),
    db
      .from("notizie_raccolte")
      .select("fatta_at")
      .order("fatta_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);

  return NextResponse.json({
    ok: true,
    aggiornataOra,
    aggiornataAt: ultima?.fatta_at ?? null,
    aree: aree ?? [],
    notizie: (notizie ?? []).map((n) => ({
      id: n.id,
      titolo: n.titolo,
      link: n.link,
      fonte: n.fonte_nome || n.dominio,
      areaId: n.area_id,
      quando: n.pubblicata_at,
      motivo: n.motivo,
      riprese: n.riprese,
      apertaDa: n.aperta_da ?? [],
    })),
  });
}

/** «L'ho presa io»: il segno che evita il doppio lavoro. */
export async function POST(richiesta: Request) {
  const chi = await chiamanteAttivo();
  if (!chi)
    return NextResponse.json({ ok: false, errore: "Non autorizzato" }, { status: 401 });
  const db = clienteServizio();
  if (!db)
    return NextResponse.json({ ok: false, errore: "Database non configurato" }, { status: 500 });

  const corpo = (await richiesta.json().catch(() => null)) as { id?: string } | null;
  if (!corpo?.id)
    return NextResponse.json({ ok: false, errore: "Manca la notizia" }, { status: 400 });

  const { data } = await db
    .from("notizie")
    .select("aperta_da")
    .eq("id", corpo.id)
    .maybeSingle();
  const gia: string[] = data?.aperta_da ?? [];
  if (!gia.includes(chi.nome)) {
    await db
      .from("notizie")
      .update({ aperta_da: [...gia, chi.nome] })
      .eq("id", corpo.id);
  }
  return NextResponse.json({ ok: true });
}

// ── IL GIRO DI RACCOLTA ─────────────────────────────────────────────────
type Db = NonNullable<ReturnType<typeof clienteServizio>>;

async function aggiorna(db: Db): Promise<number> {
  const [{ data: ricercheDb }, { data: fontiDb }] = await Promise.all([
    db.from("notizie_ricerche").select("area_id, testo").eq("attiva", true),
    db.from("notizie_fonti").select("dominio, peso, apparizioni, bloccata"),
  ]);

  const ricerche: Ricerca[] = (ricercheDb ?? []).map((r) => ({
    areaId: r.area_id as string,
    testo: r.testo as string,
  }));
  if (ricerche.length === 0) return 0;

  const pesi = new Map<string, number>();
  const apparizioni = new Map<string, number>();
  const bloccate = new Set<string>();
  for (const f of fontiDb ?? []) {
    pesi.set(f.dominio as string, Number(f.peso));
    apparizioni.set(f.dominio as string, Number(f.apparizioni));
    if (f.bloccata) bloccate.add(f.dominio as string);
  }

  const trovate = await raccogli(ricerche, pesi, bloccate);
  if (trovate.length === 0) return 0;

  // ── le migliori per area (le altre si scartano: la vetrina è corta) ──
  const perArea = new Map<string, typeof trovate>();
  for (const n of trovate) {
    const elenco = perArea.get(n.areaId) ?? [];
    if (elenco.length < PER_AREA) {
      elenco.push(n);
      perArea.set(n.areaId, elenco);
    }
  }
  const scelte = [...perArea.values()].flat();

  // ── le fonti: chi ricorre sale di peso, da solo ──────────────────────
  const viste = new Map<string, { nome: string; quante: number }>();
  for (const n of scelte) {
    const v = viste.get(n.dominio) ?? { nome: n.fonteNome, quante: 0 };
    v.quante += 1;
    viste.set(n.dominio, v);
  }
  const adesso = new Date().toISOString();
  const fonti = [...viste].map(([dominio, v]) => {
    const totale = (apparizioni.get(dominio) ?? 0) + v.quante;
    return {
      dominio,
      nome: v.nome,
      apparizioni: totale,
      peso: pesoAggiornato(totale),
      vista_at: adesso,
      bloccata: bloccate.has(dominio),
    };
  });
  if (fonti.length > 0)
    await db.from("notizie_fonti").upsert(fonti, { onConflict: "dominio" });

  // ── le notizie: upsert, così le riprese si aggiornano senza doppioni ──
  await db.from("notizie").upsert(
    scelte.map((n) => ({
      id: n.id,
      titolo: n.titolo,
      link: n.link,
      dominio: n.dominio,
      fonte_nome: n.fonteNome,
      area_id: n.areaId,
      pubblicata_at: n.pubblicataAt ?? null,
      raccolta_at: adesso,
      punteggio: n.punteggio,
      motivo: n.motivo,
      riprese: n.riprese,
    })),
    { onConflict: "id" },
  );

  // ── pulizia: la rassegna guarda avanti, non è un archivio ────────────
  const limite = new Date(Date.now() - 7 * 24 * 3_600_000).toISOString();
  await db.from("notizie").delete().lt("raccolta_at", limite);

  return scelte.length;
}
