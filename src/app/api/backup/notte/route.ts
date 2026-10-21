// 💾 LA COPIA NOTTURNA (21/10/2026, S3) — la chiama Vercel una volta per
// notte (vercel.json › crons), col segreto CRON_SECRET nell'intestazione:
// chiunque altro riceve 401. Il lavoro vero sta in backup-server.ts.
// Se la copia non riesce, la Proprietà lo trova nella campana.
import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { faiBackup } from "@/lib/backup-server";

/** Leggere ~20.000 righe e caricarle su SharePoint: qualche secondo. */
export const maxDuration = 60;

export async function GET(request: Request) {
  const segreto = process.env.CRON_SECRET;
  if (!segreto || request.headers.get("authorization") !== `Bearer ${segreto}`)
    return NextResponse.json({ ok: false, errore: "Non autorizzato" }, { status: 401 });

  const esito = await faiBackup();

  if (!esito.ok) {
    console.error("[backup] copia notturna non riuscita:", esito.errore);
    // la campana alla Proprietà: una copia saltata va saputa subito
    try {
      const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
      const chiave = process.env.SUPABASE_SERVICE_ROLE_KEY;
      if (url && chiave) {
        const db = createClient(url, chiave, {
          auth: { autoRefreshToken: false, persistSession: false },
        });
        const { data: admin } = await db.from("utenti").select("id").eq("ruolo", "admin");
        const perIds = (admin ?? []).map((u) => u.id as string);
        const adesso = new Date();
        if (perIds.length > 0)
          await db.from("notifiche").insert({
            id: crypto.randomUUID(),
            tipo: "ticket",
            testo: `⚠️ La copia notturna dei dati non è riuscita: ${esito.errore ?? "motivo sconosciuto"}`,
            da_nome: "CRM",
            per_ids: perIds,
            letto_da: [],
            chiave: `backup-fallito-${adesso.toISOString().slice(0, 10)}`,
            creato_at: adesso.toISOString(),
          });
      }
    } catch {
      // la campana è un di più: l'errore resta nei log di Vercel
    }
  }
  return NextResponse.json(esito, { status: esito.ok ? 200 : 500 });
}
