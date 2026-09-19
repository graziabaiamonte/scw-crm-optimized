-- ═══════════════════════════════════════════════════════════════════════
-- BLOCCO 41 — IL «CODICE DI RIFERIMENTO» SULLE RIGHE DEL PREVENTIVO
-- (19/09/2026, richiesta dell utente)
--
-- Accanto al codice del prodotto, chi fa il preventivo puo scrivere un
-- codice libero (il riferimento del cliente, di un ordine, del
-- fornitore). E solo testo: nessuna regola ci gira sopra. Si porta
-- dietro anche nelle righe del contratto, che sono una fotografia del
-- preventivo. Si puo rilanciare senza fare danni.
-- ═══════════════════════════════════════════════════════════════════════

alter table public.preventivo_righe
  add column if not exists codice_riferimento text;

alter table public.contratto_righe
  add column if not exists codice_riferimento text;

-- ── controllo: due righe, una per tabella ───────────────────────────────
select table_name, column_name, data_type
  from information_schema.columns
 where table_schema = 'public'
   and column_name = 'codice_riferimento'
 order by table_name;
