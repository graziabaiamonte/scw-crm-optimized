-- BLOCCO 166 — COMPITI: «IN CORSO» PER LA BACHECA (09/12/2026)
--
-- La nuova pagina Bacheca mette progetti, compiti e comunicazioni in tre
-- colonne, come Jira: Da fare · In corso · Fatto. Progetti e comunicazioni
-- avevano già il loro stato; il compito aveva solo «fatto sì / fatto no».
--  · in_corso_dal: da quando qualcuno ci sta lavorando (vuota = da fare).
--    Si scrive trascinando il compito nella colonna «In corso» e si
--    svuota rimettendolo in «Da fare». La conclusione resta quella di
--    sempre, dalla scheda del calendario (check-list e ore effettive).
-- Nessun dato esistente cambia.
--
-- ⚠️ Lanciarlo PRIMA di pubblicare il codice: senza la colonna, il
-- database rifiuta il salvataggio dei compiti.

alter table public.compiti add column if not exists in_corso_dal timestamptz;

-- controllo: deve uscire una riga con la colonna nuova
select column_name as colonna, data_type as tipo
from information_schema.columns
where table_schema = 'public' and table_name = 'compiti' and column_name = 'in_corso_dal';
