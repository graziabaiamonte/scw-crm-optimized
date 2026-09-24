-- ═══════════════════════════════════════════════════════════════════════
-- BLOCCO 52 — QUANTO DURA UN APPUNTAMENTO
-- (24/09/2026, segnalazione dell utente)
--
-- Un appuntamento del calendario era solo un istante: titolo, data e ora,
-- e basta. Il calendario, non sapendo quanto durasse, lo disegnava sempre
-- con un altezza fissa di ripiego — 45 minuti — cosi una riunione di tre
-- ore occupava lo stesso spazio di mezz ora. E non si poteva nemmeno
-- allungare trascinando, perche la maniglia del bordo di sotto compare
-- solo su quello che sa cambiare durata.
--
-- Gli step dei progetti invece la durata ce l hanno da sempre («tempo di
-- realizzo») e infatti occupano la fascia giusta. Qui si da la stessa
-- cosa agli appuntamenti.
--
-- La colonna nasce VUOTA apposta: gli appuntamenti gia fissati non hanno
-- una durata scritta e il CRM legge un ora, che e esattamente quanto
-- valevano prima. Cosi niente cambia sotto gli occhi di nessuno finche
-- non si mette mano.
--
-- ⚠️ PRIMA DI LANCIARLO: chiudere o ricaricare il CRM su OGNI computer.
--
-- Si aggiunge una colonna e basta: non si tocca nessun dato esistente.
-- ═══════════════════════════════════════════════════════════════════════

-- ── 1. LA COLONNA ─────────────────────────────────────────────────────
alter table public.eventi
  add column if not exists minuti integer;

-- ── 2. DOPO: c e, ed e vuota su tutti quelli di prima ─────────────────
select count(*) as appuntamenti,
       count(minuti) as con_durata_scritta
  from public.eventi;
