-- BLOCCO 81 — IL TIPO DEI CONTATTI (10/10/2026)
--
-- Richiesta dell'utente: vedere in elenco se un'azienda o un contatto è
-- cliente, fornitore o partner, e poterlo scegliere quando lo si inserisce.
-- Le aziende ce l'hanno già (aziende.relazione). Da oggi anche le persone
-- dei Contatti: vuoto = vale quello della sua azienda.
--
-- ⚠️ Va lanciato PRIMA di pubblicare il codice nuovo.
-- Scritto senza $$ e senza ; dentro i testi.

alter table public.contatti
  add column if not exists relazione text
  check (relazione in ('contatto','cliente','partner','fornitore'));

-- controllo: la colonna c'è
select column_name as colonna, data_type as tipo
from information_schema.columns
where table_schema = 'public' and table_name = 'contatti' and column_name = 'relazione';
