// LA GUARDIA delle rotte newsletter: risponde solo a chi è ENTRATO col
// login ed è ATTIVO. Chi vede la voce di menù lo decidono i gruppi; qui si
// impedisce solo che un estraneo (o un sospeso) comandi Brevo col nostro
// account. Non è un route handler: le rotte lo importano.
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
