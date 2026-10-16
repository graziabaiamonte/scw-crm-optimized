// 🔗 IL MODULO ONLINE DEL PIANO — la porta PUBBLICA del cliente (24/08/2026).
// Niente login: fa da chiave il GETTONE segreto del link univoco. Il cliente
// LEGGE il suo piano (GET) e RISPONDE (POST): ok riga per riga, note, firma.
// Le risposte finiscono dritte nel database — le stesse colonne che il CRM
// già sincronizza (approvata_dal_cliente, note_cliente, firma, risposta_at) —
// quindi nel CRM arrivano da sole, con l'avviso «novità» in tempo reale.
// Le note INTERNE degli operativi non escono mai da qui.
import { NextResponse } from "next/server";
import { createClient as createServiceClient } from "@supabase/supabase-js";

const servizio = () => {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const chiave = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !chiave) return null;
  return createServiceClient(url, chiave, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
};

type RigaDb = {
  id: string;
  ordine: number | null;
  data: string | null;
  data_fine: string | null;
  argomento: string | null;
  contenuto: string | null;
  varianti: Record<string, string> | null;
  link_media: string | null;
  nome_media: string | null;
  media: { link: string; nome?: string; cartella?: boolean; tipo?: string }[] | null;
  hashtag: string | null;
  tipologia: string | null;
  canali: string[] | null;
  url: string | null;
  stato: string;
  approvata_dal_cliente: boolean | null;
  note_cliente: string | null;
};

/** Il piano del gettone, o null. Il gettone deve avere una forma sensata. */
async function pianoDelToken(token: string) {
  if (!/^[a-z0-9-]{16,64}$/i.test(token)) return null;
  const db = servizio();
  if (!db) return null;
  const { data } = await db
    .from("piani")
    .select(
      "id, cliente_nome, servizio_nome, mese, stato, obiettivo, note_cliente, firma_cliente, risposta_at, creato_da_id, campagna",
    )
    .eq("token_cliente", token)
    .maybeSingle();
  return data ?? null;
}

/** Il mese leggibile: "2026-09" → "Settembre 2026". */
const meseTesto = (m: string) => {
  const [a, mm] = m.split("-").map(Number);
  const t = new Date(a, (mm ?? 1) - 1, 1).toLocaleDateString("it-IT", {
    month: "long",
    year: "numeric",
  });
  return t.charAt(0).toUpperCase() + t.slice(1);
};

export async function GET(
  _richiesta: Request,
  ctx: { params: Promise<{ token: string }> },
) {
  const { token } = await ctx.params;
  const piano = await pianoDelToken(token);
  if (!piano) {
    return NextResponse.json(
      { ok: false, errore: "Questo link non corrisponde a nessun piano." },
      { status: 404 },
    );
  }

  const db = servizio()!;
  const { data: righe } = await db
    .from("piano_righe")
    .select(
      "id, ordine, data, data_fine, argomento, contenuto, varianti, link_media, nome_media, media, hashtag, tipologia, canali, url, stato, approvata_dal_cliente, note_cliente",
    )
    .eq("piano_id", piano.id)
    .order("ordine", { ascending: true });

  return NextResponse.json({
    ok: true,
    piano: {
      cliente: piano.cliente_nome,
      servizio: piano.servizio_nome,
      mese: piano.mese,
      stato: piano.stato,
      obiettivo: piano.obiettivo ?? undefined,
      // le impostazioni della campagna pubblicitaria (01/10/2026)
      campagna: piano.campagna ?? undefined,
      osservazioni: piano.note_cliente ?? undefined,
      firma: piano.firma_cliente ?? undefined,
      rispostaAt: piano.risposta_at ?? undefined,
      righe: ((righe ?? []) as RigaDb[]).map((r) => ({
        id: r.id,
        data: r.data ?? undefined,
        dataFine: r.data_fine ?? undefined,
        argomento: r.argomento ?? undefined,
        contenuto: r.contenuto ?? undefined,
        varianti: r.varianti ?? undefined,
        linkMedia: r.link_media ?? undefined,
        nomeMedia: r.nome_media ?? undefined,
        // tutto il materiale (caroselli): l'elenco se c'è, sennò il singolo
        media:
          r.media && r.media.length > 0
            ? r.media.filter((m) => m.link)
            : r.link_media
              ? [{ link: r.link_media, nome: r.nome_media ?? undefined }]
              : [],
        hashtag: r.hashtag ?? undefined,
        tipologia: r.tipologia ?? undefined,
        canali: r.canali ?? [],
        // il link all'articolo pubblicato (piano del blog, 30/09/2026)
        url: r.url ?? undefined,
        approvata: r.approvata_dal_cliente ?? undefined,
        nota: r.note_cliente ?? undefined,
      })),
    },
  });
}

export async function POST(
  richiesta: Request,
  ctx: { params: Promise<{ token: string }> },
) {
  const { token } = await ctx.params;
  const piano = await pianoDelToken(token);
  if (!piano) {
    return NextResponse.json(
      { ok: false, errore: "Questo link non corrisponde a nessun piano." },
      { status: 404 },
    );
  }
  if (piano.stato === "approvato" || piano.stato === "approvato_scaduto") {
    return NextResponse.json(
      {
        ok: false,
        errore:
          "Questo piano è già stato approvato: per modifiche contattateci pure via mail.",
      },
      { status: 409 },
    );
  }

  const corpo = (await richiesta.json().catch(() => null)) as {
    righe?: { id?: string; ok?: boolean | null; nota?: string }[];
    approvoTutto?: boolean;
    osservazioni?: string;
    firma?: string;
  } | null;
  // la firma non si chiede più (01/10/2026): il link è del cliente e il
  // momento della risposta si registra qui sotto. Se arriva (modulo vecchio
  // ancora aperto) si tiene, ma non è obbligatoria.
  const firma = corpo?.firma?.trim().slice(0, 120) || undefined;
  const risposte = (corpo?.righe ?? []).slice(0, 300);

  const db = servizio()!;
  // le righe vere del piano: si aggiornano solo quelle (mai fidarsi degli id)
  const { data: righeVere } = await db
    .from("piano_righe")
    .select("id")
    .eq("piano_id", piano.id);
  const idVeri = new Set((righeVere ?? []).map((r) => String(r.id)));

  for (const r of risposte) {
    if (!r.id || !idVeri.has(String(r.id))) continue;
    const patch: Record<string, unknown> = {};
    if (typeof r.ok === "boolean") patch.approvata_dal_cliente = r.ok;
    if (typeof r.nota === "string")
      patch.note_cliente = r.nota.trim().slice(0, 2000) || null;
    if (Object.keys(patch).length === 0) continue;
    await db
      .from("piano_righe")
      .update(patch)
      .eq("id", r.id)
      .eq("piano_id", piano.id);
  }

  // «Approvo tutto il piano» vince su tutto: ogni riga prende l'ok
  if (corpo?.approvoTutto === true) {
    await db
      .from("piano_righe")
      .update({ approvata_dal_cliente: true })
      .eq("piano_id", piano.id);
  }

  const { error } = await db
    .from("piani")
    .update({
      ...(firma ? { firma_cliente: firma } : {}),
      note_cliente: corpo?.osservazioni?.trim().slice(0, 4000) || null,
      risposta_at: new Date().toISOString(),
    })
    .eq("id", piano.id);
  if (error) {
    return NextResponse.json(
      { ok: false, errore: "Le risposte non sono state salvate: riprovate." },
      { status: 500 },
    );
  }

  // ── LA CAMPANA: la risposta del cliente suona nel CRM ────────────────
  // Destinatari: chi ha creato il piano + gli amministratori attivi. La
  // chiave anti-doppione (indice unico) tiene UNA notifica per piano per
  // ora: se il cliente corregge e rimanda subito, non spamma la campana.
  try {
    const { data: conteggio } = await db
      .from("piano_righe")
      .select("approvata_dal_cliente")
      .eq("piano_id", piano.id);
    const si = (conteggio ?? []).filter(
      (r) => r.approvata_dal_cliente === true,
    ).length;
    const no = (conteggio ?? []).filter(
      (r) => r.approvata_dal_cliente === false,
    ).length;

    const { data: admin } = await db
      .from("utenti")
      .select("id")
      .eq("ruolo", "admin")
      .eq("stato", "attivo");
    const perIds = [
      ...new Set(
        [piano.creato_da_id, ...(admin ?? []).map((u) => u.id)].filter(
          (x): x is string => !!x,
        ),
      ),
    ];
    if (perIds.length > 0) {
      const adesso = new Date();
      const oraTonda = `${adesso.toISOString().slice(0, 13)}`; // per l'anti-doppione
      // insert secco: se la chiave esiste già (stessa ora), l'indice unico
      // lo rifiuta e va bene così — la campana ha già suonato
      await db.from("notifiche").insert({
        id: crypto.randomUUID(),
        tipo: "ticket", // etichetta a video: «Notifica»
        testo: `${piano.cliente_nome}: il cliente ha risposto al piano di ${meseTesto(piano.mese)} — ${si} SI · ${no} NO${firma ? `, firma «${firma}»` : ""}`,
        // senza firma, la notifica arriva «dal cliente» (la sua azienda)
        da_nome: firma ?? piano.cliente_nome,
        per_ids: perIds,
        letto_da: [],
        href: `/piani?apri=${piano.id}`,
        chiave: `piano-risposta-${piano.id}-${oraTonda}`,
        creato_at: adesso.toISOString(),
      });
    }
  } catch {
    // la campana è un di più: se non suona, le risposte restano salvate
  }

  return NextResponse.json({ ok: true });
}
