-- ═══════════════════════════════════════════════════════════════════════
-- BLOCCO 14 — RITOCCHI AI REPORT (20/08/2026)
--
-- Dal collaudo dell'utente: il grafico ora ha un MODELLO (barre o torta),
-- e va salvato col report. Solo una colonna nuova, niente altro.
-- ═══════════════════════════════════════════════════════════════════════

alter table public.report
  add column if not exists tipo_grafico text
    check (tipo_grafico is null or tipo_grafico in ('barre','torta'));

-- controllo
select column_name from information_schema.columns
where table_schema = 'public' and table_name = 'report'
order by ordinal_position;
