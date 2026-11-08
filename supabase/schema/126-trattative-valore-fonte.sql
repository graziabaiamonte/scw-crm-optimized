-- BLOCCO 126 — LA LAVAGNA DELLE TRATTATIVE (08/11/2026)
--
-- Richiesta dell utente: le opportunità diventano schede su una lavagna a
-- colonne (Nuovo, In contatto, Qualificato, Preventivo, In negoziazione),
-- con il valore della trattativa e da dove arriva il contatto.
--   opportunita.valore = quanto vale la trattativa in euro, anche a occhio
--   opportunita.fonte  = da dove arriva (passaparola, sito, fiera...)
--
-- ⚠️ Va lanciato PRIMA di pubblicare il codice nuovo.
-- Scritto senza $$ e senza ; dentro i testi.

alter table public.opportunita add column if not exists valore numeric;
alter table public.opportunita add column if not exists fonte text;

-- controllo: devono uscire 2 righe
select column_name, data_type
from information_schema.columns
where table_schema = 'public'
  and table_name = 'opportunita'
  and column_name in ('valore', 'fonte')
order by column_name;
