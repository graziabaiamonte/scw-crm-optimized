-- BLOCCO 156 — I LAVORI SOSPESI (04/12/2026)
--
-- Richiesta dell utente: se un cliente ci blocca i lavori (o li fermiamo
-- noi) dal preventivo accettato si sospende tutto il preventivo o solo
-- alcune voci. I progetti sospesi spariscono da sveglia, calendario,
-- avvisi e report di avanzamento, ma restano tutti salvati e tornano con
-- «Riprendi».
--   preventivi.sospensioni = i periodi di sospensione (tutto e per voce)
--
-- ⚠️ Va lanciato PRIMA di pubblicare il codice nuovo.
-- Scritto senza $$ e senza ; dentro i testi.

alter table public.preventivi add column if not exists sospensioni jsonb;

-- controllo: deve uscire 1 riga
select table_name, column_name, data_type
from information_schema.columns
where table_schema = 'public' and table_name = 'preventivi' and column_name = 'sospensioni';
