// LA PORTA D'INGRESSO. Gira sul server prima di ogni pagina: rinnova la
// sessione di chi è entrato e, quando gli accessi sono ACCESI, manda al
// login chi non lo ha fatto.
//
// L'INTERRUTTORE è `NEXT_PUBLIC_AUTH_ATTIVA` in .env.local: finché non è
// "true" il CRM resta aperto com'è oggi (selettore finto, dati nel browser)
// e il login si può provare comunque andando a /login. Così si costruisce
// e collauda tutto senza chiudersi fuori, e si accende quando i quattro
// account esistono davvero.
import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { DUE_PASSAGGI_ATTIVI, PAGINA_VERIFICA } from "@/lib/due-passaggi";

// Le porte che restano aperte anche con gli accessi accesi.
// (/registrati non esiste più: la registrazione dall'esterno è chiusa,
// gli account li crea l'amministratore da Utenti e Gruppi — 19/08/2026.)
const APERTE = [
  "/login",
  "/in-attesa",
  "/esci",
  "/reimposta-password",
  // La rotta PUBBLICA delle iscrizioni newsletter dal futuro sito: ha già
  // il suo token condiviso, il login qui la strozzerebbe (21/08/2026).
  "/api/newsletter/iscrizione",
  // Il MODULO ONLINE del piano editoriale (24/08/2026): il cliente apre
  // il suo link univoco senza account — fa da chiave il gettone segreto.
  "/piano-cliente",
  "/api/piano-cliente",
  // Informativa privacy e termini (25/09/2026): Google Cloud li vuole
  // raggiungibili da chiunque, senza login.
  "/privacy",
  "/termini",
  // la pagina di presentazione: è la «home page» indicata a Google
  "/informazioni",
  // le segnalazioni della regola sulle fonti fidate (16/10/2026): le manda
  // il browser da solo, senza login
  "/api/csp-segnalazione",
  // la persona sceglie la sua password (16/10/2026): la rotta controlla da
  // sé la sessione, e chi deve cambiarla non ha ancora il secondo passaggio
  "/api/accessi/cambia-password",
  // la copia notturna (21/10/2026): la chiama Vercel, senza login — la
  // rotta vuole il segreto CRON_SECRET, chiunque altro riceve 401
  "/api/backup/notte",
];

export async function proxy(request: NextRequest) {
  let risposta = NextResponse.next({ request });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(daImpostare) {
          daImpostare.forEach(({ name, value }) =>
            request.cookies.set(name, value),
          );
          risposta = NextResponse.next({ request });
          daImpostare.forEach(({ name, value, options }) =>
            risposta.cookies.set(name, value, options),
          );
        },
      },
    },
  );

  // Rinnova la sessione se serve (va chiamata comunque, anche solo per
  // tenere vivi i cookie di chi è entrato).
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const accesa = process.env.NEXT_PUBLIC_AUTH_ATTIVA === "true";
  const percorso = request.nextUrl.pathname;
  const aperta = APERTE.some((p) => percorso.startsWith(p));

  if (accesa && !user && !aperta) {
    const login = request.nextUrl.clone();
    login.pathname = "/login";
    login.search = "";
    return NextResponse.redirect(login);
  }

  // LA PASSWORD PROVVISORIA (S10, 16/10/2026): chi è entrato con quella
  // data dalla Proprietà deve prima sceglierne una sua — poi il codice
  // dell'app. Il segno sta negli app_metadata (li scrive solo il server).
  // `cambia_password_dal` (16/10/2026): il cambio per tutti a partire da un
  // giorno (blocco 94), così nessuno viene interrotto mentre lavora.
  const dal = user?.app_metadata?.cambia_password_dal;
  const oggi = new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Rome" });
  const daCambiare =
    user?.app_metadata?.cambia_password === true ||
    (typeof dal === "string" && dal <= oggi);
  if (accesa && daCambiare && !aperta) {
    if (percorso.startsWith("/api/")) {
      return NextResponse.json(
        { ok: false, errore: "Prima devi scegliere la tua password." },
        { status: 401 },
      );
    }
    const nuova = request.nextUrl.clone();
    nuova.pathname = "/reimposta-password";
    nuova.search = "";
    const via = NextResponse.redirect(nuova);
    risposta.cookies.getAll().forEach((c) => via.cookies.set(c));
    return via;
  }

  // IL SECONDO PASSAGGIO (03/10/2026): chi è entrato con la sola password
  // (livello «aal1») vede solo la pagina del codice. Le funzioni del server
  // rispondono 401 invece di rimandare a una pagina che non leggerebbero.
  if (
    DUE_PASSAGGI_ATTIVI &&
    user &&
    !aperta &&
    !percorso.startsWith(PAGINA_VERIFICA)
  ) {
    const { data: livello } =
      await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
    if (livello?.currentLevel !== "aal2") {
      if (percorso.startsWith("/api/")) {
        return NextResponse.json(
          { ok: false, errore: "Manca la verifica in due passaggi." },
          { status: 401 },
        );
      }
      const verifica = request.nextUrl.clone();
      verifica.pathname = PAGINA_VERIFICA;
      verifica.search = "";
      const via = NextResponse.redirect(verifica);
      // i cookie della sessione appena rinnovata non vanno persi
      risposta.cookies.getAll().forEach((c) => via.cookies.set(c));
      return via;
    }
  }

  // NB: niente redirect da /login o /registrati per chi risulta già dentro:
  // se una sessione vecchia resta appesa, quelle pagine devono rimanere
  // raggiungibili per rifare l'accesso (e /esci per uscirne).

  return risposta;
}

export const config = {
  // tutto tranne i file statici e le immagini
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|ico|webp)$).*)"],
};
