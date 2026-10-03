-- BLOCCO 67-INDIETRO — toglie la verifica in due passaggi dal database
-- (03/10/2026). Da lanciare SOLO se si spegne NEXT_PUBLIC_DUE_PASSAGGI su
-- Vercel dopo aver lanciato il blocco 67: rimette le due funzioni com'erano
-- (blocco 01b), senza il controllo aal2.

create or replace function public.utente_corrente()
returns text
language sql
stable
security definer
set search_path = public
as 'select id from public.utenti where auth_id = auth.uid() and stato = ''attivo'' limit 1';

create or replace function public.e_amministratore()
returns boolean
language sql
stable
security definer
set search_path = public
as 'select coalesce((select (ruolo = ''admin'' or accesso_totale) and stato = ''attivo'' from public.utenti where auth_id = auth.uid() limit 1), false)';

select proname as funzione, position('aal2' in prosrc) > 0 as chiede_due_passaggi
from pg_proc
where proname in ('utente_corrente', 'e_amministratore')
  and pronamespace = 'public'::regnamespace;
