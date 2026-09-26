// 🔑 L'ACCOUNT GOOGLE CENTRALE (26/09/2026).
//
// Per i report dei risultati il CRM legge — in sola lettura — i numeri di
// Google Analytics, Search Console, Google Ads e Business Profile dei
// clienti. Non lo fa con l'account di ogni collega: lo fa con UN account
// Google centrale dell'agenzia, che dà il permesso una volta sola. Il
// permesso (refresh token) si salva cifrato nella tabella
// `google_oauth_tokens` (blocco 59), riga `central`; da lì il CRM ricava,
// quando gli serve, un accesso valido un'ora.
//
// SOLO LATO SERVER: il client secret e il token non devono mai arrivare al
// browser né finire nei log.
//
// CHI PUÒ AUTORIZZARE: l'autorizzazione si avvia dal CRM online, da Super
// Admin › Google (deciso dall'utente il 26/09: lo zip di partenza la
// voleva solo dal CRM di prova sul computer, perché allora il CRM stava su
// vercel.app; ora sta su crm.scalaweb.it, dominio verificato). Le rotte
// rispondono SOLO a chi è entrato, attivo, della Proprietà e con accesso
// totale: a tutti gli altri, un rifiuto.
import { createClient } from "@supabase/supabase-js";
import { createClient as clienteSessione } from "@/lib/supabase/server";
import { cifra, decifra } from "./token-crypto";

/**
 * Gli stessi ambiti dichiarati in Google Auth Platform › Accesso ai dati. Il
 * permesso copre solo questi: aggiungerne uno vuol dire rifare
 * l'autorizzazione.
 */
export const AMBITI_GOOGLE = [
  "https://www.googleapis.com/auth/adwords",
  "https://www.googleapis.com/auth/webmasters.readonly",
  "https://www.googleapis.com/auth/business.manage",
  "https://www.googleapis.com/auth/analytics.readonly",
];

export const COOKIE_STATO = "google_oauth_state";
export const COOKIE_PERCORSO = "/api/google";
const RIGA = "central";
const INDIRIZZO_TOKEN = "https://oauth2.googleapis.com/token";

function variabile(nome: string): string {
  // via spazi e «a capo» rimasti incollando su Vercel: un secret con uno
  // spazio in fondo Google lo rifiuta come «invalid» (successo il 26/09)
  const v = process.env[nome]?.trim();
  if (!v) throw new Error(`Manca la variabile ${nome}`);
  return v;
}

/**
 * Chi sta chiamando è della Proprietà, attivo e con accesso totale? Solo
 * loro collegano l'account centrale e ne vedono lo stato.
 */
export async function proprietarioAttivo(): Promise<boolean> {
  const supabase = await clienteSessione();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return false;
  const { data } = await supabase
    .from("utenti")
    .select("ruolo, stato, accesso_totale")
    .eq("auth_id", user.id)
    .maybeSingle();
  return (
    !!data &&
    data.stato === "attivo" &&
    data.ruolo === "admin" &&
    data.accesso_totale === true
  );
}

/**
 * 🩺 LE CHIAVI SONO GIUSTE? (26/09/2026, dopo due «client secret is
 * invalid» di fila). Si chiede a Google di scambiare un codice FINTO: se
 * Client ID e secret sono validi Google risponde «invalid_grant» (il codice
 * non vale, ma le chiavi sì); se sono sbagliati risponde «invalid_client».
 * Non si salva niente e non si mostra il secret: solo se funziona, le ultime
 * cifre del Client ID e se il secret ha la forma giusta.
 */
export async function verificaChiavi(): Promise<{
  accettate: boolean;
  dettaglio: string;
  clientIdFinale?: string;
  secretForma: "ok" | "strana" | "manca";
  redirectUri?: string;
}> {
  const id = process.env.GOOGLE_CLIENT_ID?.trim();
  const secret = process.env.GOOGLE_CLIENT_SECRET?.trim();
  const secretForma = !secret ? "manca" : secret.startsWith("GOCSPX-") ? "ok" : "strana";
  const clientIdFinale = id ? `…${id.replace(".apps.googleusercontent.com", "").slice(-6)}` : undefined;
  const redirectUri = process.env.GOOGLE_REDIRECT_URI?.trim();
  if (!id || !secret)
    return { accettate: false, dettaglio: "Mancano Client ID o secret sul server.", clientIdFinale, secretForma, redirectUri };

  const r = await fetch(INDIRIZZO_TOKEN, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code: "prova-delle-chiavi",
      client_id: id,
      client_secret: secret,
      redirect_uri: redirectUri ?? "",
      grant_type: "authorization_code",
    }),
  });
  const j = await leggiRisposta(r);
  if (j.error === "invalid_grant")
    return { accettate: true, dettaglio: "Google accetta Client ID e secret.", clientIdFinale, secretForma, redirectUri };
  return {
    accettate: false,
    dettaglio: `Google rifiuta le chiavi: ${j.error_description ?? j.error ?? r.status}`,
    clientIdFinale,
    secretForma,
    redirectUri,
  };
}

/** Com'è messo il collegamento: per la scheda di Super Admin. */
export async function statoCollegamento(): Promise<{
  collegato: boolean;
  dal?: string;
  ambiti?: string[];
}> {
  const { data, error } = await database()
    .from("google_oauth_tokens")
    .select("scopes, updated_at")
    .eq("id", RIGA)
    .maybeSingle();
  if (error) throw new Error(`Lettura dello stato fallita: ${error.message}`);
  if (!data) return { collegato: false };
  return {
    collegato: true,
    dal: data.updated_at as string,
    ambiti: data.scopes as string[],
  };
}

function database() {
  return createClient(
    variabile("NEXT_PUBLIC_SUPABASE_URL"),
    variabile("SUPABASE_SERVICE_ROLE_KEY"),
    { auth: { persistSession: false, autoRefreshToken: false } },
  );
}

export function indirizzoAutorizzazione(stato: string): string {
  const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  url.search = new URLSearchParams({
    client_id: variabile("GOOGLE_CLIENT_ID"),
    redirect_uri: variabile("GOOGLE_REDIRECT_URI"),
    response_type: "code",
    scope: AMBITI_GOOGLE.join(" "),
    access_type: "offline", // serve per ricevere il refresh token
    prompt: "consent", // lo fa rilasciare anche se l'app era già autorizzata
    state: stato,
  }).toString();
  return url.toString();
}

type RispostaToken = {
  access_token?: string;
  refresh_token?: string;
  scope?: string;
  error?: string;
  error_description?: string;
};

async function leggiRisposta(r: Response): Promise<RispostaToken> {
  const testo = await r.text();
  try {
    return JSON.parse(testo) as RispostaToken;
  } catch {
    return { error: `risposta non valida da Google (HTTP ${r.status})` };
  }
}

/** Scambia il codice ricevuto da Google e salva il permesso, cifrato. */
export async function scambiaESalva(codice: string): Promise<void> {
  const r = await fetch(INDIRIZZO_TOKEN, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code: codice,
      client_id: variabile("GOOGLE_CLIENT_ID"),
      client_secret: variabile("GOOGLE_CLIENT_SECRET"),
      redirect_uri: variabile("GOOGLE_REDIRECT_URI"),
      grant_type: "authorization_code",
    }),
  });
  const token = await leggiRisposta(r);
  if (!r.ok)
    throw new Error(
      `Scambio del codice fallito: ${token.error_description ?? token.error ?? r.status}`,
    );
  if (!token.refresh_token)
    throw new Error(
      "Google non ha restituito il permesso duraturo. Togli l'accesso dell'app da https://myaccount.google.com/permissions e riparti da /api/google/authorize.",
    );

  // nella schermata di consenso ogni ambito ha una casella: se ne manca
  // una, il permesso è incompleto e i report non funzionerebbero
  const concessi = (token.scope ?? "").split(" ").filter(Boolean);
  const mancanti = AMBITI_GOOGLE.filter((a) => !concessi.includes(a));
  if (mancanti.length)
    throw new Error(
      `Permessi non concessi: ${mancanti.join(", ")}. Riparti e spunta tutte le caselle.`,
    );

  const { error } = await database()
    .from("google_oauth_tokens")
    .upsert({
      id: RIGA,
      scopes: concessi,
      refresh_token_enc: cifra(token.refresh_token),
      updated_at: new Date().toISOString(),
    });
  if (error) throw new Error(`Salvataggio nel database fallito: ${error.message}`);
}

/** Un accesso a Google valido circa un'ora, per leggere i numeri dei report. */
export async function accessoGoogle(): Promise<string> {
  const { data, error } = await database()
    .from("google_oauth_tokens")
    .select("refresh_token_enc")
    .eq("id", RIGA)
    .maybeSingle();
  if (error) throw new Error(`Lettura del permesso Google fallita: ${error.message}`);
  if (!data) throw new Error("L'account Google centrale non è ancora stato autorizzato.");

  const r = await fetch(INDIRIZZO_TOKEN, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: variabile("GOOGLE_CLIENT_ID"),
      client_secret: variabile("GOOGLE_CLIENT_SECRET"),
      refresh_token: decifra(data.refresh_token_enc as string),
      grant_type: "refresh_token",
    }),
  });
  const j = await leggiRisposta(r);
  if (!r.ok || !j.access_token) {
    if (j.error === "invalid_grant")
      throw new Error(
        "Il permesso Google è stato revocato o è scaduto: va rifatta l'autorizzazione dell'account centrale.",
      );
    throw new Error(`Rinnovo dell'accesso Google fallito: ${j.error_description ?? j.error ?? r.status}`);
  }
  return j.access_token;
}
