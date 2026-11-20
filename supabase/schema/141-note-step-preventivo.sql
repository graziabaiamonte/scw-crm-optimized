-- BLOCCO 141 — LE NOTE DEGLI STEP PER QUESTO CLIENTE (20/11/2026)
--
-- Richiesta dell utente: quando un preventivo è accettato e aspetta di
-- passare in produzione, si può lasciare una nota su ogni step. La nota vale
-- solo per quel preventivo (il prodotto in anagrafica non la vede) e gli
-- operativi la vedono con un iconcina viola sugli step da lavorare.
--   preventivi.note_step = per ogni prodotto (codice) e step la nota
--
-- ⚠️ Va lanciato PRIMA di pubblicare il codice nuovo.
-- Scritto senza $$ e senza ; dentro i testi.

alter table public.preventivi add column if not exists note_step jsonb;

-- controllo: deve uscire 1 riga
select table_name, column_name, data_type
from information_schema.columns
where table_schema = 'public' and table_name = 'preventivi' and column_name = 'note_step';
