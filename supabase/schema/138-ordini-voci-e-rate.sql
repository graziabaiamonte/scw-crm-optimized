-- ═══════════════════════════════════════════════════════════════════════
-- BLOCCO 138 — ORDINI FORNITORI: PIÙ VOCI DEL PREVENTIVO E PAGAMENTO A RATE (16/11/2026)
--
-- Richiesta dell'utente:
--   · un ordine può coprire più voci del preventivo (il fornitore fa tutto
--     o solo alcuni servizi): colonna riga_ids, l'elenco delle voci scelte
--   · il pagamento può essere una tantum, a rate (da 2 a 24 rate mensili)
--     o mensile rinnovabile (da 1 a 24 mesi): colonne rate (quante) e
--     pagamento_dal (la prima rata o il primo mese)
-- La vecchia colonna riga_id resta: gli ordini di prima la usano ancora.
--
-- Da lanciare PRIMA della pubblicazione. Si può lanciare due volte.
-- ═══════════════════════════════════════════════════════════════════════

alter table public.ordini_fornitori add column if not exists riga_ids jsonb not null default '[]'::jsonb;
alter table public.ordini_fornitori add column if not exists rate integer;
alter table public.ordini_fornitori add column if not exists pagamento_dal date;

alter table public.ordini_fornitori drop constraint if exists ordini_fornitori_pagamento_check;
alter table public.ordini_fornitori add constraint ordini_fornitori_pagamento_check check (pagamento in ('unatantum', 'rate', 'mensile', 'periodico'));

alter table public.ordini_fornitori drop constraint if exists ordini_fornitori_rate_check;
alter table public.ordini_fornitori add constraint ordini_fornitori_rate_check check (rate is null or (rate between 1 and 24));

-- gli ordini di prima con una voce sola la ritrovano nell'elenco nuovo
update public.ordini_fornitori set riga_ids = jsonb_build_array(riga_id), aggiornato_at = now() where riga_id is not null and riga_ids = '[]'::jsonb;

-- Controllo: 3 colonne nuove e quanti ordini ci sono
select
  (select count(*) from information_schema.columns where table_schema = 'public' and table_name = 'ordini_fornitori' and column_name in ('riga_ids', 'rate', 'pagamento_dal')) as colonne_nuove,
  (select count(*) from public.ordini_fornitori) as ordini;
