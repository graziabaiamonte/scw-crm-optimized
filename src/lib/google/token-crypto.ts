// 🔐 LA CASSAFORTE DEL PERMESSO GOOGLE (26/09/2026).
//
// Il «refresh token» dell'account Google centrale è la chiave che permette
// al CRM di leggere Analytics, Search Console, Ads e Business Profile senza
// rifare ogni volta l'accesso: chi lo ha, entra. Per questo nel database
// sta solo CIFRATO (AES-256-GCM), e la chiave per aprirlo vive soltanto fra
// le variabili del server, GOOGLE_TOKEN_ENCRYPTION_KEY (32 byte in base64).
//
// ⚠️ La chiave deve essere IDENTICA in .env.local e su Vercel: si cifra dal
// CRM di prova sul computer (è lì che si fa l'autorizzazione) e si decifra
// dal CRM online.
import crypto from "node:crypto";

const ALGORITMO = "aes-256-gcm";
const VERSIONE = "v1";

function chiave(): Buffer {
  const grezza = process.env.GOOGLE_TOKEN_ENCRYPTION_KEY;
  if (!grezza) throw new Error("Manca la variabile GOOGLE_TOKEN_ENCRYPTION_KEY");
  const k = Buffer.from(grezza, "base64");
  if (k.length !== 32)
    throw new Error("GOOGLE_TOKEN_ENCRYPTION_KEY deve essere di 32 byte in base64");
  return k;
}

/** Cifra: torna «v1:iv:tag:dati», tutto in base64. */
export function cifra(testo: string): string {
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv(ALGORITMO, chiave(), iv);
  const dati = Buffer.concat([c.update(testo, "utf8"), c.final()]);
  return [
    VERSIONE,
    iv.toString("base64"),
    c.getAuthTag().toString("base64"),
    dati.toString("base64"),
  ].join(":");
}

export function decifra(cifrato: string): string {
  const [versione, iv, tag, dati] = cifrato.split(":");
  if (versione !== VERSIONE || !iv || !tag || !dati)
    throw new Error("Il permesso Google salvato non è in un formato riconosciuto");
  const d = crypto.createDecipheriv(ALGORITMO, chiave(), Buffer.from(iv, "base64"));
  d.setAuthTag(Buffer.from(tag, "base64"));
  return Buffer.concat([
    d.update(Buffer.from(dati, "base64")),
    d.final(),
  ]).toString("utf8");
}
