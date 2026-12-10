// IL CLIENT «DI SERVIZIO» DEI TEST (10/12/2026).
// Usa la service_role di .env.prova per preparare e controllare i dati
// direttamente sul database di prova, senza passare dal browser. Vive solo
// qui dentro e2e/: l'app non lo importa mai.
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { existsSync } from "node:fs";

if (existsSync(".env.prova")) process.loadEnvFile(".env.prova");

const PROGETTO_DI_PROVA = "qqwqrbqkvuarlbzovqcv";

let client: SupabaseClient | null = null;

export function admin(): SupabaseClient {
  if (client) return client;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
  const chiave = process.env.SUPABASE_SERVICE_ROLE_KEY ?? "";
  if (new URL(url || "http://vuoto").hostname !== `${PROGETTO_DI_PROVA}.supabase.co`)
    throw new Error("Il client dei test va solo sul database di prova.");
  if (!chiave) throw new Error("Manca SUPABASE_SERVICE_ROLE_KEY in .env.prova.");
  client = createClient(url, chiave, { auth: { persistSession: false, autoRefreshToken: false } });
  return client;
}

/** Legge una riga intera dal database (null se non c'è). */
export async function riga(tabella: string, id: string): Promise<Record<string, unknown> | null> {
  const { data, error } = await admin().from(tabella).select("*").eq("id", id).maybeSingle();
  if (error) throw new Error(`${tabella}/${id}: ${error.message}`);
  return data;
}

/** Inserisce o aggiorna e si ferma con un messaggio chiaro se il database rifiuta. */
export async function scrivi(tabella: string, righe: Record<string, unknown>[], conflitto = "id") {
  if (righe.length === 0) return;
  const { error } = await admin().from(tabella).upsert(righe, { onConflict: conflitto });
  if (error) throw new Error(`Scrittura su ${tabella} rifiutata: ${error.message}`);
}
