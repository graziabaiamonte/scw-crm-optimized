-- ═══════════════════════════════════════════════════════════════════════
-- BLOCCO 64 — I PIANI DELLE CAMPAGNE PUBBLICITARIE (01/10/2026)
--
-- 1) piani.campagna: le IMPOSTAZIONI della campagna (budget, date dal/al,
--    strategia di offerta, landing page, località, note) — un oggetto solo.
--    Le usano i piani delle campagne Google, Meta e LinkedIn.
-- 2) piano_righe.data_fine: il «dal–al» di una riga. Nei piani di Meta e
--    LinkedIn ogni annuncio ha un periodo (es. 15/01 – 29/01), non un
--    giorno solo: «data» resta l'inizio, «data_fine» è la fine.
-- Nascono VUOTE: i piani di oggi non cambiano.
-- ⚠️ Da lanciare PRIMA della pubblicazione, e pubblicare quando nessuno ha
-- la fascia rossa (con colonne nuove, alla prima apertura vince il DB).
-- ═══════════════════════════════════════════════════════════════════════

alter table public.piani add column if not exists campagna jsonb;

alter table public.piano_righe add column if not exists data_fine timestamptz;

-- controllo: devono comparire le due colonne
select table_name, column_name, data_type from information_schema.columns where table_schema = 'public' and ((table_name = 'piani' and column_name = 'campagna') or (table_name = 'piano_righe' and column_name = 'data_fine'));
