-- BLOCCO 94 — PASSWORD NUOVA PER TUTTI DAL 17/10/2026 (S10, 16/10/2026)
--
-- Le regole nuove (almeno 12 caratteri, niente password rubate) valgono
-- quando una password si cambia: quelle di oggi restano buone anche se
-- più corte. Proposta dell'utente: «al primo accesso da domani il CRM
-- chieda a ogni utente la password nuova». Qui si mette a ogni persona
-- ATTIVA il segno «cambia la password dal 17/10»: da quel giorno, alla
-- prima pagina che apre, il CRM la porta a «Scegli la tua password»
-- (una volta sola, poi il segno si spegne da sé). Oggi non cambia niente.
--
-- Funziona solo col codice che legge cambia_password_dal (pubblicato).
-- Scritto senza $$ e senza ; dentro i testi.

update auth.users
set raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb) || '{"cambia_password_dal": "2026-10-17"}'::jsonb
where id in (
  select auth_id::uuid from public.utenti
  where stato = 'attivo' and auth_id is not null
);

-- controllo: le 4 persone attive con la data 2026-10-17
select email, raw_app_meta_data ->> 'cambia_password_dal' as cambia_dal
from auth.users
order by email;
