-- ═══════════════════════════════════════════════════════════════════════
-- BLOCCO 40 — «BRIEFING» DI SPATIUM (prodotto SWBRIEF): CHI LO LAVORA
-- (18/09/2026, scelta dell utente: il gruppo Operativi)
--
-- Dal 18/09 un progetto lo vede solo chi rientra in «Chi lo lavora» del
-- prodotto (piu la Proprieta). Il prodotto SWBRIEF non aveva ne gruppo ne
-- specializzazione, e il progetto «Briefing» di Spatium, nato da quello,
-- lo avrebbe visto solo la Proprieta. Qui si scrive il gruppo Operativi
-- sul prodotto (vale per i prossimi preventivi) e lo si copia sul
-- progetto gia nato. Il gruppo si cerca per nome, cosi l id e giusto.
-- ═══════════════════════════════════════════════════════════════════════

-- ── 1. IL PRODOTTO: da oggi lo lavorano gli Operativi ──────────────────
update public.servizi
   set gruppo_id = (select g.id from public.gruppi g where g.nome = 'Operativi' limit 1)
 where id = 'SWBRIEF';

-- ── 2. IL PROGETTO GIA NATO, STESSO GRUPPO ──────────────────────────────
update public.progetti p
   set gruppo_id   = g.id,
       gruppo_nome = g.nome
  from public.gruppi g
 where g.nome = 'Operativi'
   and p.servizio_codice = 'SWBRIEF'
   and p.gruppo_id is null
   and not p.fatto;

-- ── 3. CONTROLLO: progetto e prodotto devono dire entrambi «Operativi» ──
select p.titolo, p.cliente_nome, p.gruppo_nome as progetto_gruppo,
       (select g.nome
          from public.servizi s
          join public.gruppi g on g.id = s.gruppo_id
         where s.id = 'SWBRIEF') as prodotto_gruppo
  from public.progetti p
 where p.servizio_codice = 'SWBRIEF' and not p.fatto;
