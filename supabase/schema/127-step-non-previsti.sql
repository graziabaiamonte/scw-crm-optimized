-- BLOCCO 127 — GLI STEP «NON PREVISTI» PER QUEL CLIENTE (10/11/2026)
--
-- Richiesta dell utente: nel prodotto si mettono TUTTI gli step possibili,
-- e al momento di passare in produzione un preventivo accettato si tolgono
-- quelli che per quel cliente non servono. Il prodotto e gli altri
-- preventivi non cambiano.
--   preventivi.step_esclusi      = per ogni prodotto (codice) gli step tolti
--                                  per questo preventivo
--   progetto_step.non_previsto   = lo step c è ma non si lavora e non si
--                                  conta: si riattiva con un clic
--
-- ⚠️ Va lanciato PRIMA di pubblicare il codice nuovo.
-- Scritto senza $$ e senza ; dentro i testi.

alter table public.preventivi add column if not exists step_esclusi jsonb;
alter table public.progetto_step add column if not exists non_previsto boolean not null default false;

-- controllo: devono uscire 2 righe
select table_name, column_name, data_type
from information_schema.columns
where table_schema = 'public'
  and ((table_name = 'preventivi' and column_name = 'step_esclusi')
    or (table_name = 'progetto_step' and column_name = 'non_previsto'))
order by table_name;
