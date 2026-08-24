-- ═══════════════════════════════════════════════════════════════════════
-- BLOCCO 17 — IL LINK DEL PIANO PER IL CLIENTE (24/08/2026)
-- Ogni piano può avere un GETTONE segreto: diventa il link univoco
-- /piano-cliente/<gettone> che si manda al cliente al posto dell'Excel.
-- Il cliente risponde nel modulo online (ok riga per riga, note, firma)
-- e le risposte arrivano dritte qui, in tempo reale.
-- Da lanciare UNA volta nell'editor SQL di Supabase.
-- ═══════════════════════════════════════════════════════════════════════

alter table public.piani add column if not exists token_cliente text unique;
alter table public.piani add column if not exists firma_cliente text;

-- controllo: le due colonne nuove devono comparire
select column_name from information_schema.columns
 where table_schema = 'public' and table_name = 'piani'
   and column_name in ('token_cliente', 'firma_cliente');
