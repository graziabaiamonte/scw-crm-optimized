-- BLOCCO 110 — PROGETTI: «IN ATTESA DEL CLIENTE» (24/10/2026)
--
-- Fase 2 del checkup (deciso dall utente): oltre a «Bloccato», che è un
-- problema nostro, c è lo stato «In attesa del cliente» (materiali,
-- risposte, approvazioni che mancano). Il CRM ricorda da quando si aspetta
-- e dopo 7 giorni avvisa chi segue il progetto.
--  · la regola sugli stati ammessi accoglie il nuovo stato
--  · attesa_dal: da quando si aspetta (vuota negli altri stati)
-- Nessun dato esistente cambia.
--
-- ⚠️ Lanciarlo PRIMA di pubblicare il codice.

alter table public.progetti drop constraint if exists progetti_stato_check;
alter table public.progetti add constraint progetti_stato_check
  check (stato in ('da_fare','in_corso','bloccato','attesa_cliente','completato'));

alter table public.progetti add column if not exists attesa_dal timestamptz;

-- controllo: le regole sugli stati dei progetti (deve essercene UNA, con attesa_cliente)
select conname as regola, pg_get_constraintdef(oid) as cosa_ammette
from pg_constraint
where conrelid = 'public.progetti'::regclass and contype = 'c' and pg_get_constraintdef(oid) like '%stato%';
