// 🔑 AZZERA LA VERIFICA IN DUE PASSAGGI DI UNA PERSONA (03/10/2026).
// Serve quando qualcuno perde o cambia telefono: si cancella il
// collegamento con la sua app, e al prossimo accesso il CRM gli mostra un
// QR nuovo da inquadrare.
//
// Sicurezza: come /api/accessi/imposta — solo un amministratore ATTIVO,
// e la chiave di servizio resta qui sul server.
import { NextResponse } from "next/server";
import { createClient as createServiceClient } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";

export async function POST(request: Request) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const chiave = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !chiave)
    return NextResponse.json(
      { ok: false, errore: "Manca la chiave di servizio sul server." },
      { status: 500 },
    );

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user)
    return NextResponse.json(
      { ok: false, errore: "Devi essere entrato col tuo account." },
      { status: 401 },
    );

  const admin = createServiceClient(url, chiave, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const { data: chiamante } = await admin
    .from("utenti")
    .select("ruolo, stato")
    .eq("auth_id", user.id)
    .maybeSingle();
  if (!chiamante || chiamante.ruolo !== "admin" || chiamante.stato !== "attivo")
    return NextResponse.json(
      { ok: false, errore: "Solo la Proprietà può azzerare la verifica." },
      { status: 403 },
    );

  const corpo = (await request.json().catch(() => null)) as {
    utenteId?: string;
  } | null;
  const utenteId = corpo?.utenteId?.trim();
  if (!utenteId)
    return NextResponse.json(
      { ok: false, errore: "Manca la persona." },
      { status: 400 },
    );

  const { data: scheda } = await admin
    .from("utenti")
    .select("auth_id")
    .eq("id", utenteId)
    .maybeSingle();
  if (!scheda?.auth_id)
    return NextResponse.json(
      { ok: false, errore: "Questa persona non ha ancora un accesso al CRM." },
      { status: 400 },
    );

  const { data: fattori, error } = await admin.auth.admin.mfa.listFactors({
    userId: scheda.auth_id,
  });
  if (error)
    return NextResponse.json(
      { ok: false, errore: "Non riesco a leggere la verifica: " + error.message },
      { status: 500 },
    );
  let tolti = 0;
  for (const f of fattori?.factors ?? []) {
    const { error: e } = await admin.auth.admin.mfa.deleteFactor({
      id: f.id,
      userId: scheda.auth_id,
    });
    if (e)
      return NextResponse.json(
        { ok: false, errore: "Azzeramento non riuscito: " + e.message },
        { status: 500 },
      );
    tolti += 1;
  }
  return NextResponse.json({ ok: true, tolti });
}
