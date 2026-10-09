-- BLOCCO 79 — LE NOTE DEGLI OPERATORI SUGLI STEP (09/10/2026)
--
-- Richiesta dell'utente: dalla sveglia e dal riquadro dello step in
-- calendario gli operatori devono poter scrivere note sullo step. Ogni nota
-- ha il testo, chi l'ha scritta e quando: [{id, testo, at, daId, daNome}].
--
-- ⚠️ Va lanciato PRIMA di pubblicare il codice nuovo.
-- Scritto senza $$ e senza ; dentro i testi.

alter table public.progetto_step
  add column if not exists note jsonb;

-- controllo: la colonna c'è
select column_name, data_type
from information_schema.columns
where table_schema = 'public'
  and table_name = 'progetto_step'
  and column_name = 'note';
