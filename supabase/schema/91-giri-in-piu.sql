-- BLOCCO 91 — I GIRI IN PIÙ (16/10/2026)
--
-- Richiesta dell'utente (Elena Kolt): «aggiungi un giro senza aumentare la
-- data di scadenza, è un'eccezione». Il preventivo accettato si ricorda,
-- per servizio, quanti giri ci sono OLTRE la fine del contratto:
--   {"fine": "2027-01-01", "servizi": {"SWGSMS2": 1, "SWSEOS1": 1}}
-- Contano come gli altri giri (nessun «Allinea» li toglie). Valgono per
-- quella scadenza: con un rinnovo si spengono da soli.
-- I giri in più si mettono dal riquadro del contratto nel preventivo
-- («Giri in più (eccezione)», pulsanti − e +).
--
-- ⚠️ Va lanciato PRIMA di pubblicare il codice nuovo.
-- Scritto senza $$ e senza ; dentro i testi.

alter table public.preventivi add column if not exists giri_extra jsonb;

-- controllo: la colonna c'è (deve dare 1)
select count(*) as colonna_nuova
from information_schema.columns
where table_schema = 'public' and table_name = 'preventivi' and column_name = 'giri_extra';
