-- ═══════════════════════════════════════════════════════════════════════
-- BLOCCO 19 — PIÙ IMMAGINI PER RIGA DEL PIANO (25/08/2026)
-- Per i caroselli: ogni riga del piano può avere un ELENCO di materiali
-- (link + nome), non più uno solo. Il primo resta specchiato nelle
-- vecchie colonne link_media/nome_media per compatibilità.
-- ⚠️ Da lanciare SUBITO dopo la pubblicazione: senza questa colonna la
-- spinta dei piani va in spia rossa.
-- ═══════════════════════════════════════════════════════════════════════

alter table public.piano_righe add column if not exists media jsonb;

-- controllo: la colonna nuova deve comparire
select column_name from information_schema.columns
 where table_schema = 'public' and table_name = 'piano_righe'
   and column_name = 'media';
