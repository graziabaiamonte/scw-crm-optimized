// LA VERIFICA IN DUE PASSAGGI (03/10/2026, punto S4 del piano di sicurezza).
// Decisione dell'utente: vale per TUTTI, col codice di un'app sul telefono
// (Google o Microsoft Authenticator: TOTP di Supabase Auth, gratuito).
//
// L'INTERRUTTORE è `NEXT_PUBLIC_DUE_PASSAGGI` (in .env.local e su Vercel):
// finché non è "true" il CRM entra con la sola password, come prima. Così
// si pubblica il codice, si avvisano i colleghi e si accende quando si
// vuole — e se qualcosa va storto si spegne senza toccare il codice.
// Vale solo con gli accessi accesi (NEXT_PUBLIC_AUTH_ATTIVA = "true").
//
// (10/12/2026) In questa copia, che usa solo il database di prova, la
// verifica è SPENTA (`NEXT_PUBLIC_DUE_PASSAGGI=false` in .env.prova e
// .env.production), per decisione dell'utente: i test automatici con
// Playwright (cartella e2e/) entrano con email e password. Sul database
// di prova va lanciato il blocco 67-indietro, altrimenti le regole delle
// tabelle chiedono ancora il secondo passaggio e i dati non arrivano.
export const DUE_PASSAGGI_ATTIVI =
  process.env.NEXT_PUBLIC_AUTH_ATTIVA === "true" &&
  process.env.NEXT_PUBLIC_DUE_PASSAGGI === "true";

/** La pagina dove si inquadra il QR e si scrive il codice. */
export const PAGINA_VERIFICA = "/verifica";

/** Il nome che compare nell'app del telefono accanto al codice. */
export const NOME_NELL_APP = "CRM Scalaweb";
