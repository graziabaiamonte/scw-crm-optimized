-- ═══════════════════════════════════════════════════════════════════════
-- BLOCCO 21 — DUE COLONNINE NUOVE (27/08/2026)
--
-- 1) `progetto_step.motivo` — uno step calendarizzato si può DUPLICARE
--    (tasto destro sul calendario, stile Outlook): stessa attività su un
--    altro giorno/orario, per il doppio lavoro. Il perché resta scritto
--    qui e si legge nella scheda dello step e nel report «Step fatti».
--
-- 2) `piani.link_campagna` — per i piani di mail marketing / newsletter
--    la campagna vive su un portale esterno (Brevo, Mailchimp…): sul
--    piano si incolla il suo indirizzo, così anche riaprendo un piano
--    salvato la campagna si ritrova con un click.
--
-- ⚠️ Da lanciare SUBITO dopo la pubblicazione: senza le colonne, la
-- spinta di step e piani andrebbe in spia rossa.
-- ═══════════════════════════════════════════════════════════════════════

alter table public.progetto_step
  add column if not exists motivo text;

alter table public.piani
  add column if not exists link_campagna text;

-- controllo: le due colonne devono comparire (deve dire 2)
select count(*) as colonne_nuove
  from information_schema.columns
 where table_schema = 'public'
   and ((table_name = 'progetto_step' and column_name = 'motivo')
     or (table_name = 'piani' and column_name = 'link_campagna'));
