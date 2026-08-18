-- ═══════════════════════════════════════════════════════════════════════
-- BLOCCO 10 — RITOCCHI PER GLI ARCHIVI ANNIDATI
--
-- Il collegamento nato oggi con l'anello piano→calendario: uno step del
-- progetto può venire da una RIGA DEL PIANO approvata (spuntandolo, la
-- riga si timbra "pubblicato"). La colonna non c'era nel blocco 4.
-- Niente vincolo verso piano_righe: i piani si sincronizzano DOPO i
-- progetti, e un vincolo qui creerebbe un cane che si morde la coda.
-- ═══════════════════════════════════════════════════════════════════════

alter table public.progetto_step
  add column if not exists riga_piano_id text;

-- controllo
select column_name as colonna, data_type as tipo
from information_schema.columns
where table_schema = 'public' and table_name = 'progetto_step'
order by ordinal_position;
