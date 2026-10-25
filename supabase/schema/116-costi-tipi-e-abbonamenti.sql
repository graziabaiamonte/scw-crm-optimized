-- BLOCCO 116 — COSTI: SOFTWARE, COLLABORATORI E ABBONAMENTI (25/10/2026)
--
-- Fase 4, richiesta dell utente: il margine in tempo reale anche per i
-- servizi senza un costo d acquisto, con le ore lavorate più i costi di
-- software, abbonamenti e interventi di collaboratori a partita IVA.
--  · i tipi di costo ammessi: anche «collaboratore» e «software»
--  · ogni_mese: un abbonamento, che si ripete ogni mese fino alla fine del
--    contratto
-- Nessun dato esistente cambia.
--
-- ⚠️ Lanciarlo PRIMA di pubblicare il codice (dopo il 115).

alter table public.costi drop constraint if exists costi_tipo_check;
alter table public.costi add constraint costi_tipo_check
  check (tipo in ('fornitore','collaboratore','software','varie','campagna'));

alter table public.costi add column if not exists ogni_mese boolean not null default false;

-- controllo: le regole sui tipi dei costi (deve essercene UNA, con software)
select conname as regola, pg_get_constraintdef(oid) as cosa_ammette
from pg_constraint
where conrelid = 'public.costi'::regclass and contype = 'c';
