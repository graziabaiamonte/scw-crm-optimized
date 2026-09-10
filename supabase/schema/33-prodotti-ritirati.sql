-- ═══════════════════════════════════════════════════════════════════════
-- BLOCCO 33 — PRODOTTI RITIRATI DAL CATALOGO (10/09/2026)
--
-- Richiesta dell'utente: eliminare un prodotto in uso (preventivi,
-- progetti) è pericoloso; ora il CRM avvisa e, se è in uso, lo si può
-- RITIRARE: sparisce dall'elenco e dalla ricerca del preventivo, ma resta
-- in vita per tutti i collegamenti. Si può rimettere in catalogo.
-- Da lanciare PRIMA della pubblicazione (il codice nuovo scrive la colonna).
-- ═══════════════════════════════════════════════════════════════════════

alter table public.servizi
  add column if not exists ritirato boolean not null default false,
  add column if not exists ritirato_il timestamptz;

-- controllo
select column_name as colonna, data_type as tipo, column_default as predefinito
  from information_schema.columns
 where table_schema = 'public' and table_name = 'servizi'
   and column_name in ('ritirato', 'ritirato_il');
