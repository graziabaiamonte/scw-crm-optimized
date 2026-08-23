-- ═══════════════════════════════════════════════════════════════════════
-- BLOCCO 16 — REPORT AUTOMATICI SULL'AZIENDA (~20/08/2026)
--
-- Sulla scheda azienda arrivano:
--   · le SPUNTE dei canali coi report automatici (facebook, instagram,
--     google, brevo) — quali numeri entrano nel report del cliente;
--   · l'AGGANCIO alle risorse Meta del cliente: il suo account
--     pubblicitario (campagne) e la sua pagina (organico, con l'Instagram
--     collegato), scelti dalle tendine pescate dal collegamento Meta.
-- Google si spunta già ma resta «in arrivo» finché non c'è il collegamento.
-- ═══════════════════════════════════════════════════════════════════════

alter table public.aziende
  add column if not exists report_canali text[] not null default '{}',
  add column if not exists meta_ad_account text,
  add column if not exists meta_pagina_id text,
  add column if not exists meta_pagina_nome text,
  add column if not exists meta_instagram text;

-- controllo: le 5 colonne nuove esistono ("5 colonne ok")
select count(*)::text || ' colonne ok' as controllo
from information_schema.columns
where table_schema = 'public' and table_name = 'aziende'
  and column_name in ('report_canali','meta_ad_account','meta_pagina_id',
                      'meta_pagina_nome','meta_instagram');
