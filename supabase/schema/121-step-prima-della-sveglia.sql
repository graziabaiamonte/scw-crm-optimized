-- BLOCCO 121 — GLI STEP SI CONTROLLANO PRIMA DELLA SVEGLIA (05/11/2026)
--
-- Richiesta dell utente: un preventivo accettato da oggi in poi non manda
-- subito i progetti nella sveglia. Prima si controllano gli step dei suoi
-- prodotti, poi un amministratore preme «Ok, passa in produzione».
-- Tre colonne nuove sul preventivo:
--   step_da_verificare  = accettato col controllo degli step
--   produzione_at       = quando è stato passato in produzione
--   produzione_da_nome  = chi l ha passato
-- I preventivi già accettati non hanno il segno: restano in produzione.
--
-- ⚠️ Va lanciato PRIMA di pubblicare il codice nuovo.
-- Scritto senza $$ e senza ; dentro i testi.

alter table public.preventivi add column if not exists step_da_verificare boolean;
alter table public.preventivi add column if not exists produzione_at timestamptz;
alter table public.preventivi add column if not exists produzione_da_nome text;

-- controllo: devono uscire 3 righe
select column_name, data_type
from information_schema.columns
where table_schema = 'public' and table_name = 'preventivi'
  and column_name in ('step_da_verificare', 'produzione_at', 'produzione_da_nome')
order by column_name;
