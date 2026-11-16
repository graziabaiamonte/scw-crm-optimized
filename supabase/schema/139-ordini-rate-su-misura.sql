-- ═══════════════════════════════════════════════════════════════════════
-- BLOCCO 139 — ORDINI FORNITORI: LE RATE SU MISURA (16/11/2026)
--
-- Richiesta dell'utente: nel pagamento di un ordine si sceglie per ogni
-- rata la percentuale, quando si paga (all'ordine, a inizio lavori, alla
-- consegna, a N giorni data fattura, in una data precisa) e con che metodo
-- (Bonifico, Ri.Ba.…). Una tantum e mensile usano una rata sola (quando e
-- metodo). Colonna piano_rate: l'elenco delle rate.
--
-- Da lanciare PRIMA della pubblicazione (dopo il 138). Si può lanciare due volte.
-- ═══════════════════════════════════════════════════════════════════════

alter table public.ordini_fornitori add column if not exists piano_rate jsonb not null default '[]'::jsonb;

-- Controllo: 1 colonna nuova e quanti ordini ci sono
select
  (select count(*) from information_schema.columns where table_schema = 'public' and table_name = 'ordini_fornitori' and column_name = 'piano_rate') as colonna_nuova,
  (select count(*) from public.ordini_fornitori) as ordini;
