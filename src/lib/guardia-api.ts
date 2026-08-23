// LA GUARDIA delle rotte API riservate: risponde solo a chi è ENTRATO col
// login ed è ATTIVO. Chi vede le voci di menù lo decidono i gruppi; qui si
// impedisce solo che un estraneo (o un sospeso) comandi Brevo o SharePoint
// con le chiavi del CRM. Nata per le rotte newsletter, ora la usano anche
// i contratti (PDF unico).
import { createClient } from "@/lib/supabase/server";

export type Chiamante = { id: string; nome: string; ruolo: string };

export async function chiamanteAttivo(): Promise<Chiamante | null> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;
  const { data } = await supabase
    .from("utenti")
    .select("id, nome, ruolo, stato")
    .eq("auth_id", user.id)
    .maybeSingle();
  if (!data || data.stato !== "attivo") return null;
  return { id: data.id, nome: data.nome, ruolo: data.ruolo };
}
