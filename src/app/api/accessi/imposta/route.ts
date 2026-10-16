// 🔑 CREA/AGGIORNA UN ACCESSO AL CRM — la strada nuova (19/08/2026).
// La registrazione dall'esterno è stata chiusa: gli account li fa SOLO
// l'amministratore dalla scheda Utenti e Gruppi (mail + password), e questa
// rotta li scrive in Supabase Auth con la chiave di servizio.
//
// Sicurezza:
//  · può chiamarla solo un utente ENTRATO che risulta amministratore ATTIVO;
//  · la chiave di servizio (SUPABASE_SERVICE_ROLE_KEY) vive SOLO qui sul
//    server, in .env.local e nelle variabili di Vercel — mai nel browser.
import { NextResponse } from "next/server";
import { createClient as createServiceClient } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import { controllaPassword } from "@/lib/password-server";

// S10 (16/10/2026): la password scritta dalla Proprietà è PROVVISORIA —
// al primo accesso la persona deve sceglierne una sua (il proxy la manda
// a /reimposta-password finché il segno non si spegne).
const DA_CAMBIARE = { cambia_password: true };

export async function POST(request: Request) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const chiave = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !chiave) {
    return NextResponse.json(
      {
        ok: false,
        errore:
          "Manca la chiave di servizio sul server: aggiungi SUPABASE_SERVICE_ROLE_KEY in .env.local (Supabase → Settings → API Keys → service_role) e riavvia.",
      },
      { status: 500 },
    );
  }

  // ── Chi sta chiamando? Deve essere un amministratore attivo. ──────────
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json(
      { ok: false, errore: "Devi essere entrato col tuo account." },
      { status: 401 },
    );
  }

  const admin = createServiceClient(url, chiave, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const { data: chiamante } = await admin
    .from("utenti")
    .select("id, ruolo, stato")
    .eq("auth_id", user.id)
    .maybeSingle();
  if (!chiamante || chiamante.ruolo !== "admin" || chiamante.stato !== "attivo") {
    return NextResponse.json(
      { ok: false, errore: "Solo la Proprietà può creare gli accessi." },
      { status: 403 },
    );
  }

  // ── I dati della scheda ────────────────────────────────────────────────
  const corpo = (await request.json().catch(() => null)) as {
    utenteId?: string;
    nome?: string;
    email?: string;
    password?: string;
    ruolo?: string;
  } | null;
  const utenteId = corpo?.utenteId?.trim();
  const email = corpo?.email?.trim().toLowerCase();
  const password = corpo?.password ?? "";
  if (!utenteId || !email || !email.includes("@")) {
    return NextResponse.json(
      { ok: false, errore: "Servono la persona e una email valida." },
      { status: 400 },
    );
  }
  if (password) {
    const difetto = await controllaPassword(password, {
      email,
      nome: corpo?.nome,
    });
    if (difetto) {
      return NextResponse.json({ ok: false, errore: difetto }, { status: 400 });
    }
  }

  // ── La scheda nel database (se la sincronizzazione non è ancora
  //    passata, si crea qui il minimo indispensabile) ────────────────────
  const { data: scheda } = await admin
    .from("utenti")
    .select("id, auth_id")
    .eq("id", utenteId)
    .maybeSingle();
  if (!scheda) {
    const { error } = await admin.from("utenti").insert({
      id: utenteId,
      nome: corpo?.nome?.trim() || utenteId,
      email,
      ruolo: corpo?.ruolo || "operativo",
      stato: "attivo",
    });
    if (error) {
      return NextResponse.json(
        { ok: false, errore: "Non riesco a creare la scheda: " + error.message },
        { status: 500 },
      );
    }
  }

  // ── L'account vero su Supabase Auth ───────────────────────────────────
  let authId = scheda?.auth_id as string | null | undefined;

  if (authId) {
    // account già collegato: si aggiornano email e (se scritta) password
    const { error } = await admin.auth.admin.updateUserById(authId, {
      email,
      email_confirm: true,
      ...(password ? { password, app_metadata: DA_CAMBIARE } : {}),
    });
    if (error) {
      return NextResponse.json(
        { ok: false, errore: "Aggiornamento non riuscito: " + error.message },
        { status: 500 },
      );
    }
  } else {
    if (!password) {
      return NextResponse.json(
        {
          ok: false,
          errore:
            "Questa persona non ha ancora un accesso: scrivi anche una password provvisoria (almeno 12 caratteri).",
        },
        { status: 400 },
      );
    }
    const creato = await admin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      app_metadata: DA_CAMBIARE,
    });
    if (creato.error) {
      // la mail esiste già in Auth (per esempio una vecchia registrazione):
      // si ritrova l'account e si aggancia, aggiornando la password
      const gia = /already|exist/i.test(creato.error.message);
      if (!gia) {
        return NextResponse.json(
          { ok: false, errore: "Creazione non riuscita: " + creato.error.message },
          { status: 500 },
        );
      }
      const elenco = await admin.auth.admin.listUsers({ page: 1, perPage: 1000 });
      const esistente = elenco.data?.users?.find(
        (u) => u.email?.toLowerCase() === email,
      );
      if (!esistente) {
        return NextResponse.json(
          { ok: false, errore: "La mail risulta già usata ma non trovo l'account." },
          { status: 500 },
        );
      }
      authId = esistente.id;
      const { error } = await admin.auth.admin.updateUserById(authId, {
        password,
        email_confirm: true,
        app_metadata: DA_CAMBIARE,
      });
      if (error) {
        return NextResponse.json(
          { ok: false, errore: "Aggancio non riuscito: " + error.message },
          { status: 500 },
        );
      }
    } else {
      authId = creato.data.user?.id;
    }
  }

  // ── La scheda si aggancia e si attiva ─────────────────────────────────
  const { error: errFinale } = await admin
    .from("utenti")
    .update({ email, auth_id: authId, stato: "attivo" })
    .eq("id", utenteId);
  if (errFinale) {
    return NextResponse.json(
      { ok: false, errore: "Aggancio della scheda non riuscito: " + errFinale.message },
      { status: 500 },
    );
  }

  return NextResponse.json({ ok: true });
}
