-- ═══════════════════════════════════════════════════════════════════════
-- BLOCCO 60 — L'AGGANCIO DELLE AZIENDE ALLE RISORSE GOOGLE (26/09/2026)
--
-- Nella scheda azienda, riquadro «Report automatici», col canale Google
-- spuntato si sceglie da tendina a quale sito di Search Console, account
-- Google Ads, proprietà Analytics e scheda Business Profile corrisponde il
-- cliente. Le tendine arrivano dall'account Google centrale.
--
-- Colonne vuote alla nascita: nessuna azienda cambia finché qualcuno non
-- sceglie. Da lanciare PRIMA della pubblicazione (senza, il salvataggio di
-- un'azienda andrebbe in fascia rossa).
-- ═══════════════════════════════════════════════════════════════════════

alter table public.aziende add column if not exists google_sc_sito text;

alter table public.aziende add column if not exists google_ads_cliente text;

alter table public.aziende add column if not exists google_ads_nome text;

alter table public.aziende add column if not exists google_analytics_proprieta text;

alter table public.aziende add column if not exists google_business_scheda text;
