-- BLOCCO 120 — LA DISDETTA CON LA SCELTA DEI LAVORI (05/11/2026)
--
-- Richiesta dell utente: cliccando «Disdetta ricevuta» nel preventivo si
-- sceglie cosa resta nella sveglia: si lavora fino alla scadenza, ancora
-- qualche mese, oppure si ferma tutto da subito (giri e lavori mai
-- cominciati tolti, quelli cominciati restano).
-- La scelta si salva sul preventivo, nella colonna nuova fine_lavori.
--
-- ⚠️ Va lanciato PRIMA di pubblicare il codice nuovo.
-- Scritto senza $$ e senza ; dentro i testi.

alter table public.preventivi add column if not exists fine_lavori jsonb;

-- controllo: deve uscire una riga con fine_lavori e jsonb
select column_name, data_type
from information_schema.columns
where table_schema = 'public' and table_name = 'preventivi' and column_name = 'fine_lavori';
