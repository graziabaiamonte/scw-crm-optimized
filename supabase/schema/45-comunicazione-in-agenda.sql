-- ═══════════════════════════════════════════════════════════════════════
-- BLOCCO 45 — LA COMUNICAZIONE PUO ANDARE IN AGENDA
-- (21/09/2026, richiesta dell utente)
--
-- Una comunicazione arriva nella campana di chi e in «Manda notifica a».
-- Da oggi le si puo dare anche una DATA e mandarla nel calendario di
-- quelle stesse persone: come COMPITO da fare entro quel giorno, oppure
-- come APPUNTAMENTO a quell ora. La notifica nella campana resta: questa
-- e una cosa in piu, non al posto di.
--
-- Tre colonne:
--   · quando      — la data scelta (vuota = solo notifica, come prima)
--   · agenda      — «compito» o «calendario» (vuoto = niente agenda)
--   · agenda_ids  — cosa e stato creato, per non fare doppioni quando la
--                   comunicazione si corregge e si risalva, e per toglierlo
--                   dal calendario se la comunicazione viene cancellata
--
-- Le comunicazioni di ieri restano identiche: le colonne nascono vuote.
-- Si puo rilanciare senza fare danni.
-- ═══════════════════════════════════════════════════════════════════════

alter table public.ticket
  add column if not exists quando timestamptz;

alter table public.ticket
  add column if not exists agenda text;

alter table public.ticket
  add column if not exists agenda_ids text[] not null default '{}';

-- ── controllo: le tre colonne, e nessuna comunicazione toccata ─────────
select column_name, data_type
  from information_schema.columns
 where table_schema = 'public'
   and table_name = 'ticket'
   and column_name in ('quando', 'agenda', 'agenda_ids')
 order by column_name;

select count(*) as comunicazioni_totali,
       count(*) filter (where quando is not null) as con_data,
       count(*) filter (where agenda is not null) as in_agenda
  from public.ticket;
