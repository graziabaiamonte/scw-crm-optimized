-- BLOCCO 123 — REPORT: IL SECONDO RAGGRUPPAMENTO (06/11/2026)
--
-- Richiesta dell utente: il report «Progetti e step» parte già con
-- Preventivo, dentro i suoi Progetti, dentro i loro step, e una percentuale
-- di avanzamento per preventivo e per progetto. Il report si ricorda il
-- secondo raggruppamento nella colonna nuova raggruppa2.
--
-- ⚠️ Va lanciato PRIMA di pubblicare il codice nuovo.
-- Scritto senza $$ e senza ; dentro i testi.

alter table public.report add column if not exists raggruppa2 text;

-- controllo: deve uscire una riga con raggruppa2 e text
select column_name, data_type
from information_schema.columns
where table_schema = 'public' and table_name = 'report' and column_name = 'raggruppa2';
