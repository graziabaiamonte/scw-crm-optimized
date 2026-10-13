-- BLOCCO 89 — LE AZIENDE UNITE (13/10/2026)
--
-- «Rinomina sicura», fase 3. Quando un'azienda è stata inserita due volte,
-- la Proprietà la unisce in quella giusta («Unisci con un'altra azienda»
-- nella scheda): tutto quello che aveva passa all'altra. La scheda doppia
-- NON si cancella (decisione dell'utente): resta ARCHIVIATA, invisibile in
-- elenchi, ricerche e tendine, e si ritrova dal diario.
--  · unita_in: il codice dell'azienda in cui è stata unita
--  · archiviata_at: quando
--
-- ⚠️ Va lanciato PRIMA di pubblicare il codice nuovo.
-- Scritto senza $$ e senza ; dentro i testi.

alter table public.aziende add column if not exists unita_in text;
alter table public.aziende add column if not exists archiviata_at timestamptz;

-- controllo: le due colonne ci sono (deve dare 2)
select count(*) as colonne_nuove
from information_schema.columns
where table_schema = 'public' and table_name = 'aziende'
  and column_name in ('unita_in', 'archiviata_at');
