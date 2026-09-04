-- ═══════════════════════════════════════════════════════════════════════
-- BLOCCO 25 — IL NUMERO DEL VECCHIO PREVENTIVO (02/09/2026)
--
-- Caricando nel CRM i preventivi degli anni scorsi, quelli avevano gia'
-- una loro numerazione, e il CLIENTE li conosce con quella. Il numero
-- nuovo continua a farlo il CRM da se': questo campo si affianca, non lo
-- sostituisce, e nel PDF esce come «Vostro riferimento».
--
-- E' TESTO e non un numero: le vecchie numerazioni erano di ogni forma
-- («2019/42», «A-17», «PR 118/b»), e forzarle in un intero avrebbe fatto
-- perdere proprio l'informazione che serve a farsi riconoscere.
-- ═══════════════════════════════════════════════════════════════════════

alter table public.preventivi
  add column if not exists numero_vecchio text;

-- ── controllo ──────────────────────────────────────────────────────────
select column_name, data_type
  from information_schema.columns
 where table_schema = 'public'
   and table_name = 'preventivi'
   and column_name = 'numero_vecchio';
