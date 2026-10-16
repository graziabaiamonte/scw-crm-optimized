// 🔑 LA PERSONA SCEGLIE LA SUA PASSWORD (S10, 16/10/2026)
// Al primo accesso (password provvisoria data dalla Proprietà) o dal link
// di reimpostazione di Supabase. Le regole le controlla il server, poi la
// password si scrive con la chiave di servizio e si spegne il segno
// «cambia_password» (che la persona da sola non potrebbe togliere: sta
// negli app_metadata, scrivibili solo dal server).
// Rotta APERTA nel proxy (chi deve cambiarla non ha ancora il secondo
// passaggio): qui dentro si controlla che ci sia una sessione vera.
import { NextResponse } from "next/server";
import { createClient as createServiceClient } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import { controllaPassword } from "@/lib/password-server";

export async function POST(request: Request) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const chiave = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !chiave) {
    return NextResponse.json(
      { ok: false, errore: "Manca la chiave di servizio sul server." },
      { status: 500 },
    );
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json(
      {
        ok: false,
        errore: "Il collegamento è scaduto o non sei entrato: rifai l'accesso (o fatti rimandare il link).",
      },
      { status: 401 },
    );
  }

  const corpo = (await request.json().catch(() => null)) as {
    password?: string;
  } | null;
  const password = corpo?.password ?? "";

  const admin = createServiceClient(url, chiave, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const { data: scheda } = await admin
    .from("utenti")
    .select("nome")
    .eq("auth_id", user.id)
    .maybeSingle();

  const difetto = await controllaPassword(password, {
    email: user.email,
    nome: scheda?.nome,
  });
  if (difetto) {
    return NextResponse.json({ ok: false, errore: difetto }, { status: 400 });
  }

  const { error } = await admin.auth.admin.updateUserById(user.id, {
    password,
    // null toglie anche il cambio «per tutti dal giorno…» (blocco 94)
    app_metadata: { cambia_password: false, cambia_password_dal: null },
  });
  if (error) {
    return NextResponse.json(
      { ok: false, errore: "Non sono riuscito a salvarla: " + error.message },
      { status: 500 },
    );
  }
  return NextResponse.json({ ok: true });
}
