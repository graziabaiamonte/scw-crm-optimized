-- BLOCCO 84 — LE ORE DI CIASCUN PARTECIPANTE (12/10/2026)
--
-- Richiesta dell'utente: negli appuntamenti con più persone «ognuno
-- dovrebbe mettere le sue ore». Accanto a ogni partecipante si salvano i
-- suoi minuti; vuoto = vale la durata dell'appuntamento. Contano nei report
-- dei clienti.
--
-- ⚠️ Va lanciato PRIMA di pubblicare il codice nuovo.
-- Scritto senza $$ e senza ; dentro i testi.

alter table public.evento_partecipanti add column if not exists minuti integer check (minuti >= 0);

-- controllo: la colonna c'è
select column_name as colonna, data_type as tipo
from information_schema.columns
where table_schema = 'public' and table_name = 'evento_partecipanti' and column_name = 'minuti';
