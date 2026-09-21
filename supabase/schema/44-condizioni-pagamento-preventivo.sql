-- ═══════════════════════════════════════════════════════════════════════
-- BLOCCO 44 — LE CONDIZIONI DI PAGAMENTO SUL PREVENTIVO
-- (21/09/2026, richiesta dell utente)
--
-- In fondo al preventivo ora c e il testo del pagamento: modalita, tempi
-- e clausole. Arriva precompilato — prima si guarda l anagrafica del
-- cliente (campo «Condizioni di pagamento», che esisteva gia), poi lo
-- standard di casa in Super Admin — e sul preventivo si puo correggere.
--
-- Qui si aggiunge la colonna che lo conserva SUL PREVENTIVO: una
-- fotografia presa al salvataggio, cosi cambiare domani lo standard o le
-- condizioni del cliente non riscrive i preventivi gia fatti.
--
-- Lo standard di Super Admin NON ha bisogno di niente: le impostazioni
-- sono righe chiave/valore, e la chiave nuova nasce da se.
--
-- Si puo rilanciare senza fare danni.
-- ═══════════════════════════════════════════════════════════════════════

alter table public.preventivi
  add column if not exists condizioni_pagamento text;

-- ── controllo: la colonna c e, e nessun preventivo e stato toccato ─────
select column_name, data_type
  from information_schema.columns
 where table_schema = 'public'
   and table_name = 'preventivi'
   and column_name = 'condizioni_pagamento';

select count(*) as preventivi_totali,
       count(*) filter (where condizioni_pagamento is not null) as con_pagamento
  from public.preventivi;
