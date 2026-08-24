-- ═══════════════════════════════════════════════════════════════════════
-- BLOCCO 18 — LA CATENA DELLE CAMPAGNE (24/08/2026)
-- Per i servizi «campagna» non nascono giri mensili ma un progetto (col
-- suo piano) PER OGNI campagna venduta: 6 campagne = 6 piani, visibili
-- uno alla volta. Questa colonna punta alla campagna PRECEDENTE della
-- catena: finché quella non è completata, la successiva resta nascosta.
-- ⚠️ Da lanciare SUBITO dopo la pubblicazione: senza questa colonna la
-- spinta dei progetti va in spia rossa.
-- ═══════════════════════════════════════════════════════════════════════

alter table public.progetti add column if not exists sblocca_dopo_id text;

-- controllo: la colonna nuova deve comparire
select column_name from information_schema.columns
 where table_schema = 'public' and table_name = 'progetti'
   and column_name = 'sblocca_dopo_id';
