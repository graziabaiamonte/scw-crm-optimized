// 📰 IL GIRO DI RACCOLTA (01/09/2026).
//
// Sta in una rotta sua perché è LENTO: quattro canali, un centinaio di
// chiamate, una ventina di secondi. Chi apre la tendina non deve aspettarlo
// — legge quello che c'è e intanto il pannello fa partire questo.
//
// IL LUCCHETTO. La finestra ("2026-09-01-13") è la chiave primaria di
// `notizie_raccolte`: chi riesce a inserirla fa il giro, tutti gli altri si
// sentono rispondere «già fatto» e tirano dritto. Così dieci persone che
// arrivano insieme alle 13 non scaricano dieci volte.
//
// NIENTE CRON SU VERCEL: il piano gratuito ne ammette UNO AL GIORNO e un
// orario a ±59 minuti (verificato sulla documentazione il 01/09), e tre giri
// al giorno farebbero proprio fallire la pubblicazione. Quindi il giro lo
// fanno i browser aperti in ufficio: il pannello controlla ogni dieci minuti
// e chiama qui quando la finestra è scoperta.
import { NextResponse } from "next/server";
import { chiamanteAttivo } from "@/lib/guardia-api";
import {
  clienteServizio,
  finestraDiAdesso,
  pesoAggiornato,
  preparaParoleArea,
  raccogli,
  trovaFeed,
  type Fonte,
  type Ricerca,
} from "@/lib/notizie-server";

/** Un giro pieno gira sui 20 secondi: qui si dice che può prenderseli. */
export const maxDuration = 60;

/** Quante se ne tengono per area: dieci in vetrina, qualcuna di scorta. */
const PER_AREA = 12;
/** Tetto per testata dentro un'area: nessun portale si prende una sezione. */
const PER_DOMINIO = 3;
/** Quante fonti nuove si va a cercare il feed a ogni giro. */
const FEED_PER_GIRO = 5;
/** Ogni quanto si riprova a cercare il feed di chi non l'aveva. */
const GIORNI_RIPROVA_FEED = 7;

type Db = NonNullable<ReturnType<typeof clienteServizio>>;

export async function POST() {
  const chi = await chiamanteAttivo();
  if (!chi)
    return NextResponse.json({ ok: false, errore: "Non autorizzato" }, { status: 401 });
  const db = clienteServizio();
  if (!db)
    return NextResponse.json({ ok: false, errore: "Database non configurato" }, { status: 500 });

  const finestra = finestraDiAdesso();
  if (!finestra)
    return NextResponse.json({ ok: true, fatto: false, perche: "fuori orario" });

  // il lucchetto: chi inserisce per primo fa il giro, gli altri passano
  const { error } = await db
    .from("notizie_raccolte")
    .insert({ id: finestra, quante: 0 });
  if (error)
    return NextResponse.json({ ok: true, fatto: false, perche: "già fatto" });

  try {
    const quante = await giro(db, finestra);
    return NextResponse.json({ ok: true, fatto: true, quante });
  } catch (e) {
    // il lucchetto va tolto, altrimenti la finestra resta bruciata per sempre
    await db.from("notizie_raccolte").delete().eq("id", finestra);
    return NextResponse.json(
      { ok: false, errore: e instanceof Error ? e.message : "giro fallito" },
      { status: 500 },
    );
  }
}

async function giro(db: Db, finestra: string): Promise<number> {
  const [
    { data: ricercheDb },
    { data: fontiDb },
    { data: inVetrina },
    { count },
    { data: escluseDb },
    { data: paroleDb },
  ] = await Promise.all([
    db.from("notizie_ricerche").select("area_id, testo, lingua").eq("attiva", true),
    db
      .from("notizie_fonti")
      .select("dominio, peso, apparizioni, bloccata, feed, feed_cercato_at"),
    db.from("notizie").select("dominio"),
    db.from("notizie_raccolte").select("id", { count: "exact", head: true }),
    db.from("notizie_esclusioni").select("parola"),
    // il vocabolario di ogni area (blocco 101): senza la tabella resta vuoto
    db.from("notizie_parole_area").select("area_id, parola, tipo"),
  ]);

  const ricerche: Ricerca[] = (ricercheDb ?? []).map((r) => ({
    areaId: r.area_id as string,
    testo: r.testo as string,
    lingua: (r.lingua as string) ?? "it",
  }));
  if (ricerche.length === 0) return 0;

  const fonti: Fonte[] = (fontiDb ?? []).map((f) => ({
    dominio: f.dominio as string,
    peso: Number(f.peso),
    feed: f.feed as string | null,
    bloccata: !!f.bloccata,
  }));
  const apparizioni = new Map(
    (fontiDb ?? []).map((f) => [f.dominio as string, Number(f.apparizioni)]),
  );

  // TURNAZIONE: quanto ogni testata occupa GIÀ la rassegna. Chi è dentro
  // con cinque pezzi scende, chi non c'è prende la spinta.
  const usciteRecenti = new Map<string, number>();
  for (const r of inVetrina ?? [])
    usciteRecenti.set(
      r.dominio as string,
      (usciteRecenti.get(r.dominio as string) ?? 0) + 1,
    );

  const { notizie: trovate, dettaglio } = await raccogli({
    ricerche,
    fonti,
    escluse: (escluseDb ?? []).map((e) => e.parola as string),
    paroleArea: preparaParoleArea((paroleDb ?? []) as { area_id: string; parola: string; tipo: string }[]),
    usciteRecenti,
    giro: count ?? 0,
  });
  if (trovate.length === 0) {
    await scrivi(db, finestra, 0, dettaglio);
    return 0;
  }

  // ── LA SCELTA: le migliori per area, ma senza monocolture ────────────
  const perArea = new Map<string, typeof trovate>();
  const quanteDelDominio = new Map<string, number>();
  for (const n of trovate) {
    const elenco = perArea.get(n.areaId) ?? [];
    const chiave = `${n.areaId}|${n.dominio}`;
    if (elenco.length >= PER_AREA) continue;
    if ((quanteDelDominio.get(chiave) ?? 0) >= PER_DOMINIO) continue;
    quanteDelDominio.set(chiave, (quanteDelDominio.get(chiave) ?? 0) + 1);
    elenco.push(n);
    perArea.set(n.areaId, elenco);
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
  const aggiornate = [...viste].map(([dominio, v]) => {
    const totale = (apparizioni.get(dominio) ?? 0) + v.quante;
    return {
      dominio,
      nome: v.nome,
      apparizioni: totale,
      peso: pesoAggiornato(totale),
      vista_at: adesso,
      bloccata: fonti.find((f) => f.dominio === dominio)?.bloccata ?? false,
    };
  });
  if (aggiornate.length > 0)
    await db.from("notizie_fonti").upsert(aggiornate, { onConflict: "dominio" });

  // ── le notizie: upsert, così le riprese si aggiornano senza doppioni ──
  await db.from("notizie").upsert(
    scelte.map((n) => ({
      id: n.id,
      titolo: n.titolo,
      link: n.link,
      dominio: n.dominio,
      fonte_nome: n.fonteNome,
      area_id: n.areaId,
      lingua: n.lingua,
      pubblicata_at: n.pubblicataAt ?? null,
      raccolta_at: adesso,
      punteggio: n.punteggio,
      motivo: n.motivo,
      riprese: n.riprese,
    })),
    { onConflict: "id" },
  );

  await cercaFeedNuovi(db, fontiDb ?? []);
  await scrivi(db, finestra, scelte.length, { ...dettaglio, salvate: scelte.length });

  // ── pulizia: la rassegna guarda avanti, non è un archivio. Quello che
  //    qualcuno ha messo da parte NON si tocca.
  const limite = new Date(Date.now() - 7 * 24 * 3_600_000).toISOString();
  await db
    .from("notizie")
    .delete()
    .lt("raccolta_at", limite)
    .eq("tenuta_da", "{}");

  return scelte.length;
}

/**
 * IL CANALE DELLE TESTATE BRAVE, cercato da solo. Poche per giro: è una
 * chiamata al sito, non deve rallentare la raccolta. Chi non ce l'ha si
 * segna comunque la data, così non lo si ricerca a ogni giro.
 */
async function cercaFeedNuovi(
  db: Db,
  fontiDb: { dominio: string; peso: number; feed: string | null; feed_cercato_at: string | null }[],
): Promise<void> {
  const scaduto = Date.now() - GIORNI_RIPROVA_FEED * 24 * 3_600_000;
  const daCercare = fontiDb
    .filter(
      (f) =>
        Number(f.peso) >= 4 &&
        !f.feed &&
        (!f.feed_cercato_at || new Date(f.feed_cercato_at).getTime() < scaduto),
    )
    .slice(0, FEED_PER_GIRO);
  if (daCercare.length === 0) return;

  const adesso = new Date().toISOString();
  const esiti = await Promise.all(
    daCercare.map(async (f) => ({
      dominio: f.dominio,
      feed: (await trovaFeed(f.dominio)) || null,
      feed_cercato_at: adesso,
    })),
  );
  await db.from("notizie_fonti").upsert(esiti, { onConflict: "dominio" });
}

/**
 * LA SCATOLA NERA. Il primo giro vero ha portato 30 notizie e zero dalle
 * ricerche in inglese, che erano attive: senza numeri si tira a indovinare.
 * Qui resta scritto quante ricerche hanno risposto, quante voci per lingua
 * e quante notizie sono state scartate e perché.
 */
async function scrivi(
  db: Db,
  finestra: string,
  quante: number,
  dettaglio: Record<string, unknown>,
): Promise<void> {
  await db
    .from("notizie_raccolte")
    .update({ quante, dettaglio, fatta_at: new Date().toISOString() })
    .eq("id", finestra);
}
