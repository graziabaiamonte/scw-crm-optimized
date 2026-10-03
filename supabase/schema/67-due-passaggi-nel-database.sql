-- BLOCCO 67 — LA VERIFICA IN DUE PASSAGGI ANCHE NEL DATABASE (03/10/2026)
--
-- ⚠️ DA LANCIARE SOLO QUANDO:
--   1. su Vercel NEXT_PUBLIC_DUE_PASSAGGI = true è acceso e pubblicato;
--   2. TUTTI (Stefano, Simone, Diletta, Kristal, CEO se entra) hanno già
--      collegato l'app ed entrano col codice.
-- Prima di allora chi è entrato con la sola password vedrebbe la fascia
-- rossa (i dati non arrivano). Per tornare indietro: blocco 67-indietro.
--
-- Perché serve: la pagina /verifica e la porta del server fermano chi usa
-- il CRM, ma con la sola password si potrebbe ancora chiedere i dati
-- direttamente a Supabase. Le regole delle tabelle passano tutte da queste
-- due funzioni: da qui in poi valgono solo con la sessione «a due
-- passaggi» (aal2 nel gettone di accesso).
--
-- Scritto senza $$ e senza ; dentro i testi: l'editor di Supabase spezza
-- sui punti e virgola.

create or replace function public.utente_corrente()
returns text
language sql
stable
security definer
set search_path = public
as 'select id from public.utenti where auth_id = auth.uid() and stato = ''attivo'' and coalesce(auth.jwt() ->> ''aal'', ''aal1'') = ''aal2'' limit 1';

create or replace function public.e_amministratore()
returns boolean
language sql
stable
security definer
set search_path = public
as 'select coalesce((select (ruolo = ''admin'' or accesso_totale) and stato = ''attivo'' and coalesce(auth.jwt() ->> ''aal'', ''aal1'') = ''aal2'' from public.utenti where auth_id = auth.uid() limit 1), false)';

-- controllo: le due funzioni devono contenere aal2
select proname as funzione, position('aal2' in prosrc) > 0 as chiede_due_passaggi
from pg_proc
where proname in ('utente_corrente', 'e_amministratore')
  and pronamespace = 'public'::regnamespace;
